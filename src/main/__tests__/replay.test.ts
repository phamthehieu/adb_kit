import { describe, expect, it } from 'vitest'
import { ReplayBuffer } from '../replay'
import { VideoGate } from '../videoGate'
import { parseDevices } from '../adb'
import { splitNals, writeMp4 } from '../../shared/mp4'
import type { VideoPacket } from '../../shared/types'

const SPS = [0, 0, 0, 1, 0x67, 0x42, 0xc0, 0x1f, 0x11]
const PPS = [0, 0, 0, 1, 0x68, 0xce, 0x3c]
const config: VideoPacket = { kind: 'config', data: Uint8Array.from([...SPS, ...PPS]) }
const session = (width: number, height: number): VideoPacket => ({ kind: 'session', width, height })
const frame = (ms: number, key = false, size = 4): VideoPacket => ({
  kind: 'frame', key, pts: ms * 1000, data: Uint8Array.from([0, 0, 0, 1, key ? 0x65 : 0x41, ...Array(size).fill(7)])
})
const find = (b: Uint8Array, s: string): number => Buffer.from(b).indexOf(s)
const durations = (b: Uint8Array): number[] => {
  const v = Buffer.from(b)
  const at = v.indexOf('stts') + 8
  return Array.from({ length: v.readUInt32BE(at) }, (_, i) => v.readUInt32BE(at + 8 + i * 8) / 90)
}

describe('mp4', () => {
  it('splits Annex-B with 3 and 4 byte start codes', () => {
    expect(splitNals(Uint8Array.from([0, 0, 0, 1, 9, 8, 0, 0, 1, 5, 0, 0, 0, 1, 6])).map((n) => [...n])).toEqual([[9, 8], [5], [6]])
  })
  it('points the index at the first length-prefixed sample', () => {
    const f = frame(0, true)
    if (f.kind !== 'frame' || config.kind !== 'config') throw new Error()
    const v = Buffer.from(writeMp4({ codec: 'h264', width: 2, height: 4, config: config.data, samples: [{ data: f.data, key: true, at: 0 }], duration: 1500 }))
    const offset = v.readUInt32BE(v.indexOf('stco') + 12)
    expect(offset).toBe(v.indexOf('mdat') + 4)
    expect([...v.subarray(offset)]).toEqual([0, 0, 0, 5, 0x65, 7, 7, 7, 7])
    expect(durations(v)).toEqual([1500])
  })
})

it('gives frames that arrive together different times', () => {
  if (config.kind !== 'config') throw new Error()
  const samples = [0, 0, 0, 5].map((at, i) => ({ data: Uint8Array.from([0, 0, 1, 0x41, 7]), key: i === 0, at }))
  const d = durations(writeMp4({ codec: 'h264', width: 2, height: 4, config: config.data, samples, duration: 10 }))
  expect(d.every((x) => x > 0)).toBe(true)
  expect(Math.round(d.reduce((a, x) => a + x))).toBe(10)
})

describe('ReplayBuffer', () => {
  const fill = (b: ReplayBuffer, from: number, to: number, keyEvery = 1000): void => {
    for (let t = from; t <= to; t += 100) b.push(frame(t, t % keyEvery === 0), 1e6 + t)
  }
  it('keeps only the last period and starts each piece at a key frame', () => {
    const b = new ReplayBuffer('h264', 5000)
    b.push(session(10, 20))
    b.push(config)
    fill(b, 0, 60_000)
    const [c, ...rest] = b.clips(1e6 + 60_000)
    expect(rest).toEqual([])
    expect(c.endedAt - c.startedAt).toBe(5000)
    expect(Math.abs(durations(c.data).reduce((a, x) => a + x) - 5000)).toBeLessThanOrEqual(1) // the last frame gets at least 1 ms
    expect(b.size).toBeLessThan(65 * 9)
  })
  it('starts a new clip when the phone rotates', () => {
    const b = new ReplayBuffer('h264', 60_000)
    b.push(session(10, 20))
    b.push(config)
    fill(b, 0, 3000)
    b.push(session(20, 10))
    fill(b, 4000, 7000)
    expect(b.clips(1e6 + 8000).map((c) => c.endedAt - c.startedAt)).toEqual([4000, 4000])
  })
  it('holds the last picture while the screen stands still', () => {
    const b = new ReplayBuffer('h264', 5000)
    b.push(session(10, 20))
    b.push(config)
    b.push(frame(0, true), 1e6)
    const [c] = b.clips(1e6 + 600_000)
    expect(c.endedAt - c.startedAt).toBe(5000)
  })
  it('never grows past its limit and is empty when off', () => {
    const b = new ReplayBuffer('h264', 1e9, 2000)
    b.push(session(10, 20))
    b.push(config)
    for (let t = 0; t < 1000; t++) {
      b.push(frame(t, t === 0, 100), 1e6 + t)
      expect(b.size).toBeLessThanOrEqual(2000)
    }
    b.push(frame(2000, true), 1e6 + 2000)
    b.setEnabled(false)
    b.push(frame(2100, true), 1e6 + 2100)
    expect(b.clips(1e6 + 9000)).toEqual([])
  })
})

describe('VideoGate', () => {
  it('sends nothing but the size while hidden, then resumes at a key frame', () => {
    const got: string[] = []
    let asked = 0
    const g = new VideoGate((p) => got.push(p.kind === 'frame' ? `f${p.pts / 1000}${p.key ? 'k' : ''}` : p.kind), () => asked++)
    g.push(config)
    g.push(frame(1, true))
    g.setPaused(true)
    g.push(frame(2))
    g.push(session(1, 2))
    g.push(config)
    g.setPaused(false)
    g.push(frame(3))
    g.push(frame(4, true))
    g.push(frame(5))
    expect(got).toEqual(['config', 'f1k', 'session', 'config', 'f4k', 'f5'])
    expect(asked).toBe(1)
  })
})

describe('parseDevices', () => {
  it('reads both the adb command output and the raw server answer', () => {
    const row = 'ABC123                 device usb:1-1 product:p model:SM_G960U device:d transport_id:2\n192.168.1.5:5555       offline transport_id:3\n'
    const want = [
      { serial: 'ABC123', state: 'device', model: 'SM-G960U', product: 'p', transport: 'usb' },
      { serial: '192.168.1.5:5555', state: 'offline', model: '192.168.1.5:5555', product: undefined, transport: 'wifi' }
    ]
    expect(parseDevices(row)).toEqual(want)
    expect(parseDevices('* daemon started successfully\nList of devices attached\n' + row.replace(/\n/g, '\r\n'))).toEqual(want)
  })
})
