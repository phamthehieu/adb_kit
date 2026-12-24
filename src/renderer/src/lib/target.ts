import { emptyFollow, follow, type FollowState } from '@shared/target'
import { autoStore, onAction } from './automation'
import { catalog, forgetCatalog } from './apps'
import { createStore, useStore } from './store'

/**
 * The app under test, shared by every tool. It is read from the phone (the app that is open) until
 * the tester picks or pins one; each phone remembers its own.
 */
interface TargetState extends FollowState {
  serial: string | null
  /** Debug build (API calls and app data can be read); null = not known yet. */
  debuggable: boolean | null
}

export const targetStore = createStore<TargetState>({ ...emptyFollow(), serial: null, debuggable: null })

const key = (serial: string): string => `target:${serial}`
const load = (serial: string): FollowState => {
  try {
    const v = JSON.parse(localStorage.getItem(key(serial)) ?? 'null') as { pkg?: string; pinned?: boolean } | null
    return emptyFollow(v?.pkg ?? '', !!v?.pinned)
  } catch {
    return emptyFollow()
  }
}

function apply(next: FollowState): void {
  const s = targetStore.get()
  if (!s.serial) return
  const changed = next.pkg !== s.pkg
  targetStore.set(changed ? { ...next, debuggable: null } : next)
  if (changed || next.pinned !== s.pinned) localStorage.setItem(key(s.serial), JSON.stringify({ pkg: next.pkg, pinned: next.pinned }))
  if (changed) void checkBuild()
}

async function checkBuild(): Promise<void> {
  const { serial, pkg } = targetStore.get()
  if (!serial || !pkg) return
  const debuggable = await window.api.apps.debuggable(serial, pkg).catch(() => null)
  const now = targetStore.get()
  if (now.serial === serial && now.pkg === pkg) targetStore.set({ debuggable })
}

/** Chosen by hand: keep it until the tester changes it ('' = back to following the phone). */
export function setTarget(pkg: string): void {
  apply(emptyFollow(pkg, !!pkg))
}

export function setPinned(pinned: boolean): void {
  apply({ ...targetStore.get(), pinned })
}

/** Follow the app that is open on this phone. Returns a stop function. */
export function watchTarget(serial: string): () => void {
  targetStore.set({ ...load(serial), serial, debuggable: null })
  void checkBuild()
  let alive = true
  let busy = false
  const look = async (): Promise<void> => {
    // A test run opens apps on its own; a hidden window has nobody to follow for.
    if (!alive || busy || document.hidden || autoStore.get().running) return
    busy = true
    try {
      const front = await window.api.apps.foreground(serial)
      if (!alive) return
      let apps = await catalog(serial)
      if (front && !apps.all.includes(front)) {
        forgetCatalog(serial) // installed since the list was read
        apps = await catalog(serial)
      }
      if (!alive) return
      const s = targetStore.get()
      const next = follow(s, front, !!front && apps.user.includes(front), Date.now())
      if (next !== s) apply(next)
    } catch {
      /* phone busy: next time */
    } finally {
      busy = false
    }
  }
  void look()
  const timer = setInterval(() => void look(), 4000)
  let soon = 0
  const off = onAction(() => {
    clearTimeout(soon)
    soon = window.setTimeout(() => void look(), 1200)
  })
  return () => {
    alive = false
    clearInterval(timer)
    clearTimeout(soon)
    off()
  }
}

export const useTarget = (): TargetState => useStore(targetStore)
