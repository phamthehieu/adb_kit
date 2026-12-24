import { emitAction } from './automation'
import { createStore, useStore } from './store'

/** Test accounts, kept on this computer only. */
export interface Account {
  label: string
  user: string
  password: string
  note: string
}

const load = (): Account[] => {
  try {
    const v = JSON.parse(localStorage.getItem('testAccounts') ?? '[]') as unknown
    return Array.isArray(v) ? (v as Account[]) : []
  } catch {
    return []
  }
}

export const accountStore = createStore<{ list: Account[]; busy: boolean }>({ list: load(), busy: false })

export function saveAccounts(list: Account[]): void {
  accountStore.set({ list })
  localStorage.setItem('testAccounts', JSON.stringify(list))
}

/** Fill account and password into the login screen that is open. Returns what to tell the tester. */
export async function logIn(serial: string, a: Account): Promise<{ text: string; error?: boolean }> {
  if (accountStore.get().busy) return { text: 'Đang điền…' }
  accountStore.set({ busy: true })
  try {
    const r = await window.api.login.fill(serial, a.user, a.password)
    return { text: r.message }
  } catch (e) {
    return { text: (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), error: true }
  } finally {
    accountStore.set({ busy: false })
    emitAction()
  }
}

export const useAccounts = (): { list: Account[]; busy: boolean } => useStore(accountStore)
