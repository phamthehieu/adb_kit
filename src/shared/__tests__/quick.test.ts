import { describe, expect, it } from 'vitest'
import type { UiIssue } from '../devconf'
import { compareQuick, differs, distinctCrashes, distinctIssues, groupFails, newIssues, perfRemarks, verdictOf, type QuickCrash, type QuickIssue, type QuickResult } from '../quick'

const issue = (kind: UiIssue['kind'], label: string, level: UiIssue['level'] = 'warn'): UiIssue => ({ kind, level, b: [0, 0, 1, 1], title: `${kind} x`, detail: `“${label}” có vấn đề` })
const none = { crashes: [], issues: [], fails: [], jsErrors: [], perf: {} }

describe('newIssues', () => {
  it('keeps only what appears with changed settings', () => {
    const got = newIssues([issue('cut', 'Tên')], [issue('cut', 'Tên'), issue('cut', 'Giá'), issue('contrast', 'Tên')])
    expect(got.map((i) => i.detail + i.kind)).toEqual(['“Giá” có vấn đềcut', '“Tên” có vấn đềcontrast'])
  })
  it('counts a finding repeated on many screens once', () => {
    expect(distinctIssues([issue('target', 'Menu'), issue('target', 'Menu')])).toHaveLength(1)
  })
})

describe('distinctCrashes', () => {
  const crash = (summary: string, at: string): Parameters<typeof distinctCrashes>[0][0] => ({
    type: 'crash', summary, steps: [], where: 'walk', count: 1,
    lines: [summary, 'E AndroidRuntime: \tat android.app.Activity.run(Activity.java:1)', `E AndroidRuntime: \tat ${at}(X.java:3)`]
  })
  it('counts one bug once, however often it happened', () => {
    const got = distinctCrashes([crash('NPE', 'vn.a.B.c'), crash('NPE', 'vn.a.B.c'), crash('NPE', 'vn.a.D.e')])
    expect(got.map((c) => c.count)).toEqual([2, 1])
  })
})

describe('groupFails', () => {
  it('counts the same endpoint together, whatever the id or query', () => {
    const f = groupFails([
      { method: 'GET', url: 'https://x.vn/don/12?a=1', status: 500 },
      { method: 'GET', url: 'https://x.vn/don/99', status: 500 },
      { method: 'POST', url: 'https://x.vn/dang-nhap', error: 'timeout' }
    ])
    expect(f.map((x) => [x.method, x.status, x.count])).toEqual([['GET', '500', 2], ['POST', 'không kết nối được', 1]])
  })
})

describe('verdictOf', () => {
  it('is bad only for crashes, and ok only when nothing was found', () => {
    expect(verdictOf(none)).toBe('ok')
    expect(verdictOf({ ...none, fails: [{ method: 'GET', url: 'x', status: '500', count: 1 }] })).toBe('warn')
    expect(verdictOf({ ...none, crashes: [{ type: 'crash', summary: '', steps: [], lines: [], where: 'walk', count: 1 }] })).toBe('bad')
  })
  it('does not raise an alarm for small touch targets alone', () => {
    const issues = [{ ...issue('target', 'a'), where: 'walk' as const, screen: 's' }]
    expect(verdictOf({ ...none, issues })).toBe('ok')
  })
})

describe('perfRemarks', () => {
  it('speaks up for a slow start, stutter and growing memory', () => {
    expect(perfRemarks({ startMs: 5200, jankPct: 25, memStart: 150, memMax: 480 })).toHaveLength(3)
    expect(perfRemarks({ startMs: 1200, jankPct: 4, memStart: 150, memMax: 200 })).toEqual([])
  })
})

describe('compareQuick', () => {
  const run = (p: Partial<QuickResult>): QuickResult => ({ pkg: 'a.b', at: 0, seconds: 1, verdict: 'ok', html: '', screens: 1, seen: ['Trang chủ'], actions: 1, crashes: [], issues: [], fails: [], jsErrors: [], perf: {}, notes: [], stopped: false, ...p })
  const cut = { kind: 'clip', level: 'warn', title: 'Chữ bị cắt', detail: 'Nút “Mua ngay”', where: 'walk', screen: 'Trang chủ' } as unknown as QuickIssue
  const crash = (n = 1): QuickCrash => ({ type: 'crash', summary: 'NPE', steps: ['Mở app'], lines: ['at a.b.Cart.add(Cart.kt:1)'], where: 'walk', count: n })
  it('says which phone has a problem, and puts differences first', () => {
    const d = compareQuick([run({ issues: [cut] }), run({ issues: [cut], crashes: [crash()] })])
    expect(d.map((x) => [x.kind, x.on])).toEqual([['crash', ['no', 'yes']], ['issue', ['yes', 'yes']]])
    expect(d.map(differs)).toEqual([true, false])
  })
  it('does not call a phone fine when it never opened that screen', () => {
    const [d] = compareQuick([run({ issues: [cut] }), run({ seen: ['Đăng nhập'] })])
    expect(d.on).toEqual(['yes', 'unseen'])
    expect(differs(d)).toBe(false)
  })
})
