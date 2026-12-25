import { app, nativeImage } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { adbBinary, shell } from './adb'
import { look } from './explore'
import { clearCutouts, recordOriginalIfNeeded } from './formfactors'
import { esc } from './report'
import { dumpUi } from './ui'
import { lintUi } from '../shared/uiLint'
import type { UiNode } from '../shared/automation'
import { DEVICE_PRESETS } from '../shared/formfactors'
import { ALL_SIZES, fitPanel, layoutIssues, onlyHere, OWN, parseDisplay, sameScreen, screenTitle, SIZE_GROUPS, toDp, type BoardEvent, type BoardRow, type Size } from '../shared/sizeBoard'

/** Size and density set over the panel's own before the first picture (null = none). */
interface Before {
  size: string | null
  density: number | null
}

// On disk, so that a phone whose cable came out half way can still be put back later.
const pendingFile = (): string => join(app.getPath('userData'), 'sizeboard-pending.json')
function pending(): Record<string, Before> {
  try {
    return existsSync(pendingFile()) ? (JSON.parse(readFileSync(pendingFile(), 'utf8')) as Record<string, Before>) : {}
  } catch {
    return {}
  }
}
function setPending(serial: string, b: Before | null): void {
  const all = pending()
  if (b) all[serial] = b
  else delete all[serial]
  writeFileSync(pendingFile(), JSON.stringify(all))
}

const readDisplay = async (serial: string): Promise<ReturnType<typeof parseDisplay>> =>
  parseDisplay((await shell(serial, 'wm size')).stdout, (await shell(serial, 'wm density')).stdout)

/** Put the size back exactly as it was, and check that it worked. */
async function putBack(serial: string, b: Before): Promise<boolean> {
  await shell(serial, `wm size ${b.size ?? 'reset'}; wm density ${b.density ?? 'reset'}`)
  const now = await readDisplay(serial)
  // Setting the panel's own value leaves no override behind: that is the same thing.
  const same = !!now.panel && (now.size ?? `${now.panel.width}x${now.panel.height}`) === (b.size ?? `${now.panel.width}x${now.panel.height}`)
  const ok = same && (now.density ?? now.panelDensity) === (b.density ?? now.panelDensity)
  if (ok) setPending(serial, null)
  return ok
}

const active = new Set<string>()

/** Pictures were cut off on this phone earlier: give it its own size back. True when something was undone. */
export async function restoreSize(serial: string): Promise<boolean> {
  const b = pending()[serial]
  return b && !active.has(serial) ? putBack(serial, b) : false
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const screencap = (serial: string): Promise<Buffer> => adbBinary(['-s', serial, 'exec-out', 'screencap', '-p'], 20_000)

/** Is this PNG a picture of a screen of this size, upright or turned? */
export function pictureIs(png: Buffer, s: Size): boolean {
  if (png.length < 24) return false
  const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)]
  return (w === s.width && h === s.height) || (w === s.height && h === s.width)
}

/**
 * The screen once the app has stopped rearranging itself (or after a few tries: something may always
 * move). Android can take seconds to change over, and until then hands out the size before.
 */
async function settled(serial: string, size: Size, pause: number): Promise<Buffer> {
  await wait(pause)
  let last = await screencap(serial)
  for (let i = 0; i < 20 && !pictureIs(last, size); i++) {
    await wait(pause / 3)
    last = await screencap(serial)
    if (pictureIs(last, size)) await wait(pause)
  }
  for (let i = 0; i < 4; i++) {
    await wait(pause / 3)
    const next = await screencap(serial)
    const same = next.equals(last)
    last = next
    if (same && pictureIs(last, size)) break
  }
  if (!pictureIs(last, size)) throw new Error('Điện thoại không đổi kịp sang cỡ màn hình mới. Thử chụp lại.')
  return last
}

export class SizeRun {
  private stopped = false

  constructor(
    private readonly serial: string,
    private readonly ids: string[],
    private readonly emit: (e: BoardEvent) => void,
    /** Time an app gets to rearrange itself, ms. */
    private readonly pause = 900
  ) {}

  stop(): void {
    this.stopped = true
  }

  private going: Promise<void> | null = null

  run(): Promise<void> {
    return (this.going = this.shoot())
  }

  /** Stop, and wait until the phone has its own size again. */
  async end(): Promise<void> {
    this.stop()
    await this.going?.catch(() => {})
  }

  private async shoot(): Promise<void> {
    const { serial } = this
    const { locked } = await look(serial)
    if (locked) throw new Error('Điện thoại đang khóa màn hình. Mở khóa, mở app tới màn cần xem rồi chụp lại.')
    await restoreSize(serial)
    const now = await readDisplay(serial)
    if (!now.panel) throw new Error('Không đọc được cỡ màn hình của điện thoại này.')
    const before: Before = { size: now.size, density: now.density }
    const own = await this.ownSize(now)
    const ids = ALL_SIZES.filter((id) => id === OWN || this.ids.includes(id))

    active.add(serial)
    setPending(serial, before)
    let failed: unknown
    try {
      await clearCutouts(serial)
      let first: UiNode[] = []
      for (const [i, id] of ids.entries()) {
        if (this.stopped) break
        this.emit({ kind: 'now', id, step: i + 1, total: ids.length })
        const size = id === OWN ? own : this.presetSize(id, now.panel)
        await this.set(size)
        const png = await settled(serial, size, this.pause)
        const img = nativeImage.createFromBuffer(png)
        if (img.isEmpty()) throw new Error('Không chụp được màn hình điện thoại.')
        const ui = await dumpUi(serial).catch(() => null)
        if (id === OWN && ui) {
          first = ui.nodes
          this.emit({ kind: 'title', title: screenTitle(first) })
        }
        const { width, height } = img.getSize()
        this.emit({
          kind: 'shot',
          shot: {
            id,
            dpWidth: toDp(width, size.density),
            dpHeight: toDp(height, size.density),
            img: `data:image/jpeg;base64,${img.toJPEG(82).toString('base64')}`,
            issues: ui && layoutIssues(lintUi({ ...ui, density: size.density })),
            moved: !!ui && id !== OWN && !sameScreen(first, ui.nodes)
          }
        })
      }
    } catch (e) {
      failed = e
    }
    const back = await putBack(serial, before).catch(() => false)
    active.delete(serial)
    // A phone left at a strange size matters more than why the pictures stopped.
    if (!back) throw new Error('Chưa trả được màn hình điện thoại về cỡ cũ. Cắm lại cáp rồi chọn lại máy này, ADB Kit sẽ tự trả lại.')
    if (failed) throw failed
  }

  /** The phone may be trying out one of the sizes right now: then its own is the one noted before that. */
  private async ownSize(now: ReturnType<typeof parseDisplay>): Promise<Size> {
    const panel = now.panel!
    const trying = DEVICE_PRESETS.some((p) => {
      if (!p.width || !p.height) return false
      const f = this.presetSize(p.id, panel)
      return `${f.width}x${f.height}` === now.size
    })
    const [width, height] = (trying || !now.size ? `${panel.width}x${panel.height}` : now.size).split('x').map(Number)
    const density = trying ? (await recordOriginalIfNeeded(this.serial)).density : (now.density ?? now.panelDensity ?? 420)
    return { width, height, density }
  }

  private presetSize(id: string, panel: { width: number; height: number }): Size {
    const p = DEVICE_PRESETS.find((x) => x.id === id)!
    return fitPanel({ width: p.width!, height: p.height!, density: p.density! }, panel)
  }

  private async set(s: Size): Promise<void> {
    const r = await shell(this.serial, `wm size ${s.width}x${s.height}; wm density ${s.density}`)
    const now = await readDisplay(this.serial)
    const size = now.size ?? `${now.panel?.width}x${now.panel?.height}`
    if (size !== `${s.width}x${s.height}` || (now.density ?? now.panelDensity) !== s.density) {
      const why = /SecurityException|not allowed|permission/i.test(r.stdout + r.stderr) ? ' Máy Xiaomi: bật "Gỡ lỗi USB (Cài đặt bảo mật)" trong Tùy chọn nhà phát triển.' : ''
      throw new Error(`Điện thoại không cho đổi cỡ màn hình.${why}`)
    }
  }
}

const CSS = `body{margin:0;padding:24px;background:#eef0f4;color:#1c2330;font:14px/1.45 system-ui,'Segoe UI',sans-serif}h1{font-size:20px;margin:0}p{margin:4px 0 20px;color:#6b7280}
section{background:#fff;border:1px solid #dfe3e9;border-radius:12px;padding:16px;margin-bottom:18px;overflow-x:auto}h2{font-size:16px;margin:0 0 12px;position:sticky;left:0}
.tree{display:flex;width:max-content}.g{position:relative;padding-right:32px}.g:not(:last-child)::before{content:'';position:absolute;left:0;right:0;top:14px;height:2px;background:#b4bcc8}
.g>b{position:relative;display:inline-block;background:#1d8a4e;color:#fff;border-radius:99px;padding:4px 14px;margin-bottom:14px;font-size:13px}.c{display:flex;gap:16px;align-items:flex-start}
figure{margin:0}figure img{display:block;width:100%;border:1px solid #d5dae2;border-radius:8px;cursor:zoom-in}figcaption{padding-top:6px;font-size:12.5px;overflow-wrap:anywhere}figcaption span{display:block;color:#6b7280}figcaption .w{color:#a15c00}
#big{position:fixed;inset:0;background:rgba(15,18,24,.9);display:none;align-items:center;justify-content:center;cursor:zoom-out}#big.on{display:flex}#big img{max-width:94vw;max-height:94vh}`

/** The board as one file that opens in any browser. */
export function boardHtml(rows: BoardRow[], about: string): string {
  const row = (r: BoardRow): string => {
    const groups = SIZE_GROUPS.map((g) => ({ g, items: g.sizes.flatMap((s) => r.shots.filter((x) => x.id === s.id).map((x) => ({ s, x }))) })).filter((x) => x.items.length)
    return `<section><h2>${esc(r.title)}</h2><div class="tree">${groups
      .map(({ g, items }) => `<div class="g"><b>${esc(g.name)}</b><div class="c">${items
        .map(({ s, x }) => {
          const issues = onlyHere(x, r)
          return `<figure style="width:${Math.max(130, Math.round(x.dpWidth * 0.4))}px"><img src="${esc(x.img)}" alt="${esc(s.name)}"><figcaption><strong>${esc(s.name)}</strong><span>${x.dpWidth}×${x.dpHeight} dp</span>${x.moved ? '<span class="w">App có thể đã sang màn khác</span>' : ''}${issues.map((i) => `<span class="w">${esc(i.title)}: ${esc(i.detail)}</span>`).join('')}</figcaption></figure>`
        })
        .join('')}</div></div>`)
      .join('')}</div></section>`
  }
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Nhiều cỡ màn hình</title><style>${CSS}</style></head><body>
<h1>Nhiều cỡ màn hình</h1><p>${esc(about)}. Các cỡ được vẽ cùng tỷ lệ. Bấm vào ảnh để phóng to.</p>${rows.map(row).join('')}<div id="big"><img alt=""></div>
<script>var b=document.getElementById('big');document.addEventListener('click',function(e){if(b.classList.contains('on'))b.classList.remove('on');else if(e.target.matches('figure img')){b.firstChild.src=e.target.src;b.classList.add('on')}});addEventListener('keydown',function(e){if(e.key==='Escape')b.classList.remove('on')})</script></body></html>`
}

export function saveBoard(reportsRoot: string, rows: BoardRow[], about: string): string {
  const now = new Date()
  const stamp = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const dir = join(reportsRoot, `${stamp}_NHIEU-CO-MAN-HINH`)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'nhieu-co-man-hinh.html')
  writeFileSync(file, boardHtml(rows, `${about} · ${now.toLocaleString('vi-VN')}`))
  return file
}
