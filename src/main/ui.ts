import { adbBinary, shell } from './adb'
import type { UiNode } from '../shared/automation'

/** `<node …>`, `<node …/>` or `</node>`. */
const TAG_RE = /<node\b([^>]*?)(\/?)>|<\/node>/g
const ATTR_RE = /([\w-]+)="([^"]*)"/g
const BOUNDS_RE = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/

const unescape = (s: string): string =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')

/**
 * Dump the current UI hierarchy (uiautomator, ~2 s) and return a flat node list with
 * bounds normalized to the screen size. Fails on secure screens. A phone allows one
 * uiautomator at a time (a second one crashes), so calls for the same phone wait in line.
 */
export function dumpUi(serial: string): Promise<{ nodes: UiNode[]; width: number; height: number }> {
  const dump = (dumping.get(serial) ?? Promise.resolve()).then(() => dumpNow(serial))
  const done = dump.then(
    () => {},
    () => {}
  )
  dumping.set(serial, done)
  void done.then(() => {
    if (dumping.get(serial) === done) dumping.delete(serial)
  })
  return dump
}
const dumping = new Map<string, Promise<void>>()
const refused = (out: Buffer): boolean => /^\s*Killed\s*$/.test(out.toString('utf8'))

async function dumpNow(serial: string): Promise<{ nodes: UiNode[]; width: number; height: number }> {
  // Bounds must be normalized by the real (rotation-aware) display size: the largest node
  // is not the screen (e.g. the navigation bar is often missing from the hierarchy).
  const read = (): Promise<Buffer> => adbBinary(['-s', serial, 'exec-out', 'uiautomator', 'dump', '/dev/tty'], 20_000)
  const [first, disp] = await Promise.all([read(), shell(serial, 'dumpsys window displays')])
  let buf = first
  // Another program is reading this screen. It may only need a moment (a second ADB Kit) or never let go (Appium).
  for (let i = 0; i < 2 && refused(buf); i++) {
    await new Promise((r) => setTimeout(r, 1500))
    buf = await read()
  }
  if (refused(buf)) throw new Error('Một công cụ test khác (như Appium) đang giữ quyền đọc màn hình của điện thoại này. Tắt công cụ đó hoặc khởi động lại điện thoại, rồi thử lại.')
  return parseUiXml(buf.toString('utf8'), displaySize(disp.stdout))
}

/**
 * Rotation-aware size of the phone's own screen in `dumpsys window displays`. While the phone is
 * mirrored the list also has the mirror's virtual display, often first and much smaller.
 */
export function displaySize(out: string): [number, number] | null {
  const at = out.search(/mDisplayId=0\b/)
  const m = /cur=(\d+)x(\d+)/.exec(at < 0 ? out : out.slice(at)) ?? /cur=(\d+)x(\d+)/.exec(out)
  return m ? [+m[1], +m[2]] : null
}

const PASSWORD_LABEL = /mật khẩu|mã pin|^(enter |type )?(your |new )?(password|pin)$/iu
/**
 * Native apps report dots, web pages report the password itself. Nothing in the app needs it and
 * the tree ends up in reports and Jira tickets, so only a hint such as "Mật khẩu" stays readable.
 */
const maskPassword = (text: string, hint: string): string =>
  text === hint || PASSWORD_LABEL.test(text.trim()) ? text : '•'.repeat([...text].length)

/** Parse uiautomator XML; `screen` = real display size in px (else the largest node). */
export function parseUiXml(out: string, screen: [number, number] | null): { nodes: UiNode[]; width: number; height: number } {
  const xmlEnd = out.lastIndexOf('</hierarchy>')
  if (xmlEnd < 0) throw new Error(out.trim().split('\n').pop() || 'uiautomator dump failed')
  const raw: { a: Record<string, string>; b: number[]; parent: number }[] = []
  let width = 0
  let height = 0
  // Walk open / close tags to know each node's parent. `stack` holds, per open element, the
  // index of the nearest kept (visible) node at or above it.
  const stack: number[] = []
  for (const m of out.slice(0, xmlEnd).matchAll(TAG_RE)) {
    if (m[0].startsWith('</')) {
      stack.pop()
      continue
    }
    const selfClosing = m[2] === '/'
    const up = stack.length ? stack[stack.length - 1] : -1
    const a: Record<string, string> = {}
    for (const at of m[1].matchAll(ATTR_RE)) a[at[1]] = unescape(at[2])
    const bm = BOUNDS_RE.exec(a.bounds ?? '')
    const b = bm ? bm.slice(1).map(Number) : null
    // Off-screen nodes (e.g. WebView content not scrolled into view) report empty bounds;
    // they are not "visible", so leave them out entirely.
    let here = up
    if (b && b[2] > b[0] && b[3] > b[1]) {
      width = Math.max(width, b[2])
      height = Math.max(height, b[3])
      here = raw.length
      raw.push({ a, b, parent: up })
    }
    if (!selfClosing) stack.push(here)
  }
  if (!width || !height) throw new Error('empty UI hierarchy')
  if (screen) [width, height] = screen
  const nodes = raw.map(({ a, b, parent }) => ({
    id: a['resource-id'] ?? '',
    text: a.password === 'true' ? maskPassword(a.text ?? '', a.hint ?? '') : (a.text ?? ''),
    desc: a['content-desc'] ?? '',
    cls: (a.class ?? '').split('.').pop() ?? '',
    pkg: a.package ?? '',
    clickable: a.clickable === 'true',
    b: [b[0] / width, b[1] / height, b[2] / width, b[3] / height] as [number, number, number, number],
    parent,
    enabled: a.enabled !== 'false',
    ...(a.password === 'true' ? { password: true } : {}),
    ...(a.focused === 'true' ? { focused: true } : {})
  }))
  return { nodes, width, height }
}
