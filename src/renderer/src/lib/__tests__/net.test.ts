import { describe, expect, it, vi } from 'vitest'
import type { NetCall } from '@shared/automation'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
const { trimCalls } = await import('../net')

const calls = (n: number, body = 0): Map<string, NetCall> =>
  new Map(Array.from({ length: n }, (_, i) => [`c${i}`, { id: `c${i}`, result: 'x'.repeat(body) } as unknown as NetCall]))

describe('trimCalls', () => {
  it('keeps everything while there is room', () => {
    expect(trimCalls(calls(10), 10, 1e6).size).toBe(10)
  })
  it('drops the oldest calls first', () => {
    expect([...trimCalls(calls(5), 3, 1e6).keys()]).toEqual(['c2', 'c3', 'c4'])
  })
  it('drops old calls when the bodies are too big', () => {
    expect([...trimCalls(calls(4, 1000), 100, 3200).keys()]).toEqual(['c2', 'c3'])
  })
})
