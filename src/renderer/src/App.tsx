import { useEffect, useMemo, useRef, useState } from 'react'
import { Bug, FlaskConical, HelpCircle, Smartphone, TriangleAlert, Unplug, Wifi, X, UserRound } from 'lucide-react'
import type { DeviceDetails, DeviceInfo, InstallFlags, MirrorOptions } from '@shared/types'
import { TopBar } from './components/TopBar'
import { UpdateChip } from './components/UpdateBox'
import { ScreenView, type StageStatus } from './components/ScreenView'
import { IosPanel, IosScreen } from './components/IosScreen'
import { LogcatPanel } from './components/LogcatPanel'
import { FilesPanel } from './components/FilesPanel'
import { ShellPanel } from './components/ShellPanel'
import { AutomationPanel } from './components/AutomationPanel'
import { NetworkPanel } from './components/NetworkPanel'
import { FigmaPanel } from './components/FigmaPanel'
import { MiniAppPanel } from './components/MiniAppPanel'
import { BugDialog, type BugPreset } from './components/BugDialog'
import { ApiLabModal } from './components/ApiLabModal'
import { autoStore, drivenByTest, recentTrail, useAutoState } from './lib/automation'
import { grabRolling } from './lib/rollingVideo'
import { describeStep } from '@shared/automation'
import { isReady, optionsFor, phoneName, shownPhones } from '@shared/multi'
import type { CrashEvent } from '../../preload'
import { CheckPanel } from './components/CheckPanel'
import { DataPanel } from './components/DataPanel'
import { ReqPanel } from './components/ReqPanel'
import { HelpPanel } from './components/HelpPanel'
import { Tour } from './components/Tour'
import { TOPICS, type TourStep } from './lib/help'
import { PermissionsPanel } from './components/PermissionsPanel'
import { InstallPanel, type InstallRecord } from './components/InstallPanel'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Splitter } from './components/Splitter'
import { PanelFrame } from './components/PanelFrame'
import { StressPanel } from './components/StressPanel'
import { PerfPanel } from './components/PerfPanel'
import { PushPanel } from './components/PushPanel'
import { QuickPanel } from './components/QuickPanel'
import { DeskPanel } from './components/DeskPanel'
import { Launchpad } from './components/Launchpad'
import { ask, DialogHost, tell } from './lib/dialog'
import { ScreenMapHost } from './components/ScreenMap'
import { withTransition } from './lib/motion'
import { ToolBar } from './components/ToolBar'
import { TargetBar } from './components/TargetBar'
import { onOpenPanel, openTool, showTab, useTabChanges, type Panel, type Tool } from './lib/tools'
import { ROLES, useRole } from './lib/role'
import { RoleDialog } from './components/RoleDialog'
import { useTarget, watchTarget } from './lib/target'
import { netStore, startNet, stopNet, useNet } from './lib/net'
import { useOtp, watchOtp } from './lib/otp'
import { perfStore, stopPerf } from './lib/perf'
import { appName, forgetCatalog, useAppName } from './lib/apps'
import { clashingApp } from '@shared/explain'
import { FIX_EVENT } from './components/FixNote'

const LEFT_PANELS: Panel[] = ['files', 'perm']
const RIGHT_PANELS: Panel[] = ['quick', 'logcat', 'shell', 'auto', 'net', 'figma', 'mini', 'check', 'help', 'data', 'req', 'stress', 'perf', 'push', 'desk']

const DEFAULT_OPTS: MirrorOptions = { maxSize: 1024, bitRate: 4_000_000, maxFps: 30 }
const loadOpts = (): MirrorOptions => {
  try {
    const saved = JSON.parse(localStorage.getItem('mirror') ?? '{}') as Partial<MirrorOptions>
    // Once: the old default (1280 / 8 Mbps / 60 fps) was saved along with any other option, so
    // whoever still has exactly that never chose it. Move them to the lighter default.
    if (!localStorage.getItem('mirrorLight')) {
      localStorage.setItem('mirrorLight', '1')
      if (saved.maxSize === 1280 && saved.bitRate === 8_000_000 && saved.maxFps === 60) {
        Object.assign(saved, DEFAULT_OPTS)
        localStorage.setItem('mirror', JSON.stringify(saved))
      }
    }
    return { ...DEFAULT_OPTS, ...saved }
  } catch {
    return DEFAULT_OPTS
  }
}
const DEFAULT_FLAGS: InstallFlags = { replace: true, downgrade: false, grant: false, test: true }

export function App() {
  const [androids, setAndroids] = useState<DeviceInfo[] | null>(null)
  const [iphones, setIphones] = useState<DeviceInfo[]>([])
  const devices = useMemo(() => [...(androids ?? []), ...iphones], [androids, iphones])
  const [active, setActive] = useState<string | null>(null)
  const [details, setDetails] = useState<DeviceDetails | null>(null)
  const [panel, setPanel] = useState<Panel>('none')
  const [options, setOptions] = useState<MirrorOptions>(loadOpts)
  /** The line under each phone. */
  const [statuses, setStatuses] = useState<Record<string, StageStatus>>({})
  const [apk, setApk] = useState<string | null>(null)
  const [history, setHistory] = useState<InstallRecord[]>([])
  const [adbInfo, setAdbInfo] = useState<{ path: string; version: string } | null>(null)
  const [busyWifi, setBusyWifi] = useState(false)
  const [adbBusy, setAdbBusy] = useState(false)
  const [sideBySide, setSideBySide] = useState(() => localStorage.getItem('sideBySide') === '1')
  const activeRef = useRef(active)
  activeRef.current = active
  /** Without a serial: the phone the tools work on. */
  const setStatus = (s: StageStatus, serial = activeRef.current): void => {
    if (serial) setStatuses((all) => ({ ...all, [serial]: s }))
  }
  // Phones whose own screen is kept dark while mirrored ('screenOff' = the choice from before each phone had its own).
  const [dark, setDark] = useState<Record<string, boolean>>({})
  const isDark = (serial: string): boolean => dark[serial] ?? (localStorage.getItem(`screenOff:${serial}`) ?? localStorage.getItem('screenOff')) === '1'
  const toggleScreenOff = (serial: string): void => {
    const next = !isDark(serial)
    localStorage.setItem(`screenOff:${serial}`, next ? '1' : '0')
    setDark((d) => ({ ...d, [serial]: next }))
    setStatus(
      {
        text: next
          ? 'Đã tắt màn hình điện thoại — vẫn điều khiển được từ đây. Màn hình sẽ sáng lại khi đóng ADB Kit.'
          : 'Đã bật lại màn hình điện thoại'
      },
      serial
    )
  }

  useEffect(() => {
    void window.api.adbInfo().then(setAdbInfo)
    void window.api.listDevices().then(setAndroids, () => setAndroids([]))
    void window.api.ios.list().then(setIphones)
    const off = [window.api.onDevices(setAndroids), window.api.ios.onDevices(setIphones)]
    return () => off.forEach((f) => f())
  }, [])

  // Keep a valid selection: prefer the current one, else the first ready device.
  useEffect(() => {
    if (!androids || (active && devices.some((d) => d.serial === active))) return
    setActive(devices.find((d) => d.state === 'device')?.serial ?? devices[0]?.serial ?? null)
  }, [androids, devices, active])

  const device = devices.find((d) => d.serial === active)
  const ios = device?.platform === 'ios'
  /** An Android phone the tools can work on. */
  const ready = device?.state === 'device' && !ios
  const readyCount = devices.filter(isReady).length
  const shown = shownPhones(devices, active, sideBySide)
  const watchKey = shown.filter((d) => !d.platform).map((d) => d.serial).join('|')
  const nameOf = (serial: string): string => {
    const d = devices.find((x) => x.serial === serial)
    return d ? phoneName(d, devices) : ''
  }
  const mirrorOptions = optionsFor(options, shown.length)
  const toggleSideBySide = (): void => {
    localStorage.setItem('sideBySide', sideBySide ? '0' : '1')
    withTransition(() => setSideBySide(!sideBySide))
  }
  // Input and recordings without an address belong to the phone the tools are on.
  useEffect(() => window.api.mirror.focus(active), [active])

  useEffect(() => {
    setDetails(null)
    if (shown.length < 2) setStatus(null)
    if (active && ready) void window.api.details(active).then(setDetails)
  }, [active, ready])

  const changeOptions = (o: MirrorOptions): void => {
    localStorage.setItem('mirror', JSON.stringify(o))
    setOptions(o)
  }

  const lastApk = useRef<{ path: string; flags: InstallFlags; serial: string } | null>(null)
  /** `replacing`: app to uninstall first, when the new build cannot go over it. */
  const install = async (path: string, flags: InstallFlags, replacing = '', serial = active): Promise<void> => {
    if (!serial) return
    lastApk.current = { path, flags, serial }
    const name = path.split(/[\\/]/).pop() ?? path
    const at = new Date().toLocaleTimeString()
    setHistory((h) => [{ name, ok: null, output: '', at }, ...h].slice(0, 20))
    setStatus({ text: `Đang cài ${name}…` }, serial)
    const r = replacing ? await window.api.apk.reinstall(serial, path, replacing, flags) : await window.api.apk.install(serial, path, flags)
    setHistory((h) => [{ name, ok: r.ok, output: r.output, at }, ...h.slice(1)])
    if (r.ok) forgetCatalog(serial)
    setStatus(r.ok ? { text: `Đã cài APK: ${name}` } : { text: `Cài thất bại: ${name} — ${r.output.split('\n').find((l) => /Failure|INSTALL_/.test(l)) ?? r.output.split('\n').pop()}`, error: true }, serial)
  }

  // The button next to an install error: try again in the way that works.
  const fixInstall = async (fix: string, raw: string): Promise<void> => {
    const last = lastApk.current
    if (!last) return
    if (fix === 'install-older') return install(last.path, { ...last.flags, downgrade: true }, '', last.serial)
    const pkg = clashingApp(raw)
    if (fix !== 'install-clean' || !pkg) return
    const ok = await ask(`Gỡ ${appName(pkg)} rồi cài bản mới?\n\nDữ liệu của app trên điện thoại (đăng nhập, cài đặt) sẽ mất.`, { danger: true, ok: 'Gỡ và cài lại' })
    if (ok) await install(last.path, last.flags, pkg, last.serial)
  }
  const fixRef = useRef(fixInstall)
  fixRef.current = fixInstall
  useEffect(() => {
    const h = (e: Event): void => {
      const d = (e as CustomEvent<{ fix: string; raw: string }>).detail
      void fixRef.current(d.fix, d.raw)
    }
    window.addEventListener(FIX_EVENT, h)
    return () => window.removeEventListener(FIX_EVENT, h)
  }, [])

  // Files dropped on the phone: APKs get installed, anything else goes to /sdcard/Download.
  const onDropFiles = async (paths: string[], serial: string): Promise<void> => {
    const apks = paths.filter((p) => p.toLowerCase().endsWith('.apk'))
    const others = paths.filter((p) => !p.toLowerCase().endsWith('.apk'))
    for (const a of apks) await install(a, DEFAULT_FLAGS, '', serial)
    if (others.length) {
      setStatus({ text: `Đang chép ${others.length} tệp vào /sdcard/Download…` }, serial)
      const r = await window.api.files.push(serial, others, '/sdcard/Download')
      setStatus(r.ok ? { text: `Đã chép ${others.length} tệp vào /sdcard/Download` } : { text: r.output, error: true }, serial)
    }
  }

  const switchWifi = async (): Promise<void> => {
    if (!active) return
    setBusyWifi(true)
    setStatus({ text: 'Đang chuyển sang kết nối Wi-Fi…' })
    const r = await window.api.enableWifi(active)
    setBusyWifi(false)
    setStatus({ text: r.output, error: !r.ok })
  }

  // Width of the phone column while a side panel is open (drag the splitter; null = automatic).
  const [stageW, setStageW] = useState<number | null>(() => Number(localStorage.getItem('stageW')) || null)
  const stageW0 = useRef(0)
  const startStageDrag = (): void => {
    stageW0.current = document.querySelector<HTMLElement>('.workspace > .stages')?.offsetWidth ?? 480
  }
  const dragStage = (dx: number): void => setStageW(Math.round(Math.max(290 * Math.max(1, shown.length), Math.min(window.innerWidth - 380, stageW0.current + dx))))
  const saveStageW = (): void => setStageW((w) => (localStorage.setItem('stageW', String(w ?? '')), w))
  const resetStageW = (): void => {
    localStorage.removeItem('stageW')
    setStageW(null)
  }

  // Background work for the phone on screen: which app is under test, its API calls, new codes.
  const target = useTarget()
  const net = useNet()
  const otp = useOtp()
  const testing = useAutoState().running
  useEffect(() => {
    if (!active || !ready) return
    // A quick check that was cut off (cable out, ADB Kit closed) left big text or dark mode on.
    void window.api.quick.restore(active).then((done) => done && setStatus({ text: 'Đã trả cỡ chữ và chế độ sáng tối về như trước lần kiểm tra nhanh bị ngắt' }, active), () => {})
    void window.api.board.restore(active).then((done) => done && setStatus({ text: 'Đã trả màn hình điện thoại về cỡ cũ sau lần chụp nhiều cỡ bị ngắt' }, active), () => {})
    return watchTarget(active)
  }, [active, ready])
  useEffect(() => {
    if (!active || !ready || !otp.on) return
    return watchOtp(active)
  }, [active, ready, otp.on])
  const capture = active && ready && target.serial === active && target.pkg && target.debuggable && net.auto ? target.pkg : ''
  useEffect(() => {
    if (testing) return // the run records the app's calls itself; ADB Kit takes over again afterwards
    if (capture && active) void startNet(active, capture)
    else if (netStore.get().auto) void stopNet()
  }, [active, capture, testing])
  // Another phone: a measurement or the proxy of the previous one must not go on unseen.
  useEffect(() => {
    if (perfStore.get().running && perfStore.get().serial !== active) stopPerf()
    const p = netStore.get().proxy
    if (p && p.serial !== active) void window.api.proxy.stop().then(() => netStore.set({ proxy: null }))
  }, [active])

  const [bugOpen, setBugOpen] = useState(false)
  const [bugPreset, setBugPreset] = useState<BugPreset | undefined>()
  /** Phone the report is about when it is not the selected one (a crash on the other phone). */
  const [bugSerial, setBugSerial] = useState<string | null>(null)
  const [apiLabOpen, setApiLabOpen] = useState(false)

  // Background crash / ANR watch for the phones on screen: freeze the evidence the moment it
  // happens (the app restarts and the screen changes fast), then offer a prefilled bug report.
  const [crash, setCrash] = useState<{ e: CrashEvent; preset: BugPreset | null } | null>(null)
  useEffect(() => {
    void window.api.crash.watch(watchKey ? watchKey.split('|') : [])
  }, [watchKey])
  useEffect(
    () =>
      window.api.crash.onEvent(async (e) => {
        // During a test run the runner records crashes in its own report.
        if (drivenByTest(autoStore.get(), e.serial)) return
        const [snap, clips] = await Promise.all([window.api.bug.snap(e.serial).catch(() => null), grabRolling(e.serial).catch(() => [])])
        const kind = e.type === 'anr' ? 'ANR (treo)' : e.type === 'native' ? 'Crash native' : 'Crash'
        const preset: BugPreset | null = snap
          ? {
              snap,
              clips,
              trail: recentTrail(e.serial).map((t) => ({ at: t.at, text: describeStep(t.step) })),
              title: `[${kind}] ${e.pkg}: ${e.summary}`.slice(0, 160),
              actual: `App ${e.pkg} bị ${kind.toLowerCase()} lúc ${new Date(e.at).toLocaleTimeString('vi-VN')}.\n${e.summary}\n\n${e.lines.slice(0, 15).join('\n')}`
            }
          : null
        setCrash((prev) => {
          if (prev?.preset) void window.api.bug.discard(prev.preset.snap.id)
          return { e, preset }
        })
      }),
    []
  )
  // "Tạo báo lỗi" on a failed manual test case: open the bug dialog with the evidence captured now.
  useEffect(() => {
    const h = async (ev: Event): Promise<void> => {
      const d = (ev as CustomEvent<{ serial?: string; title: string; actual: string; expected?: string }>).detail
      const serial = d.serial || activeRef.current
      if (!serial) return
      const [snap, clips] = await Promise.all([window.api.bug.snap(serial).catch(() => null), grabRolling(serial).catch(() => [])])
      if (!snap) return
      setBugPreset({ snap, clips, trail: recentTrail(serial).map((t) => ({ at: t.at, text: describeStep(t.step) })), title: d.title, actual: d.actual, expected: d.expected })
      setBugSerial(serial)
      setBugOpen(true)
    }
    window.addEventListener('adbkit:report-bug', h)
    return () => window.removeEventListener('adbkit:report-bug', h)
  }, [])
  const dismissCrash = (): void => {
    if (crash?.preset) void window.api.bug.discard(crash.preset.snap.id)
    setCrash(null)
  }
  const reportCrash = (): void => {
    if (!crash?.preset) return
    setBugPreset(crash.preset)
    setBugSerial(crash.e.serial)
    setCrash(null)
    setBugOpen(true)
  }
  const [tour, setTour] = useState<TourStep[] | null>(null)
  const name = useAppName()
  const role = useRole()
  const [askRole, setAskRole] = useState(role === null)
  // First launch with a phone ready: a short tour of the main screen, once.
  useEffect(() => {
    if (!ready || askRole || localStorage.getItem('tourSeen')) return
    localStorage.setItem('tourSeen', '1')
    const t = setTimeout(() => setTour(TOPICS[0].tour ?? null), 1500)
    return () => clearTimeout(t)
  }, [ready, askRole])
  // F8 anywhere = report a bug (testers keep one hand on the mouse).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'F8' && (ready || ios)) {
        e.preventDefault()
        setBugOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, ios])

  /** Panel changes shift the whole layout: animate them (morph) instead of jumping. */
  const go = (next: Panel | ((cur: Panel) => Panel)): void => withTransition(() => setPanel(next))
  const toggle = (p: Panel) => () => go((cur) => (cur === p ? 'none' : p))
  useEffect(() => onOpenPanel((p) => go(p)), [])
  const open = (t: Tool): void => {
    if (t.tab) showTab(t.tab[0], t.tab[1])
    if (t.panel === 'apilab') setApiLabOpen(true)
    else go(t.panel)
  }
  const showHelp = (topic: string): void => {
    localStorage.setItem('helpTopic', topic)
    go('help')
  }
  useTabChanges() // the title bar names the tab that is open
  /** Panel with its title bar (what it is, one-line purpose, "Cách dùng", close). */
  const frame = (p: Panel, node: React.ReactNode): React.ReactNode => {
    const t = openTool(p)!
    return (
      <PanelFrame
        key={p}
        icon={t.icon}
        title={t.name}
        desc={t.desc}
        onHelp={() => showHelp(t.help)}
        onClose={() => go('none')}
      >
        {node}
      </PanelFrame>
    )
  }

  /** With an iPhone selected only the guide can be open; the tool comes back with the Android phone. */
  const tool: Panel = ios && panel !== 'help' ? 'none' : panel
  const withPanel = tool !== 'none' && tool !== 'install'

  return (
    <div className="app">
      <TopBar
        devices={devices}
        active={active}
        onSelect={setActive}
        options={options}
        onOptions={changeOptions}
        sideBySide={sideBySide}
        onSideBySide={toggleSideBySide}
        extra={
          <>
            <UpdateChip />
            <button className="iconbtn role-btn" onClick={() => setAskRole(true)} title="Công cụ đang xếp theo công việc của bạn. Bấm để đổi.">
              <UserRound size={14} /> <span className="tl">{ROLES.find((r) => r.id === role)?.name ?? 'Chọn vai trò'}</span>
            </button>
            <button
              className={`iconbtn ${panel === 'help' ? 'on' : ''}`}
              data-tour="tool-help"
              onClick={toggle('help')}
              title="Hướng dẫn sử dụng từng tính năng, có chế độ chỉ trực tiếp vào các nút"
              aria-pressed={panel === 'help'}
            >
              <HelpCircle size={14} /> <span className="tl">Hướng dẫn</span>
            </button>
            {details && (
              <span
                className="devchip"
                title={`${details.manufacturer} ${details.model} · Android ${details.android} (API ${details.sdk}) · ${details.abi} · ${details.screen} · Pin ${details.battery}`}
              >
                Android {details.android} · Pin {details.battery}
              </span>
            )}
            {device?.transport === 'usb' && ready && (
              <button className="iconbtn" disabled={busyWifi} onClick={switchWifi} title="Chuyển sang kết nối Wi-Fi (adb tcpip 5555 — mở cổng 5555 trên mạng nội bộ), để rút cáp mà vẫn điều khiển được">
                <Wifi size={14} /> <span className="tl">Chuyển sang Wi-Fi</span>
              </button>
            )}
            {device?.transport === 'wifi' && (
              <button className="iconbtn" onClick={() => void window.api.disconnect(device.serial)} title="Ngắt kết nối Wi-Fi với điện thoại">
                <Unplug size={14} /> <span className="tl">Ngắt kết nối</span>
              </button>
            )}
            <button className="iconbtn bug-btn" data-tour="bug" disabled={!ready && !ios} onClick={() => setBugOpen(true)} title="Báo lỗi ngay: lưu ảnh, video vừa rồi, log, API và các thao tác (F8)">
              <Bug size={14} /> Báo lỗi <kbd>F8</kbd>
            </button>
          </>
        }
      />

      <ToolBar panel={panel} ready={ready} onOpen={open}>
        {ready && device && <TargetBar serial={device.serial} onOpen={go} />}
      </ToolBar>

      <div className="workspace">
        {panel === 'help' && !ready && !ios ? (
          // The guide is readable even before a phone is connected.
          <ErrorBoundary key="help-full" name="Hướng dẫn" className="panel wide">
            <HelpPanel onTour={(t) => setTour(t.tour ?? null)} />
          </ErrorBoundary>
        ) : adbInfo?.version === 'not found' && !ios ? (
          <div className="empty">
            <Smartphone size={44} className="big" />
            <h2>Máy này chưa có adb</h2>
            <p>
              ADB Kit cần công cụ <b>adb</b> (Android Platform Tools) để nói chuyện với điện thoại.
              <br />
              Có thể tải bản chính thức từ Google (~7 MB) về thư mục riêng của ADB Kit; không cần cài Android SDK.
            </p>
            <button
              className="iconbtn primary"
              disabled={adbBusy}
              onClick={async () => {
                setAdbBusy(true)
                try {
                  setAdbInfo(await window.api.installAdb())
                } catch (e) {
                  setStatus({ text: `Không tải được adb: ${(e as Error).message}`, error: true })
                  void tell(`Không tải được adb.\n\n${(e as Error).message}`, { title: 'Tải adb' })
                } finally {
                  setAdbBusy(false)
                }
              }}
            >
              {adbBusy ? 'Đang tải…' : 'Tải adb từ Google'}
            </button>
          </div>
        ) : !device ? (
          <div className="empty">
            <Smartphone size={44} className="big" />
            <h2>Chưa có thiết bị nào được kết nối</h2>
            <ol>
              <li>Trên điện thoại: Cài đặt → Thông tin điện thoại → bấm <b>Số hiệu bản tạo</b> 7 lần</li>
              <li>Tùy chọn nhà phát triển → bật <b>Gỡ lỗi USB</b></li>
              <li>Cắm cáp và bấm <b>Cho phép</b> ở hộp thoại “Cho phép gỡ lỗi USB?”</li>
              <li>Hoặc bấm <b>+</b> ở trên để kết nối qua Wi-Fi</li>
            </ol>
            <div className="empty-actions">
              <button
                className="iconbtn primary"
                onClick={() => showHelp('start')}
              >
                <HelpCircle size={14} /> Xem hướng dẫn kết nối chi tiết
              </button>
              <button
                className="iconbtn"
                onClick={() => setApiLabOpen(true)}
                title="Thử API từ tài liệu, Swagger hoặc Postman, không cần điện thoại"
              >
                <FlaskConical size={14} /> Thử API (không cần điện thoại)
              </button>
            </div>
          </div>
        ) : !ready && !ios ? (
          <div className="empty">
            <Smartphone size={44} className="big" />
            <h2>{device.state === 'unauthorized' ? 'Điện thoại chưa cho phép máy tính này' : `Đang chờ ${nameOf(device.serial)}`}</h2>
            <p>
              {device.state === 'unauthorized'
                ? 'Mở khóa điện thoại và bấm Cho phép ở hộp thoại “Cho phép gỡ lỗi USB?”.'
                : 'Đang chờ thiết bị sẵn sàng…'}
            </p>
          </div>
        ) : (
          <>
            {/* Files / Quyền / Install open on the left of the phone; the others on the right. */}
            {tool === 'files' && frame('files', <ErrorBoundary key="files" name="Panel Tệp" className="panel wide"><FilesPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'perm' && frame('perm', <ErrorBoundary key="perm" name="Panel Quyền" className="panel wide"><PermissionsPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'install' && (
              <ErrorBoundary key="install" name="Panel Cài APK" className="panel narrow">
                <InstallPanel apk={apk} setApk={setApk} history={history} onInstall={install} />
              </ErrorBoundary>
            )}
            {LEFT_PANELS.includes(tool) && <Splitter onStart={startStageDrag} onDrag={(dx) => dragStage(-dx)} onEnd={saveStageW} onReset={resetStageW} />}
            <div
              className={`stages ${shown.length > 1 ? 'multi' : ''} ${withPanel ? 'compact' : ''}`}
              style={{ '--phones': shown.length, ...(withPanel && stageW ? { flex: '0 0 auto', width: `min(${stageW}px, 100% - 380px)` } : {}) } as React.CSSProperties}
            >
              {shown.map((d) => (
                <ErrorBoundary key={d.serial} name={`Màn hình ${nameOf(d.serial)}`} className="stage">
                  {d.platform === 'ios' ? (
                    <IosScreen
                      serial={d.serial}
                      name={nameOf(d.serial)}
                      options={mirrorOptions}
                      active={d.serial === active}
                      onSelect={shown.length > 1 ? () => setActive(d.serial) : undefined}
                      status={statuses[d.serial] ?? null}
                      onStatus={(s) => setStatus(s, d.serial)}
                      onBug={() => {
                        setBugSerial(d.serial)
                        setBugOpen(true)
                      }}
                    />
                  ) : (
                  <ScreenView
                    serial={d.serial}
                    options={mirrorOptions}
                    active={d.serial === active}
                    name={shown.length > 1 ? nameOf(d.serial) : undefined}
                    onSelect={shown.length > 1 ? () => setActive(d.serial) : undefined}
                    screenOff={isDark(d.serial)}
                    onToggleScreenOff={() => toggleScreenOff(d.serial)}
                    status={statuses[d.serial] ?? null}
                    onStatus={(s) => setStatus(s, d.serial)}
                    onOpenInstall={toggle('install')}
                    onDropFiles={(paths) => void onDropFiles(paths, d.serial)}
                  />
                  )}
                </ErrorBoundary>
              ))}
            </div>
            {tool === 'none' && !ios && <Launchpad onOpen={open} onHelp={() => showHelp('start')} />}
            {tool === 'none' && ios && <IosPanel name={nameOf(device.serial)} os={device.os} androids={(androids ?? []).filter(isReady).length} onBug={() => setBugOpen(true)} />}
            {RIGHT_PANELS.includes(tool) && <Splitter onStart={startStageDrag} onDrag={dragStage} onEnd={saveStageW} onReset={resetStageW} />}
            {tool === 'logcat' && frame('logcat', <ErrorBoundary key="logcat" name="Panel Logcat" className="panel wide"><LogcatPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'shell' && frame('shell', <ErrorBoundary key="shell" name="Panel Shell" className="panel wide"><ShellPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'auto' && frame('auto', <ErrorBoundary key="auto" name="Panel Tự động test" className="panel wide"><AutomationPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'net' && frame('net', <ErrorBoundary key="net" name="Panel Mạng / API" className="panel wide"><NetworkPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'figma' && frame('figma', <ErrorBoundary key="figma" name="Panel So với Figma" className="panel wide"><FigmaPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'help' && (
              <ErrorBoundary key="help" name="Hướng dẫn" className="panel wide">
                <HelpPanel onTour={(t) => setTour(t.tour ?? null)} />
              </ErrorBoundary>
            )}
            {tool === 'data' && frame('data', <ErrorBoundary key="data" name="Panel Dữ liệu" className="panel wide"><DataPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'req' && frame('req', <ErrorBoundary key="req" name="Panel Tài liệu yêu cầu" className="panel wide"><ReqPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'perf' && frame('perf', <ErrorBoundary key="perf" name="Panel Hiệu năng" className="panel wide"><PerfPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'push' && frame('push', <ErrorBoundary key="push" name="Panel Thông báo" className="panel wide"><PushPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'desk' && frame('desk', <ErrorBoundary key="desk" name="Panel Bảng theo dõi" className="panel wide"><DeskPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'quick' && frame('quick', <ErrorBoundary key="quick" name="Kiểm tra nhanh" className="panel wide"><QuickPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'stress' && frame('stress', <ErrorBoundary key="stress" name="Panel Độ bền" className="panel wide"><StressPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'check' && frame('check', <ErrorBoundary key="check" name="Panel Soát UI" className="panel wide"><CheckPanel serial={device.serial} /></ErrorBoundary>)}
            {tool === 'mini' &&
              frame(
                'mini',
                <ErrorBoundary key="mini" name="Panel Miniapp" className="panel wide">
                  <MiniAppPanel
                    serial={device.serial}
                    onWatchNetwork={() => go('net')}
                  />
                </ErrorBoundary>
              )}
          </>
        )}
      </div>

      <ScreenMapHost />
      <DialogHost />

      {tour && (
        <Tour
          steps={tour}
          onPanel={(p) => go(p === 'none' ? 'none' : (p as Panel))}
          onClose={() => setTour(null)}
        />
      )}

      {apiLabOpen && (
        <ApiLabModal
          calls={[...net.calls.values()]}
          pkg={target.pkg || undefined}
          onClose={() => setApiLabOpen(false)}
        />
      )}

      {bugOpen && device && (ready || ios) && (
        <ErrorBoundary name="Báo lỗi" className="bug-backdrop">
          <BugDialog
            serial={bugSerial ?? device.serial}
            preset={bugPreset}
            onClose={() => {
              setBugSerial(null)
              setBugOpen(false)
              setBugPreset(undefined)
            }}
          />
        </ErrorBoundary>
      )}

      {askRole && <RoleDialog onClose={() => setAskRole(false)} />}

      {crash && (
        <div className="crash-toast" role="alert">
          <TriangleAlert size={18} />
          <div className="ct-body">
            <b>
              {crash.e.type === 'anr' ? 'App bị treo (ANR)' : 'App vừa bị crash'}: {name(crash.e.pkg)}
              {readyCount > 1 && ` · ${nameOf(crash.e.serial)}`}
            </b>
            <span title={crash.e.summary}>{crash.e.summary}</span>
            <span className="muted">
              {crash.preset ? 'Đã lưu ảnh, video vừa rồi, log và crash — tạo báo cáo ngay?' : 'Không chụp được bằng chứng (máy đang khóa?)'}
            </span>
          </div>
          {crash.preset && (
            <button className="iconbtn primary" onClick={reportCrash}>
              <Bug size={13} /> Tạo báo cáo lỗi
            </button>
          )}
          <button className="iconbtn ghost" onClick={dismissCrash} title="Bỏ qua">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="footer">
        <span>Chạy hoàn toàn trên máy này — dữ liệu thiết bị không gửi đi đâu.</span>
        <span className="spacer" />
        <span>Kéo APK vào màn hình để cài · chuột phải = Quay lại · chuột giữa = Màn hình chính · Ctrl+V để dán</span>
        <span>adb {adbInfo?.version ?? '…'} · scrcpy-server 5.0.1</span>
      </div>
    </div>
  )
}
