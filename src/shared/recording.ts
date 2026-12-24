import { selectorFor, type Selector, type Step, type UiNode } from './automation'

/** Rules that turn what the tester did into a script that replays well. */

/** Pauses at least this long usually mean "the next screen was loading". */
const LOADING_MS = 1500

/** Append a recorded step, merging typing / scrolling and turning pauses into waits. */
export function appendRecorded(steps: Step[], step: Step, gapMs: number): Step[] {
  const out = [...steps]
  const last = out[out.length - 1]
  if (step.type === 'text' && last?.type === 'text' && gapMs < 1500) {
    out[out.length - 1] = { ...last, text: last.text + step.text }
    return out
  }
  if (
    step.type === 'scroll' &&
    last?.type === 'scroll' &&
    gapMs < 800 &&
    Math.sign(last.dy) === Math.sign(step.dy) &&
    Math.abs(last.x - step.x) < 0.05 &&
    Math.abs(last.y - step.y) < 0.05
  ) {
    out[out.length - 1] = { ...last, dy: last.dy + step.dy }
    return out
  }
  const target = step.type === 'tap' || step.type === 'longpress' ? step.target : undefined
  if (out.length && gapMs > 400) {
    // Wait for the element itself rather than for a fixed time: right on slow and fast networks.
    if (target && gapMs >= LOADING_MS) out.push({ type: 'waitFor', target, timeoutMs: Math.min(60_000, Math.max(15_000, Math.round(gapMs / 1000) * 3000)) })
    else out.push({ type: 'wait', ms: Math.min(10_000, Math.round(gapMs / 100) * 100) })
  }
  out.push(step)
  return out
}

/** Texts of a screen, to tell later what is new. */
export const textsOf = (nodes: UiNode[]): Set<string> => new Set(nodes.map((n) => n.text.trim()).filter(Boolean))

/**
 * Something on the last screen that proves the recorded flow got there: the most prominent text
 * that was not on the first screen. Texts with digits (amounts, dates, counters) change from run
 * to run, and typed text proves nothing, so neither is used.
 */
export function finalCheck(nodes: UiNode[], app: string, before: Set<string>, typed: string[] = []): Selector | null {
  const entered = typed.map((t) => t.trim()).filter(Boolean)
  const good = nodes.filter((n) => {
    const t = n.text.trim()
    return (
      n.pkg === app &&
      !/EditText/.test(n.cls) &&
      !n.password &&
      t.length >= 3 &&
      t.length <= 60 &&
      !/\d/.test(t) &&
      !/…$|\.\.\.$/.test(t) &&
      !before.has(t) &&
      !entered.some((e) => t.includes(e))
    )
  })
  const tall = (n: UiNode): number => Math.round((n.b[3] - n.b[1]) * 200)
  // Labels say where you are better than buttons do; then the biggest, then the topmost.
  good.sort((a, b) => Number(a.clickable) - Number(b.clickable) || tall(b) - tall(a) || a.b[1] - b.b[1])
  return good[0] ? (selectorFor(good[0]) ?? null) : null
}
