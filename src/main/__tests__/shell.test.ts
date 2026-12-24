import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp', getAppPath: () => '/tmp', isPackaged: false } }))
import { ShellPackets } from '../adb'
import { pidsIn } from '../services'

const packet = (id: number, data: string | number[]): Buffer => {
  const body = Buffer.from(data as string)
  const head = Buffer.alloc(5)
  head[0] = id
  head.writeUInt32LE(body.length, 1)
  return Buffer.concat([head, body])
}
const text = (b: Buffer[]): string => Buffer.concat(b).toString('utf8')

describe('ShellPackets', () => {
  const all = Buffer.concat([packet(1, 'Xin chào\n'), packet(2, 'cảnh báo'), packet(1, 'hết'), packet(3, [7])])

  it('separates output, errors and the exit code', () => {
    const p = new ShellPackets()
    p.push(all)
    expect([text(p.out), text(p.err), p.exit]).toEqual(['Xin chào\nhết', 'cảnh báo', 7])
  })

  it('works whatever way the network cuts the data', () => {
    for (let size = 1; size <= 9; size++) {
      const p = new ShellPackets()
      for (let i = 0; i < all.length; i += size) p.push(all.subarray(i, i + size))
      expect([text(p.out), text(p.err), p.exit]).toEqual(['Xin chào\nhết', 'cảnh báo', 7])
    }
  })

  it('has no exit code until the command ended', () => {
    const p = new ShellPackets()
    p.push(packet(1, 'a'))
    expect(p.exit).toBeNull()
  })
})

describe('pidsIn', () => {
  it('finds the app and its secondary processes, not apps with a similar name', () => {
    const ps = '  PID NAME\n  101 vn.demo.shop\r\n  102 vn.demo.shop:remote\n  103 vn.demo.shopping\n  104 com.vn.demo.shop\n'
    expect(pidsIn(ps, 'vn.demo.shop')).toEqual([101, 102])
  })
})
