import { describe, expect, it } from 'vitest'
import { clashingApp, cleanError, explain } from '../explain'

describe('explain', () => {
  it('turns install errors into a sentence and a button', () => {
    const raw = 'Cài thất bại: a.apk — adb: failed to install a.apk: Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: Existing package vn.demo.shop signatures do not match newer version; ignoring!]'
    expect(explain(raw)).toMatchObject({ fix: 'install-clean' })
    expect(explain(raw).text).not.toMatch(/INSTALL_/)
    expect(clashingApp(raw)).toBe('vn.demo.shop')
    expect(explain('Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Downgrade detected]').fix).toBe('install-older')
    expect(explain('Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]').fix).toBe('dev-options')
  })

  it('knows a lost phone', () => {
    expect(explain('error: device offline').fix).toBe('reconnect')
    expect(explain("adb: device 'ABC123' not found").fix).toBe('reconnect')
    expect(explain('error: device unauthorized.\nThis adb server…').fix).toBe('guide')
  })

  it('keeps messages that are already in plain words', () => {
    const own = 'Không thấy ô nhập nào trên màn hình. Hãy mở màn hình đăng nhập của app rồi bấm lại.'
    expect(explain(own)).toEqual({ text: own })
    const locked = 'Điện thoại đang khóa màn hình — mở khóa rồi bấm lại.'
    expect(explain(locked)).toEqual({ text: locked, fix: 'wake' })
  })

  it('offers to copy what nobody can translate', () => {
    expect(explain('java.lang.Foo: bar')).toEqual({ text: 'Có lỗi: java.lang.Foo: bar', fix: 'copy' })
  })

  it("drops Electron's prefix", () => {
    expect(cleanError("Error invoking remote method 'login:fill': Error: Chưa chọn app")).toBe('Chưa chọn app')
    expect(cleanError("Error invoking remote method 'x': TypeError: boom")).toBe('boom')
  })
})
