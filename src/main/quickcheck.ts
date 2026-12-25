import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deviceDetails, q, shell } from './adb'
import { recentCalls, recentErrors } from './bugquick'
import { getConfig, setConfig } from './devconf'
import { Explorer, type Screen } from './explore'
import { mapPreview } from './screenMapPage'
import { launchTimed } from './perf'
import { liveReader } from './perflive'
import { esc } from './report'
import { callFailed, type NetCall } from '../shared/automation'
import type { LiveSample } from '../shared/perflive'
import {
  distinctCrashes,
  distinctIssues,
  groupFails,
  newIssues,
  perfRemarks,
  verdictOf,
  type QuickIssue,
  type QuickOptions,
  type QuickPerf,
  type QuickPhase,
  type QuickPhaseId,
  type QuickProgress,
  type QuickResult
} from '../shared/quick'

const BIG_TEXT = 1.3
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/* What a check changed on a phone, on disk while it runs: when ADB Kit or the cable goes away
 * half-way, the phone is put back the next time it is seen. */
interface Before {
  fontScale: string
  dark: string
  /** Android's own night mode setting; "auto" cannot be told from the current look. */
  night: string
}
const pendingFile = (): string => join(app.getPath('userData'), 'quickcheck-pending.json')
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

async function readBefore(serial: string): Promise<Before> {
  const c = await getConfig(serial)
  const night = /Night mode:\s*(\w+)/.exec((await shell(serial, 'cmd uimode night')).stdout)?.[1] ?? ''
  return { fontScale: String(c.fontScale), dark: c.dark ? 'yes' : 'no', night }
}

/** Put text size and light / dark back, and check that it worked. */
async function putBack(serial: string, b: Before): Promise<boolean> {
  const now = await getConfig(serial)
  if (now.fontScale !== Number(b.fontScale)) await setConfig(serial, 'fontScale', b.fontScale)
  if (now.dark !== (b.dark === 'yes')) await setConfig(serial, 'dark', b.dark)
  if (/^(auto|custom_schedule)$/.test(b.night)) await shell(serial, `cmd uimode night ${b.night}`)
  const after = await getConfig(serial)
  const ok = after.fontScale === Number(b.fontScale) && (after.dark === (b.dark === 'yes') || /^(auto|custom_schedule)$/.test(b.night))
  if (ok) setPending(serial, null)
  return ok
}

/** A check was cut off on this phone earlier: undo its changes now. True when something was undone. */
export async function restoreInterrupted(serial: string): Promise<boolean> {
  const b = pending()[serial]
  return b ? putBack(serial, b) : false
}

export class QuickCheck {
  private stopped = false
  private explorer: Explorer | null = null
  private readonly started = Date.now()
  private readonly dir: string
  private readonly phases: QuickPhase[] = [
    { id: 'launch', label: 'Đo thời gian mở app', state: 'wait' },
    { id: 'walk', label: 'Đi khắp app, tìm crash và lỗi giao diện', state: 'wait' },
    { id: 'font', label: 'Đi lại với cỡ chữ to', state: 'wait' },
    { id: 'dark', label: 'Đi lại với chế độ tối', state: 'wait' },
    { id: 'finish', label: 'Trả điện thoại về như cũ, viết báo cáo', state: 'wait' }
  ]
  private readonly walks = new Map<QuickPhaseId, Explorer>()
  private readonly notes: string[] = []
  private readonly calls = new Map<string, NetCall>()
  private readonly jsErrors = new Set<string>()

  constructor(
    private readonly serial: string,
    private readonly pkg: string,
    private readonly opts: QuickOptions,
    private readonly emit: (p: QuickProgress) => void,
    reportsRoot: string,
    /** Tells the folders of several phones apart. */
    tag = ''
  ) {
    const stamp = new Date(this.started - new Date().getTimezoneOffset() * 60_000).toISOString().replace(/[:.]/g, '-').slice(0, 19)
    this.dir = join(reportsRoot, `${stamp}_KIEM-TRA-NHANH_${pkg.split('.').pop()}${tag && `_${tag}`}`)
  }

  stop(): void {
    this.stopped = true
    this.explorer?.stop()
  }

  private tell(current: string): void {
    const all = [...this.walks.values()]
    this.emit({
      phases: this.phases.map((p) => ({ ...p })),
      screens: new Set(all.flatMap((x) => [...x.screens.keys()])).size,
      actions: all.reduce((n, x) => n + x.actions, 0),
      crashes: all.reduce((n, x) => n + x.found.length, 0),
      issues: this.issues().length,
      elapsed: Date.now() - this.started,
      current
    })
  }

  private phase(id: QuickPhaseId, state: QuickPhase['state'], note?: string): void {
    const p = this.phases.find((x) => x.id === id)!
    p.state = state
    p.note = note
    this.tell(state === 'run' ? `${p.label}…` : p.label)
  }

  /** API errors and JavaScript errors the background watcher saw since the check started. */
  private collect(): void {
    for (const c of recentCalls(this.serial, this.pkg)) if (c.startedAt >= this.started && callFailed(c)) this.calls.set(c.id, c)
    for (const e of recentErrors(this.serial, this.pkg)) if (e.at >= this.started && e.kind !== 'network') this.jsErrors.add(e.message.split('\n')[0].slice(0, 200))
  }

  private async walk(id: QuickPhaseId, minutes: number): Promise<void> {
    const x = new Explorer(
      this.serial,
      this.pkg,
      { minutes, maxActions: Math.max(8, Math.round(minutes * 60)), avoid: this.opts.avoid, contrast: true, into: { dir: this.dir, prefix: `${id}-` } },
      (p) => this.tell(p.current),
      this.dir
    )
    this.explorer = x
    this.walks.set(id, x)
    // From the first screen, so that the steps leading to a crash are complete.
    await shell(this.serial, `am force-stop ${q(this.pkg)}`)
    const why = this.stopped ? undefined : await x.walk()
    this.explorer = null
    if (why) throw new Error(why)
  }

  private issuesOf(id: QuickPhaseId): QuickIssue[] {
    return [...(this.walks.get(id)?.screens.values() ?? [])].flatMap((s: Screen) => s.issues.map((i) => ({ ...i, where: id, screen: s.title, shot: s.shot })))
  }

  private issues(): QuickIssue[] {
    const normal = this.issuesOf('walk')
    return [...distinctIssues(normal), ...newIssues(normal, this.issuesOf('font')), ...newIssues(normal, this.issuesOf('dark'))].sort(
      (a, b) => Number(a.level !== 'bad') - Number(b.level !== 'bad')
    )
  }

  async run(): Promise<QuickResult> {
    mkdirSync(this.dir, { recursive: true })
    const before = await readBefore(this.serial)
    setPending(this.serial, before)
    const perf: QuickPerf = {}
    const samples: LiveSample[] = []
    let failed = ''
    const watch = setInterval(() => this.collect(), 20_000)
    try {
      this.phase('launch', 'run')
      const times: number[] = []
      for (let i = 0; i < 3 && !this.stopped; i++) {
        await shell(this.serial, `am force-stop ${q(this.pkg)}`)
        await wait(700)
        const t = await launchTimed(this.serial, this.pkg)
        if (!t) break
        times.push(t.ms)
        await wait(800)
      }
      perf.startMs = times.sort((a, b) => a - b)[Math.floor(times.length / 2)]
      if (!times.length) this.notes.push('Không đo được thời gian mở app (app không có màn hình mở đầu).')
      this.phase('launch', times.length ? 'done' : 'skip', times.length ? `${(perf.startMs! / 1000).toFixed(1)} giây` : undefined)

      this.phase('walk', 'run')
      const read = liveReader(this.serial, this.pkg)
      let reading = false
      const sampler = setInterval(() => {
        if (reading) return
        reading = true
        void read()
          .then((s) => samples.push(s), () => {})
          .finally(() => (reading = false))
      }, 2500)
      try {
        await this.walk('walk', this.opts.minutes * 0.6)
      } finally {
        clearInterval(sampler)
      }
      perf.jankPct = await jank(this.serial, this.pkg).catch(() => undefined)
      this.phase('walk', 'done', `${this.walks.get('walk')!.screens.size} màn hình`)

      if (!this.stopped) {
        if (Number(before.fontScale) >= BIG_TEXT) this.phase('font', 'skip', 'máy đang để sẵn chữ to')
        else {
          this.phase('font', 'run')
          await setConfig(this.serial, 'fontScale', String(BIG_TEXT))
          await this.walk('font', this.opts.minutes * 0.2)
          this.phase('font', 'done', `${newIssues(this.issuesOf('walk'), this.issuesOf('font')).length} vấn đề mới`)
          await setConfig(this.serial, 'fontScale', before.fontScale)
        }
      }
      if (!this.stopped) {
        const other = before.dark === 'yes' ? 'no' : 'yes'
        const label = this.phases.find((p) => p.id === 'dark')!
        if (other === 'no') label.label = 'Đi lại với chế độ sáng'
        this.phase('dark', 'run')
        const r = await setConfig(this.serial, 'dark', other)
        if (r.note) {
          // The phone only allows it in its own settings, which were just opened: leave them.
          await shell(this.serial, 'input keyevent 4')
          this.phase('dark', 'skip', 'máy này không cho đổi từ máy tính')
          this.notes.push('Chưa kiểm tra được chế độ sáng / tối: máy này chỉ cho đổi trong Cài đặt.')
        } else {
          await this.walk('dark', this.opts.minutes * 0.2)
          this.phase('dark', 'done', `${newIssues(this.issuesOf('walk'), this.issuesOf('dark')).length} vấn đề mới`)
        }
      }
    } catch (e) {
      failed = (e as Error).message
      this.notes.push(failed)
    } finally {
      clearInterval(watch)
    }

    for (const p of this.phases) if (p.state === 'wait' || p.state === 'run') if (p.id !== 'finish') Object.assign(p, { state: 'skip', note: this.stopped ? 'đã dừng' : 'chưa làm được' })
    this.phase('finish', 'run')
    this.collect()
    const back = await putBack(this.serial, before).catch(() => false)
    if (!back) this.notes.push('Chưa trả lại được cỡ chữ / chế độ sáng tối (máy mất kết nối?). ADB Kit sẽ tự trả khi thấy lại máy này.')

    const run = samples.filter((s) => s.running)
    const mem = run.map((s) => s.memMb).filter((v): v is number => v !== undefined)
    const cpu = run.map((s) => s.cpu).filter((v): v is number => v !== undefined)
    if (mem.length) Object.assign(perf, { memStart: mem[0], memMax: Math.max(...mem) })
    if (cpu.length) perf.cpuAvg = Math.round(cpu.reduce((a, b) => a + b, 0) / cpu.length)

    const all = [...this.walks.entries()]
    const base = {
      crashes: distinctCrashes(all.flatMap(([where, x]) => x.found.map((f) => ({ type: f.type, summary: f.summary, steps: f.steps, lines: f.lines, shot: f.shot, where, count: 1 })))),
      issues: this.issues(),
      fails: groupFails([...this.calls.values()]),
      jsErrors: [...this.jsErrors],
      perf
    }
    const result: QuickResult = {
      ...base,
      pkg: this.pkg,
      at: this.started,
      seconds: Math.round((Date.now() - this.started) / 1000),
      verdict: verdictOf(base),
      html: join(this.dir, 'kiem-tra-nhanh.html'),
      screens: new Set(all.flatMap(([, x]) => [...x.screens.keys()])).size,
      seen: [...new Set(all.flatMap(([, x]) => [...x.screens.values()].map((s) => s.title)))],
      actions: all.reduce((n, [, x]) => n + x.actions, 0),
      notes: this.notes,
      stopped: this.stopped
    }
    // Nothing was looked at: an empty "all good" would be a lie.
    if (!result.screens && failed) throw new Error(failed)
    writeFileSync(result.html, await this.report(result))
    this.phase('finish', 'done')
    return result
  }

  private async report(r: QuickResult): Promise<string> {
    const d = await deviceDetails(this.serial).catch(() => null)
    const phone = `${d ? `${d.manufacturer} ${d.model}, Android ${d.android}` : this.serial} · ${new Date(r.at).toLocaleString('vi-VN')}`
    const map = this.walks.get('walk')?.writeMap(phone)
    r.map = map?.file
    const dark = this.phases.find((p) => p.id === 'dark')!.label.includes('sáng') ? 'Chế độ sáng' : 'Chế độ tối'
    const where: Partial<Record<QuickPhaseId, string>> = { font: 'Cỡ chữ to', dark }
    const head = { ok: ['Không thấy lỗi rõ ràng', 'ok'], warn: ['Có vài điểm cần xem lại', 'warn'], bad: ['App bị crash', 'bad'] }[r.verdict]
    const img = (f?: string): string => (f ? `<a href="${f}"><img src="${f}" loading="lazy" alt=""></a>` : '')
    const issue = (i: QuickIssue): string =>
      `<tr><td class="${i.level === 'bad' ? 'bad' : 'warn'}">${i.level === 'bad' ? 'Nặng' : 'Nên xem'}</td><td><b>${esc(i.title)}</b>${where[i.where] ? ` <span class="tag">chỉ khi: ${where[i.where]}</span>` : ''}<div class="muted">${esc(i.detail)}</div></td><td>${i.shot ? `<a href="${i.shot}">${esc(i.screen)}</a>` : esc(i.screen)}</td></tr>`
    const perf = [
      r.perf.startMs !== undefined ? ['Mở app', `${(r.perf.startMs / 1000).toFixed(1)} giây`] : null,
      r.perf.memMax !== undefined ? ['RAM cao nhất', `${Math.round(r.perf.memMax)} MB`] : null,
      r.perf.cpuAvg !== undefined ? ['CPU trung bình', `${r.perf.cpuAvg}% một lõi`] : null,
      r.perf.jankPct !== undefined ? ['Khung hình giật', `${Math.round(r.perf.jankPct)}%`] : null
    ].filter((x): x is string[] => !!x)
    return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Kiểm tra nhanh ${esc(r.pkg)}</title>
<style>body{font:14px/1.55 'Segoe UI',system-ui,sans-serif;margin:0;background:#f5f6f8;color:#1c2330}main{max-width:1180px;margin:0 auto;padding:24px}h1{margin:0;font-size:22px}h2{font-size:16px;margin:28px 0 10px}
.muted{color:#6b7280}.ok{color:#1d8a4e}.warn{color:#b7791f}.bad{color:#d64545}.box{background:#fff;border:1px solid #e3e6eb;border-radius:10px;padding:14px 18px;margin-top:12px}.verdict{font-size:18px;font-weight:600}
.cards{display:flex;gap:12px;flex-wrap:wrap;margin:14px 0}.card{background:#fff;border:1px solid #e3e6eb;border-radius:10px;padding:10px 16px}.card b{font-size:20px;display:block}
table{border-collapse:collapse;width:100%;background:#fff;border:1px solid #e3e6eb;border-radius:10px}td{padding:8px 12px;border-top:1px solid #eef0f3;vertical-align:top}tr:first-child td{border-top:0}.tag{background:#eef2ff;color:#3b4fb8;border-radius:6px;padding:1px 7px;font-size:12px}
.crash{display:flex;gap:16px;border-color:#f5c2c2}.crash img{width:150px;border-radius:8px}.crash a{flex:none}pre{background:#0f1216;color:#ffb4b4;padding:10px;border-radius:8px;font-size:11.5px;overflow:auto;max-height:220px;white-space:pre-wrap}ol{margin:4px 0;padding-left:20px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}.grid figure{margin:0;background:#fff;border:1px solid #e3e6eb;border-radius:10px;overflow:hidden}.grid img{width:100%;aspect-ratio:9/18;object-fit:cover;object-position:top;display:block;background:#000}.grid .wide img{aspect-ratio:auto}.grid figcaption{padding:6px 8px;font-size:12px}</style></head>
<body><main><h1>Kiểm tra nhanh: ${esc(r.pkg)}</h1>
<div class="muted">${esc(phone)} · ${Math.floor(r.seconds / 60)} phút ${r.seconds % 60} giây${r.stopped ? ' · đã dừng giữa chừng' : ''}</div>
<div class="box verdict ${head[1]}">${head[0]}</div>
<div class="cards"><div class="card"><span class="muted">Màn hình đã xem</span><b>${r.screens}</b></div><div class="card"><span class="muted">Crash</span><b class="${r.crashes.length ? 'bad' : 'ok'}">${r.crashes.length}</b></div><div class="card"><span class="muted">Vấn đề giao diện</span><b class="${r.issues.length ? 'warn' : 'ok'}">${r.issues.length}</b></div><div class="card"><span class="muted">API lỗi</span><b class="${r.fails.length ? 'warn' : 'ok'}">${r.fails.length}</b></div>
${perf.map(([k, v]) => `<div class="card"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}</div>
${r.notes.length ? `<div class="box">${r.notes.map((n) => `<div class="warn">${esc(n)}</div>`).join('')}</div>` : ''}
${perfRemarks(r.perf).length ? `<h2>Hiệu năng</h2><div class="box">${perfRemarks(r.perf).map((x) => `<div class="warn">${esc(x)}</div>`).join('')}</div>` : ''}
${
  r.crashes.length
    ? `<h2 class="bad">Crash (${r.crashes.length})</h2>${r.crashes
        .map(
          (f) => `<div class="box crash">${img(f.shot)}<div style="flex:1;min-width:0"><b class="bad">${esc(f.summary)}</b>${f.count > 1 ? ` <span class="tag">${f.count} lần</span>` : ''}${where[f.where] ? ` <span class="tag">khi: ${where[f.where]}</span>` : ''}
<div class="muted">Các bước gặp lỗi, tính từ lúc mở app:</div><ol>${f.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><pre>${esc(f.lines.slice(0, 40).join('\n'))}</pre></div></div>`
        )
        .join('')}`
    : ''
}
${r.fails.length ? `<h2>API lỗi (${r.fails.length})</h2><table>${r.fails.map((f) => `<tr><td class="bad">${esc(f.status)}</td><td>${esc(f.method)} ${esc(f.url)}</td><td>${f.count} lần</td></tr>`).join('')}</table>` : ''}
${r.jsErrors.length ? `<h2>Lỗi trong trang web của app (${r.jsErrors.length})</h2><div class="box">${r.jsErrors.slice(0, 20).map((e) => `<div>${esc(e)}</div>`).join('')}</div>` : ''}
${r.issues.length ? `<h2>Vấn đề giao diện (${r.issues.length})</h2><table>${r.issues.map(issue).join('')}</table>` : ''}
${map ? mapPreview(map.cards) : ''}
${[...this.walks.entries()]
  .filter(([, x]) => x.screens.size)
  .map(([id, x]) => `<h2>${id === 'walk' ? 'Các màn hình' : where[id]} (${x.screens.size})</h2><div class="grid">${[...x.screens.values()].map((s) => `<figure${s.ratio > 1 ? ' class="wide"' : ''}>${img(s.shot)}<figcaption>${esc(s.title)}</figcaption></figure>`).join('')}</div>`)
  .join('')}
<p class="muted">Kiểm tra tự động, để biết chỗ nào cần xem kỹ: không thay cho test theo nghiệp vụ. Không bấm các nút như đăng xuất, xóa, thanh toán, mua, chuyển tiền, gọi; không điền ô nhập chữ, nên các màn hình sau đăng nhập chỉ được xem nếu app đã đăng nhập sẵn.</p>
</main></body></html>`
  }
}

/** Share of janky frames since the app's process started. */
async function jank(serial: string, pkg: string): Promise<number | undefined> {
  const out = (await shell(serial, `dumpsys gfxinfo ${q(pkg)} | grep -E 'Total frames rendered|Janky frames:'`)).stdout
  const total = Number(/Total frames rendered:\s*(\d+)/.exec(out)?.[1] ?? 0)
  const janky = Number(/Janky frames:\s*(\d+)/.exec(out)?.[1] ?? 0)
  return total >= 60 ? (janky / total) * 100 : undefined
}
