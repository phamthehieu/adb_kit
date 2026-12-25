import type { QuickMultiResult, QuickPhone, QuickProgress, QuickResult } from '@shared/quick'
import { autoStore } from './automation'
import { createStore, useStore } from './store'

/** "Kiểm tra nhanh": lives outside its panel, so the check and its result survive closing it. */
interface QuickState {
  running: boolean
  stopping: boolean
  /** Phone of `result` / `progress`. */
  serial: string
  pkg: string
  progress: QuickProgress | null
  result: QuickResult | null
  /** Running on several phones: how far each one is. */
  phones: QuickPhone[] | null
  multi: QuickMultiResult | null
  error: string
}

const EMPTY: QuickState = { running: false, stopping: false, serial: '', pkg: '', progress: null, result: null, phones: null, multi: null, error: '' }
export const quickStore = createStore<QuickState>(EMPTY)

let listening = false

export async function startQuick(phones: { serial: string; name: string }[], pkg: string, minutes: number, avoid: string): Promise<void> {
  if (!phones.length || quickStore.get().running || autoStore.get().running) return
  if (!listening) {
    listening = true
    window.api.quick.onProgress((progress) => quickStore.set({ progress }))
    window.api.quick.onMultiProgress((list) => quickStore.set({ phones: list }))
  }
  const many = phones.length > 1
  quickStore.set({ ...EMPTY, running: true, serial: phones[0].serial, pkg, phones: many ? [] : null })
  autoStore.set({ running: true, runOn: phones.map((p) => p.serial), unlocked: false, recording: false, inspecting: false, highlight: null })
  try {
    if (many) quickStore.set({ multi: await window.api.quick.startMulti(phones, pkg, { minutes, avoid }) })
    else quickStore.set({ result: await window.api.quick.start(phones[0].serial, pkg, { minutes, avoid }) })
  } catch (e) {
    quickStore.set({ error: (e as Error).message })
  } finally {
    quickStore.set({ running: false, stopping: false })
    autoStore.set({ running: false, unlocked: false })
  }
}

export function stopQuick(): void {
  quickStore.set({ stopping: true })
  void window.api.quick.stop()
}

/** Back to the start page of the panel. */
export const clearQuick = (): void => quickStore.set({ result: null, multi: null, phones: null, error: '' })

export const useQuick = (): QuickState => useStore(quickStore)
