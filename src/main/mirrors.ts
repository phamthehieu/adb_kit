import type { EventEmitter } from 'node:events'
import { ReplayBuffer, type ReplayClip } from './replay'
import { VideoGate } from './videoGate'
import type { ScrcpyEvents } from './scrcpy'
import type { MirrorOptions, MirrorStatus, VideoPacket } from '../shared/types'

/** Where a phone's picture comes from: scrcpy for Android, the cable video of an iPhone. */
export interface MirrorSource extends EventEmitter<ScrcpyEvents> {
  readonly serial: string
  start(): Promise<void>
  close(reason?: string | null): void
  sendControl(bytes: Uint8Array): void
  /** Ask the phone for a picture that can be decoded on its own. */
  requestKey(): void
}

interface Slot<S extends MirrorSource> {
  session: S
  opts: MirrorOptions
  replay: ReplayBuffer
  gate: VideoGate
}

export interface MirrorHubDeps<S extends MirrorSource> {
  create: (serial: string, opts: MirrorOptions) => S
  hidden: () => boolean
  onVideo: (serial: string, p: VideoPacket) => void
  onAudio: (serial: string, pcm: Uint8Array) => void
  onStatus: (serial: string, s: MirrorStatus) => void
  onNotice: (serial: string, text: string) => void
  onClipboard: (text: string) => void
}

/** Every phone being shown, each with its own session, replay buffer and picture switch. */
export class MirrorHub<S extends MirrorSource> {
  private readonly slots = new Map<string, Slot<S>>()
  private replayOn = true
  /** The phone the tools work on; input without an address goes there. */
  private focused: string | null = null

  constructor(private readonly deps: MirrorHubDeps<S>) {}

  focus(serial: string | null): void {
    this.focused = serial
  }

  get(serial: string | null | undefined): S | null {
    return (serial && this.slots.get(serial)?.session) || null
  }

  options(serial: string): MirrorOptions | null {
    return this.slots.get(serial)?.opts ?? null
  }

  serials(): string[] {
    return [...this.slots.keys()]
  }

  async start(serial: string, opts: MirrorOptions): Promise<S | null> {
    this.stop(serial)
    const session = this.deps.create(serial, opts)
    const replay = new ReplayBuffer(opts.codec === 'h265' ? 'h265' : 'h264')
    replay.setEnabled(this.replayOn)
    const gate = new VideoGate(
      (p) => this.deps.onVideo(serial, p),
      () => session.requestKey()
    )
    gate.setPaused(this.deps.hidden())
    this.slots.set(serial, { session, opts, replay, gate })
    const mine = (): boolean => this.slots.get(serial)?.session === session

    this.deps.onStatus(serial, { state: 'starting', serial })
    session.on('video', (p) => {
      if (!mine()) return
      replay.push(p)
      gate.push(p)
    })
    session.on('ready', (deviceName) => mine() && this.deps.onStatus(serial, { state: 'running', serial, deviceName }))
    session.on('audio', (pcm) => mine() && this.deps.onAudio(serial, pcm))
    session.on('notice', (text) => mine() && this.deps.onNotice(serial, text))
    // With several phones open only the one being used may change the PC's clipboard.
    session.on('clipboard', (text) => mine() && this.focused === serial && this.deps.onClipboard(text))
    session.on('closed', (reason) => {
      if (!mine()) return
      this.slots.delete(serial)
      this.deps.onStatus(serial, reason ? { state: 'error', serial, message: reason } : { state: 'idle' })
    })
    try {
      await session.start()
      return mine() ? session : null
    } catch (e) {
      session.close((e as Error).message)
      return null
    }
  }

  /** Close without telling the window (it asked for it, or a new session follows). */
  stop(serial: string): void {
    const s = this.slots.get(serial)
    this.slots.delete(serial)
    s?.session.close()
  }

  stopAll(): void {
    for (const s of this.serials()) this.stop(s)
  }

  control(bytes: Uint8Array, serial?: string): void {
    this.get(serial ?? this.focused)?.sendControl(bytes)
  }

  setReplay(on: boolean): void {
    this.replayOn = on
    for (const s of this.slots.values()) s.replay.setEnabled(on)
  }

  clips(serial?: string): ReplayClip[] {
    return this.slots.get(serial ?? this.focused ?? '')?.replay.clips() ?? []
  }

  /** The window was hidden or shown: pictures nobody sees are not sent. */
  visibility(): void {
    for (const s of this.slots.values()) s.gate.setPaused(this.deps.hidden())
  }
}
