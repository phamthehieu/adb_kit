import type { QuickProgress, QuickResult } from '@shared/quick'
import { autoStore } from './automation'
import { createStore, useStore } from './store'

/** "Kiểm tra nhanh": lives outside its panel, so the check and its result survive closing it. */
interface QuickState {
  running: boolean
  stopping: boolean
  progress: QuickProgress | null
  result: QuickResult | null
  error: string
}

export const quickStore = createStore<QuickState>({ running: false, stopping: false, progress: null, result: null, error: '' })

let listening = false

export async function startQuick(serial: string, pkg: string, minutes: number, avoid: string): Promise<void> {
  if (quickStore.get().running || autoStore.get().running) return
  if (!listening) {
    listening = true
    window.api.quick.onProgress((progress) => quickStore.set({ progress }))
  }
  quickStore.set({ running: true, stopping: false, progress: null, result: null, error: '' })
  autoStore.set({ running: true, unlocked: false, recording: false, inspecting: false, highlight: null })
  try {
    quickStore.set({ result: await window.api.quick.start(serial, pkg, { minutes, avoid }) })
  } catch (e) {
    quickStore.set({ error: (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') })
  } finally {
    quickStore.set({ running: false, stopping: false })
    autoStore.set({ running: false, unlocked: false })
  }
}

export function stopQuick(): void {
  quickStore.set({ stopping: true })
  void window.api.quick.stop()
}

export const useQuick = (): QuickState => useStore(quickStore)
