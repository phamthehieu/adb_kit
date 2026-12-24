import { q, shell } from './adb'
import { dumpUi } from './ui'
import type { UiNode } from '../shared/automation'
import { loginFields, type LoginResult } from '../shared/login'

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const ESCAPE = 111
const MOVE_END = 123
const DEL = 67

const hideKeyboard = (serial: string): Promise<unknown> =>
  // Escape closes the keyboard without going back; Back would leave the screen when none is shown.
  shell(serial, `dumpsys input_method | grep -q 'mInputShown=true' && input keyevent ${ESCAPE}; true`)

/** Type an account and its password into the login screen that is open, in one go. */
export async function fillLogin(serial: string, user: string, password: string): Promise<LoginResult> {
  if (/[^\x20-\x7e]/.test(user + password)) throw new Error('Tài khoản hoặc mật khẩu có chữ có dấu: bàn phím ảo không gõ được. Hãy dùng nút Điền từng ô.')
  await hideKeyboard(serial)
  let d = await dumpUi(serial)
  let f = loginFields(d.nodes)
  // Android only builds a web page's tree once somebody asks for it: the first read can be empty.
  for (let i = 0; i < 2 && !f.user && !f.password && d.nodes.some((n) => /WebView/.test(n.cls)); i++) {
    await wait(700)
    d = await dumpUi(serial)
    f = loginFields(d.nodes)
  }
  if (!f.user && !f.password) throw new Error('Không thấy ô nhập nào trên màn hình. Hãy mở màn hình đăng nhập của app rồi bấm lại.')

  const type = async (n: UiNode, value: string): Promise<void> => {
    const [x, y] = [((n.b[0] + n.b[2]) / 2) * d.width, ((n.b[1] + n.b[3]) / 2) * d.height]
    await shell(serial, `input tap ${Math.round(x)} ${Math.round(y)}`)
    await wait(350)
    // Empty the field first (the text read may also be its hint: deleting too much is harmless).
    const old = Math.min(80, n.text.length)
    if (old) await shell(serial, `input keyevent ${MOVE_END} ${Array(old).fill(DEL).join(' ')}`)
    await shell(serial, `input text ${q(value.replace(/ /g, '%s'))}`)
    await wait(200)
  }

  const doUser = !!f.user && !!user
  const doPass = !!f.password && !!password
  if (doUser) await type(f.user!, user)
  if (doPass) {
    // The first field's keyboard may be covering the second one.
    if (doUser) {
      await hideKeyboard(serial)
      await wait(300)
    }
    await type(f.password!, password)
  }
  await hideKeyboard(serial)
  const message =
    doUser && doPass
      ? 'Đã điền tài khoản và mật khẩu'
      : doUser
        ? password
          ? 'Đã điền tài khoản. Màn hình này chưa có ô mật khẩu: sang bước sau bấm lại nút này.'
          : 'Đã điền tài khoản'
        : doPass
          ? 'Đã điền mật khẩu'
          : 'Màn hình này chỉ có ô mật khẩu, mà tài khoản đã lưu không có mật khẩu.'
  return { user: doUser, password: doPass, message }
}
