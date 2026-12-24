import { useState } from 'react'
import { Bug, Check, Circle, ExternalLink, Loader2, Minus, Play, RotateCcw, Square, TriangleAlert, Zap } from 'lucide-react'
import { perfRemarks, type QuickCrash, type QuickPhase, type QuickResult } from '@shared/quick'
import { startQuick, stopQuick, useQuick } from '../lib/quick'
import { useTarget } from '../lib/target'
import { NeedApp, TargetName } from './TargetBar'
import { FixNote } from './FixNote'

const MINUTES: [number, string][] = [
  [2, 'Lướt qua, khoảng 2 phút'],
  [5, 'Vừa, khoảng 5 phút'],
  [15, 'Kỹ, khoảng 15 phút']
]
const VERDICT: Record<QuickResult['verdict'], string> = { ok: 'Không thấy lỗi rõ ràng', warn: 'Có vài điểm cần xem lại', bad: 'App bị crash' }
const mmss = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

const phaseIcon = (s: QuickPhase['state']): React.ReactNode =>
  s === 'run' ? <Loader2 size={14} className="spin" /> : s === 'done' ? <Check size={14} className="ok" /> : s === 'skip' ? <Minus size={14} className="muted-ic" /> : <Circle size={12} className="muted-ic" />

const reportCrash = (pkg: string, c: QuickCrash): void => {
  window.dispatchEvent(
    new CustomEvent('adbkit:report-bug', {
      detail: {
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
  const start = (): void => {
    localStorage.setItem('quickMin', String(minutes))
    localStorage.setItem('exploreAvoid', avoid)
    void startQuick(serial, pkg, minutes, avoid)
  }

  if (q.running) {
    const p = q.progress
    return (
      <div className="qk">
        <div className="qk-run">
          <b>Đang kiểm tra {pkg}</b>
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
            <button className="iconbtn danger-outline" onClick={() => reportCrash(r.pkg, c)}>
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
          <button className="iconbtn" onClick={() => void window.api.reveal(r.html)}>Mở thư mục</button>
          <button className="iconbtn" disabled={!pkg} onClick={start}>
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
        <Play size={14} /> Bắt đầu kiểm tra
      </button>
    </div>
  )
}
