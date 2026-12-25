import { describe, expect, it } from 'vitest'
import { buildMap, type MapScreen } from '../screenMap'

const s = (id: number, from?: number, kind: 'tap' | 'scroll' | 'back' = 'tap'): MapScreen => ({
  id, title: `Màn ${id}`, activity: '', shot: '', thumb: '', ratio: 0.45, issues: [], taps: [], via: from ? { from, label: `nút ${id}`, kind } : undefined
})
const at = (screens: MapScreen[]): Record<number, string> => Object.fromEntries(buildMap(screens).map((c) => [c.id, `${c.col},${c.row}`]))

describe('buildMap', () => {
  it('goes right with every tap and down with every branch', () => {
    expect(at([s(1), s(2, 1), s(3, 2), s(4, 1)])).toEqual({ 1: '0,0', 2: '1,0', 3: '2,0', 4: '1,1' })
  })
  it('puts what scrolling showed on the same card, and its buttons behind that card', () => {
    const m = buildMap([s(1), s(2, 1, 'scroll'), s(3, 2)])
    expect(m.map((c) => [c.id, c.parts, c.parent])).toEqual([[1, [1, 2], undefined], [3, [3], 1]])
  })
  it('keeps a screen seen after going back on the level it belongs to', () => {
    const m = buildMap([s(1), s(2, 1), s(3, 2), s(4, 3, 'back')])
    expect(m.find((c) => c.id === 4)).toMatchObject({ parent: 2, how: 'Quay lại', col: 2 })
  })
  it('lays many dead ends out as a block and never puts two cards in one place', () => {
    const many = [s(1), ...Array.from({ length: 30 }, (_, i) => s(i + 2, 1)), s(40, 5), s(41, 40), s(42), s(43, 42)]
    const m = buildMap(many)
    expect(new Set(m.map((c) => `${c.col},${c.row}`)).size).toBe(m.length)
    expect(Math.max(...m.map((c) => c.row))).toBeLessThan(6)
  })
  it('survives a link to a screen that is not there', () => {
    expect(at([s(3, 9), s(4, 3)])).toEqual({ 3: '0,0', 4: '1,0' })
    expect(buildMap([])).toEqual([])
  })
})
