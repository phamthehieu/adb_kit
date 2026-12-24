import type { VideoPacket } from '../shared/types'

/**
 * Stops sending pictures to a window nobody can see (minimized or hidden): decoding and painting
 * them is most of the cost of the mirror. The phone keeps streaming, so touch control, tests and
 * the replay buffer are not affected.
 */
export class VideoGate {
  private paused = false
  private waitKey = false
  private config: Extract<VideoPacket, { kind: 'config' }> | null = null

  constructor(
    private readonly send: (p: VideoPacket) => void,
    /** Ask the phone for a fresh key frame. */
    private readonly requestKey: () => void
  ) {}

  push(p: VideoPacket): void {
    if (p.kind === 'session') return this.send(p) // the size is needed even while hidden
    if (p.kind === 'config') this.config = p
    if (this.paused) return
    if (this.waitKey && p.kind === 'frame') {
      if (!p.key) return // refers to pictures the window never got
      this.waitKey = false
    }
    this.send(p)
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return
    this.paused = paused
    if (paused) return
    this.waitKey = true
    if (this.config) this.send(this.config) // may have changed meanwhile (rotation)
    this.requestKey()
  }
}
