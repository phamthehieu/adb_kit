import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardEvent } from '../../shared/sizeBoard'

/** A phone that keeps the size and density set over its panel, as Android does. */
const phone = vi.hoisted(() => ({ size: '', density: 0, locked: false, broken: false, refuse: false, late: 0, log: [] as string[] }))
const dir = mkdtempSync(join(tmpdir(), 'board-'))

vi.mock('electron', () => ({
  app: { getPath: () => dir },
  nativeImage: { createFromBuffer: () => ({ isEmpty: () => false, getSize: () => ({ width: Number((phone.size || '720x1640').split('x')[0]), height: Number((phone.size || '720x1640').split('x')[1]) }), toJPEG: () => Buffer.from('jpg') }) }
}))
vi.mock('../explore', () => ({ look: async () => ({ locked: phone.locked, fg: 'vn.demo' }) }))
vi.mock('../ui', () => ({ dumpUi: async () => ({ nodes: [], width: 720, height: 1640 }) }))
vi.mock('../adb', () => ({
  adbBinary: async () => {
    if (phone.broken) throw new Error('device offline')
    const [w, h] = (phone.late-- > 0 ? '1x1' : phone.size || '720x1640').split('x').map(Number)
    const png = Buffer.alloc(24)
    png.writeUInt32BE(h, 16) // the app may have turned the screen
    png.writeUInt32BE(w, 20)
    return png
  },
  shell: async (_s: string, command: string) => {
    let stdout = ''
    for (const c of command.split('; ')) {
      const set = /^wm (size|density) (\S+)$/.exec(c)
      if (set) {
        phone.log.push(c)
        if (phone.refuse) continue
        if (set[1] === 'size') phone.size = set[2] === 'reset' || set[2] === '720x1640' ? '' : set[2]
        else phone.density = set[2] === 'reset' || set[2] === '320' ? 0 : Number(set[2])
      } else if (c === 'wm size') stdout += `Physical size: 720x1640\n${phone.size && `Override size: ${phone.size}\n`}`
      else if (c === 'wm density') stdout += `Physical density: 320\n${phone.density ? `Override density: ${phone.density}\n` : ''}`
    }
    return { code: 0, stdout, stderr: '' }
  }
}))
const { boardHtml, restoreSize, SizeRun } = await import('../sizeBoard')

const take = async (ids: string[], each?: (e: BoardEvent, r: InstanceType<typeof SizeRun>) => void): Promise<BoardEvent[]> => {
  const events: BoardEvent[] = []
  const r: InstanceType<typeof SizeRun> = new SizeRun('S', ids, (e) => {
    events.push(e)
    each?.(e, r)
  }, 30)
  await r.run()
  return events
}
const shots = (ev: BoardEvent[]): string[] => ev.flatMap((e) => (e.kind === 'shot' ? [e.shot.id] : []))

beforeEach(() => Object.assign(phone, { size: '', density: 0, locked: false, broken: false, refuse: false, late: 0, log: [] }))

describe('taking one screen at many sizes', () => {
  it('takes the phone itself first and leaves no size behind', async () => {
    const ev = await take(['tab_11', 'zflip'])
    expect(shots(ev)).toEqual(['may', 'zflip', 'tab_11'])
    const tab = ev.flatMap((e) => (e.kind === 'shot' && e.shot.id === 'tab_11' ? [e.shot] : []))[0]
    expect(Math.abs(tab.dpWidth - 931)).toBeLessThanOrEqual(3)
    expect([phone.size, phone.density]).toEqual(['', 0])
  })
  it('puts back a size that was set before, and knows the real one', async () => {
    Object.assign(phone, { size: '1080x2640', density: 420 })
    await take([])
    expect(phone.log[0]).toBe('wm size 720x1640')
    expect([phone.size, phone.density]).toEqual(['1080x2640', 420])
  })
  it('stops after the size at hand', async () => {
    expect(shots(await take(['tab_11', 'zflip'], (e, r) => e.kind === 'shot' && r.stop()))).toEqual(['may'])
    expect(phone.size).toBe('')
  })
  it('puts the size back when a picture fails', async () => {
    await expect(take(['zflip'], (e) => e.kind === 'now' && e.id === 'zflip' && (phone.broken = true))).rejects.toThrow('device offline')
    expect([phone.size, phone.density]).toEqual(['', 0])
  })
  it('remembers the size of a phone that went away, for next time', async () => {
    await expect(take(['zflip'], (e) => e.kind === 'now' && e.id === 'zflip' && setTimeout(() => Object.assign(phone, { broken: true, refuse: true }), 15))).rejects.toThrow('Chưa trả được')
    expect(phone.size).toBe('1080x2640')
    phone.refuse = false
    expect(await restoreSize('S')).toBe(true)
    expect([phone.size, phone.density]).toEqual(['', 0])
    expect(await restoreSize('S')).toBe(false)
  })
  it('waits for a phone that is slow to change over, and never shows the size before', async () => {
    phone.late = 5
    expect(shots(await take(['zflip']))).toEqual(['may', 'zflip'])
    phone.late = 999
    await expect(take([])).rejects.toThrow('không đổi kịp')
    expect(phone.size).toBe('')
  })
  it('changes nothing on a locked phone', async () => {
    phone.locked = true
    await expect(take(['zflip'])).rejects.toThrow('khóa màn hình')
    expect(phone.log).toEqual([])
  })
})

it('keeps text of the app out of the page code', () => {
  const html = boardHtml([{ key: '1', serial: 'S', title: '</script><b>x</b>', shots: [{ id: 'may', dpWidth: 360, dpHeight: 820, img: 'data:image/jpeg;base64,AA', issues: [], moved: false }] }], 'vn.demo')
  expect(html).not.toContain('<b>x</b>')
  expect(html.match(/<\/script>/g)).toHaveLength(1)
})
