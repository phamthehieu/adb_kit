import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
const { lastMap, mapAddress, serveMap, writeScreenMap } = await import('../screenMapPage')

const root = mkdtempSync(join(tmpdir(), 'smap-'))
const make = (dir: string, pkg: string): string => {
  mkdirSync(join(root, dir))
  const s = { id: 1, title: '</script><b>x</b>', activity: '', shot: 'man-001.png', thumb: '', ratio: 0.45, issues: [], taps: [] }
  return writeScreenMap(join(root, dir), { pkg, sub: '', screens: [s], crashes: [] })!.file
}
const old = make('2026-12-01T08-00-00_KHAM-PHA_shop', 'vn.demo.shop')
const other = make('2026-12-03T08-00-00_KHAM-PHA_shop', 'vn.khac.shop')
const newest = make('2026-12-02T08-00-00_KIEM-TRA-NHANH_shop', 'vn.demo.shop')

describe('screen map file', () => {
  it('finds the newest map of exactly this app', () => {
    expect(lastMap(root, 'vn.demo.shop')).toBe(newest)
    expect(lastMap(root, 'vn.demo')).toBeNull()
    expect(lastMap(join(root, 'none'), 'vn.demo.shop')).toBeNull()
  })
  it('keeps text of the app out of the page code', async () => {
    const html = await (await serveMap(mapAddress(old))).text()
    expect(html.match(/<\/script>/g)).toHaveLength(2)
    expect(html).not.toContain('<b>x</b>')
  })
  it('serves only opened maps and pictures next to them', async () => {
    writeFileSync(join(root, '2026-12-03T08-00-00_KHAM-PHA_shop', 'man-001.png'), 'png')
    writeFileSync(join(root, '2026-12-03T08-00-00_KHAM-PHA_shop', 'secret.txt'), 'x')
    const base = mapAddress(other).replace(/[^/]*$/, '')
    const status = async (u: string): Promise<number> => (await serveMap(u)).status
    expect(await status(`${base}man-001.png`)).toBe(200)
    expect(await status(`${base}man-002.png`)).toBe(404)
    expect(await status(`${base}secret.txt`)).toBe(404)
    expect(await status(`${base}..%2F2026-12-01T08-00-00_KHAM-PHA_shop%2Fso-do-man-hinh.html`)).toBe(404)
    expect(await status('adbkit-map://m99/so-do-man-hinh.html')).toBe(404)
    expect(() => mapAddress(join(root, 'secret.txt'))).toThrow()
  })
})
