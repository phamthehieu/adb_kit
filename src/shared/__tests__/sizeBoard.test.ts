import { describe, expect, it } from 'vitest'
import type { UiNode } from '../automation'
import type { UiIssue } from '../devconf'
import { DEVICE_PRESETS } from '../formfactors'
import { ALL_SIZES, fitPanel, layoutIssues, onlyHere, OWN, parseDisplay, sameScreen, screenTitle, toDp, type SizeShot } from '../sizeBoard'

const node = (text: string, y = 0.5, pkg = 'vn.demo'): UiNode => ({ id: '', text, desc: '', cls: 'TextView', pkg, clickable: false, b: [0.1, y, 0.9, y + 0.05], enabled: true }) as UiNode
const issue = (kind: UiIssue['kind'], text: string, dp = 5): UiIssue => ({ kind, level: 'warn', b: [0, 0, 1, 1], title: `Tràn ${dp} dp`, detail: `“${text}” tràn` })
const shot = (id: string, issues: UiIssue[] | null): SizeShot => ({ id, dpWidth: 400, dpHeight: 800, img: '', issues, moved: false })

describe('size board', () => {
  it('has every preset with a size of its own, the phone first', () => {
    expect(ALL_SIZES[0]).toBe(OWN)
    expect(ALL_SIZES.slice(1).sort()).toEqual(DEVICE_PRESETS.filter((p) => p.width).map((p) => p.id).sort())
  })
  it('reads the panel apart from what is set over it', () => {
    expect(parseDisplay('Physical size: 1440x2960\nOverride size: 1080x2220\n', 'Physical density: 480\nOverride density: 420\n')).toEqual({ panel: { width: 1440, height: 2960 }, size: '1080x2220', density: 420, panelDensity: 480 })
    expect(parseDisplay('Physical size: 720x1640', 'Physical density: 320')).toMatchObject({ size: null, density: null, panelDensity: 320 })
  })
  it('keeps shape and dp of every size on a phone with few pixels', () => {
    const panel = { width: 720, height: 1640 }
    for (const p of DEVICE_PRESETS.filter((x) => x.width)) {
      const s = { width: p.width!, height: p.height!, density: p.density! }
      const f = fitPanel(s, panel)
      expect(f.width).toBeLessThanOrEqual(1440)
      expect(f.height).toBeLessThanOrEqual(3280)
      expect(Math.abs(toDp(f.width, f.density) - toDp(s.width, s.density))).toBeLessThanOrEqual(3)
      expect(f.width / f.height).toBeCloseTo(s.width / s.height, 2)
    }
  })
  it('tells a rearranged screen from another one', () => {
    const feed = ['Bảng tin', 'Chưa đọc', 'Bắt buộc', 'Chính sách', 'Tiện ích', 'Mới nhất'].map((t) => node(t))
    expect(sameScreen(feed, [...feed.slice(0, 4), node('Thêm cột'), node('Cột phải')])).toBe(true)
    expect(sameScreen(feed, ['Đăng nhập', 'Mật khẩu', 'Quên mật khẩu', 'Email', 'Tiếp tục'].map((t) => node(t)))).toBe(false)
    expect(sameScreen(feed, [node('Ảnh')])).toBe(true)
  })
  it('names the screen after its top text, not the status bar', () => {
    expect(screenTitle([node('10:27', 0, 'com.android.systemui'), node('Bài viết', 0.4), node('Bảng tin', 0.05)])).toBe('Bảng tin')
  })
  it('reports only layout problems the phone itself does not have', () => {
    expect(layoutIssues([issue('target', 'a'), issue('cut', 'b'), issue('contrast', 'c')]).map((i) => i.kind)).toEqual(['cut'])
    const row = { shots: [shot(OWN, [issue('cut', 'Mô tả', 3)]), shot('zfold_folded', [issue('cut', 'Mô tả', 9), issue('overlap', 'Chat')]), shot('tab_8', null)] }
    expect(onlyHere(row.shots[1], row).map((i) => i.kind)).toEqual(['overlap'])
    expect(onlyHere(row.shots[0], row)).toHaveLength(1)
    expect(onlyHere(row.shots[2], row)).toEqual([])
  })
})
