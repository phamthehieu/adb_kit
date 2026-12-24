import { useCallback } from 'react'
import { createStore, useStore } from './store'

/** Apps installed on each phone, read once per session (`pm list` takes about half a second). */
export interface AppCatalog {
  all: string[]
  /** Installed by the user. */
  user: string[]
}

const cache = new Map<string, Promise<AppCatalog>>()

export function catalog(serial: string): Promise<AppCatalog> {
  let p = cache.get(serial)
  if (!p) {
    p = window.api.apps.catalog(serial).catch(() => ({ all: [], user: [] }))
    cache.set(serial, p)
    void p.then((c) => loadNames(serial, c.user))
  }
  return p
}

/** After an install, or when an unknown app shows up. */
export function forgetCatalog(serial: string): void {
  cache.delete(serial)
}

/* The names people know apps by ("Shop Demo" rather than vn.demo.shop), from every phone seen. */
const namesStore = createStore<{ names: Record<string, string> }>({ names: {} })

const askedAt = new Map<string, number>()

async function loadNames(serial: string, user: string[]): Promise<void> {
  // The phone starts a helper to answer: only ask when an app is new, and not over and over for
  // one that has no name (it has no icon).
  const known = namesStore.get().names
  if (user.every((p) => known[p]) || Date.now() - (askedAt.get(serial) ?? 0) < 60_000) return
  askedAt.set(serial, Date.now())
  let more: Record<string, string> = {}
  for (let i = 0; i < 3 && !Object.keys(more).length; i++) {
    if (i) await new Promise((r) => setTimeout(r, 4000)) // the phone may be busy, e.g. installing
    more = await window.api.apps.names(serial).catch(() => ({}))
  }
  if (Object.keys(more).length) namesStore.set({ names: { ...namesStore.get().names, ...more } })
}

/** Name of an app, or its package while the name is unknown. */
export const appName = (pkg: string): string => namesStore.get().names[pkg] ?? pkg

/** The same, re-rendering when the names arrive. */
export function useAppName(): (pkg: string) => string {
  const { names } = useStore(namesStore)
  return useCallback((pkg: string) => names[pkg] ?? pkg, [names])
}

/** Put names in place of packages inside a sentence, such as a step of a script. */
export const withNames = (text: string, name: (pkg: string) => string): string => text.replace(/[a-z]\w*(?:\.\w+)+/gi, name)
