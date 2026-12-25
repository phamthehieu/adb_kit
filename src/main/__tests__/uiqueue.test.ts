import { describe, expect, it, vi } from 'vitest'

const running = new Map<string, number>()
let clash = false
let calls = 0
vi.mock('../adb', () => ({
  adbBinary: async (args: string[]) => {
    const serial = args[1]
    running.set(serial, (running.get(serial) ?? 0) + 1)
    if (running.get(serial)! > 1) clash = true
    const n = ++calls
    await new Promise((r) => setTimeout(r, 5))
    running.set(serial, running.get(serial)! - 1)
    if (serial === 'held') return Buffer.from('Killed \n')
    if (n === 1) throw new Error('secure screen')
    return Buffer.from('<hierarchy><node text="A" bounds="[0,0][10,10]" /></hierarchy>')
  },
  shell: async () => ({ stdout: 'mDisplayId=0 cur=10x10' })
}))
const { dumpUi } = await import('../ui')

describe('dumpUi', () => {
  it('reads one phone one at a time, and a failure does not block the next', async () => {
    const r = await Promise.allSettled([dumpUi('a'), dumpUi('a'), dumpUi('b'), dumpUi('a')])
    expect(r.map((x) => x.status)).toEqual(['rejected', 'fulfilled', 'fulfilled', 'fulfilled'])
    expect(clash).toBe(false)
  })
  it('says so when another tool holds the screen', async () => {
    await expect(dumpUi('held')).rejects.toThrow('Một công cụ test khác')
  })
})
