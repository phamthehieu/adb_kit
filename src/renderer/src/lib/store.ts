import { useSyncExternalStore } from 'react'

/** A value that lives outside the panels, so work goes on when a panel is closed. */
export interface Store<T> {
  get: () => T
  set: (patch: Partial<T>) => void
  subscribe: (l: () => void) => () => void
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch }
      listeners.forEach((l) => l())
    },
    subscribe(l) {
      listeners.add(l)
      return () => listeners.delete(l)
    }
  }
}

export const useStore = <T extends object>(s: Store<T>): T => useSyncExternalStore(s.subscribe, s.get)
