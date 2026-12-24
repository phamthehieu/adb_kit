import { describe, expect, it } from 'vitest'
import type { Step, UiNode } from '../automation'
import { loginFields } from '../login'
import { appendRecorded, finalCheck, textsOf } from '../recording'

const node = (text: string, y: number, o: Partial<UiNode> = {}): UiNode => ({ id: '', text, desc: '', cls: 'TextView', pkg: 'vn.a', clickable: false, b: [0, y, 1, y + 0.03], ...o })
const tap = (text?: string): Step => ({ type: 'tap', x: 0.5, y: 0.5, target: text ? { text } : undefined })

describe('appendRecorded', () => {
  it('waits for the element after a long pause', () => {
    expect(appendRecorded([tap('A')], tap('B'), 4000)).toEqual([tap('A'), { type: 'waitFor', target: { text: 'B' }, timeoutMs: 15000 }, tap('B')])
  })
  it('keeps short pauses, and pauses before a tap without a known element, as plain waits', () => {
    expect(appendRecorded([tap('A')], tap('B'), 900)[1]).toEqual({ type: 'wait', ms: 900 })
    expect(appendRecorded([tap('A')], tap(), 4000)[1]).toEqual({ type: 'wait', ms: 4000 })
  })
  it('joins typing', () => {
    expect(appendRecorded([{ type: 'text', text: 'a' }], { type: 'text', text: 'b' }, 200)).toEqual([{ type: 'text', text: 'ab' }])
  })
})

describe('finalCheck', () => {
  const first = textsOf([node('Đăng nhập', 0.1)])
  it('picks a new, stable text of the app', () => {
    const last = [node('Đăng nhập', 0.1), node('Số dư 120.000', 0.2, { b: [0, 0.2, 1, 0.4] }), node('Trang chủ', 0.3), node('Mua ngay', 0.1, { clickable: true }), node('Pin yếu', 0, { pkg: 'com.android.systemui' })]
    expect(finalCheck(last, 'vn.a', first)).toEqual({ text: 'Trang chủ' })
  })
  it('does not use what the tester typed', () => {
    expect(finalCheck([node('Xin chào an', 0.3)], 'vn.a', first, ['an'])).toBeNull()
  })
  it('finds nothing when the screen is the same', () => {
    expect(finalCheck([node('Đăng nhập', 0.1)], 'vn.a', first)).toBeNull()
  })
})

describe('loginFields', () => {
  const edit = (y: number, o: Partial<UiNode> = {}): UiNode => node('', y, { cls: 'EditText', ...o })
  it('pairs the password with the field above it', () => {
    const search = edit(0.05)
    const user = edit(0.3)
    const pass = edit(0.4, { password: true })
    expect(loginFields([search, pass, user, edit(0.6)])).toEqual({ user, password: pass })
  })
  it('handles screens that ask for one thing at a time', () => {
    const user = edit(0.3)
    expect(loginFields([node('x', 0.1), user])).toEqual({ user, password: null })
    const pass = edit(0.3, { password: true })
    expect(loginFields([pass])).toEqual({ user: null, password: pass })
  })
})
