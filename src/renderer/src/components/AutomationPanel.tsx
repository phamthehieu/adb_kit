import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Circle,
  CircleCheck,
  CircleX,
  Copy,
  Crosshair,
  FilePlus2,
  FileText,
  FolderOpen,
  Loader2,
  Play,
  Save,
  SlidersHorizontal,
  Square,
  Trash2,
  TriangleAlert
} from 'lucide-react'
import {
  DEFAULT_RUN_OPTIONS,
  FRESH_LABEL,
  FRESH_PERMS_LABEL,
  PERF_LABEL,
  PERF_UNIT,
  describeStep,
  destructiveSteps,
  freshRisk,
  emptyScript,
  expectedOf,
  nodeAt,
  selectorFor,
  selectorLabel,
  type MatchMode,
  type MockRule,
  type RunEvent,
  type RunOptions,
  type Script,
  type Selector,
  type Step,
  type UiNode
} from '@shared/automation'
import { appendRecorded, finalCheck, textsOf } from '@shared/recording'
import { Key } from '@shared/control'
import { autoStore, onInspect, onMasksDone, onRecord, useAutoState } from '../lib/automation'
import { PackagePicker } from './PackagePicker'
import { ScriptPicker } from './ScriptPicker'
import { useTab } from '../lib/tools'
import { setTarget, useTarget } from '../lib/target'
import { useAppName, withNames } from '../lib/apps'
import { SuitePanel } from './SuitePanel'
import { ExplorePanel } from './ExplorePanel'
import { PaneHandle } from './PaneHandle'
import { FreshOptions } from './FreshOptions'
import { ask, tell } from '../lib/dialog'
import { StateStepFields } from './AppStatePanel'
import { ManualTestPanel } from './ManualTestPanel'
import { AddStepMenu } from './AddStepMenu'
import { TemplateMenu } from './TemplateMenu'
import { explain } from '@shared/explain'
import { type Template } from '../lib/templates'
import { CAT_INFO, stepCat, stepIcon } from '../lib/stepMeta'

type StepState = { state: 'running' | 'ok' | 'failed' | 'warn'; message?: string }
type LogLine = { level: 'info' | 'warn' | 'error' | 'ok'; message: string; at: string }

function loadJson<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? { ...fallback, ...JSON.parse(v) } : fallback
  } catch {
    return fallback
  }
}

const ADDABLE: { key: string; label: string; make: (app: string) => Step }[] = [
  { key: 'launch', label: 'Mở app', make: (app) => ({ type: 'launch', pkg: app, clear: false }) },
  { key: 'stopApp', label: 'Tắt hẳn app', make: (app) => ({ type: 'stopApp', pkg: app }) },
  { key: 'appState', label: 'Khôi phục trạng thái app (đăng nhập sẵn)', make: (app) => ({ type: 'appState', pkg: app, name: '', launch: true }) },
  { key: 'wait', label: 'Chờ (ms)', make: () => ({ type: 'wait', ms: 1000 }) },
  { key: 'waitFor', label: 'Chờ chữ xuất hiện', make: () => ({ type: 'waitFor', target: { text: '' }, timeoutMs: 10_000 }) },
  { key: 'assert', label: 'Kiểm tra chữ có hiển thị', make: () => ({ type: 'assert', target: { text: '' }, visible: true }) },
  { key: 'tapIf', label: 'Nếu thấy chữ thì bấm (popup…)', make: () => ({ type: 'tapIf', target: { text: '' }, timeoutMs: 2000 }) },
  { key: 'text', label: 'Nhập chữ', make: () => ({ type: 'text', text: '' }) },
  { key: 'back', label: 'Phím Back', make: () => ({ type: 'key', code: Key.BACK, name: 'Back' }) },
  { key: 'home', label: 'Phím Home', make: () => ({ type: 'key', code: Key.HOME, name: 'Home' }) },
  { key: 'enter', label: 'Phím Enter', make: () => ({ type: 'key', code: Key.ENTER, name: 'Enter' }) },
  { key: 'recents', label: 'Phím Đa nhiệm', make: () => ({ type: 'key', code: Key.APP_SWITCH, name: 'Đa nhiệm' }) },
  { key: 'screenshot', label: 'Chụp màn hình', make: () => ({ type: 'screenshot' }) },
  { key: 'wifiOff', label: 'Môi trường: tắt Wi-Fi + 4G (test offline)', make: () => ({ type: 'network', wifi: 'off', data: 'off' }) },
  { key: 'wifiOn', label: 'Môi trường: bật lại Wi-Fi + 4G', make: () => ({ type: 'network', wifi: 'on', data: 'on' }) },
  {
    key: 'permission',
    label: 'Môi trường: cấp quyền cho app',
    make: (app) => ({ type: 'permission', pkg: app, permission: 'android.permission.CAMERA', grant: true })
  },
  { key: 'perfStartup', label: 'Hiệu năng: thời gian mở app ≤ … ms', make: () => ({ type: 'perf', metric: 'startup', max: 3000 }) },
  { key: 'perfMemory', label: 'Hiệu năng: RAM ≤ … MB', make: () => ({ type: 'perf', metric: 'memory', max: 300 }) },
  { key: 'perfCpu', label: 'Hiệu năng: CPU trung bình ≤ … %', make: () => ({ type: 'perf', metric: 'cpu', max: 80 }) },
  { key: 'perfJank', label: 'Hiệu năng: khung hình giật ≤ … %', make: () => ({ type: 'perf', metric: 'jank', max: 10 }) },
  { key: 'visual', label: 'So sánh màn hình với ảnh chuẩn', make: () => ({ type: 'visual', name: 'man-hinh-1', tolerance: 1, ignoreBars: true }) },
  {
    key: 'mockError',
    label: 'Giả lập: API / lệnh bị lỗi',
    make: () => ({ type: 'mock', rule: { match: '', kind: 'any', action: 'error', body: '' } })
  },
  {
    key: 'mockStatus',
    label: 'Giả lập: API trả về mã lỗi (vd. 500)',
    make: () => ({ type: 'mock', rule: { match: '', kind: 'http', action: 'status', status: 500, body: '{"error":"server"}' } })
  },
  { key: 'mockDelay', label: 'Giả lập: API / lệnh chậm', make: () => ({ type: 'mock', rule: { match: '', kind: 'any', action: 'delay', delayMs: 5000 } }) },
  { key: 'mockClear', label: 'Bỏ mọi giả lập API', make: () => ({ type: 'mockClear' }) },
  { key: 'reloadWebView', label: 'Tải lại giao diện app (WebView)', make: () => ({ type: 'reloadWebView' }) },
  { key: 'api', label: 'Kiểm tra API / lệnh được gọi', make: () => ({ type: 'api', match: '', kind: 'any', status: 0, timeoutMs: 5000 }) },
  { key: 'apiAbsent', label: 'Kiểm tra KHÔNG gọi API', make: () => ({ type: 'api', match: '', kind: 'any', absent: true, timeoutMs: 3000 }) },
  {
    key: 'httpReq',
    label: 'Gửi API lên máy chủ & kiểm tra',
    make: () => ({ type: 'httpReq', method: 'POST', url: '{{baseUrl}}/api/v1/', useLiveAuth: true, expectStatus: 200, body: '{}' })
  },
  {
    key: 'permCheck',
    label: 'Kiểm tra quyền đang cấp / từ chối',
    make: (app) => ({ type: 'permCheck', pkg: app, permission: 'android.permission.RECORD_AUDIO', expect: 'granted' })
  },
  { key: 'permRevokeAll', label: 'Thu hồi tất cả quyền (như mới cài)', make: (app) => ({ type: 'permRevokeAll', pkg: app }) },
  { key: 'appop', label: 'Đặt quyền đặc biệt (appops)', make: (app) => ({ type: 'appop', pkg: app, op: 'SYSTEM_ALERT_WINDOW', mode: 'allow' }) },
  { key: 'deeplink', label: 'Mở đường dẫn (deep link / URL)', make: () => ({ type: 'deeplink', url: '' }) },
  { key: 'otp', label: 'Chờ mã OTP (SMS / thông báo) rồi điền', make: () => ({ type: 'otp', timeoutMs: 60000 }) },
  { key: 'mockFile', label: 'Giả lập: phát lại API đã ghi (file)', make: () => ({ type: 'mockFile', path: '' }) },
  { key: 'shell', label: 'Lệnh adb shell', make: () => ({ type: 'shell', cmd: '' }) }
]

const PERMISSIONS = [
  'CAMERA',
  'RECORD_AUDIO',
  'ACCESS_FINE_LOCATION',
  'ACCESS_COARSE_LOCATION',
  'READ_CONTACTS',
  'READ_EXTERNAL_STORAGE',
  'WRITE_EXTERNAL_STORAGE',
  'POST_NOTIFICATIONS',
  'READ_PHONE_STATE',
  'CALL_PHONE',
  'READ_CALENDAR'
].map((p) => `android.permission.${p}`)

const mb = (b: number): string => (!Number.isFinite(b) ? '0 MB' : b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`)

/** Shows how much disk the reports use and deletes old run folders on request. */
function ReportsCleaner() {
  const [stats, setStats] = useState<{ count: number; bytes: number } | null>(null)
  const [days, setDays] = useState(30)
  const [msg, setMsg] = useState('')
  const refresh = (): void => void window.api.automation.reportStats().then(setStats)
  useEffect(refresh, [])
  if (!stats) return null
  const clean = async (): Promise<void> => {
    if (!(await ask(`Xóa vĩnh viễn các báo cáo (kèm video, ảnh) cũ hơn ${days} ngày?`, { danger: true, ok: 'Xóa báo cáo' }))) return
    const r = await window.api.automation.cleanReports(days)
    setMsg(r.deleted ? `Đã xóa ${r.deleted} báo cáo, giải phóng ${mb(r.freed)}` : 'Không có báo cáo nào cũ hơn mốc này')
    refresh()
  }
  return (
    <span className="reports-cleaner">
      <span className="muted">{stats.count ?? 0} báo cáo · {mb(stats.bytes)}</span>
      <button className="iconbtn sm-btn" onClick={clean} title="Xóa vĩnh viễn các báo cáo (kèm video, ảnh) cũ hơn số ngày bên cạnh">
        <Trash2 size={12} /> Dọn báo cáo cũ hơn
      </button>
      <select className="input sm" value={days} onChange={(e) => setDays(+e.target.value)} aria-label="Số ngày">
        {[1, 7, 14, 30, 90].map((d) => (
          <option key={d} value={d}>{d} ngày</option>
        ))}
      </select>
      {msg && <span className="ok">{msg}</span>}
    </span>
  )
}

const RESULT_VI: Record<string, string> = { passed: 'ĐẠT', failed: 'LỖI', crashed: 'CRASH', stopped: 'ĐÃ DỪNG' }

/** One line saying what a run will record and do, so the collapsed options box is still honest. */
function optSummary(o: RunOptions): string {
  const rec = [o.recordVideo && 'video', o.webErrors && 'lỗi trang web', o.captureApi !== false && 'API', o.measurePerf !== false && 'hiệu năng'].filter(Boolean)
  const parts = [rec.length ? `Ghi vào báo cáo: ${rec.join(', ')}` : 'Không ghi thêm gì vào báo cáo']
  if ((o.fresh ?? 'off') !== 'off') parts.push(`Trước khi chạy: ${FRESH_LABEL[o.fresh!].toLowerCase()}`)
  if ((o.freshPerms ?? 'keep') !== 'keep') parts.push(`Quyền: ${FRESH_PERMS_LABEL[o.freshPerms!].toLowerCase()}`)
  return parts.join(' · ')
}

export function AutomationPanel({ serial }: { serial: string }) {
  const auto = useAutoState()
  const name = useAppName()
  const [script, setScriptState] = useState<Script>(() => loadJson('autoScript', emptyScript()))
  const [path, setPath] = useState<string | null>(() => localStorage.getItem('autoPath'))
  const [dirty, setDirty] = useState(false)
  const [opts, setOptsState] = useState<RunOptions>(() => loadJson('autoOpts', DEFAULT_RUN_OPTIONS))
  const [running, setRunning] = useState(false)
  const [states, setStates] = useState<Record<number, StepState>>({})
  const [iteration, setIteration] = useState<{ cur: number; total: number } | null>(null)
  const [webCount, setWebCount] = useState(0)
  const [log, setLog] = useState<LogLine[]>([])
  const [reports, setReports] = useState<{ path: string; title: string; bug?: string }[]>([])
  const [copied, setCopied] = useState<string | null>(null)
  const [picked, setPicked] = useState<UiNode | null>(null)
  const [inspectBusy, setInspectBusy] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [tab, setTab] = useTab<'script' | 'suite' | 'manual' | 'explore'>('autoTab', ['script', 'suite', 'manual', 'explore'])
  // A script that has no steps yet is for the app under test; one with steps keeps its own app.
  const target = useTarget()
  useEffect(() => {
    if (target.pkg && !script.steps.length && script.app !== target.pkg) setScriptState((s) => ({ ...s, app: target.pkg }))
  }, [target.pkg, script.steps.length, script.app])
  const [showInfo, setShowInfo] = useState(false)
  const [optsOpen, setOptsOpen] = useState(() => localStorage.getItem("autoOptsOpen") === "1")

  /* ------------------------------------------------------------ saving */

  // Scripts save themselves a moment after every change, and before another one is opened.
  const latest = useRef({ script, path, dirty })
  latest.current = { script, path, dirty }
  const saving = useRef<Promise<void>>(Promise.resolve())
  const flush = (): Promise<void> => {
    saving.current = saving.current.then(async () => {
      const { script: s, path: at, dirty: changed } = latest.current
      if (!changed || !s.steps.length) return
      const p = await window.api.automation.autosave(s, at)
      localStorage.setItem('autoPath', p)
      if (latest.current.path === at) latest.current.path = p
      setPath((cur) => (cur === at ? p : cur))
      // Changed again while writing: the next round saves that.
      if (latest.current.script === s) {
        latest.current.dirty = false
        setDirty(false)
      }
      setSaveError('')
    }).catch((e: Error) => setSaveError(e.message))
    return saving.current
  }
  const [saveError, setSaveError] = useState('')
  useEffect(() => {
    if (!dirty || !script.steps.length) return
    const t = setTimeout(() => void flush(), 1200)
    return () => clearTimeout(t)
  }, [dirty, script]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => void flush(), []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Load a saved script here (from the list, or "Sửa" in the suite). */
  const editFromSuite = async (p: string): Promise<void> => {
    await flush()
    try {
      const s = await window.api.automation.load(p)
      setScriptState({ ...emptyScript(), ...s })
      localStorage.setItem('autoScript', JSON.stringify(s))
      setPath(p)
      localStorage.setItem('autoPath', p)
      setDirty(false)
      setStates({})
      setTab('script')
    } catch (e) {
      pushLog('error', (e as Error).message)
    }
  }
  const listRef = useRef<HTMLDivElement>(null)

  const setScript = (fn: (s: Script) => Script): void => {
    setScriptState((s) => {
      const n = fn(s)
      localStorage.setItem('autoScript', JSON.stringify(n))
      return n
    })
    setDirty(true)
  }
  const setOpts = (o: RunOptions): void => {
    localStorage.setItem('autoOpts', JSON.stringify(o))
    setOptsState(o)
  }
  const pushLog = (level: LogLine['level'], message: string): void =>
    setLog((l) => [...l.slice(-199), { level, message, at: new Date().toLocaleTimeString('vi-VN') }])

  // Leaving the panel ends recording / inspecting.
  useEffect(() => () => autoStore.set({ recording: false, inspecting: false, highlight: null, maskEdit: null }), [])

  // Ignore-regions drawn on the screen for a visual step.
  useEffect(
    () =>
      onMasksDone((index, masks) => {
        if (!masks) return
        setScript((s) => ({
          ...s,
          steps: s.steps.map((st, k) => (k === index && st.type === 'visual' ? { ...st, masks: masks.length ? masks : undefined } : st))
        }))
      }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  )

  /* ------------------------------------------------------------ recording */

  const lastAction = useRef(0)
  const actionCount = useRef(0)
  const dumpCache = useRef<{ nodes: UiNode[]; token: number } | null>(null)
  const dumpTimer = useRef(0)
  /** A fresh screen dump is available: the next tap will be tied to an element. */
  const [targetsReady, setTargetsReady] = useState(false)
  /** Texts of the screen recording started on: the closing check must be about something new. */
  const startTexts = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!auto.recording) return
    // Keep a fresh UI dump between actions so taps can be tied to an element (id/text),
    // which makes replays robust to layout shifts. A dump takes ~2 s, so very quick
    // successive taps are recorded by position only.
    const scheduleDump = (): void => {
      clearTimeout(dumpTimer.current)
      const token = actionCount.current
      dumpTimer.current = window.setTimeout(async () => {
        try {
          const d = await window.api.automation.dumpUi(serial)
          if (token === actionCount.current) {
            dumpCache.current = { nodes: d.nodes, token }
            startTexts.current ??= textsOf(d.nodes)
            setTargetsReady(true)
          }
        } catch {
          /* secure screen or busy — positions only */
        }
      }, 600)
    }
    lastAction.current = performance.now()
    dumpCache.current = null
    setTargetsReady(false)
    // Warm-up: a WebView builds its accessibility tree only after the first dump, so read
    // the screen once (result ignored) before taking the dump used for the first tap.
    const startToken = actionCount.current
    void window.api.automation
      .dumpUi(serial)
      .catch(() => null)
      .then(() => {
        if (actionCount.current === startToken) scheduleDump()
      })
    const off = onRecord((raw) => {
      let step = raw
      const cache = dumpCache.current
      if ((step.type === 'tap' || step.type === 'longpress') && cache && cache.token === actionCount.current) {
        const n = nodeAt(cache.nodes, step.x, step.y)
        const sel = n ? selectorFor(n) : undefined
        if (sel) step = { ...step, target: sel }
      }
      const now = performance.now()
      const gap = now - lastAction.current
      lastAction.current = now
      actionCount.current++
      dumpCache.current = null
      setTargetsReady(false)
      setScript((s) => ({ ...s, steps: appendRecorded(s.steps, step, gap) }))
      scheduleDump()
    })
    return () => {
      off()
      clearTimeout(dumpTimer.current)
    }
  }, [auto.recording, serial])

  /* ------------------------------------------------------------ inspector */

  useEffect(
    () =>
      onInspect(async (x, y) => {
        setInspectBusy(true)
        try {
          const d = await window.api.automation.dumpUi(serial)
          const n = nodeAt(d.nodes, x, y)
          setPicked(n)
          autoStore.set({ highlight: n?.b ?? null })
          if (!n) pushLog('warn', 'Không có phần tử nào có chữ / id / mô tả tại điểm đó')
        } catch (e) {
          pushLog('error', `Không đọc được màn hình: ${(e as Error).message}`)
        } finally {
          setInspectBusy(false)
        }
      }),
    [serial]
  )

  /* ---------------------------------------------------------- run events */

  useEffect(
    () =>
      window.api.automation.onEvent((e: RunEvent) => {
        switch (e.kind) {
          case 'start':
            setIteration({ cur: 1, total: e.repeat })
            setWebCount(0)
            break
          case 'step':
            if (e.index === 0 && e.state === 'running') {
              setStates({})
              setIteration((it) => (it ? { ...it, cur: e.iteration + 1 } : it))
            }
            setStates((s) => ({ ...s, [e.index]: { state: e.state, message: e.message } }))
            if (e.state === 'running')
              listRef.current?.querySelector(`[data-i="${e.index}"]`)?.scrollIntoView({ block: 'nearest' })
            break
          case 'log':
            pushLog(e.level, e.message)
            break
          case 'webError':
            setWebCount((c) => c + 1)
            pushLog(e.error.kind === 'network' ? 'warn' : 'error', `[${e.error.kind === 'network' ? 'Mạng' : 'JS'}] ${e.error.message}${e.error.step ? ` (bước ${e.error.step})` : ''}`)
            break
          case 'report':
            setReports((r) => [{ path: e.path, title: e.title, bug: e.bug }, ...r].slice(0, 20))
            break
          case 'end':
            pushLog(e.result === 'passed' ? 'ok' : e.result === 'stopped' ? 'warn' : 'error', `${RESULT_VI[e.result] ?? e.result}: ${e.message}`)
            break
        }
      }),
    []
  )

  /* ------------------------------------------------------------- actions */

  const insert = (step: Step): void => {
    setScript((s) => {
      const steps = [...s.steps]
      const at = selected !== null && selected < steps.length ? selected + 1 : steps.length
      steps.splice(at, 0, step)
      setSelected(at)
      return { ...s, steps }
    })
  }
  const insertTemplate = (t: Template): void => {
    const made = t.make(script.app)
    setScript((s) => {
      const steps = [...s.steps]
      const at = selected !== null && selected < steps.length ? selected + 1 : steps.length
      steps.splice(at, 0, ...made)
      setSelected(at)
      return { ...s, steps }
    })
    void tell(`${t.title}\n\nĐã chèn ${made.length} bước.\n${t.after}${script.app ? '' : '\n\nLưu ý: kịch bản chưa chọn app nên các bước cần tên app đang để trống — hãy chọn app ở phần thông tin kịch bản.'}`, { title: 'Đã chèn mẫu' })
  }
  const updateStep = (i: number, patch: Partial<Step>): void =>
    setScript((s) => ({ ...s, steps: s.steps.map((st, k) => (k === i ? ({ ...st, ...patch } as Step) : st)) }))
  const updateTarget = (i: number, patch: Partial<Selector>): void =>
    setScript((s) => ({
      ...s,
      steps: s.steps.map((st, k) => (k === i && 'target' in st && st.target ? ({ ...st, target: { ...st.target, ...patch } } as Step) : st))
    }))
  const move = (i: number, d: -1 | 1): void =>
    setScript((s) => {
      const j = i + d
      if (j < 0 || j >= s.steps.length) return s
      const steps = [...s.steps]
      ;[steps[i], steps[j]] = [steps[j], steps[i]]
      setSelected(j)
      return { ...s, steps }
    })
  const duplicate = (i: number): void =>
    setScript((s) => {
      const steps = [...s.steps]
      steps.splice(i + 1, 0, structuredClone(steps[i]))
      setSelected(i + 1)
      return { ...s, steps }
    })
  const remove = (i: number): void => {
    setScript((s) => ({ ...s, steps: s.steps.filter((_, k) => k !== i) }))
    setSelected(null)
  }

  const run = async (): Promise<void> => {
    if (!script.steps.length) return
    const risky = destructiveSteps(script)
    const freshWarn = script.app ? freshRisk(opts.fresh, opts.freshPerms) : null
    if (freshWarn) risky.unshift(`Trước khi chạy: ${freshWarn} (${script.app})`)
    if (risky.length && !(await ask(`Kịch bản có ${risky.length} bước sẽ THAY ĐỔI dữ liệu / thiết lập trên điện thoại:\n\n${risky.join('\n')}`, { title: 'Chạy kịch bản', danger: true, ok: 'Vẫn chạy' }))) return
    autoStore.set({ recording: false, inspecting: false, highlight: null, running: true, runOn: [serial], unlocked: false })
    setRunning(true)
    setStates({})
    setLog([])
    try {
      await window.api.automation.run(serial, script, opts)
    } catch (e) {
      pushLog('error', (e as Error).message)
    } finally {
      setRunning(false)
      autoStore.set({ running: false, unlocked: false })
    }
  }

  /** A copy somewhere else (to send to a colleague…); ADB Kit keeps working on its own file. */
  const saveCopy = async (): Promise<void> => {
    const p = await window.api.automation.save(script, null)
    if (p) pushLog('ok', `Đã lưu một bản vào ${p}`)
  }
  const open = async (): Promise<void> => {
    await flush()
    try {
      const r = await window.api.automation.open()
      if (!r) return
      setScriptState({ ...emptyScript(), ...r.script })
      localStorage.setItem('autoScript', JSON.stringify(r.script))
      setPath(r.path)
      localStorage.setItem('autoPath', r.path)
      setDirty(false)
      setStates({})
    } catch (e) {
      pushLog('error', (e as Error).message)
    }
  }
  const newScript = async (): Promise<void> => {
    await flush()
    const fresh = { ...emptyScript(), app: target.pkg || script.app }
    setScriptState(fresh)
    localStorage.setItem('autoScript', JSON.stringify(fresh))
    setPath(null)
    localStorage.removeItem('autoPath')
    setDirty(false)
    setStates({})
    setSelected(null)
  }

  const addFromPicked = (kind: 'tap' | 'tapIf' | 'waitFor' | 'assert' | 'gone'): void => {
    if (!picked) return
    const target = selectorFor(picked)
    const x = Math.round(((picked.b[0] + picked.b[2]) / 2) * 1000) / 1000
    const y = Math.round(((picked.b[1] + picked.b[3]) / 2) * 1000) / 1000
    if (kind === 'tap') insert({ type: 'tap', x, y, target })
    else if (!target) pushLog('warn', 'Phần tử này không có chữ / id / mô tả để tìm')
    else if (kind === 'tapIf') insert({ type: 'tapIf', target, timeoutMs: 2000 })
    else if (kind === 'waitFor') insert({ type: 'waitFor', target, timeoutMs: 10_000 })
    else insert({ type: 'assert', target, visible: kind === 'assert' })
  }

  const [recBusy, setRecBusy] = useState('')
  const startRecord = async (): Promise<void> => {
    startTexts.current = null
    const app = script.app || target.pkg
    if (!script.steps.length && app) {
      // Begin where every replay begins: the app's first screen.
      setRecBusy('Đang mở app từ đầu…')
      const at = new Date()
      const name = script.name === emptyScript().name ? `${app.split('.').pop()} ${at.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }).replace('/', '-')} ${at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h')}` : script.name
      setScript((s) => ({ ...s, app, name, steps: [{ type: 'stopApp', pkg: app }, { type: 'launch', pkg: app, clear: false }] }))
      await window.api.apps.restart(serial, app).catch((e: Error) => pushLog('warn', `Chưa mở được app: ${e.message}`))
      setRecBusy('')
    }
    autoStore.set({ recording: true, inspecting: false, highlight: null })
  }
  /** Stop, and end the script with a check that the flow really got to the last screen. */
  const stopRecord = async (): Promise<void> => {
    autoStore.set({ recording: false, inspecting: false, highlight: null })
    const steps = latest.current.script.steps
    const acted = steps.some((s) => s.type === 'tap' || s.type === 'text' || s.type === 'longpress')
    const last = steps[steps.length - 1]
    if (!acted || last?.type === 'assert' || last?.type === 'waitFor') return
    setRecBusy('Đang thêm bước kiểm tra cuối…')
    try {
      const d = await window.api.automation.dumpUi(serial)
      const typed = steps.flatMap((s) => (s.type === 'text' ? [s.text] : []))
      const found = finalCheck(d.nodes, latest.current.script.app, startTexts.current ?? new Set(), typed)
      if (found) {
        setScript((s) => ({ ...s, steps: [...s.steps, { type: 'waitFor', target: found, timeoutMs: 15_000 }] }))
        pushLog('ok', `Đã tự thêm bước kiểm tra cuối: phải thấy ${selectorLabel(found)}. Không đúng ý thì xóa hoặc sửa bước đó.`)
      } else pushLog('info', 'Màn hình cuối không có chữ nào mới để tự kiểm tra. Bấm “Soi phần tử” rồi chọn thứ cần thấy.')
    } catch {
      pushLog('info', 'Chưa đọc được màn hình cuối nên chưa thêm bước kiểm tra. Bấm “Soi phần tử” để thêm.')
    } finally {
      setRecBusy('')
    }
  }
  const toggleRecord = (): void => void (auto.recording ? stopRecord() : startRecord())
  const toggleInspect = (): void => {
    autoStore.set({ inspecting: !auto.inspecting, recording: false, highlight: null })
    setPicked(null)
  }

  /* ------------------------------------------------------------------ ui */

  const stop = (e: React.SyntheticEvent): void => e.stopPropagation()

  /** Editor for a step's element selector: text (or description) + match mode. */
  const targetFields = (i: number, t: Selector): React.ReactNode => {
    const editsDesc = !t.text && !!t.desc
    return (
      <>
        <input
          className="input sm grow"
          value={(editsDesc ? t.desc : t.text) ?? ''}
          placeholder={editsDesc ? 'mô tả (content-desc)' : 'chữ trên màn hình'}
          onClick={stop}
          onChange={(e) => updateTarget(i, editsDesc ? { desc: e.target.value || undefined } : { text: e.target.value || undefined })}
        />
        <select
          className="input sm"
          value={t.match ?? 'exact'}
          title="Cách so khớp chữ"
          onClick={stop}
          onChange={(e) => updateTarget(i, { match: e.target.value as MatchMode })}
        >
          <option value="exact">giống hệt</option>
          <option value="contains">có chứa</option>
          <option value="prefix">bắt đầu bằng</option>
        </select>
        {t.id && (
          <span className="chip" title={t.id}>
            #{t.id.split(':id/').pop()}
            <button className="chip-x" title="Bỏ id (chỉ tìm theo chữ)" onClick={(e) => { e.stopPropagation(); updateTarget(i, { id: undefined }) }}>×</button>
          </span>
        )}
      </>
    )
  }

  const field = (i: number, s: Step): React.ReactNode => {
    switch (s.type) {
      case 'wait':
        return <input className="input sm" type="number" min={0} step={100} value={s.ms} onClick={stop} onChange={(e) => updateStep(i, { ms: +e.target.value })} />
      case 'text':
        return <input className="input sm grow" value={s.text} placeholder="chữ cần nhập" onClick={stop} onChange={(e) => updateStep(i, { text: e.target.value })} />
      case 'tap':
      case 'longpress':
        return s.target ? targetFields(i, s.target) : null
      case 'tapIf':
      case 'waitFor':
        return (
          <>
            {targetFields(i, s.target)}
            <input
              className="input sm num"
              type="number"
              min={0}
              step={s.type === 'tapIf' ? 0.5 : 1}
              value={s.timeoutMs / 1000}
              title="Chờ tối đa (giây)"
              onClick={stop}
              onChange={(e) => updateStep(i, { timeoutMs: Math.round(+e.target.value * 1000) })}
            />
            <span className="muted">giây</span>
          </>
        )
      case 'assert':
        return (
          <>
            {targetFields(i, s.target)}
            <select className="input sm" value={s.visible ? '1' : '0'} onClick={stop} onChange={(e) => updateStep(i, { visible: e.target.value === '1' })}>
              <option value="1">có hiển thị</option>
              <option value="0">không hiển thị</option>
            </select>
          </>
        )
      case 'launch':
        return (
          <>
            <PackagePicker serial={serial} className="sm grow" value={s.pkg} placeholder="package" onChange={(p) => updateStep(i, { pkg: p })} />
            <label className="check" onClick={stop} title="pm clear — XÓA toàn bộ dữ liệu của app">
              <input type="checkbox" checked={s.clear} onChange={(e) => updateStep(i, { clear: e.target.checked })} /> xóa dữ liệu
            </label>
          </>
        )
      case 'stopApp':
        return <PackagePicker serial={serial} className="sm grow" value={s.pkg} placeholder="package" onChange={(p) => updateStep(i, { pkg: p })} />
      case 'appState':
        return <StateStepFields serial={serial} pkg={s.pkg} name={s.name} launch={s.launch} onChange={(patch) => updateStep(i, patch)} />
      case 'network': {
        const sel = (k: 'wifi' | 'data', label: string): React.ReactNode => (
          <label className="field-inline" onClick={stop}>
            {label}
            <select className="input sm" value={s[k] ?? ''} onChange={(e) => updateStep(i, { [k]: e.target.value || undefined } as Partial<Step>)}>
              <option value="">giữ nguyên</option>
              <option value="on">bật</option>
              <option value="off">tắt</option>
            </select>
          </label>
        )
        return (
          <>
            {sel('wifi', 'Wi-Fi')}
            {sel('data', '4G/5G')}
          </>
        )
      }
      case 'permission':
        return (
          <>
            <select className="input sm" value={s.grant ? '1' : '0'} onClick={stop} onChange={(e) => updateStep(i, { grant: e.target.value === '1' })}>
              <option value="1">cấp</option>
              <option value="0">thu hồi</option>
            </select>
            <select className="input sm" value={s.permission} onClick={stop} onChange={(e) => updateStep(i, { permission: e.target.value })}>
              {(PERMISSIONS.includes(s.permission) ? PERMISSIONS : [s.permission, ...PERMISSIONS]).map((p) => (
                <option key={p} value={p}>{p.replace('android.permission.', '')}</option>
              ))}
            </select>
            <PackagePicker serial={serial} className="sm grow" value={s.pkg} placeholder="package" onChange={(p) => updateStep(i, { pkg: p })} />
          </>
        )
      case 'mockFile':
        return (
          <>
            <span className="muted mono" title={s.path}>{s.path ? s.path.split(/[\\/]/).pop() : 'chưa chọn file'}</span>
            <button
              className="iconbtn"
              onClick={async (e) => {
                stop(e)
                const p = await window.api.net.openMockSet()
                if (p) updateStep(i, { path: p.path })
              }}
            >
              Chọn file…
            </button>
          </>
        )
      case 'otp':
        return (
          <>
            <span className="muted">Chờ tối đa</span>
            <input
              className="input sm num"
              type="number"
              min={5}
              value={s.timeoutMs / 1000}
              onClick={stop}
              onChange={(e) => updateStep(i, { timeoutMs: Math.round(Math.max(5, +e.target.value) * 1000) })}
            />
            <span className="muted">giây — chạm vào ô nhập mã trước bước này</span>
          </>
        )
      case 'deeplink':
        return <input className="input sm grow" value={s.url} placeholder="myapp://screen/123 hoặc https://…" onClick={stop} onChange={(e) => updateStep(i, { url: e.target.value })} />
      case 'api':
        return (
          <div className="step-f-stack" onClick={stop}>
            <div className="step-f-row">
              <select className="input sm" value={s.kind ?? 'any'} onChange={(e) => updateStep(i, { kind: e.target.value as 'any' })} title="Loại lời gọi">
                <option value="any">HTTP hoặc lệnh</option>
                <option value="http">HTTP</option>
                <option value="ipc">lệnh Tauri</option>
              </select>
              {!s.absent && (
                <select className="input sm mono" value={s.method ?? ''} onChange={(e) => updateStep(i, { method: e.target.value || undefined })} title="Phương thức HTTP">
                  <option value="">mọi method</option>
                  {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'invoke'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              )}
              <input
                className="input sm grow mono"
                value={s.match}
                placeholder="Đường dẫn URL / lệnh chứa… (VD: /api/v1/login, plugin:sql|select)"
                onChange={(e) => updateStep(i, { match: e.target.value })}
              />
            </div>
            {!s.absent && (
              <div className="step-f-row">
                <input
                  className="input sm grow"
                  value={s.bodyContains ?? ''}
                  placeholder="Kết quả phản hồi phải chứa chữ…"
                  onChange={(e) => updateStep(i, { bodyContains: e.target.value || undefined })}
                />
                <input
                  className="input sm grow mono"
                  value={s.jsonField ?? ''}
                  placeholder="Kiểm tra JSON (VD: code=00, data.status=ACTIVE, data.items.length>0)"
                  title="Kiểm tra trường JSON trong phản hồi (VD: code=00, data.status=ACTIVE, data.items.length>0)"
                  onChange={(e) => updateStep(i, { jsonField: e.target.value || undefined })}
                />
              </div>
            )}
            <div className="step-f-row">
              {!s.absent && (
                <>
                  <label className="field-inline" title="HTTP Status mong muốn (0 = mọi kết quả 2xx thành công)">
                    Status
                    <input
                      className="input sm num"
                      type="number"
                      min={0}
                      value={s.status ?? 0}
                      onChange={(e) => updateStep(i, { status: +e.target.value || 0 })}
                    />
                  </label>
                  <label className="field-inline" title="Thời gian phản hồi tối đa (ms) — để trống nếu không giới hạn">
                    Phản hồi ≤
                    <input
                      className="input sm num"
                      type="number"
                      min={0}
                      step={100}
                      value={s.maxMs ?? ''}
                      placeholder="không giới hạn"
                      onChange={(e) => updateStep(i, { maxMs: +e.target.value || undefined })}
                    />
                    ms
                  </label>
                </>
              )}
              <label className="field-inline" title="Chờ tối đa bao nhiêu giây để bắt được lời gọi này">
                Chờ tối đa
                <input
                  className="input sm num"
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={s.timeoutMs / 1000}
                  onChange={(e) => updateStep(i, { timeoutMs: Math.round(+e.target.value * 1000) })}
                />
                giây
              </label>
            </div>
          </div>
        )
      case 'httpReq':
        return (
          <div className="step-f-stack" onClick={stop}>
            <div className="step-f-row">
              <select className="input sm mono" value={s.method} onChange={(e) => updateStep(i, { method: e.target.value })}>
                {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <input
                className="input sm grow mono"
                value={s.url}
                placeholder="URL đầy đủ: https://... hoặc {{baseUrl}}/api/..."
                onChange={(e) => updateStep(i, { url: e.target.value })}
              />
              <label className="check" title="Tự động đính kèm Authorization / Cookie mới nhất bắt được từ điện thoại trong lúc chạy">
                <input type="checkbox" checked={s.useLiveAuth !== false} onChange={(e) => updateStep(i, { useLiveAuth: e.target.checked })} /> lấy Token từ máy
              </label>
            </div>
            <textarea
              className="input mono step-f-textarea"
              rows={3}
              value={s.body ?? ''}
              placeholder={'Dữ liệu Body JSON gửi lên (VD: {"username": "test", "otp": "{{otp}}"})\nĐể trống nếu là GET'}
              onChange={(e) => updateStep(i, { body: e.target.value })}
              spellCheck={false}
            />
            <div className="step-f-row">
              <input
                className="input sm grow mono"
                value={s.expectBody ?? ''}
                placeholder="Kiểm tra phản hồi: VD code=00, data.length>0 hoặc chữ cần có trong Body"
                title="Kiểm tra trường JSON (code=00, data.length>0) hoặc chữ trong phản hồi"
                onChange={(e) => updateStep(i, { expectBody: e.target.value || undefined })}
              />
              <label className="field-inline" title="HTTP status kỳ vọng (0 = mọi 2xx)">
                Status
                <input
                  className="input sm num"
                  type="number"
                  min={0}
                  value={s.expectStatus ?? 0}
                  onChange={(e) => updateStep(i, { expectStatus: +e.target.value || 0 })}
                />
              </label>
              <label className="field-inline" title="Thời gian phản hồi tối đa (ms)">
                Phản hồi ≤
                <input
                  className="input sm num"
                  type="number"
                  min={0}
                  step={100}
                  value={s.maxMs ?? ''}
                  placeholder="ms"
                  onChange={(e) => updateStep(i, { maxMs: +e.target.value || undefined })}
                />
                ms
              </label>
            </div>
          </div>
        )
      case 'perf':
        return (
          <>
            <select className="input sm" value={s.metric} onClick={stop} onChange={(e) => updateStep(i, { metric: e.target.value as 'startup' })}>
              {(Object.keys(PERF_LABEL) as (keyof typeof PERF_LABEL)[]).map((k) => (
                <option key={k} value={k}>{PERF_LABEL[k]}</option>
              ))}
            </select>
            <label className="field-inline" onClick={stop}>
              ≤ <input className="input sm num" type="number" min={0} value={s.max} onChange={(e) => updateStep(i, { max: +e.target.value })} /> {PERF_UNIT[s.metric]}
            </label>
          </>
        )
      case 'visual':
        return (
          <>
            <input className="input sm grow" value={s.name} placeholder="tên ảnh chuẩn" onClick={stop} onChange={(e) => updateStep(i, { name: e.target.value })} />
            <label className="field-inline" onClick={stop} title="Tỉ lệ điểm ảnh được phép khác (%)">
              lệch ≤
              <input className="input sm num" type="number" min={0} max={100} step={0.5} value={s.tolerance} onChange={(e) => updateStep(i, { tolerance: +e.target.value })} />%
            </label>
            <label className="check" onClick={stop} title="Bỏ qua thanh trạng thái (giờ, pin) và thanh điều hướng">
              <input type="checkbox" checked={s.ignoreBars} onChange={(e) => updateStep(i, { ignoreBars: e.target.checked })} /> bỏ qua thanh trạng thái
            </label>
            <button
              className={`iconbtn ${auto.maskEdit?.index === i ? 'on' : ''}`}
              title="Khoanh trên màn hình điện thoại các vùng hay thay đổi (ngày giờ, lời chào…) để không so sánh"
              onClick={(e) => {
                e.stopPropagation()
                autoStore.set({ maskEdit: { index: i, masks: s.masks ?? [] }, recording: false, inspecting: false, highlight: null })
              }}
            >
              Vùng bỏ qua ({s.masks?.length ?? 0})
            </button>
          </>
        )
      case 'mock': {
        const r = s.rule
        const setRule = (patch: Partial<MockRule>): void => updateStep(i, { rule: { ...r, ...patch } })
        return (
          <div className="step-f-stack" onClick={stop}>
            <div className="step-f-row">
              <select className="input sm" value={r.kind} onChange={(e) => setRule({ kind: e.target.value as MockRule['kind'] })}>
                <option value="any">HTTP hoặc lệnh</option>
                <option value="http">HTTP</option>
                <option value="ipc">lệnh Tauri</option>
              </select>
              <input className="input sm grow mono" value={r.match} placeholder="Đường dẫn URL / lệnh cần giả lập…" onChange={(e) => setRule({ match: e.target.value })} />
            </div>
            <div className="step-f-row">
              <select className="input sm" value={r.action} onChange={(e) => setRule({ action: e.target.value as MockRule['action'] })}>
                <option value="error">lỗi / mất mạng</option>
                <option value="status">trả về status</option>
                <option value="delay">chậm</option>
              </select>
              {r.action === 'status' && (
                <label className="field-inline">
                  Status
                  <input className="input sm num" type="number" min={100} max={599} value={r.status ?? 500} title="HTTP status" onChange={(e) => setRule({ status: +e.target.value })} />
                </label>
              )}
              {r.action === 'delay' ? (
                <label className="field-inline">
                  Trễ
                  <input className="input sm num" type="number" min={0} step={0.5} value={(r.delayMs ?? 0) / 1000} onChange={(e) => setRule({ delayMs: Math.round(+e.target.value * 1000) })} /> giây
                </label>
              ) : (
                <input
                  className="input sm grow mono"
                  value={r.body ?? ''}
                  placeholder={r.action === 'error' ? 'Thông báo lỗi trả về…' : 'Nội dung JSON / Body trả về…'}
                  onChange={(e) => setRule({ body: e.target.value })}
                />
              )}
            </div>
          </div>
        )
      }
      case 'permCheck':
        return (
          <>
            <select className="input sm" value={s.permission} onClick={stop} onChange={(e) => updateStep(i, { permission: e.target.value })}>
              {(PERMISSIONS.includes(s.permission) ? PERMISSIONS : [s.permission, ...PERMISSIONS]).map((p) => (
                <option key={p} value={p}>{p.replace('android.permission.', '')}</option>
              ))}
            </select>
            <select className="input sm" value={s.expect} onClick={stop} onChange={(e) => updateStep(i, { expect: e.target.value as 'granted' })}>
              <option value="granted">đang được cấp</option>
              <option value="denied">bị từ chối</option>
            </select>
            <PackagePicker serial={serial} className="sm grow" value={s.pkg} placeholder="package" onChange={(p) => updateStep(i, { pkg: p })} />
          </>
        )
      case 'permRevokeAll':
        return <PackagePicker serial={serial} className="sm grow" value={s.pkg} placeholder="package" onChange={(p) => updateStep(i, { pkg: p })} />
      case 'appop':
        return (
          <>
            <select className="input sm" value={s.op} onClick={stop} onChange={(e) => updateStep(i, { op: e.target.value })}>
              {['SYSTEM_ALERT_WINDOW', 'REQUEST_INSTALL_PACKAGES', 'SCHEDULE_EXACT_ALARM', 'WRITE_SETTINGS', 'GET_USAGE_STATS', 'MANAGE_EXTERNAL_STORAGE', 'RUN_ANY_IN_BACKGROUND']
                .concat(['SYSTEM_ALERT_WINDOW', 'REQUEST_INSTALL_PACKAGES', 'SCHEDULE_EXACT_ALARM', 'WRITE_SETTINGS', 'GET_USAGE_STATS', 'MANAGE_EXTERNAL_STORAGE', 'RUN_ANY_IN_BACKGROUND'].includes(s.op) ? [] : [s.op])
                .map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
            </select>
            <select className="input sm" value={s.mode} onClick={stop} onChange={(e) => updateStep(i, { mode: e.target.value as 'allow' })}>
              <option value="allow">cho phép</option>
              <option value="ignore">chặn (ignore)</option>
              <option value="deny">từ chối</option>
              <option value="default">mặc định</option>
            </select>
            <PackagePicker serial={serial} className="sm grow" value={s.pkg} placeholder="package" onChange={(p) => updateStep(i, { pkg: p })} />
          </>
        )
      case 'shell':
        return (
          <div className="step-f-stack" onClick={stop}>
            <div className="step-f-row">
              <input className="input sm grow mono" value={s.cmd} placeholder="Lệnh ADB shell (VD: settings get system screen_off_timeout)" onChange={(e) => updateStep(i, { cmd: e.target.value })} />
              <input
                className="input sm grow"
                value={s.expect ?? ''}
                placeholder="Kết quả trả về phải chứa…"
                onChange={(e) => updateStep(i, { expect: e.target.value || undefined })}
              />
            </div>
          </div>
        )
      case 'screenshot':
        return <input className="input sm grow" value={s.label ?? ''} placeholder="nhãn (không bắt buộc)" onClick={stop} onChange={(e) => updateStep(i, { label: e.target.value })} />
      default:
        return null
    }
  }

  const stateIcon = (st?: StepState): React.ReactNode => {
    if (!st) return <Circle size={12} className="muted-ic" />
    if (st.state === 'running') return <Loader2 size={12} className="spin" />
    if (st.state === 'ok') return <CircleCheck size={12} className="ok" />
    if (st.state === 'warn') return <TriangleAlert size={12} style={{ color: 'var(--warn)' }} />
    return <CircleX size={12} className="bad" />
  }

  const editable = !running && !auto.recording
  const check = (k: keyof RunOptions, label: string, title?: string): React.ReactNode => (
    <label className="check" title={title}>
      <input type="checkbox" checked={!!opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} /> {label}
    </label>
  )

  return (
    <div className="panel wide auto">
      <div className="panel-head">
        <div className="seg">
          <button className={tab === 'script' ? 'on' : ''} onClick={() => setTab('script')}>Kịch bản</button>
          <button className={tab === 'suite' ? 'on' : ''} onClick={() => setTab('suite')}>Bộ test</button>
          <button className={tab === 'manual' ? 'on' : ''} onClick={() => setTab('manual')} title="Test tay theo file KBKT, tự lưu bằng chứng cho mỗi kết quả">Test tay</button>
          <button className={tab === 'explore' ? 'on' : ''} onClick={() => setTab('explore')}>Tự khám phá</button>
        </div>
        {tab === 'script' && (
          <>
            <input
              className="input"
              style={{ flex: 1, minWidth: 80 }}
              value={script.name}
              onChange={(e) => setScript((s) => ({ ...s, name: e.target.value }))}
              title={path ?? 'chưa lưu'}
            />
            {script.steps.length > 0 && (
              <span className={`auto-saved ${saveError ? 'bad' : 'muted'}`} title={saveError || path || ''}>
                {saveError ? 'Chưa lưu được' : dirty ? 'Đang lưu…' : path ? 'Đã tự lưu' : ''}
              </span>
            )}
            <ScriptPicker label={<span className="btn-t">Mở</span>} icon={<FolderOpen size={14} />} title="Chọn trong các kịch bản đã lưu" current={path} disabled={running || auto.recording} onPick={(p) => void editFromSuite(p)} onBrowse={() => void open()} />
            <button className="iconbtn" title="Kịch bản mới (kịch bản đang mở đã được tự lưu)" disabled={running || auto.recording} onClick={() => void newScript()}><FilePlus2 size={14} /> <span className="btn-t">Mới</span></button>
            <button className="iconbtn ghost" title="Lưu một bản sang chỗ khác để gửi người khác" aria-label="Lưu một bản sang chỗ khác" disabled={!script.steps.length} onClick={() => void saveCopy()}><Save size={14} /></button>
          </>
        )}
      </div>

      {tab === 'explore' ? (
        <ExplorePanel serial={serial} />
      ) : tab === 'manual' ? (
        <ManualTestPanel serial={serial} />
      ) : tab === 'suite' ? (
        <SuitePanel serial={serial} opts={opts} currentScriptPath={path} onEditScript={editFromSuite} />
      ) : (
      <>
      <div className="auto-row">
        <PackagePicker
          serial={serial}
          placeholder="App cần test: crash và lỗi của app này sẽ được ghi lại"
          value={script.app}
          onChange={(p) => (script.steps.length ? setScript((s) => ({ ...s, app: p })) : setTarget(p))}
          style={{ flex: 1 }}
        />
        <button className={`iconbtn ${showInfo ? 'on' : ''}`} onClick={() => setShowInfo(!showInfo)} title="Mục đích / Kết quả mong muốn — dùng khi xuất file KBKT" aria-expanded={showInfo}>
          <FileText size={14} /> <span className="btn-t">Thông tin KBKT</span>
        </button>
      </div>
      {showInfo && (
        <div className="auto-row kbkt-info">
          <label className="sfield">
            <span>Mục đích kiểm thử</span>
            <input className="input sm" value={script.purpose ?? ''} placeholder={script.name} onChange={(e) => setScript((s) => ({ ...s, purpose: e.target.value }))} />
          </label>
          <label className="sfield">
            <span>Kết quả mong muốn (để trống = tự sinh từ các bước kiểm tra)</span>
            <textarea className="input sm" rows={2} value={script.expected ?? ''} placeholder={expectedOf(script)} onChange={(e) => setScript((s) => ({ ...s, expected: e.target.value }))} />
          </label>
        </div>
      )}

      <div className="auto-row">
        {running ? (
          <button className="iconbtn danger-solid" onClick={() => void window.api.automation.stop()}>
            <Square size={12} /> Dừng
          </button>
        ) : (
          <button className="iconbtn primary" disabled={!script.steps.length || auto.recording} onClick={run}>
            <Play size={12} /> Chạy
          </button>
        )}
        <button className={`iconbtn ${auto.recording ? 'rec-on' : ''}`} disabled={running || !!recBusy} onClick={toggleRecord} title="Ghi lại các thao tác chạm, vuốt, gõ phím… trên màn hình điện thoại">
          <span className="rec-dot" /> {auto.recording ? 'Dừng ghi' : 'Ghi thao tác'}
        </button>
        <button className={`iconbtn ${auto.inspecting ? 'on' : ''}`} disabled={running} onClick={toggleInspect} title="Bấm vào một phần tử trên màn hình để xem và tạo bước kiểm tra">
          <Crosshair size={13} /> Soi phần tử
        </button>
        <span className="spacer" />
        <button
          className={`iconbtn ${optsOpen ? 'on' : ''}`}
          onClick={() => {
            localStorage.setItem('autoOptsOpen', optsOpen ? '0' : '1')
            setOptsOpen(!optsOpen)
          }}
          aria-expanded={optsOpen}
          title="Quay video, bắt lỗi, đo hiệu năng, trạng thái app trước khi chạy…"
        >
          <SlidersHorizontal size={14} /> <span>Tùy chọn chạy</span><ChevronDown size={13} className={`chev ${optsOpen ? 'up' : ''}`} />
        </button>
        <label className="field-inline" title="Chạy cả kịch bản bao nhiêu lượt">
          Lượt
          <input className="input sm num" type="number" min={1} max={9999} value={opts.repeat} onChange={(e) => setOpts({ ...opts, repeat: Math.max(1, +e.target.value || 1) })} />
        </label>
        <select className="input sm" value={opts.speed} onChange={(e) => setOpts({ ...opts, speed: +e.target.value })} title="Tốc độ các bước chờ đã ghi" aria-label="Tốc độ chạy">
          <option value={2}>chậm ×0.5</option>
          <option value={1}>bình thường</option>
          <option value={0.5}>nhanh ×2</option>
          <option value={0.25}>rất nhanh ×4</option>
        </select>
      </div>
      {!optsOpen && <div className="opt-sum" title="Mở “Tùy chọn chạy” để đổi">{optSummary(opts)}</div>}
      {optsOpen && (
        <div className="opt-box">
          <div className="opt-col">
            <div className="opt-cap">Khi chạy</div>
            {check('smartTargets', 'Tìm lại phần tử khi bấm', 'Trước khi bấm, tìm lại phần tử theo chữ/id (chạy đúng dù giao diện xê dịch)')}
            {opts.smartTargets && check('fastWebFind', 'Đọc nhanh WebView (thử nghiệm)', 'App WebView bản debug: tìm phần tử qua DOM của WebView thay vì đọc cả cây giao diện (~2 giây mỗi lần). Chỉ dùng sau khi vị trí đã khớp với cách đọc thường một lần trong lượt chạy; không khớp thì tự tắt')}
            {check('stopOnCrash', 'Dừng khi crash/ANR')}
            {check('stopOnFailure', 'Dừng khi kiểm tra lỗi')}
          </div>
          <div className="opt-col">
            <div className="opt-cap">Ghi vào báo cáo</div>
            {check('recordVideo', 'Quay video', 'Quay màn hình suốt lần chạy và đính kèm vào báo cáo')}
            {check('webErrors', 'Bắt lỗi trang web trong app', 'Ghi lại lỗi JavaScript và lời gọi hỏng của trang web trong app (cần bản debug)')}
            {opts.webErrors && check('failOnWebErrors', 'Có lỗi JS thì tính là lỗi', 'Đánh dấu lần chạy là LỖI nếu có lỗi JavaScript')}
            {check('captureApi', 'Ghi API', 'Ghi lại mọi API app gọi vào báo cáo; cần cho bước "Kiểm tra API"')}
            {check('measurePerf', 'Đo hiệu năng', 'Đo thời gian mở app, RAM / CPU (mỗi 2 giây) và tỉ lệ khung hình giật; hiện biểu đồ trong báo cáo')}
          </div>
          <div className="opt-col wide">
            <div className="opt-cap">Trạng thái app trước khi chạy</div>
            <div className="opt-fresh">
              <FreshOptions
                fresh={opts.fresh ?? 'off'}
                perms={opts.freshPerms ?? 'keep'}
                app={script.app}
                disabled={running}
                onChange={(fresh, freshPerms) => setOpts({ ...opts, fresh, freshPerms })}
              />
            </div>
            <div className="opt-cap">Nâng cao</div>
            {check('updateBaselines', 'Lưu màn hình hiện tại làm ảnh chuẩn', 'Bước "So sánh màn hình" sẽ LƯU màn hình hiện tại làm ảnh chuẩn mới thay vì so sánh (dùng khi giao diện thay đổi có chủ đích)')}
          </div>
        </div>
      )}

      {recBusy && (
        <div className="auto-meta muted">
          <Loader2 size={11} className="spin" /> {recBusy}
        </div>
      )}
      {auto.recording && (
        <div className="auto-meta">
          {targetsReady ? (
            <span className="ok">✓ Sẵn sàng — lần chạm tiếp theo sẽ được gắn với phần tử trên màn hình</span>
          ) : (
            <span className="muted">
              <Loader2 size={11} className="spin" /> Đang đọc màn hình… (chạm lúc này sẽ chỉ ghi theo tọa độ)
            </span>
          )}
        </div>
      )}
      {iteration && (
        <div className="auto-meta">
          {running ? 'Đang chạy' : 'Lần chạy trước'} — lượt {iteration.cur}/{iteration.total}
          {webCount > 0 && <span className="bad"> · {webCount} lỗi trang web</span>}
        </div>
      )}

      <div className="steps-head">
        <b>{script.steps.length ? `${script.steps.length} bước` : 'Các bước'}</b>
        <span className="muted">{editable && script.steps.length ? 'Bấm vào một bước để sửa nội dung' : ''}</span>
        <span className="spacer" />
        <TemplateMenu disabled={!editable} onPick={insertTemplate} />
        <AddStepMenu
          primary={script.steps.length === 0}
          keys={ADDABLE.map((a) => a.key)}
          iconOf={(k) => {
            const a = ADDABLE.find((x) => x.key === k)
            const Icon = a ? stepIcon(a.make('')) : stepIcon({ type: 'shell', cmd: '' })
            return <Icon size={14} />
          }}
          disabled={!editable}
          onPick={(k) => {
            const a = ADDABLE.find((x) => x.key === k)
            if (a) insert(a.make(script.app))
          }}
        />
      </div>
      <div className="steps" ref={listRef}>
        {script.steps.length === 0 && (
          <div className="steps-empty start">
            <div className="start-title">Bắt đầu một kịch bản</div>
            <div className="start-cards">
              <button className="start-card" disabled={running || !!recBusy} onClick={toggleRecord}>
                <span className="start-ico rec"><span className="rec-dot" /></span>
                <b>Ghi thao tác</b>
                <span>ADB Kit mở lại app từ đầu, rồi mỗi lần bạn chạm, vuốt, gõ chữ thành một bước. Bước chờ và bước kiểm tra cuối tự thêm, kịch bản tự lưu.</span>
              </button>
              <button className="start-card" disabled={running} onClick={toggleInspect}>
                <span className="start-ico"><Crosshair size={18} /></span>
                <b>Soi phần tử</b>
                <span>Bấm lên một nút / chữ trên màn hình để thêm bước “chờ xuất hiện”, “kiểm tra”, “nếu thấy thì bấm”.</span>
              </button>
            </div>
            <div className="start-foot">Hoặc bấm <b>Mẫu có sẵn</b> để chèn tình huống dựng sẵn (mất mạng, app bị giết, xoay màn hình…), hay <b>Thêm bước</b> để tự chọn từng bước. Xong bấm <b>Chạy</b>.</div>
          </div>
        )}
        {script.steps.map((s, i) => {
          const st = states[i]
          const open = selected === i
          const f = editable && open ? field(i, s) : null
          const cat = stepCat(s)
          const Icon = stepIcon(s)
          return (
            <div
              key={i}
              data-i={i}
              className={`step ${open ? 'sel' : ''} ${st ? `st-${st.state}` : ''}`}
              onClick={() => setSelected(open ? null : i)}
            >
              <span className="n">{i + 1}</span>
              <span className={`sicon c-${cat}`} title={CAT_INFO[cat].title}><Icon size={14} /></span>
              <div className="body">
                <div className="d">
                  {st && <span className="si">{stateIcon(st)}</span>}
                  {withNames(describeStep(s), name)}
                </div>
                {f && <div className="f">{f}</div>}
                {st?.message && <div className={`m ${st.state}`}>{st.message}</div>}
              </div>
              {editable && (
                <span className="acts">
                  <button className="iconbtn ghost" title="Lên" onClick={(e) => { e.stopPropagation(); move(i, -1) }}><ArrowUp size={12} /></button>
                  <button className="iconbtn ghost" title="Xuống" onClick={(e) => { e.stopPropagation(); move(i, 1) }}><ArrowDown size={12} /></button>
                  <button className="iconbtn ghost" title="Nhân bản" onClick={(e) => { e.stopPropagation(); duplicate(i) }}><Copy size={12} /></button>
                  <button className="iconbtn ghost danger" title="Xóa" onClick={(e) => { e.stopPropagation(); remove(i) }}><Trash2 size={12} /></button>
                </span>
              )}
            </div>
          )
        })}
      </div>

      {auto.inspecting && (
        <div className="inspect">
          {inspectBusy ? (
            <span className="muted"><Loader2 size={12} className="spin" /> Đang đọc màn hình…</span>
          ) : picked ? (
            <>
              <div className="kv">
                <span><b>loại</b> {picked.cls}</span>
                {picked.id && <span><b>id</b> {picked.id.split(':id/').pop()}</span>}
                {picked.text && <span><b>chữ</b> “{picked.text}”</span>}
                {picked.desc && <span><b>mô tả</b> “{picked.desc}”</span>}
                <span><b>tìm bằng</b> {selectorFor(picked) ? selectorLabel(selectorFor(picked)!) : '—'}</span>
              </div>
              <div className="auto-row" style={{ padding: 0, border: 0 }}>
                <button className="iconbtn" onClick={() => addFromPicked('tap')}>+ Bấm</button>
                <button className="iconbtn" onClick={() => addFromPicked('tapIf')}>+ Nếu thấy thì bấm</button>
                <button className="iconbtn" onClick={() => addFromPicked('waitFor')}>+ Chờ xuất hiện</button>
                <button className="iconbtn" onClick={() => addFromPicked('assert')}>+ Kiểm tra có hiển thị</button>
                <button className="iconbtn" onClick={() => addFromPicked('gone')}>+ Kiểm tra không hiển thị</button>
              </div>
            </>
          ) : (
            <span className="muted">Bấm vào một phần tử trên màn hình điện thoại để xem thông tin.</span>
          )}
        </div>
      )}

      <PaneHandle id="auto-log" />
      <div className="auto-log">
        {log.map((l, i) => (
          <div key={i} className={`ll ${l.level}`}>
            <span className="t">{l.at}</span> {l.message}
          </div>
        ))}
        {reports.map((r) => (
          <div key={r.path} className="ll report">
            <FileText size={12} /> <a onClick={() => void window.api.openPath(r.path)}>Báo cáo: {r.title}</a>
            <a className="muted" onClick={() => void window.api.reveal(r.path)}>thư mục</a>
            {r.bug && (
              <button
                className="iconbtn bug-btn"
                title="Chép tiêu đề, môi trường, bước tái hiện, kết quả mong muốn/thực tế và đường dẫn đính kèm — dán thẳng vào Jira / Redmine"
                onClick={() => {
                  void navigator.clipboard.writeText(r.bug!)
                  setCopied(r.path)
                }}
              >
                {copied === r.path ? 'Đã chép ✓' : 'Chép nội dung báo lỗi'}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="rep-bar" role="group" aria-label="Báo cáo">
        <span className="rep-cap">Báo cáo</span>
        <button className="iconbtn sm-btn" onClick={() => void window.api.automation.openReportsDir()} title="Mở thư mục chứa mọi báo cáo">
          <FolderOpen size={13} /> Mở thư mục
        </button>
        <button
          className="iconbtn sm-btn"
          title="Chọn 2 thư mục báo cáo của cùng kịch bản (bản cũ, bản mới) — xem bước nào mới lỗi, API / hiệu năng / ảnh thay đổi"
          onClick={() => void window.api.automation.compareRuns().catch((e: Error) => tell(explain(e.message).text))}
        >
          So sánh 2 lần chạy
        </button>
        <button
          className="iconbtn sm-btn"
          title="Tỉ lệ đạt theo thời gian của từng kịch bản và danh sách test chập chờn (lúc đạt lúc lỗi), 30 ngày gần nhất"
          onClick={() => void window.api.automation.trends().catch((e: Error) => tell(explain(e.message).text))}
        >
          Xu hướng kết quả
        </button>
        <button className="iconbtn sm-btn" onClick={() => void window.api.automation.openBaselinesDir()} title="Thư mục ảnh chuẩn của bước “So sánh màn hình”">
          Ảnh chuẩn
        </button>
        <span className="spacer" />
        <ReportsCleaner />
      </div>
      </>
      )}
    </div>
  )
}
