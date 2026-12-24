import type { UiNode } from './automation'

/** What "Đăng nhập bằng tài khoản test" managed to fill on the current screen. */
export interface LoginResult {
  user: boolean
  password: boolean
  message: string
}

/**
 * The account and password fields of the current screen. The password field is the one Android
 * marks as such; the account field is the last other input above it — or, on screens that ask for
 * the account first, the focused or only input.
 */
export function loginFields(nodes: UiNode[]): { user: UiNode | null; password: UiNode | null } {
  const inputs = nodes
    .filter((n) => (/EditText|AutoComplete/.test(n.cls) || n.password) && n.enabled !== false && n.b[1] < 0.98)
    .sort((a, b) => a.b[1] - b.b[1] || a.b[0] - b.b[0])
  const password = inputs.find((n) => n.password) ?? null
  const others = inputs.filter((n) => !n.password)
  const above = password ? others.filter((n) => n.b[1] <= password.b[1]) : others
  const user = password ? (above[above.length - 1] ?? null) : (others.find((n) => n.focused) ?? others[0] ?? null)
  return { user, password }
}
