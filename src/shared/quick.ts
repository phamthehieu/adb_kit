import type { UiIssue } from './devconf'

/**
 * "Kiểm tra nhanh": one button that walks the whole app, then again with big text and with the
 * other light / dark mode, while watching crashes, API errors and performance. This file holds the
 * shared types and the parts that decide what is worth telling the tester.
 */

export type QuickPhaseId = 'launch' | 'walk' | 'font' | 'dark' | 'finish'
export interface QuickPhase {
  id: QuickPhaseId
  label: string
  state: 'wait' | 'run' | 'done' | 'skip'
  /** Why it was skipped, or what it found. */
  note?: string
}

export interface QuickOptions {
  minutes: number
  /** Extra words (comma separated) whose buttons must never be tapped. */
  avoid: string
}

export interface QuickCrash {
  type: string
  summary: string
  steps: string[]
  lines: string[]
  shot?: string
  /** Pass it happened in first. */
  where: QuickPhaseId
  /** How many times it happened. */
  count: number
}

export interface QuickIssue extends UiIssue {
  where: QuickPhaseId
  screen: string
  shot?: string
}

export interface QuickPerf {
  /** Cold start, ms (median). */
  startMs?: number
  memStart?: number
  memMax?: number
  cpuAvg?: number
  jankPct?: number
}

export interface QuickFail {
  method: string
  url: string
  status: string
  count: number
}

export interface QuickResult {
  pkg: string
  at: number
  seconds: number
  verdict: 'ok' | 'warn' | 'bad'
  html: string
  screens: number
  actions: number
  crashes: QuickCrash[]
  issues: QuickIssue[]
  fails: QuickFail[]
  jsErrors: string[]
  perf: QuickPerf
  /** Things the tester should know: a skipped pass, settings that could not be put back… */
  notes: string[]
  stopped: boolean
}

export interface QuickProgress {
  phases: QuickPhase[]
  screens: number
  actions: number
  crashes: number
  issues: number
  elapsed: number
  current: string
}

/** The same crash again (in another pass) is one bug: keep the first, count the rest. */
export function distinctCrashes(list: QuickCrash[]): QuickCrash[] {
  const by = new Map<string, QuickCrash>()
  for (const c of list) {
    // First frame of the app's own code, so that two bugs with the same message stay apart.
    const frame = c.lines.find((l) => /\bat [\w.$]+\(/.test(l) && !/\bat (android|androidx|java|javax|kotlin|kotlinx|com\.android)\./.test(l))
    const k = `${c.type}|${c.summary}|${/\bat ([\w.$]+)/.exec(frame ?? '')?.[1] ?? ''}`
    const had = by.get(k)
    if (had) had.count += c.count
    else by.set(k, { ...c })
  }
  return [...by.values()]
}

/** The element a finding is about (its detail quotes the label), to recognise it in another pass. */
const elementOf = (i: UiIssue): string => /“([^”]*)”/.exec(i.detail)?.[1] ?? i.detail

const keyOf = (i: UiIssue): string => `${i.kind}|${elementOf(i)}`

/** Same finding on several screens (a shared header…) counts once. */
export function distinctIssues<T extends UiIssue>(issues: T[]): T[] {
  const seen = new Set<string>()
  return issues.filter((i) => {
    const k = keyOf(i)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Findings of a pass with changed settings that the app does not have with normal settings. */
export function newIssues<T extends UiIssue>(normal: UiIssue[], changed: T[]): T[] {
  const known = new Set(normal.map(keyOf))
  return distinctIssues(changed).filter((i) => !known.has(keyOf(i)))
}

/** Android calls a cold start of 5 s or more excessive. */
const SLOW_START_MS = 5000
const JANK_PCT = 10

export function perfRemarks(p: QuickPerf): string[] {
  const out: string[] = []
  if (p.startMs !== undefined && p.startMs >= SLOW_START_MS) out.push(`Mở app mất ${(p.startMs / 1000).toFixed(1)} giây (nên dưới 5 giây)`)
  if (p.jankPct !== undefined && p.jankPct > JANK_PCT) out.push(`${Math.round(p.jankPct)}% khung hình bị giật (nên dưới ${JANK_PCT}%)`)
  if (p.memStart !== undefined && p.memMax !== undefined && p.memMax > p.memStart * 2 && p.memMax - p.memStart > 200) out.push(`RAM tăng từ ${Math.round(p.memStart)} lên ${Math.round(p.memMax)} MB trong lúc dùng`)
  return out
}

export function verdictOf(r: Pick<QuickResult, 'crashes' | 'issues' | 'fails' | 'jsErrors' | 'perf'>): QuickResult['verdict'] {
  if (r.crashes.length) return 'bad'
  if (r.issues.some((i) => i.level === 'bad') || r.fails.length || r.jsErrors.length || perfRemarks(r.perf).length) return 'warn'
  return 'ok'
}

/** Failed API calls, the same endpoint counted together (ids in the address ignored). */
export function groupFails(calls: { method: string; url: string; status?: number; error?: string }[]): QuickFail[] {
  const by = new Map<string, QuickFail>()
  for (const c of calls) {
    const url = c.url.replace(/[?#].*$/, '')
    const status = c.status ? String(c.status) : c.error ? 'không kết nối được' : 'lỗi'
    const k = `${c.method} ${url.replace(/\/\d+(?=\/|$)/g, '/#')} ${status}`
    const f = by.get(k)
    if (f) f.count++
    else by.set(k, { method: c.method, url, status, count: 1 })
  }
  return [...by.values()].sort((a, b) => b.count - a.count)
}
