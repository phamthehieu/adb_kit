import type { LiveMark, LiveSample } from '@shared/perflive'
import { createStore, useStore } from './store'

/** Live performance measurement; goes on while the tester works in other panels. */
interface PerfState {
  serial: string
  pkg: string
  running: boolean
  samples: LiveSample[]
  marks: LiveMark[]
  err: string | null
}

const MAX_SAMPLES = 7200
export const perfStore = createStore<PerfState>({ serial: '', pkg: '', running: false, samples: [], marks: [], err: null })
export const usePerf = (): PerfState => useStore(perfStore)

let t0 = 0
let round = 0

export async function startPerf(serial: string, pkg: string): Promise<void> {
  const mine = ++round
  const s = perfStore.get()
  const same = s.serial === serial && s.pkg === pkg
  if (!same) perfStore.set({ serial, pkg, samples: [], marks: [], err: null })
  const last = perfStore.get().samples.at(-1)
  t0 = Date.now() - (last?.t ?? 0) // continue the same time axis
  perfStore.set({ running: true })
  await window.api.perf.reset(serial, pkg).catch(() => {})
  // One reading at a time (a reading takes a moment), at most once a second.
  while (mine === round) {
    const began = Date.now()
    try {
      const v = await window.api.perf.sample(serial, pkg, t0)
      if (mine !== round) return
      const all = perfStore.get().samples
      perfStore.set({ err: null, samples: all.length >= MAX_SAMPLES ? [...all.slice(all.length - MAX_SAMPLES + 1), v] : [...all, v] })
    } catch (e) {
      if (mine !== round) return
      perfStore.set({ err: (e as Error).message })
    }
    await new Promise((r) => setTimeout(r, Math.max(200, 1000 - (Date.now() - began))))
  }
}

export function stopPerf(): void {
  round++
  perfStore.set({ running: false })
}

export function clearPerf(): void {
  perfStore.set({ samples: [], marks: [], err: null })
}

export function markPerf(text: string): void {
  const s = perfStore.get()
  if (s.running) perfStore.set({ marks: [...s.marks, { t: Date.now() - t0, text: text.trim() || `Đánh dấu ${s.marks.length + 1}` }] })
}
