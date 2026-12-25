import { useEffect, useState } from 'react'
import { Bug, Check, Circle, ExternalLink, Loader2, Minus, Network, Play, RotateCcw, Smartphone, Square, TriangleAlert, Zap } from 'lucide-react'
import { differs, perfRemarks, type Presence, type QuickCrash, type QuickDiff, type QuickMultiResult, type QuickPhase, type QuickPhone, type QuickResult } from '@shared/quick'
import { phoneName } from '@shared/multi'
import { clearQuick, startQuick, stopQuick, useQuick } from '../lib/quick'
import { useReadyPhones } from '../lib/phones'
import { catalog } from '../lib/apps'
import { useTarget } from '../lib/target'
import { NeedApp, TargetName } from './TargetBar'
import { FixNote } from './FixNote'
import { openScreenMap } from './ScreenMap'

const MINUTES: [number, string][] = [
  [2, 'Lướt qua, khoảng 2 phút'],
  [5, 'Vừa, khoảng 5 phút'],
  [15, 'Kỹ, khoảng 15 phút']
]
const VERDICT: Record<QuickResult['verdict'], string> = { ok: 'Không thấy lỗi rõ ràng', warn: 'Có vài điểm cần xem lại', bad: 'App bị crash' }
const mmss = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

const phaseIcon = (s: QuickPhase['state']): React.ReactNode =>
  s === 'run' ? <Loader2 size={14} className="spin" /> : s === 'done' ? <Check size={14} className="ok" /> : s === 'skip' ? <Minus size={14} className="muted-ic" /> : <Circle size={12} className="muted-ic" />

const reportCrash = (serial: string, pkg: string, c: QuickCrash): void => {
  window.dispatchEvent(
    new CustomEvent('adbkit:report-bug', {
      detail: {
        serial,
        title: `[Crash] ${pkg}: ${c.summary}`.slice(0, 160),
        actual: `App bị crash: ${c.summary}\n\nCác bước:\n${c.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n${c.lines.slice(0, 15).join('\n')}`,
        expected: 'App không bị crash.'
      }
    })
  )
}

/** One button: walk the app, big text, dark mode, crashes, API errors, performance → one report. */
export function QuickPanel({ serial }: { serial: string }) {
  const { pkg } = useTarget()
  const q = useQuick()
  const [minutes, setMinutes] = useState(() => Number(localStorage.getItem('quickMin')) || 5)
  const [avoid, setAvoid] = useState(() => localStorage.getItem('exploreAvoid') ?? '')
  const phones = useReadyPhones()
  // Phones side by side = the tester is working on all of them; otherwise only the selected one.
  const [others, setOthers] = useState<Set<string> | null>(null)
  const [has, setHas] = useState<Record<string, boolean>>({})
  useEffect(() => {
    let alive = true
    if (pkg) for (const d of phones) void catalog(d.serial).then((c) => alive && setHas((h) => ({ ...h, [d.serial]: c.all.includes(pkg) })))
    return () => {
      alive = false
    }
  }, [phones, pkg])
  const together = localStorage.getItem('sideBySide') === '1'
  const picked = phones.filter((d) => d.serial === serial || (has[d.serial] && (others ? others.has(d.serial) : together)))
  const toggle = (s: string): void => {
    const next = new Set(picked.map((d) => d.serial))
    if (!next.delete(s)) next.add(s)
    setOthers(next)
  }
  const start = (): void => {
    localStorage.setItem('quickMin', String(minutes))
    localStorage.setItem('exploreAvoid', avoid)
    void startQuick(picked.map((d) => ({ serial: d.serial, name: phoneName(d, phones) })), pkg, minutes, avoid)
  }

  if (q.running && q.phones) return <PhonesRunning phones={q.phones} pkg={q.pkg} stopping={q.stopping} />
  if (q.multi) return <PhonesResult r={q.multi} pkg={q.pkg} />

  if (q.running) {
    const p = q.progress
    return (
      <div className="qk">
        <div className="qk-run">
          <b>Đang kiểm tra {q.pkg}</b>
          <span className="muted">{mmss(p?.elapsed ?? 0)} · để điện thoại yên, ADB Kit đang tự bấm</span>
          <span className="spacer" />
          <button className="iconbtn danger-solid" disabled={q.stopping} onClick={stopQuick}>
            <Square size={12} /> {q.stopping ? 'Đang dừng…' : 'Dừng'}
          </button>
        </div>
        <ol className="qk-phases">
          {(p?.phases ?? []).map((x) => (
            <li key={x.id} className={x.state}>
              {phaseIcon(x.state)} <span>{x.label}</span> {x.note && <span className="muted">{x.note}</span>}
            </li>
          ))}
        </ol>
        {p && (
          <div className="ex-stats">
            <div><b>{p.screens}</b><span>màn hình</span></div>
            <div><b>{p.actions}</b><span>thao tác</span></div>
            <div className={p.crashes ? 'bad' : ''}><b>{p.crashes}</b><span>crash</span></div>
            <div className={p.issues ? 'warn' : ''}><b>{p.issues}</b><span>vấn đề giao diện</span></div>
          </div>
        )}
        <div className="muted ex-now">{p?.current ?? 'Đang chuẩn bị…'}</div>
      </div>
    )
  }

  if (q.result) {
    const r = q.result
    const top = r.issues.slice(0, 6)
    return (
      <div className="qk">
        <div className={`qk-verdict ${r.verdict}`}>
          {r.verdict === 'ok' ? <Check size={20} /> : <TriangleAlert size={20} />}
          <div>
            <b>{VERDICT[r.verdict]}</b>
            <span>
              {r.pkg} · đã xem {r.screens} màn hình trong {mmss(r.seconds * 1000)}
              {r.stopped ? ' · đã dừng giữa chừng' : ''}
            </span>
          </div>
          <span className="spacer" />
          <button className="iconbtn primary" onClick={() => void window.api.openPath(r.html)}>
            <ExternalLink size={13} /> Mở báo cáo
          </button>
        </div>
        {r.notes.map((n) => (
          <div key={n} className="ck-note bad">{n}</div>
        ))}
        {r.crashes.map((c, i) => (
          <div key={i} className="qk-row bad">
            <div>
              <b>
                {c.summary}
                {c.count > 1 && ` (${c.count} lần)`}
              </b>
              <span className="muted">{c.steps.slice(-3).join(' → ')}</span>
            </div>
            <button className="iconbtn danger-outline" onClick={() => reportCrash(q.serial, r.pkg, c)}>
              <Bug size={13} /> Báo lỗi
            </button>
          </div>
        ))}
        {r.fails.slice(0, 5).map((f) => (
          <div key={f.method + f.url + f.status} className="qk-row">
            <div>
              <b>API lỗi {f.status}</b>
              <span className="muted">{f.method} {f.url} · {f.count} lần</span>
            </div>
          </div>
        ))}
        {perfRemarks(r.perf).map((x) => (
          <div key={x} className="qk-row"><div><b>{x}</b></div></div>
        ))}
        {top.map((i, k) => (
          <div key={k} className="qk-row">
            <div>
              <b>{i.title}</b>
              <span className="muted">
                {i.where === 'font' ? 'Chỉ khi chữ to · ' : i.where === 'dark' ? 'Chỉ khi đổi sáng/tối · ' : ''}{i.screen} · {i.detail}
              </span>
            </div>
          </div>
        ))}
        {r.issues.length > top.length && <div className="muted">Còn {r.issues.length - top.length} vấn đề giao diện nữa trong báo cáo.</div>}
        <div className="bug-actions">
          <span className="muted">
            {r.perf.startMs !== undefined && `Mở app ${(r.perf.startMs / 1000).toFixed(1)} giây`}
            {r.perf.memMax !== undefined && ` · RAM cao nhất ${Math.round(r.perf.memMax)} MB`}
            {r.jsErrors.length > 0 && ` · ${r.jsErrors.length} lỗi trong trang web`}
          </span>
          <span className="spacer" />
          {r.map && (
            <button className="iconbtn" onClick={() => void openScreenMap(r.map!)} title="Các màn của app và nút nào dẫn tới màn nào">
              <Network size={13} /> Sơ đồ màn hình
            </button>
          )}
          <button className="iconbtn" onClick={() => void window.api.reveal(r.html)}>Mở thư mục</button>
          <button className="iconbtn" onClick={clearQuick}>
            <RotateCcw size={13} /> Kiểm tra lại
          </button>
        </div>
      </div>
    )
  }

  if (!pkg) return <NeedApp serial={serial} why="để kiểm tra" />
  return (
    <div className="qk">
      {q.error && <div className="ck-note bad"><FixNote text={q.error} /></div>}
      <div className="qk-intro">
        <Zap size={26} />
        <b>ADB Kit tự dùng thử app rồi viết báo cáo</b>
        <TargetName pkg={pkg} />
      </div>
      <ul className="qk-what">
        <li>Mở app, bấm lần lượt các nút trên từng màn hình; crash thì ghi lại các bước gặp lỗi.</li>
        <li>Tìm chữ bị cắt, chữ khó đọc, nút quá nhỏ; đi lại lần nữa với cỡ chữ to và với chế độ tối.</li>
        <li>Đo thời gian mở app, RAM, CPU; ghi các API lỗi (app bản debug).</li>
        <li>Xong thì trả cỡ chữ và chế độ sáng tối về như cũ.</li>
      </ul>
      <div className="qk-safe">
        Không bấm nút có chữ đăng xuất, xóa, thanh toán, mua, chuyển tiền, gọi. App sẽ bị tắt và mở lại vài lần. Nên đăng nhập sẵn bằng <b>tài khoản test</b>.
      </div>
      {phones.length > 1 && (
        <div className="sfield">
          <span>Kiểm tra trên</span>
          <div className="qk-phones">
            {phones.map((d) => {
              const missing = d.serial !== serial && has[d.serial] === false
              return (
                <label key={d.serial} className={`mini-check ${missing ? 'off' : ''}`} title={missing ? 'Máy này chưa cài app cần kiểm tra' : undefined}>
                  <input type="checkbox" checked={picked.includes(d)} disabled={d.serial === serial || missing} onChange={() => toggle(d.serial)} />
                  {phoneName(d, phones)}
                  {missing && <span className="muted">chưa cài app</span>}
                </label>
              )
            })}
          </div>
        </div>
      )}
      <label className="sfield">
        <span>Kỹ đến đâu</span>
        <div className="seg">
          {MINUTES.map(([m, t]) => (
            <button key={m} className={minutes === m ? 'on' : ''} onClick={() => setMinutes(m)}>{t}</button>
          ))}
        </div>
      </label>
      <label className="sfield">
        <span>Không bấm thêm các nút (không bắt buộc)</span>
        <input className="input" value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder="cách nhau dấu phẩy, vd: Gửi yêu cầu, Đổi mật khẩu" />
      </label>
      <button className="iconbtn primary qk-go" onClick={start}>
        <Play size={14} /> {picked.length > 1 ? `Kiểm tra trên ${picked.length} máy` : 'Bắt đầu kiểm tra'}
      </button>
    </div>
  )
}

/** Several phones at work: one line each. */
function PhonesRunning({ phones, pkg, stopping }: { phones: QuickPhone[]; pkg: string; stopping: boolean }) {
  return (
    <div className="qk">
      <div className="qk-run">
        <b>Đang kiểm tra {pkg} trên {phones.length || '…'} máy</b>
        <span className="muted">để các điện thoại yên, ADB Kit đang tự bấm</span>
        <span className="spacer" />
        <button className="iconbtn danger-solid" disabled={stopping} onClick={stopQuick}>
          <Square size={12} /> {stopping ? 'Đang dừng…' : 'Dừng tất cả'}
        </button>
      </div>
      {phones.map((p) => {
        const g = p.progress
        const at = g?.phases.findIndex((x) => x.state === 'run') ?? -1
        return (
          <div key={p.serial} className={`qk-phone ${p.error ? 'bad' : ''}`}>
            <div className="qk-phone-head">
              {p.done ? p.error ? <TriangleAlert size={15} /> : <Check size={15} className="ok" /> : <Loader2 size={15} className="spin" />}
              <b>{p.name}</b>
              <span className="muted">{p.done ? (p.error ? p.error : 'Xong') : g ? `${mmss(g.elapsed)} · bước ${Math.max(0, at) + 1}/${g.phases.length}: ${g.phases[at]?.label ?? ''}` : 'Đang chuẩn bị…'}</span>
            </div>
            {g && (
              <>
                <div className="qk-counts">
                  <span><b>{g.screens}</b> màn hình</span>
                  <span className={g.crashes ? 'bad' : ''}><b>{g.crashes}</b> crash</span>
                  <span className={g.issues ? 'warn' : ''}><b>{g.issues}</b> vấn đề giao diện</span>
                </div>
                {!p.done && <div className="muted ex-now">{g.current}</div>}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

const ON: Record<Presence, [string, string]> = { yes: ['Có', 'bad'], no: ['Không', 'ok'], unseen: ['Chưa mở màn này', 'muted'] }

function PhonesResult({ r, pkg }: { r: QuickMultiResult; pkg: string }) {
  const diff = r.diffs.filter(differs)
  const same = r.diffs.filter((d) => !differs(d))
  const table = (list: QuickDiff[]): React.ReactNode => (
    <div className="qk-table">
      <table className="mini-table">
        <thead>
          <tr>
            <th>Phát hiện</th>
            {r.names.map((n) => <th key={n}>{n}</th>)}
          </tr>
        </thead>
        <tbody>
          {list.map((d, i) => (
            <tr key={i}>
              <td>
                <b className={d.kind === 'crash' ? 'bad' : ''}>{d.title}</b>
                <div className="muted">{d.detail}</div>
              </td>
              {d.on.map((x, k) => <td key={k} className={ON[x][1]}>{ON[x][0]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  return (
    <div className="qk">
      <div className={`qk-verdict ${diff.length ? 'warn' : 'ok'}`}>
        {diff.length ? <TriangleAlert size={20} /> : <Check size={20} />}
        <div>
          <b>{diff.length ? `${diff.length} điểm khác nhau giữa các máy` : r.names.length > 1 ? 'Các máy cho kết quả giống nhau' : 'Chỉ có một máy kiểm tra xong'}</b>
          <span>{pkg} · {r.names.join(', ')}</span>
        </div>
        <span className="spacer" />
        <button className="iconbtn primary" onClick={() => void window.api.openPath(r.html)}>
          <ExternalLink size={13} /> Mở bảng so sánh
        </button>
      </div>
      {r.phones.map((p) =>
        p.result ? (
          <div key={p.serial} className={`qk-row ${p.result.verdict === 'bad' ? 'bad' : ''}`}>
            <div>
              <b><Smartphone size={13} /> {p.name}: {VERDICT[p.result.verdict]}</b>
              <span className="muted">
                {p.result.screens} màn hình · {p.result.crashes.length} crash · {p.result.issues.length} vấn đề giao diện
                {p.result.perf.startMs !== undefined && ` · mở app ${(p.result.perf.startMs / 1000).toFixed(1)} giây`}
                {p.result.perf.memMax !== undefined && ` · RAM ${Math.round(p.result.perf.memMax)} MB`}
                {p.result.stopped && ' · đã dừng giữa chừng'}
              </span>
              {p.result.notes.map((n) => <span key={n} className="muted">{n}</span>)}
            </div>
            <span className="spacer" />
            {p.result.crashes[0] && (
              <button className="iconbtn danger-outline" onClick={() => reportCrash(p.serial, pkg, p.result!.crashes[0])}>
                <Bug size={13} /> Báo lỗi
              </button>
            )}
            {p.result.map && <button className="iconbtn" onClick={() => void openScreenMap(p.result!.map!)}>Sơ đồ</button>}
            <button className="iconbtn" onClick={() => void window.api.openPath(p.result!.html)}>Báo cáo</button>
          </div>
        ) : (
          <div key={p.serial} className="ck-note bad">{p.name}: {p.error}</div>
        )
      )}
      {diff.length > 0 && <><b className="qk-h">Khác nhau giữa các máy</b>{table(diff)}</>}
      {same.length > 0 && <><b className="qk-h">Còn lại</b>{table(same.slice(0, 6))}</>}
      {same.length > 6 && <div className="muted">Còn {same.length - 6} mục nữa trong bảng so sánh.</div>}
      <div className="bug-actions">
        <span className="spacer" />
        <button className="iconbtn" onClick={() => void window.api.reveal(r.html)}>Mở thư mục</button>
        <button className="iconbtn" onClick={clearQuick}><RotateCcw size={13} /> Kiểm tra lại</button>
      </div>
    </div>
  )
}
