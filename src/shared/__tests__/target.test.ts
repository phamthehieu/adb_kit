import { describe, expect, it } from 'vitest'
import { HOLD_MS, emptyFollow, follow } from '../target'

describe('follow the app under test', () => {
  it('takes the first app the tester opens', () => {
    expect(follow(emptyFollow(), 'vn.a', true, 0).pkg).toBe('vn.a')
  })
  it('ignores system apps, the launcher and tools', () => {
    expect(follow(emptyFollow(), 'com.android.launcher', false, 0).pkg).toBe('')
    expect(follow(emptyFollow(), 'dev.adbkit.desk', true, 0).pkg).toBe('')
    expect(follow(emptyFollow(), 'com.foo.inputmethod.vi', true, 0).pkg).toBe('')
  })
  it('does not jump to an app opened for a moment', () => {
    let s = follow(emptyFollow('vn.a'), 'com.zalo', true, 1000)
    expect(s).toMatchObject({ pkg: 'vn.a', other: 'com.zalo' })
    s = follow(s, 'com.zalo', true, 1000 + HOLD_MS - 1)
    expect(s.pkg).toBe('vn.a')
    s = follow(s, 'vn.a', true, 1000 + HOLD_MS)
    expect(s).toMatchObject({ pkg: 'vn.a', other: '' })
    // The wait starts again the next time.
    s = follow(s, 'com.zalo', true, 50_000)
    expect(s.pkg).toBe('vn.a')
  })
  it('switches when the other app stays open', () => {
    const s = follow(emptyFollow('vn.a'), 'vn.b', true, 0)
    expect(follow(s, 'vn.b', true, HOLD_MS)).toMatchObject({ pkg: 'vn.b', other: '' })
  })
  it('only suggests when pinned', () => {
    const s = follow(emptyFollow('vn.a', true), 'vn.b', true, 0)
    expect(follow(s, 'vn.b', true, HOLD_MS * 9)).toMatchObject({ pkg: 'vn.a', other: 'vn.b' })
  })
})
