import type { MockRule, NetCall, NetProfile } from '@shared/automation'
import type { ProxyStatus } from '@shared/proxy'
import { NET_PROFILES } from '@shared/automation'
import { createStore, useStore } from './store'

/**
 * API calls of the app under test. Captured in the background for as long as the app is the target,
 * so bug reports, "Thử API" and the document check always have them — whatever panel is open.
 */
interface NetState {
  serial: string
  pkg: string
  running: boolean
  paused: boolean
  /** Newest at the end; bounded (see trim). */
  calls: Map<string, NetCall>
  info: string[]
  mocks: MockRule[]
  profile: NetProfile['mode'] | ''
  proxy: ProxyStatus | null
  /** Start on its own when the app under test can be read. */
  auto: boolean
}

export const netStore = createStore<NetState>({
  serial: '',
  pkg: '',
  running: false,
  paused: false,
  calls: new Map(),
  info: [],
  mocks: [],
  profile: '',
  proxy: null,
  auto: localStorage.getItem('netAuto') !== '0'
})

export const useNet = (): NetState => useStore(netStore)

const MAX_CALLS = 1500
const MAX_CHARS = 24_000_000

const weight = (c: NetCall): number => (c.args?.length ?? 0) + (c.result?.length ?? 0) + 500

/** Drop the oldest calls when there are too many or their bodies take too much memory. */
export function trimCalls(calls: Map<string, NetCall>, maxCalls = MAX_CALLS, maxChars = MAX_CHARS): Map<string, NetCall> {
  let chars = 0
  for (const c of calls.values()) chars += weight(c)
  for (const [id, c] of calls) {
    if (calls.size <= maxCalls && chars <= maxChars) break
    chars -= weight(c)
    calls.delete(id)
  }
  return calls
}

export function sayNet(m: string): void {
  netStore.set({ info: [...netStore.get().info.slice(-4), m] })
}

let listening = false
function listen(): void {
  if (listening) return
  listening = true
  window.api.net.onCalls((batch) => {
    const s = netStore.get()
    if (s.paused) return
    const calls = new Map(s.calls)
    for (const c of batch) calls.set(c.id, c)
    netStore.set({ calls: trimCalls(calls) })
  })
  window.api.net.onInfo(sayNet)
}

/** Watch an app. Calls are kept when it is the same app as before. */
export async function startNet(serial: string, pkg: string): Promise<void> {
  listen()
  const s = netStore.get()
  const same = s.serial === serial && s.pkg === pkg
  if (same && s.running) return
  clearTimeout(expiry)
  // A new watcher starts with a normal network and no fake answers.
  netStore.set({ serial, pkg, running: true, mocks: [], profile: '', info: [], ...(same ? {} : { calls: new Map(), paused: false }) })
  await window.api.net.start(serial, pkg)
}

export async function stopNet(): Promise<void> {
  if (!netStore.get().running) return
  clearTimeout(expiry)
  netStore.set({ running: false, mocks: [], profile: '' })
  await window.api.net.stop()
}

export function setNetAuto(auto: boolean): void {
  localStorage.setItem('netAuto', auto ? '1' : '0')
  netStore.set({ auto })
}

/* Fake answers never outlive the tester's attention: everything goes back to normal by itself. */
let expiry = 0
function expireLater(): void {
  clearTimeout(expiry)
  expiry = window.setTimeout(() => void clearFakes().then(() => sayNet('Đã hết 15 phút: mọi giả lập đã tắt')), 15 * 60_000)
}

export async function setMocks(mocks: MockRule[]): Promise<void> {
  try {
    await window.api.net.setMocks(mocks)
    netStore.set({ mocks })
    if (mocks.length) expireLater()
  } catch (e) {
    sayNet(`Không đặt được giả lập: ${(e as Error).message}`)
  }
}

export async function setProfile(mode: NetProfile['mode'] | ''): Promise<void> {
  try {
    await window.api.net.setProfile(mode ? NET_PROFILES[mode].profile : null)
    netStore.set({ profile: mode })
    if (mode) expireLater()
    sayNet(mode ? `Đang giả lập: ${NET_PROFILES[mode].label} — áp cho mọi API của app (tự hết sau 15 phút)` : 'Mạng trở lại bình thường')
  } catch (e) {
    sayNet(`Không đặt được: ${(e as Error).message}`)
  }
}

export async function clearFakes(): Promise<void> {
  if (netStore.get().mocks.length) await setMocks([])
  if (netStore.get().profile) await setProfile('')
}
