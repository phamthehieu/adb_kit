import { useCallback, useEffect, useState } from 'react'
import { Database, FileCode2, KeyRound, Link2, Loader2, MessageSquareText, Play, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react'
import type { DataFile, DbResult, DbTable, MmkvEntry, PrefEntry } from '@shared/appdata'
import { PaneHandle } from './PaneHandle'
import { useTarget } from '../lib/target'
import { useOtp, setOtpOn, setOtpAutoFill } from '../lib/otp'
import { typeOnPhone } from '../lib/typing'
import { logIn, saveAccounts, useAccounts, type Account } from '../lib/accounts'
import { useTab } from '../lib/tools'
import { TargetName } from './TargetBar'
import { ask } from '../lib/dialog'
import { AppStateTab } from './AppStatePanel'
import { FixNote } from './FixNote'

/* ------------------------------------------------------------ OTP + accounts */

function OtpTab({ serial }: { serial: string }) {
  const { on: watching, autoFill: auto, hits } = useOtp()
  const [msg, setMsg] = useState('')
  const { list: accounts, busy } = useAccounts()
  const [form, setForm] = useState<Account>({ label: '', user: '', password: '', note: '' })
  const [addOpen, setAddOpen] = useState(false)

  const fill = async (t: string, what: string): Promise<void> => {
    await typeOnPhone(serial, t)
    setMsg(`Đã điền ${what} — nhớ chạm vào ô cần nhập trên điện thoại trước`)
  }

  return (
    <div className="dt-body">
      <section className="mini-sec">
        <div className="mini-head">
          <MessageSquareText size={14} />
          <b>Mã OTP</b>
          <span className="muted">đọc từ thông báo trên điện thoại (SMS, app xác thực…) — chỉ lấy mã số, không lưu nội dung tin nhắn</span>
          <span className="spacer" />
          <label className="mini-check" title="Có mã mới là tự gõ vào ô đang chọn trên điện thoại">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => setOtpAutoFill(e.target.checked)}
            />{' '}
            Tự điền
          </label>
          <label className="mini-check" title="ADB Kit tự để ý thông báo mới trên điện thoại; tắt nếu bạn không muốn">
            <input type="checkbox" checked={watching} onChange={(e) => setOtpOn(e.target.checked)} /> Tự nhận mã
          </label>
        </div>
        {!hits.length && (
          <div className="otp-wait">
            {watching ? (
              <>
                <Loader2 size={14} className="spin" />
                <b>Sẵn sàng nhận mã</b>
                <span className="muted">Bấm “Gửi mã” trong app như bình thường. Mã mới hiện ngay cạnh màn hình điện thoại, dù bạn đang mở bảng nào — chạm vào ô nhập mã rồi bấm Điền.</span>
              </>
            ) : (
              <span className="muted">Đang tắt. Bật “Tự nhận mã” để ADB Kit hiện mã mới ngay cạnh màn hình điện thoại.</span>
            )}
          </div>
        )}
        {hits.map((h, i) => (
          <div key={`${h.seenAt}-${i}`} className={`otp-row ${i === 0 ? 'new' : ''}`}>
            <span className="otp-code mono">{h.code}</span>
            <span className="muted">
              {h.title || h.pkg} · {new Date(h.seenAt).toLocaleTimeString('vi-VN')}
            </span>
            <span className="spacer" />
            <button className="iconbtn" onClick={() => void fill(h.code, `mã ${h.code}`)}>Điền</button>
            <button className="iconbtn ghost" onClick={() => void navigator.clipboard.writeText(h.code)}>Sao chép</button>
          </div>
        ))}
      </section>

      <section className="mini-sec">
        <div className="mini-head">
          <KeyRound size={14} />
          <b>Tài khoản test</b>
          <span className="muted">mở màn hình đăng nhập của app rồi bấm Điền đăng nhập, hoặc nút chìa khóa cạnh điện thoại</span>
        </div>
        {accounts.map((a, i) => (
          <div key={i} className="acc-row">
            <div className="acc-t">
              <b>{a.label || a.user}</b>
              <span className="muted">
                {a.user}
                {a.note ? ` · ${a.note}` : ''}
              </span>
            </div>
            <button
              className="iconbtn primary"
              disabled={busy}
              title="Tự tìm ô tài khoản và ô mật khẩu trên màn hình đang mở rồi điền cả hai"
              onClick={() => {
                setMsg('Đang điền…')
                void logIn(serial, a).then((r) => setMsg(r.text))
              }}
            >
              Điền đăng nhập
            </button>
            <button className="iconbtn ghost" title="Gõ tài khoản vào ô đang chọn trên điện thoại" onClick={() => void fill(a.user, 'tài khoản')}>Chỉ tài khoản</button>
            {a.password && (
              <button className="iconbtn ghost" title="Gõ mật khẩu vào ô đang chọn trên điện thoại" onClick={() => void fill(a.password, 'mật khẩu')}>Chỉ mật khẩu</button>
            )}
            <button
              className="iconbtn ghost"
              title="Xóa"
              aria-label="Xóa tài khoản"
              onClick={async () => {
                if (await ask(`Xóa tài khoản "${a.label || a.user}"?`, { danger: true, ok: 'Xóa' })) saveAccounts(accounts.filter((_, k) => k !== i))
              }}
            >
              <X size={12} />
            </button>
          </div>
        ))}
        {accounts.length === 0 && <div className="muted dt-note">Chưa có tài khoản nào. Thêm một lần, sau đó chỉ cần một nút là điền cả tài khoản và mật khẩu.</div>}
        <div className="acc-add-head">
          <button className={`iconbtn ${addOpen || accounts.length === 0 ? 'on' : ''}`} onClick={() => setAddOpen(!addOpen)} aria-expanded={addOpen || accounts.length === 0}>
            <Plus size={12} /> Thêm tài khoản
          </button>
        </div>
        {(addOpen || accounts.length === 0) && (
          <div className="acc-form">
            <label className="sfield">
              <span>Tên gợi nhớ</span>
              <input className="input" placeholder="vd. Thuê bao trả trước" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
            </label>
            <label className="sfield">
              <span>Số điện thoại / tài khoản *</span>
              <input className="input" placeholder="0962…" value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} />
            </label>
            <label className="sfield">
              <span>Mật khẩu (tùy chọn)</span>
              <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </label>
            <label className="sfield">
              <span>Ghi chú</span>
              <input className="input" placeholder="môi trường, gói cước…" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </label>
            <button
              className="iconbtn primary acc-add"
              disabled={!form.user.trim()}
              onClick={() => {
                saveAccounts([...accounts, { ...form, user: form.user.trim() }])
                setForm({ label: '', user: '', password: '', note: '' })
                setAddOpen(false)
              }}
            >
              <Plus size={12} /> Lưu tài khoản
            </button>
          </div>
        )}
        <div className="muted dt-note">Chỉ dùng tài khoản test. Mật khẩu lưu dạng thường trong dữ liệu của ADB Kit trên máy tính này.</div>
      </section>
      {msg && <div className="ck-note">{msg}</div>}
    </div>
  )
}

/* ------------------------------------------------------------ App data */

const fmtSize = (n: number): string => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`)
const KIND_LABEL: Record<DataFile['kind'], string> = { prefs: 'Cài đặt đã lưu (SharedPreferences)', db: 'Cơ sở dữ liệu (SQLite)', mmkv: 'Cài đặt đã lưu (MMKV)', other: 'Khác' }

function AppDataTab({ serial }: { serial: string }) {
  const { pkg } = useTarget()
  const [files, setFiles] = useState<DataFile[] | null>(null)
  const [err, setErr] = useState('')
  const [sel, setSel] = useState<DataFile | null>(null)
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!pkg) return
    setLoading(true)
    setErr('')
    try {
      setFiles(await window.api.data.list(serial, pkg))
    } catch (e) {
      setFiles(null)
      setErr((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [serial, pkg])
  useEffect(() => {
    setSel(null)
    void load()
  }, [load])

  const shown = (files ?? []).filter((f) => !filter.trim() || f.path.toLowerCase().includes(filter.trim().toLowerCase()))

  return (
    <div className="dt-split">
      <div className="dt-files">
        <div className="dt-files-top">
          <TargetName pkg={pkg} />
          <div className="dt-files-row">
            <input className="input" placeholder="Lọc file…" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <button className="iconbtn" disabled={!pkg || loading} onClick={() => void load()} title="Đọc lại">
              {loading ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
            </button>
          </div>
        </div>
        {err && (
          <div className="dt-err">
            <b>Không đọc được dữ liệu của app này</b>
            <span>{err}</span>
            {/debug/i.test(err) && (
              <ul>
                <li>Android chỉ cho đọc dữ liệu riêng của app <b>build debug</b> (không phải bản tải từ cửa hàng).</li>
                <li>Hãy xin dev bản debug / staging, hoặc chọn một app khác ở ô phía trên.</li>
              </ul>
            )}
          </div>
        )}
        {!pkg && (
          <ol className="otp-steps">
            <li>Mở <b>app bản debug</b> cần xem trên điện thoại (hoặc chọn ở ô “App đang test”).</li>
            <li>Chọn một file trong danh sách: file cài đặt sửa được, cơ sở dữ liệu chỉ xem.</li>
          </ol>
        )}
        {(['prefs', 'db', 'mmkv', 'other'] as const).map((k) => {
          const list = shown.filter((f) => f.kind === k)
          if (!list.length) return null
          return (
            <div key={k}>
              <div className="help-group-h">
                {KIND_LABEL[k]} ({list.length})
              </div>
              {list.map((f) => (
                <button key={f.path} className={`dt-file ${sel?.path === f.path ? 'on' : ''}`} onClick={() => setSel(f)} title={f.path}>
                  <span>{f.path.split('/').pop()}</span>
                  <span className="muted">{fmtSize(f.size)}</span>
                </button>
              ))}
            </div>
          )
        })}
      </div>
      <PaneHandle id="dt-files" target="prev" />
      <div className="dt-view">
        {!sel && (
          <div className="steps-empty">
            <b>Chọn một file</b> trong danh sách bên trái.
            <br />
            SharedPreferences sửa được (app sẽ được đóng khi lưu); database và MMKV chỉ xem.
          </div>
        )}
        {sel?.kind === 'prefs' && <PrefsView key={sel.path} serial={serial} pkg={pkg} file={sel} />}
        {sel?.kind === 'db' && <DbView key={sel.path} serial={serial} pkg={pkg} file={sel} />}
        {sel?.kind === 'mmkv' && <MmkvView key={sel.path} serial={serial} pkg={pkg} file={sel} />}
        {sel?.kind === 'other' && <div className="steps-empty">Chưa xem được loại file này.</div>}
      </div>
    </div>
  )
}

function PrefsView({ serial, pkg, file }: { serial: string; pkg: string; file: DataFile }) {
  const [rows, setRows] = useState<PrefEntry[] | null>(null)
  const [orig, setOrig] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [q, setQ] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setErr('')
    try {
      const r = await window.api.data.prefs(serial, pkg, file.path)
      setRows(r)
      setOrig(JSON.stringify(r))
    } catch (e) {
      setErr((e as Error).message)
    }
  }, [serial, pkg, file.path])
  useEffect(() => void load(), [load])

  const dirty = rows !== null && JSON.stringify(rows) !== orig
  const upd = (i: number, p: Partial<PrefEntry>): void => setRows((r) => r!.map((x, k) => (k === i ? { ...x, ...p } : x)))
  const save = async (): Promise<void> => {
    if (!rows || !(await ask(`Lưu ${file.path.split('/').pop()}?\n\nApp ${pkg} sẽ bị đóng để ghi file (app đang chạy sẽ ghi đè lên thay đổi).`, { ok: 'Lưu' }))) return
    setSaving(true)
    setErr('')
    try {
      await window.api.data.savePrefs(serial, pkg, file.path, rows)
      setOrig(JSON.stringify(rows))
      setMsg('Đã lưu và đóng app — mở lại app để áp dụng')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="dt-pane">
      <div className="dt-pane-head">
        <FileCode2 size={14} />
        <b title={file.path}>{file.path}</b>
        <span className="muted">{rows ? `${rows.length} khóa` : ''}</span>
        <span className="spacer" />
        <input className="input" placeholder="Lọc khóa / giá trị…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 170 }} />
        <button className="iconbtn" onClick={() => void load()} title="Đọc lại"><RefreshCw size={12} /></button>
        <button className="iconbtn" onClick={() => setRows((r) => [...(r ?? []), { type: 'string', name: '', value: '' }])}><Plus size={12} /> Thêm khóa</button>
        <button className="iconbtn primary" disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? <Loader2 size={12} className="spin" /> : <Save size={12} />} Lưu (đóng app)
        </button>
      </div>
      {err && <div className="ck-note bad"><FixNote text={err} /></div>}
      {msg && !dirty && <div className="ck-note">{msg}</div>}
      {rows && (
        <table className="mini-table dt-table">
          <thead>
            <tr>
              <th>Khóa</th>
              <th>Kiểu</th>
              <th>Giá trị</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) =>
              q && !`${r.name} ${r.value}`.toLowerCase().includes(q.toLowerCase()) ? null : (
                <tr key={i}>
                  <td>
                    <input className="input mono" value={r.name} onChange={(e) => upd(i, { name: e.target.value })} />
                  </td>
                  <td>
                    <select className="input" value={r.type} onChange={(e) => upd(i, { type: e.target.value as PrefEntry['type'] })}>
                      {['string', 'boolean', 'int', 'long', 'float', 'set'].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </td>
                  <td className="dt-val">
                    {r.type === 'boolean' ? (
                      <select className="input" value={r.value} onChange={(e) => upd(i, { value: e.target.value })}>
                        <option>true</option>
                        <option>false</option>
                      </select>
                    ) : r.type === 'set' || r.value.length > 80 || r.value.includes('\n') ? (
                      <textarea className="input mono" rows={Math.min(6, Math.max(2, r.value.split('\n').length))} value={r.value} onChange={(e) => upd(i, { value: e.target.value })} />
                    ) : (
                      <input className="input mono" value={r.value} onChange={(e) => upd(i, { value: e.target.value })} />
                    )}
                  </td>
                  <td>
                    <button className="iconbtn ghost" title="Xóa khóa" onClick={() => setRows((rr) => rr!.filter((_, k) => k !== i))}>
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      )}
    </div>
  )
}

function DbView({ serial, pkg, file }: { serial: string; pkg: string; file: DataFile }) {
  const [tables, setTables] = useState<DbTable[] | null>(null)
  const [sql, setSql] = useState('')
  const [res, setRes] = useState<DbResult | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const run = useCallback(
    async (s: string) => {
      setBusy(true)
      setErr('')
      try {
        setRes(await window.api.data.query(serial, pkg, file.path, s))
      } catch (e) {
        setErr((e as Error).message)
      } finally {
        setBusy(false)
      }
    },
    [serial, pkg, file.path]
  )
  const refresh = useCallback(async () => {
    setErr('')
    setBusy(true)
    try {
      const t = await window.api.data.tables(serial, pkg, file.path)
      setTables(t)
      if (t[0] && !sql) {
        const s = `SELECT * FROM "${t[0].name}" LIMIT 200`
        setSql(s)
        await run(s)
      }
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [serial, pkg, file.path]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void refresh(), [refresh])

  const pick = (name: string): void => {
    const s = `SELECT * FROM "${name}" LIMIT 200`
    setSql(s)
    void run(s)
  }

  return (
    <div className="dt-pane">
      <div className="dt-pane-head">
        <Database size={14} />
        <b title={file.path}>{file.path}</b>
        <span className="muted">bản sao chỉ đọc</span>
        <span className="spacer" />
        <button className="iconbtn" onClick={() => void refresh()} title="Chép lại database mới nhất từ máy"><RefreshCw size={12} /> Đọc lại</button>
      </div>
      {tables && (
        <div className="ck-sum">
          {tables.map((t) => (
            <button key={t.name} className="fg-chip" onClick={() => pick(t.name)}>
              {t.name} <b>{t.rows >= 0 ? t.rows : '?'}</b>
            </button>
          ))}
        </div>
      )}
      <div className="dt-sql">
        <textarea
          className="input mono"
          rows={2}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && void run(sql)}
          placeholder='SELECT * FROM "bang" WHERE … LIMIT 200'
        />
        <button className="iconbtn primary" disabled={busy || !sql.trim()} onClick={() => void run(sql)} title="Ctrl + Enter">
          {busy ? <Loader2 size={12} className="spin" /> : <Play size={12} />} Chạy
        </button>
      </div>
      {err && <div className="ck-note bad"><FixNote text={err} /></div>}
      {res && (
        <div className="dt-grid">
          <table className="mini-table">
            <thead>
              <tr>
                {res.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {res.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k} className={`mono ${v === null ? 'muted' : ''}`} title={v === null ? 'NULL' : String(v)}>
                      {v === null ? 'NULL' : String(v).slice(0, 200)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="muted dt-note">
            {res.rows.length} dòng{res.truncated ? ' (giới hạn 500 dòng)' : ''} · chỉ chạy câu SELECT / WITH / PRAGMA
          </div>
        </div>
      )}
    </div>
  )
}

function MmkvView({ serial, pkg, file }: { serial: string; pkg: string; file: DataFile }) {
  const [rows, setRows] = useState<MmkvEntry[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    void window.api.data
      .mmkv(serial, pkg, file.path)
      .then(setRows)
      .catch((e) => setErr((e as Error).message))
  }, [serial, pkg, file.path])
  return (
    <div className="dt-pane">
      <div className="dt-pane-head">
        <Database size={14} />
        <b>{file.path}</b>
        <span className="muted">MMKV · chỉ xem (kiểu giá trị là đoán)</span>
        <span className="spacer" />
        <input className="input" placeholder="Lọc…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 170 }} />
      </div>
      {err && <div className="ck-note bad"><FixNote text={err} /></div>}
      {rows && (
        <table className="mini-table dt-table">
          <thead>
            <tr>
              <th>Khóa</th>
              <th>Giá trị</th>
              <th>Đọc như</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => !q || `${r.key} ${r.value}`.toLowerCase().includes(q.toLowerCase()))
              .map((r) => (
                <tr key={r.key}>
                  <td className="mono">{r.key}</td>
                  <td className="mono dt-val" title={r.value}>{r.value.slice(0, 300)}</td>
                  <td className="muted">{r.as}</td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ deep links */

type LinksResult = Awaited<ReturnType<typeof window.api.links.list>>

function LinksTab({ serial }: { serial: string }) {
  const { pkg } = useTarget()
  const [res, setRes] = useState<LinksResult | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const [edit, setEdit] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!pkg) return
    setLoading(true)
    setErr('')
    try {
      setRes(await window.api.links.list(serial, pkg))
    } catch (e) {
      setRes(null)
      setErr((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [serial, pkg])
  useEffect(() => void load(), [load])

  const open = async (url: string): Promise<void> => {
    setMsg(null)
    try {
      await window.api.mini.openLink(serial, url, pkg)
      setMsg({ text: `Đã mở ${url}` })
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true })
    }
  }
  const openScreen = async (a: string): Promise<void> => {
    setMsg(null)
    try {
      await window.api.links.openActivity(serial, pkg, a)
      setMsg({ text: `Đã mở màn ${a.split('.').pop()}` })
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true })
    }
  }
  const save = (url: string): void => {
    let list: { name: string; url: string }[] = []
    try {
      list = JSON.parse(localStorage.getItem('miniLinks') ?? '[]')
    } catch {
      /* empty */
    }
    if (!list.some((l) => l.url === url)) localStorage.setItem('miniLinks', JSON.stringify([...list, { name: url, url }]))
    setMsg({ text: 'Đã lưu vào "Mở link nhanh" (mục Miniapp)' })
  }

  return (
    <div className="dt-body">
      <div className="log-tools" style={{ padding: 0, border: 0 }}>
        <TargetName pkg={pkg} />
        <button className="iconbtn" disabled={!pkg || loading} onClick={() => void load()} title="Đọc lại">
          {loading ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
        </button>
        <span className="muted">Đọc từ app trên máy, không cần bản debug</span>
      </div>
      {err && <div className="ck-note bad"><FixNote text={err} /></div>}
      {msg && <div className={`ck-note ${msg.bad ? 'bad' : ''}`}>{msg.bad ? <FixNote text={msg.text} /> : msg.text}</div>}
      {res && (
        <>
          <section className="mini-sec">
            <div className="mini-head">
              <Link2 size={14} />
              <b>Deep link ({res.links.length})</b>
              <span className="muted">sửa phần sau link (id, tham số) rồi bấm Mở</span>
            </div>
            {res.links.length === 0 && <div className="steps-empty">App không có đường dẫn mở thẳng màn hình nào.</div>}
            {res.links.map((l) => {
              const v = edit[l.url] ?? l.url
              return (
                <div key={l.url + l.activity} className="link-row">
                  <span className={`link-tag ${l.browsable ? 'on' : ''}`} title={l.browsable ? 'Mở được từ trình duyệt / app khác' : 'Chỉ mở được bằng intent'}>
                    {l.autoVerify ? 'App Link' : l.browsable ? 'Web' : 'Intent'}
                  </span>
                  <input className="input mono" value={v} onChange={(e) => setEdit({ ...edit, [l.url]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && void open(v)} />
                  <span className="muted link-act" title={l.activity}>
                    {l.activity.split('.').pop()}
                    {l.path ? ` · ${l.path}` : ''}
                  </span>
                  <button className="iconbtn" onClick={() => void open(v)}><Play size={12} /> Mở</button>
                  <button className="iconbtn ghost" onClick={() => save(v)} title="Lưu vào Mở link nhanh"><Plus size={12} /></button>
                </div>
              )
            })}
          </section>
          <section className="mini-sec">
            <div className="mini-head">
              <FileCode2 size={14} />
              <b>Màn hình (activity) ({res.screens.length})</b>
              <span className="muted">chỉ màn "exported" mới mở trực tiếp được</span>
            </div>
            {res.screens.map((s) => (
              <div key={s.activity} className="link-row">
                <span className={`link-tag ${s.launcher ? 'on' : ''}`}>{s.launcher ? 'Màn chính' : s.exported === null ? '?' : 'Có filter'}</span>
                <span className="mono link-name" title={s.activity}>{s.activity}</span>
                <span className="muted link-act">{s.actions.slice(0, 3).join(', ')}</span>
                <button className="iconbtn" onClick={() => void openScreen(s.activity)}><Play size={12} /> Mở</button>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ panel */

type DataTab = 'otp' | 'app' | 'state' | 'links'

export function DataPanel({ serial }: { serial: string }) {
  const [tab, pick] = useTab<DataTab>('dataTab', ['otp', 'app', 'state', 'links'])
  return (
    <div className="panel wide dt-panel">
      <div className="panel-head">
        <div className="seg">
          <button className={tab === 'otp' ? 'on' : ''} onClick={() => pick('otp')}>OTP &amp; tài khoản test</button>
          <button className={tab === 'app' ? 'on' : ''} onClick={() => pick('app')}>Xem dữ liệu</button>
          <button className={tab === 'state' ? 'on' : ''} onClick={() => pick('state')} title="Lưu và khôi phục đăng nhập / dữ liệu app trong vài giây">Đăng nhập sẵn</button>
          <button className={tab === 'links' ? 'on' : ''} onClick={() => pick('links')}>Mở thẳng màn hình</button>
        </div>
      </div>
      {tab === 'otp' ? <OtpTab serial={serial} /> : tab === 'app' ? <AppDataTab serial={serial} /> : tab === 'state' ? <AppStateTab serial={serial} /> : <LinksTab serial={serial} />}
    </div>
  )
}
