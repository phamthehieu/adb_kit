import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { q, shell } from './adb'
import { QuickCheck } from './quickcheck'
import { esc } from './report'
import { compareQuick, differs, type QuickDiff, type QuickMultiResult, type QuickOptions, type QuickPhone, type QuickResult } from '../shared/quick'

/** "Kiểm tra nhanh" of one app on several phones at the same time, then one page that compares them. */
export class QuickMulti {
  private readonly phones: QuickPhone[]
  private readonly checks = new Map<string, QuickCheck>()
  private stopped = false

  constructor(
    phones: { serial: string; name: string }[],
    private readonly pkg: string,
    private readonly opts: QuickOptions,
    private readonly emit: (p: QuickPhone[]) => void,
    private readonly reportsRoot: string,
    /** Listen to the app's API calls on this phone; returns how to stop. */
    private readonly listen: (serial: string, pkg: string) => Promise<() => Promise<void>>
  ) {
    this.phones = phones.map((p) => ({ ...p, progress: null, result: null, error: '', done: false }))
  }

  stop(): void {
    this.stopped = true
    this.checks.forEach((c) => c.stop())
  }

  private tell(): void {
    this.emit(this.phones.map((p) => ({ ...p })))
  }

  private async one(p: QuickPhone): Promise<void> {
    let quiet: (() => Promise<void>) | null = null
    try {
      const has = (await shell(p.serial, `pm path ${q(this.pkg)}`)).stdout.includes('package:')
      if (!has) throw new Error('Máy này chưa cài app cần kiểm tra')
      if (this.stopped) throw new Error('Đã dừng trước khi bắt đầu')
      quiet = await this.listen(p.serial, this.pkg).catch(() => null)
      const tag = `${p.name.replace(/[^\w-]+/g, '-').slice(0, 24)}-${p.serial.replace(/\W/g, '').slice(-4)}`
      const c = new QuickCheck(p.serial, this.pkg, this.opts, (progress) => {
        p.progress = progress
        this.tell()
      }, this.reportsRoot, tag)
      this.checks.set(p.serial, c)
      if (this.stopped) c.stop()
      p.result = await c.run()
    } catch (e) {
      p.error = (e as Error).message
    } finally {
      this.checks.delete(p.serial)
      p.done = true
      this.tell()
      await quiet?.().catch(() => {})
    }
  }

  async run(): Promise<QuickMultiResult> {
    this.tell()
    const at = Date.now()
    await Promise.all(this.phones.map((p) => this.one(p)))
    const done = this.phones.filter((p): p is QuickPhone & { result: QuickResult } => !!p.result)
    if (!done.length) throw new Error(this.phones.map((p) => `${p.name}: ${p.error}`).join('\n'))
    const diffs = compareQuick(done.map((p) => p.result))
    const stamp = new Date(at - new Date().getTimezoneOffset() * 60_000).toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const dir = join(this.reportsRoot, `${stamp}_KIEM-TRA-NHANH_${this.pkg.split('.').pop()}_NHIEU-MAY`)
    mkdirSync(dir, { recursive: true })
    const html = join(dir, 'so-sanh.html')
    writeFileSync(html, page(this.pkg, at, this.phones, done, diffs))
    return { phones: this.phones, names: done.map((p) => p.name), diffs, html }
  }
}

function page(pkg: string, at: number, all: QuickPhone[], done: (QuickPhone & { result: QuickResult })[], diffs: QuickDiff[]): string {
  const verdict = { ok: ['Không thấy lỗi rõ ràng', 'ok'], warn: ['Có vài điểm cần xem lại', 'warn'], bad: ['App bị crash', 'bad'] } as const
  const num = (v: number | undefined, f: (n: number) => string): string => (v === undefined ? '—' : f(v))
  const row = (label: string, cell: (r: QuickResult) => string): string => `<tr><th>${label}</th>${done.map((p) => `<td>${cell(p.result)}</td>`).join('')}</tr>`
  const mark = { yes: '<b class="bad">Có</b>', no: '<span class="ok">Không</span>', unseen: '<span class="muted">Chưa mở màn này</span>' }
  const table = (list: QuickDiff[]): string =>
    `<table><tr><th>Phát hiện</th>${done.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr>${list
      .map((d) => `<tr><td><b>${esc(d.title)}</b><div class="muted">${esc(d.detail)}</div></td>${d.on.map((x) => `<td>${mark[x]}</td>`).join('')}</tr>`)
      .join('')}</table>`
  const diff = diffs.filter(differs)
  const rest = diffs.filter((d) => !differs(d))
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>So sánh ${esc(pkg)} trên ${done.length} máy</title>
<style>body{font:14px/1.55 'Segoe UI',system-ui,sans-serif;margin:0;background:#f5f6f8;color:#1c2330}main{max-width:1180px;margin:0 auto;padding:24px}h1{margin:0;font-size:22px}h2{font-size:16px;margin:28px 0 10px}
.muted{color:#6b7280}.ok{color:#1d8a4e}.warn{color:#b7791f}.bad{color:#d64545}.box{background:#fff;border:1px solid #e3e6eb;border-radius:10px;padding:12px 16px;margin-top:12px}
table{border-collapse:collapse;width:100%;background:#fff;border:1px solid #e3e6eb;border-radius:10px}th,td{padding:8px 12px;border-top:1px solid #eef0f3;vertical-align:top;text-align:left}tr:first-child>*{border-top:0}th{font-weight:600}</style></head>
<body><main><h1>So sánh ${esc(pkg)} trên ${done.length} máy</h1><div class="muted">${new Date(at).toLocaleString('vi-VN')}</div>
${all.filter((p) => p.error).map((p) => `<div class="box warn">${esc(p.name)}: ${esc(p.error)}</div>`).join('')}
<h2>Tóm tắt</h2><table><tr><th></th>${done.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr>
${row('Kết luận', (r) => `<b class="${verdict[r.verdict][1]}">${verdict[r.verdict][0]}</b>${r.stopped ? ' <span class="muted">(dừng giữa chừng)</span>' : ''}`)}
${row('Màn hình đã xem', (r) => String(r.screens))}${row('Crash', (r) => String(r.crashes.length))}${row('Vấn đề giao diện', (r) => String(r.issues.length))}${row('API lỗi', (r) => String(r.fails.length))}
${row('Mở app', (r) => num(r.perf.startMs, (v) => `${(v / 1000).toFixed(1)} giây`))}${row('RAM cao nhất', (r) => num(r.perf.memMax, (v) => `${Math.round(v)} MB`))}${row('CPU trung bình', (r) => num(r.perf.cpuAvg, (v) => `${v}% một lõi`))}${row('Khung hình giật', (r) => num(r.perf.jankPct, (v) => `${Math.round(v)}%`))}
<tr><th>Báo cáo đầy đủ</th>${done.map((p) => `<td><a href="../${encodeURIComponent(basename(dirname(p.result.html)))}/${basename(p.result.html)}">Mở</a></td>`).join('')}</tr></table>
<h2>Khác nhau giữa các máy (${diff.length})</h2>${diff.length ? table(diff) : '<div class="box ok">Không thấy điểm nào khác nhau giữa các máy.</div>'}
${rest.length ? `<h2>Còn lại (${rest.length})</h2>${table(rest)}` : ''}
<p class="muted">Mỗi máy tự đi theo đường của nó trong thời gian đã chọn. "Chưa mở màn này": trên máy đó ADB Kit chưa tới màn hình có vấn đề, nên chưa biết có bị hay không.</p>
</main></body></html>`
}
