import type { UiNode } from './automation'
import type { UiIssue } from './devconf'
import { DEVICE_PRESETS, type DevicePreset } from './formfactors'

/** "Nhiều cỡ màn hình": one screen of the app, photographed at many screen sizes, side by side. */

/** Id of the phone's own size: always taken first, the others are compared with it. */
export const OWN = 'may'

export interface Size {
  width: number
  height: number
  density: number
}

export interface SizeShot {
  id: string
  dpWidth: number
  dpHeight: number
  /** JPEG data URL. */
  img: string
  /** Layout problems seen at this size; null = the screen could not be read. */
  issues: UiIssue[] | null
  /** The app seems to have gone to another screen when the size changed. */
  moved: boolean
}

export interface BoardRow {
  key: string
  serial: string
  title: string
  shots: SizeShot[]
}

export type BoardEvent = { kind: 'now'; id: string; step: number; total: number } | { kind: 'title'; title: string } | { kind: 'shot'; shot: SizeShot }

export interface SizeGroup {
  id: 'own' | DevicePreset['category']
  name: string
  sizes: { id: string; name: string }[]
}

const of = (c: DevicePreset['category']): SizeGroup['sizes'] => DEVICE_PRESETS.filter((p) => p.category === c && p.width).map(({ id, name }) => ({ id, name }))

export const SIZE_GROUPS: SizeGroup[] = [
  { id: 'own', name: 'Máy đang cắm', sizes: [{ id: OWN, name: 'Cỡ thật của máy' }] },
  { id: 'phone', name: 'Điện thoại', sizes: of('phone') },
  { id: 'foldable', name: 'Máy gập', sizes: of('foldable') },
  { id: 'tablet', name: 'Máy tính bảng', sizes: of('tablet') }
]
export const ALL_SIZES = SIZE_GROUPS.flatMap((g) => g.sizes.map((s) => s.id))

/** What `wm size` and `wm density` say: the panel itself, and the values set over it (null = none). */
export function parseDisplay(size: string, density: string): { panel: { width: number; height: number } | null; size: string | null; density: number | null; panelDensity: number | null } {
  const panel = /Physical size:\s*(\d+)x(\d+)/.exec(size)
  const dens = /Override density:\s*(\d+)/.exec(density)
  const own = /Physical density:\s*(\d+)/.exec(density)
  return {
    panel: panel ? { width: +panel[1], height: +panel[2] } : null,
    size: /Override size:\s*(\d+x\d+)/.exec(size)?.[1] ?? null,
    density: dens ? +dens[1] : null,
    panelDensity: own ? +own[1] : null
  }
}

/**
 * Android cuts a size down to twice the panel, each side on its own, which changes the shape.
 * Fewer pixels at a lower density give the same dp, so the app lays out exactly the same.
 */
export function fitPanel(s: Size, panel: { width: number; height: number } | null): Size {
  const f = panel ? Math.min(1, (panel.width * 2) / s.width, (panel.height * 2) / s.height) : 1
  return f === 1 ? s : { width: Math.floor(s.width * f), height: Math.floor(s.height * f), density: Math.round(s.density * f) }
}

export const toDp = (px: number, density: number): number => Math.round((px * 160) / density)

const SYSTEM = /^(com\.android\.systemui|android)$/
const words = (nodes: UiNode[]): Set<string> =>
  new Set(nodes.filter((n) => !SYSTEM.test(n.pkg)).map((n) => (n.text || n.desc).trim().replace(/\d+/g, '#').slice(0, 40)).filter((t) => t.length > 1))

/** Same screen of the app, only laid out differently? A bigger screen shows more, a smaller one less. */
export function sameScreen(a: UiNode[], b: UiNode[]): boolean {
  const [x, y] = [words(a), words(b)]
  const least = Math.min(x.size, y.size)
  if (least < 4) return true // too little text to tell
  return [...x].filter((t) => y.has(t)).length / least >= 0.25
}

export function screenTitle(nodes: UiNode[]): string {
  const top = nodes.filter((n) => !SYSTEM.test(n.pkg) && n.text.trim().length > 1).sort((a, b) => a.b[1] - b.b[1])[0]
  return top ? top.text.trim().replace(/\s+/g, ' ').slice(0, 60) : ''
}

/** Problems that come from the size of the screen; small buttons and missing labels are the same everywhere. */
export const layoutIssues = (all: UiIssue[]): UiIssue[] => all.filter((i) => i.kind === 'cut' || i.kind === 'overlap' || i.kind === 'edge')

const issueKey = (i: UiIssue): string => `${i.kind}|${[...i.detail.matchAll(/“([^”]*)”/g)].map((m) => m[1]).join('|')}`

/** Problems of this size that the phone's own size does not have. */
export function onlyHere(shot: SizeShot, row: Pick<BoardRow, 'shots'>): UiIssue[] {
  if (!shot.issues || shot.id === OWN) return shot.issues ?? []
  const own = new Set((row.shots.find((s) => s.id === OWN)?.issues ?? []).map(issueKey))
  return shot.issues.filter((i) => !own.has(issueKey(i)))
}
