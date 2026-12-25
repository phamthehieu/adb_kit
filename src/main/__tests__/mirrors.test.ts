import { EventEmitter } from 'node:events'
import { describe, expect, it } from 'vitest'
import { MirrorHub, type MirrorSource } from '../mirrors'
import type { ScrcpyEvents } from '../scrcpy'
import type { MirrorOptions } from '../../shared/types'

class Fake extends EventEmitter<ScrcpyEvents> implements MirrorSource {
  sent: number[] = []
  closed = false
  constructor(readonly serial: string) {
    super()
  }
  async start(): Promise<void> {}
  close(reason: string | null = null): void {
    if (this.closed) return
    this.closed = true
    this.emit('closed', reason)
  }
  sendControl(b: Uint8Array): void {
    this.sent.push(b[0])
  }
  requestKey(): void {}
}
const opts: MirrorOptions = { maxSize: 800, bitRate: 1, maxFps: 30 }

function hub(): { h: MirrorHub<Fake>; log: string[]; made: Fake[] } {
  const log: string[] = []
  const made: Fake[] = []
  const h = new MirrorHub<Fake>({
    create: (s) => (made.push(new Fake(s)), made.at(-1)!),
    hidden: () => false,
    onVideo: (s, p) => log.push(`${s}:${p.kind}`),
    onAudio: () => {},
    onStatus: (s, st) => log.push(`${s}:${st.state}`),
    onNotice: () => {},
    onClipboard: (t) => log.push(`clip:${t}`)
  })
  return { h, log, made }
}

describe('MirrorHub', () => {
  it('keeps two phones apart', async () => {
    const { h, log, made } = hub()
    await h.start('a', opts)
    await h.start('b', opts)
    made[0].emit('video', { kind: 'session', width: 1, height: 2 })
    made[1].close('cable out')
    expect(log).toEqual(['a:starting', 'b:starting', 'a:session', 'b:error'])
    expect(h.serials()).toEqual(['a'])
  })
  it('sends input to the named phone, else to the selected one', async () => {
    const { h, made } = hub()
    await h.start('a', opts)
    await h.start('b', opts)
    h.control(new Uint8Array([1])) // nobody selected: dropped, never to a random phone
    h.focus('a')
    h.control(new Uint8Array([2]))
    h.control(new Uint8Array([3]), 'b')
    expect(made.map((m) => m.sent)).toEqual([[2], [3]])
  })
  it('lets only the selected phone change the clipboard', async () => {
    const { h, log, made } = hub()
    await h.start('a', opts)
    await h.start('b', opts)
    h.focus('b')
    made[0].emit('clipboard', 'from a')
    made[1].emit('clipboard', 'from b')
    expect(log.filter((l) => l.startsWith('clip'))).toEqual(['clip:from b'])
  })
  it('ignores a replaced session', async () => {
    const { h, log, made } = hub()
    await h.start('a', opts)
    await h.start('a', opts)
    expect(made[0].closed).toBe(true)
    made[0].emit('video', { kind: 'session', width: 1, height: 2 })
    expect(log).toEqual(['a:starting', 'a:starting'])
  })
})
