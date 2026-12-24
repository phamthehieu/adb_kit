import { createStore, useStore } from './store'

/** What somebody uses ADB Kit for: decides which tools are in front and which wait under "Thêm". */
export type Role = 'tester' | 'ba' | 'dev'

export const ROLES: { id: Role; name: string; title: string; desc: string }[] = [
  { id: 'tester', name: 'Tester', title: 'Tôi test app', desc: 'Test tay, chạy lại tự động, báo lỗi kèm bằng chứng, OTP, API, tình huống khó' },
  { id: 'ba', name: 'BA / PM', title: 'Tôi viết yêu cầu, nghiệm thu', desc: 'So app với tài liệu và bản thiết kế, soát giao diện, test tay' },
  { id: 'dev', name: 'Dev', title: 'Tôi lập trình', desc: 'Mọi công cụ: API, log, hiệu năng, dữ liệu trong app, dòng lệnh' }
]

/** Ids of lib/tools; null = all of them. */
const TOOLS: Record<Role, string[] | null> = {
  tester: ['quick', 'manual', 'script', 'suite', 'explore', 'req', 'perf', 'stress', 'scan', 'conf', 'matrix', 'figma', 'net', 'apilab', 'otp', 'state', 'links', 'perm', 'push', 'gps', 'files', 'logcat'],
  ba: ['quick', 'manual', 'req', 'scan', 'conf', 'matrix', 'figma'],
  dev: null
}
/** The home screen: the first few things each of them comes to do. */
export const HOME: Record<Role, { title: string; tools: string[] }[]> = {
  tester: [
    { title: 'Kiểm thử', tools: ['manual', 'script', 'req', 'scan', 'stress', 'push'] },
    { title: 'Tìm nguyên nhân', tools: ['net', 'logcat', 'perf', 'perm'] },
    { title: 'Đỡ gõ lại', tools: ['otp', 'state'] }
  ],
  ba: [{ title: 'Việc hay làm', tools: ['req', 'manual', 'figma', 'scan', 'conf', 'matrix'] }],
  dev: [
    { title: 'Gỡ lỗi', tools: ['net', 'logcat', 'perf', 'data', 'links', 'mini'] },
    { title: 'Thử nhanh', tools: ['apilab', 'push', 'state', 'perm', 'scan', 'script'] }
  ]
}

const saved = (): Role | null => {
  const v = localStorage.getItem('role') as Role | null
  if (v && v in TOOLS) return v
  // Before roles there was a "chế độ đơn giản" for BA, PM and newcomers.
  return localStorage.getItem('simpleMode') === '1' ? 'ba' : null
}

/** null = never asked. */
export const roleStore = createStore<{ role: Role | null }>({ role: saved() })

export function setRole(role: Role): void {
  localStorage.setItem('role', role)
  roleStore.set({ role })
}
export const useRole = (): Role | null => useStore(roleStore).role
export const inRole = (tool: string, role: Role | null): boolean => !role || !TOOLS[role] || TOOLS[role].includes(tool)
