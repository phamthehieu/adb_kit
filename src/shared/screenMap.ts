/** The map of an app's screens: which card goes where. Drawn by main/screenMapPage.ts. */

export interface MapTap {
  /** Where the finger landed, 0..1 of the screen. */
  x: number
  y: number
  label: string
  /** Screen that followed; the same screen = nothing changed. */
  to?: number
  end?: 'crash' | 'left'
}

export interface MapScreen {
  id: number
  title: string
  activity: string
  /** Picture file next to the page. */
  shot: string
  /** Small picture as a data: address, so the page also works on its own. */
  thumb: string
  /** Width / height. */
  ratio: number
  issues: { level: 'bad' | 'warn'; title: string; detail: string; b: [number, number, number, number] }[]
  taps: MapTap[]
  /** How it was first reached; missing = right after the app was opened. */
  via?: { from: number; label: string; kind: 'tap' | 'scroll' | 'back' }
}

export interface MapCard {
  /** Id of its first screen. */
  id: number
  title: string
  /** Screens on this card: the first one, then what scrolling it showed. */
  parts: number[]
  parent?: number
  /** What was done to get here. */
  how: string
  col: number
  row: number
}

/** Columns per row of a map that fills a wide window: cards are much taller than wide. */
const WIDE = 4
/** Up to this many rows are simply put under each other. */
const ROWS = 3

interface Block {
  w: number
  h: number
  put: (col: number, row: number) => void
}

/** Blocks next to and under each other, all of one line starting on the same row so that lines can run above them. */
function pack(blocks: Block[]): Block {
  const sorted = [...blocks].sort((a, b) => b.h - a.h)
  const lay = (max: number): { w: number; h: number; at: [number, number][] } => {
    let [col, row, tall, w] = [0, 0, 0, 0]
    const at = sorted.map((b): [number, number] => {
      if (col && col + b.w > max) [col, row, tall] = [0, row + tall, 0]
      const spot: [number, number] = [col, row]
      col += b.w
      tall = Math.max(tall, b.h)
      w = Math.max(w, col)
      return spot
    })
    return { w, h: row + tall, at }
  }
  const cost = (l: { w: number; h: number }): number => Math.max((l.w + 1) / WIDE, l.h, ROWS)
  let best = lay(1)
  const all = blocks.reduce((n, b) => n + b.w, 0)
  for (let max = best.w + 1; max <= all && max / WIDE < cost(best); max++) {
    const l = lay(max)
    if (cost(l) < cost(best)) best = l
  }
  return { w: best.w, h: best.h, put: (col, row) => sorted.forEach((b, i) => b.put(col + best.at[i][0], row + best.at[i][1])) }
}

export function buildMap(screens: MapScreen[]): MapCard[] {
  const byId = new Map(screens.map((s) => [s.id, s]))
  const cards = new Map<number, MapCard>()
  const cardOf = new Map<number, MapCard>()
  // A screen is only ever reached from an earlier one, so parents exist before their children.
  for (const s of [...screens].sort((a, b) => a.id - b.id)) {
    const via = s.via && byId.has(s.via.from) && s.via.from < s.id ? s.via : undefined
    const from = via && cardOf.get(via.from)
    if (from && via.kind === 'scroll') {
      from.parts.push(s.id)
      cardOf.set(s.id, from)
      continue
    }
    // Going back shows the level above, just with other content than before.
    const parent = via?.kind === 'back' ? from?.parent : from?.id
    const card: MapCard = { id: s.id, title: s.title, parts: [s.id], parent, how: !via ? 'Mở app' : via.kind === 'back' ? 'Quay lại' : `Bấm “${via.label}”`, col: 0, row: 0 }
    cards.set(s.id, card)
    cardOf.set(s.id, card)
  }

  const kids = new Map<number | undefined, MapCard[]>()
  for (const c of cards.values()) kids.set(c.parent, [...(kids.get(c.parent) ?? []), c])
  /** A card with everything behind it to its right. */
  const block = (c: MapCard): Block => {
    const behind = pack((kids.get(c.id) ?? []).map(block))
    return {
      w: 1 + behind.w,
      h: Math.max(1, behind.h),
      put: (col, row) => {
        c.col = col
        c.row = row
        behind.put(col + 1, row)
      }
    }
  }
  pack((kids.get(undefined) ?? []).map(block)).put(0, 0)
  return [...cards.values()]
}
