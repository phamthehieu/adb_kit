import { describe, expect, it } from 'vitest'
import { optionsFor, phoneName, shownPhones } from '../multi'
import type { DeviceInfo } from '../types'

const d = (serial: string, model = serial, state = 'device'): DeviceInfo => ({ serial, model, state, transport: 'usb' })
const ids = (l: DeviceInfo[]): string => l.map((x) => x.serial).join('')

describe('shownPhones', () => {
  const all = [d('a'), d('b', 'b', 'unauthorized'), d('c'), d('e'), d('f')]
  it('shows only the selected phone unless asked for more', () => {
    expect(ids(shownPhones(all, 'c', false))).toBe('c')
    expect(ids(shownPhones(all, 'b', false))).toBe('') // not allowed yet: nothing to mirror
    expect(ids(shownPhones([d('a')], 'a', true))).toBe('a')
  })
  it('keeps the places when the selection changes', () => {
    const two = [d('a'), d('c')]
    expect(ids(shownPhones(two, 'a', true))).toBe('ac')
    expect(ids(shownPhones(two, 'c', true))).toBe('ac')
  })
  it('always includes the selected phone, at most three', () => {
    expect(ids(shownPhones(all, 'a', true))).toBe('ace')
    expect(ids(shownPhones(all, 'f', true))).toBe('acf')
  })
})

it('asks for lighter pictures only when phones share the PC', () => {
  const o = { maxSize: 1024, bitRate: 4_000_000, maxFps: 60, audio: true }
  expect(optionsFor(o, 1)).toBe(o)
  expect(optionsFor(o, 2)).toEqual({ maxSize: 800, bitRate: 2_500_000, maxFps: 30, audio: true })
  expect(optionsFor({ ...o, maxSize: 0 }, 3).maxSize).toBe(720) // 0 = the phone's own size
  expect(optionsFor({ ...o, maxSize: 640 }, 2).maxSize).toBe(640)
})

it('tells two phones of the same model apart', () => {
  const all = [d('AAAA1111', 'S9'), d('BBBB2222', 'S9'), d('CCCC3333', 'POCO')]
  expect(phoneName(all[0], all)).toBe('S9 · 1111')
  expect(phoneName(all[2], all)).toBe('POCO')
  expect(phoneName({ ...all[2], name: 'POCO C75' }, all)).toBe('POCO C75')
})
