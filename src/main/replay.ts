import type { VideoPacket } from '../shared/types'
import { writeMp4, type Mp4Sample } from '../shared/mp4'

export interface ReplayClip {
  data: Uint8Array
  startedAt: number
  endedAt: number
}

/** A key frame and everything up to the next one: the smallest piece that can be played alone. */
interface Gop {
  config: Uint8Array
  width: number
  height: number
  frames: { data: Uint8Array; key: boolean; at: number }[]
  bytes: number
}

const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Always-on "replay buffer" for quick bug reports: keeps the last KEEP_MS of the video exactly as
 * the phone sent it. Nothing is decoded or encoded, so it costs only the memory of the compressed
 * packets (about 15 MB at 4 Mbps), and it keeps working while the window is minimized.
 */
export class ReplayBuffer {
  private gops: Gop[] = []
  private config: Uint8Array | null = null
  private width = 0
  private height = 0
  private bytes = 0
  private on = true
  /** Wall clock minus the phone's clock, so frames keep the phone's exact spacing. */
  private offset: number | null = null

  constructor(
    private readonly codec: 'h264' | 'h265',
    private readonly keepMs = 30_000,
    private readonly maxBytes = 48 * 1024 * 1024
  ) {}

  setEnabled(on: boolean): void {
    this.on = on
    if (!on) this.drop()
  }

  private drop(): void {
    this.gops = []
    this.bytes = 0
  }

  push(p: VideoPacket, now = Date.now()): void {
    if (p.kind === 'session') {
      this.width = p.width
      this.height = p.height
      return
    }
    if (p.kind === 'config') {
      this.config = p.data
      return
    }
    if (!this.on || !this.config || !this.width) return
    if (this.offset === null) this.offset = now - p.pts / 1000
    const frame = { data: p.data, key: p.key, at: p.pts / 1000 + this.offset }
    let gop = this.gops.at(-1)
    if (p.key) {
      gop = { config: this.config, width: this.width, height: this.height, frames: [], bytes: 0 }
      this.gops.push(gop)
    }
    if (!gop) return // joined in the middle: wait for a key frame
    gop.frames.push(frame)
    gop.bytes += p.data.length
    this.bytes += p.data.length
    // A piece can go once the next one alone covers the whole period.
    while (this.gops.length > 1 && (this.gops[1].frames[0].at <= now - this.keepMs || this.bytes > this.maxBytes)) {
      this.bytes -= this.gops.shift()!.bytes
    }
    // An encoder that never sends key frames again must not fill the memory.
    if (this.bytes > this.maxBytes) this.drop()
  }

  get size(): number {
    return this.bytes
  }

  /** The last keepMs of the screen as MP4 clips, oldest first (a new clip starts when the phone rotates). */
  clips(now = Date.now()): ReplayClip[] {
    const runs: Gop[][] = []
    for (const g of this.gops) {
      const prev = runs.at(-1)?.[0]
      if (prev && prev.width === g.width && prev.height === g.height && same(prev.config, g.config)) runs.at(-1)!.push(g)
      else runs.push([g])
    }
    const from = now - this.keepMs
    const out: ReplayClip[] = []
    runs.forEach((run, i) => {
      const frames = run.flatMap((g) => g.frames)
      const startedAt = Math.max(from, frames[0].at)
      const endedAt = Math.max(startedAt, runs[i + 1]?.[0].frames[0].at ?? now)
      if (endedAt - startedAt < 1000) return
      // Frames before the period are needed to decode the rest; they flash by in no time.
      const samples: Mp4Sample[] = frames.map((f) => ({ data: f.data, key: f.key, at: Math.max(0, f.at - startedAt) }))
      out.push({
        data: writeMp4({ codec: this.codec, width: run[0].width, height: run[0].height, config: run[0].config, samples, duration: endedAt - startedAt }),
        startedAt,
        endedAt
      })
    })
    return out
  }
}
