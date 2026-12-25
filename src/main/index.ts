import { app, BrowserWindow, clipboard, dialog, ipcMain, protocol, shell as eShell } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve as resolvePath } from 'node:path'
import { adb, adbBinary, adbPath, adbVersion, deviceDetails, installPlatformTools, listDevices, q, setOwnToolsDir, shell, withNames } from './adb'

// ADB Kit's own platform-tools copy (downloaded on demand) lives in the user data folder.
setOwnToolsDir(app.getPath('userData'))
setStateRoot(join(app.getPath('userData'), 'appstates'))
setProxyRoot(join(app.getPath('userData'), 'proxy'))
import { ScrcpySession } from './scrcpy'
import { MirrorHub, type MirrorSource } from './mirrors'
import { IosDevices } from './iosDevices'
import { IosSession } from './iosScreen'
import { isIos } from '../shared/ios'
import { checkForUpdate, downloadUpdate, initUpdater, installUpdate, updateInfo } from './updater'
import { proxyDevicesSeen, proxyStatus, pushProxyCa, setProxyRoot, startPhoneProxy, stopPhoneProxy } from './proxyPhone'
import { deskDevicesSeen, deskSnapshot, deskStatus, setDeskApk, setDeskConfig, setDeskHelper, startDesk, stopDesk, uninstallDeskApp } from './desk'
import type { DeskConfig } from '../shared/desk'
import { CrashWatcher, Runner, setBaselinesRoot, type Crash } from './runner'
import { parseCli, runCli } from './cli'
import { dumpUi } from './ui'
import { SuiteRunner, readScript, readSuite, templateFor, writeManualResults, writeSuite } from './suite'
import { ReqDocStore, exportCases, fillValue, scanScreen } from './reqdoc'
import { setStateRoot, stateStore } from './appstate'
import { Stress, StressStore } from './stress'
import { liveCsv, liveReset, liveSample } from './perflive'
import { pushInfo, pushOpen, pushPost } from './push'
import type { LiveMark, LiveSample } from '../shared/perflive'
import type { PushInput } from '../shared/push'
import { captureEvidence, kbktFolder } from './manual'
import type { EvidenceInput } from '../shared/manual'
import { kbktNameOf, type ReqCase } from '../shared/reqdoc'
import { readKbkt } from './kbkt'
import { NO_WEB, WebViewInspector } from './webview'
import { ChuckerWatcher } from './chucker'
import { exportApiProbeKbkt, sendApiRequest } from './apilab'
import { exportPostmanCollection, importPostmanCollection, type ApiProbeRun, type ApiRequest, type SavedApiItem } from '../shared/apilab'
import { getPermissions, openAppSettings, revokeAllRuntime, setAppOp, setRuntime } from './permissions'
import { freshApp } from './freshapp'
import { frameImage, getToken, listPages, loadPage, setToken } from './figma'
import { clearMiniAppCache, closeForwards, listMiniApps, listWebViews, measureOpen, openDevTools, openLink } from './miniapp'
import type { WebPage } from '../shared/miniapp'
import { discardBug, noteCall, noteError, saveBug, snapBug, snapIos } from './bugquick'
import type { BugInput, Severity } from '../shared/bug'
import { createJiraIssue, getJira, setJira, testJira } from './jira'
import { dbQuery, dbTables, listAppData, readMmkv, readPrefs, writePrefs } from './appdata'
import type { PrefEntry } from '../shared/appdata'
import { OtpWatcher } from './otp'
import { ScreenRecorder } from './recorder'
import { MultiRun } from './multirun'
import { compareReports } from './compare'
import { writeTrends } from './trends'
import { appLinks, openActivity } from './applinks'
import { launchTimed } from './perf'
import { Explorer, type ExploreOptions } from './explore'
import { lastMap, MAP_SCHEME, mapAddress, serveMap } from './screenMapPage'
import { QuickCheck, restoreInterrupted } from './quickcheck'
import { QuickMulti } from './quickmulti'
import type { QuickOptions } from '../shared/quick'
import { fillLogin } from './login'
import type { JiraConf } from '../shared/jira'
import { cutNetwork, getConfig, restoreConfig, setAppLocale, setConfig } from './devconf'
import { applyFormFactor, fitPhoneToFigma, getAvailableCutouts, resetFormFactor } from './formfactors'
import { restoreSize, saveBoard, SizeRun } from './sizeBoard'
import type { BoardRow } from '../shared/sizeBoard'
import { clearAllLocations, clearLocation, gpsActive, moveRoute, searchPlace, setLocation, setupMapRequests } from './gps'
import type { ConfKey } from '../shared/devconf'
import { parseCsv, type FreshMode, type FreshPerms, type MockRule, type NetCall, type NetProfile, type RunOptions, type Script, type Suite } from '../shared/automation'
import {
  LogcatStream,
  ShellSession,
  installApk,
  listDir,
  listPackages,
  appNames,
  packageCatalog,
  foregroundPackage,
  isDebuggable,
  makeDir,
  pidsOf,
  pull,
  push,
  removePath
} from './services'
import type { CmdResult, DeviceInfo, InstallFlags, MirrorOptions } from '../shared/types'

let win: BrowserWindow | null = null
const send = (channel: string, ...args: unknown[]): void => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args)
}

const jarPath = app.isPackaged
  ? join(process.resourcesPath, 'resources', 'scrcpy-server')
  : join(app.getAppPath(), 'resources', 'scrcpy-server')

/* ---------------------------------------------------------- device polling */

let lastDevices = ''
let polling = false
async function pollDevices(): Promise<void> {
  // While USB mode switches (e.g. tethering toggled) `adb devices` can hang up to its
  // timeout; never stack another adb.exe on top of a poll that is still running.
  if (polling) return
  polling = true
  try {
    const list = await withNames(await listDevices())
    const json = JSON.stringify(list)
    if (json !== lastDevices) {
      lastDevices = json
      send('devices', list)
    }
    // Never leave a phone pointing at a proxy that is gone (see proxyPhone.ts).
    const ready = list.filter((d) => d.state === 'device').map((d) => d.serial)
    await proxyDevicesSeen(ready)
    await deskDevicesSeen(ready)
  } catch {
    /* adb server restarting; try again next tick */
  } finally {
    polling = false
  }
}
// The headless CLI run has no window: don't poll devices for it.
if (!process.argv.includes('--run')) setInterval(pollDevices, 1500)

/* ---------------------------------------------------------- iPhones (macOS) */

const iosHelper = join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'resources', 'mac', 'ios-screen')
const iosDevices = new IosDevices((list) => send('ios:devices', list))
// ADBKIT_IOS_TEST: a moving test picture in place of a real iPhone, for trying the window without one.
if (process.env.ADBKIT_IOS_TEST) iosDevices.pretend()
else if (process.platform === 'darwin' && !process.argv.includes('--run')) iosDevices.start()
const iosSession = (serial: string): IosSession => {
  const s = mirrors.get(serial)
  if (s instanceof IosSession) return s
  throw new Error('Màn hình iPhone chưa mở')
}

/* -------------------------------------------------------------- mirroring */

const windowHidden = (): boolean => !win || win.isDestroyed() || win.isMinimized() || !win.isVisible()
const mirrors = new MirrorHub<MirrorSource>({
  create: (serial, opts) => (isIos(serial) ? new IosSession(serial, iosHelper, opts, iosDevices.info(serial)?.name ?? 'iPhone') : new ScrcpySession(serial, jarPath, opts)),
  hidden: windowHidden,
  onVideo: (serial, p) => send('mirror:video', serial, p),
  onAudio: (serial, pcm) => send('mirror:audio', serial, pcm),
  onStatus: (serial, s) => send('mirror:status', serial, s),
  onNotice: (serial, text) => send('mirror:notice', serial, text),
  onClipboard: async (text) => {
    try {
      if (text && (await clipboard.readText()) !== text) await clipboard.writeText(text)
    } catch {
      /* the PC clipboard can be locked by another app for a moment; just skip this copy */
    }
  }
})
/** The mirror of this phone, for tools that send touches through it. */
const sessionOf = (serial: string): ScrcpySession | null => {
  const s = mirrors.get(serial)
  return s instanceof ScrcpySession ? s : null
}

// "Show touches" and "sleep on close" are done with adb, never as scrcpy-server arguments:
// as server args they crashed the Samsung S9's H.264 encoder (see scrcpy.ts).
const stress = new Stress(new StressStore(join(app.getPath('userData'), 'stress-state.json')))
/** Phones whose "show touches" the mirror switched on (so we switch it back). */
const touchesOn = new Set<string>()

async function applyMirrorExtras(serial: string, opts: MirrorOptions): Promise<void> {
  try {
    if (opts.showTouches === true && !touchesOn.has(serial)) {
      if ((await stress.apply(serial, 'touches', 'on')).ok) touchesOn.add(serial)
    } else if (opts.showTouches !== true && touchesOn.has(serial)) {
      await stress.apply(serial, 'touches', 'off') // restores the value recorded before we changed it
      touchesOn.delete(serial)
    }
  } catch {
    /* cosmetic option: never let it break the mirror */
  }
}

/** The user closed the mirror (not a restart): undo show-touches and optionally sleep the phone. */
async function endMirror(serial: string): Promise<void> {
  const opts = mirrors.options(serial)
  mirrors.stop(serial)
  if (!opts || isIos(serial)) return
  // The renderer also calls stop() right before every restart (new bitrate, rotation…). If a new
  // session begins straight away this is not a real close: leave the phone alone.
  await new Promise((r) => setTimeout(r, 800))
  if (mirrors.get(serial)) return
  try {
    if (touchesOn.has(serial)) {
      await stress.apply(serial, 'touches', 'off')
      touchesOn.delete(serial)
    }
    if (opts.powerOffOnClose === true) {
      const w = await shell(serial, 'dumpsys power | grep -m1 mWakefulness=', 8000)
      if (/mWakefulness=Awake/.test(w.stdout)) await shell(serial, 'input keyevent 223', 8000) // KEYCODE_SLEEP
    }
  } catch {
    /* best effort */
  }
}

async function startMirror(serial: string, opts: MirrorOptions): Promise<void> {
  if ((await mirrors.start(serial, opts)) && !isIos(serial)) void applyMirrorExtras(serial, opts)
}

/* ------------------------------------------------------------ IPC handlers */

const logcat = new LogcatStream((lines) => send('logcat:lines', lines))
const term = new ShellSession(
  (d) => send('shell:data', d),
  (code) => send('shell:exit', code)
)

/* -------------------------------------------------------------- automation */

let runner: Runner | null = null
let suiteRunner: SuiteRunner | null = null
const reportsRoot = (): string => join(app.getPath('documents'), 'ADB Kit', 'reports')
const testsDir = (): string => join(app.getPath('documents'), 'ADB Kit', 'tests')
/** Evidence of manual test results (one folder per KBKT file, then per test case). */
const testTayRoot = (): string => join(app.getPath('documents'), 'ADB Kit', 'test-tay')
/** Bundled KBKT templates (BES, BCCS). */
setDeskApk(join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'resources', 'adbkit-desk.apk'))
setDeskHelper(join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'resources', 'desk-helper.ps1'))
const templatesDir =app.isPackaged ? join(process.resourcesPath, 'resources', 'templates') : join(app.getAppPath(), 'resources', 'templates')

function scriptInfo(path: string): { path: string; name: string; app: string; steps: number; error?: string } {
  try {
    const s = readScript(path)
    return { path, name: s.name, app: s.app, steps: s.steps.length }
  } catch (e) {
    return { path, name: basename(path), app: '', steps: 0, error: (e as Error).message }
  }
}

/** Scripts saved in ADB Kit's own folder: listed, saved without a dialog, deleted to the bin. */
function registerScriptIpc(): void {
  const backedUp = new Set<string>()
  const inTests = (path: string): boolean => resolvePath(dirname(path)) === resolvePath(testsDir())
  ipcMain.handle('auto:list', () => {
    if (!existsSync(testsDir())) return []
    return readdirSync(testsDir())
      .filter((f) => f.toLowerCase().endsWith('.json'))
      .flatMap((f) => {
        const path = join(testsDir(), f)
        const info = scriptInfo(path)
        return info.error ? [] : [{ ...info, savedAt: statSync(path).mtimeMs }]
      })
      .sort((a, b) => b.savedAt - a.savedAt)
  })
  ipcMain.handle('auto:autosave', (_e, script: Script, path: string | null) => {
    mkdirSync(testsDir(), { recursive: true })
    let target = path && existsSync(dirname(path)) ? path : null
    if (!target) {
      const base = script.name.replace(/[^\p{L}\p{N} _-]+/gu, '-').trim().slice(0, 80) || 'kich-ban'
      for (let i = 1; !target || existsSync(target); i++) target = join(testsDir(), `${base}${i > 1 ? ` (${i})` : ''}.json`)
      backedUp.add(target)
    }
    const text = JSON.stringify(script, null, 2)
    if (existsSync(target)) {
      const old = readFileSync(target, 'utf8')
      if (old === text) return target
      if (!backedUp.has(target)) {
        // Saving happens by itself now, so keep the version the tester opened.
        const dir = join(testsDir(), 'ban-cu')
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, `${basename(target, '.json')}_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`), old)
        const olds = readdirSync(dir).map((f) => join(dir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
        for (const f of olds.slice(100)) rmSync(f, { force: true })
      }
    }
    backedUp.add(target)
    writeFileSync(target, text)
    return target
  })
  ipcMain.handle('auto:delete', async (_e, path: string) => {
    if (!inTests(path)) throw new Error('Chỉ xóa được kịch bản trong thư mục của ADB Kit')
    await eShell.trashItem(path)
  })
}

let multiRun: MultiRun | null = null
let explorer: Explorer | null = null
let quick: QuickCheck | QuickMulti | null = null
let sizeRun: SizeRun | null = null

function registerExploreIpc(): void {
  ipcMain.handle('explore:start', async (_e, serial: string, pkg: string, opts: ExploreOptions) => {
    if (runner || suiteRunner || multiRun || explorer || quick) throw new Error('Đang có test chạy')
    const x = new Explorer(serial, pkg, opts, (p) => send('explore:progress', p), reportsRoot())
    explorer = x
    try {
      return await x.run()
    } finally {
      if (explorer === x) explorer = null
    }
  })
  ipcMain.handle('explore:stop', () => explorer?.stop())
  ipcMain.handle('map:open', (_e, file: string) => mapAddress(file))
  ipcMain.handle('map:last', (_e, pkg: string) => lastMap(reportsRoot(), pkg))

  ipcMain.handle('quick:start', async (_e, serial: string, pkg: string, opts: QuickOptions) => {
    if (runner || suiteRunner || multiRun || explorer || quick) throw new Error('Đang có test khác chạy')
    const c = new QuickCheck(serial, pkg, opts, (p) => send('quick:progress', p), reportsRoot())
    quick = c
    try {
      return await c.run()
    } finally {
      if (quick === c) quick = null
    }
  })
  ipcMain.handle('quick:start-multi', async (_e, phones: { serial: string; name: string }[], pkg: string, opts: QuickOptions) => {
    if (runner || suiteRunner || multiRun || explorer || quick) throw new Error('Đang có test khác chạy')
    const c = new QuickMulti(phones, pkg, opts, (p) => send('quick:multi-progress', p), reportsRoot(), listenQuietly)
    quick = c
    try {
      return await c.run()
    } finally {
      if (quick === c) quick = null
    }
  })
  ipcMain.handle('quick:stop', () => quick?.stop())
  ipcMain.handle('quick:restore', (_e, serial: string) => (quick ? false : restoreInterrupted(serial)))
}

function registerSuiteIpc(): void {
  registerExploreIpc()
  // Same suite on several phones at once.
  ipcMain.handle('suite:run-multi', async (_e, serials: string[], suite: Suite, opts: RunOptions) => {
    if (runner || suiteRunner || multiRun || explorer || quick) throw new Error('Đang có test chạy')
    if (serials.length < 1) throw new Error('Chưa chọn máy nào')
    const m = new MultiRun(serials, suite, opts, sessionOf, (ev) => send('multi:event', ev), reportsRoot(), templatesDir)
    multiRun = m
    try {
      await withoutCapture(() => m.run())
    } finally {
      if (multiRun === m) multiRun = null
    }
  })
  ipcMain.handle('suite:stop-multi', () => multiRun?.stop())
  ipcMain.handle('suite:run', async (_e, serial: string, suite: Suite, opts: RunOptions) => {
    if (runner || suiteRunner || multiRun || explorer || quick) throw new Error('Đang có test chạy')
    const s = new SuiteRunner(serial, suite, opts, () => sessionOf(serial), (ev) => send('suite:event', ev), reportsRoot(), templatesDir)
    suiteRunner = s
    try {
      await withoutCapture(() => s.run())
    } finally {
      if (suiteRunner === s) suiteRunner = null
    }
  })
  ipcMain.handle('suite:stop', () => suiteRunner?.stop())

  // Import test cases from an existing KBKT file (BES / BCCS layout).
  ipcMain.handle('kbkt:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Chọn file KBKT (kịch bản kiểm thử)',
      filters: [{ name: 'Excel', extensions: ['xlsx'] }],
      properties: ['openFile']
    })
    if (r.canceled || !r.filePaths[0]) return null
    const { layout, rows } = await readKbkt(r.filePaths[0])
    return { file: r.filePaths[0], layout, rows }
  })
  // Custom KBKT template: must have a recognisable BES / BCCS header.
  ipcMain.handle('kbkt:pick-template', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Chọn file mẫu KBKT', filters: [{ name: 'Excel', extensions: ['xlsx'] }], properties: ['openFile'] })
    if (r.canceled || !r.filePaths[0]) return null
    const { layout } = await readKbkt(r.filePaths[0]).catch(() => ({ layout: null }))
    if (!layout) throw new Error('File này không đúng cấu trúc mẫu KBKT BES hoặc BCCS')
    return r.filePaths[0]
  })
  ipcMain.handle('kbkt:write-manual', async (_e, suite: Suite) => {
    if (!suite.kbkt) throw new Error('Bộ test chưa nhập file KBKT')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    // Next to the evidence folders, so the links inside the KBKT stay short and the folder can be zipped and shared.
    return writeManualResults(suite, join(testTayRoot(), kbktFolder(suite.kbkt.file), 'ket-qua', stamp))
  })
  registerScriptIpc()
  ipcMain.handle('auto:load', (_e, path: string) => readScript(path))
  ipcMain.handle('suite:open', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Mở bộ test',
      defaultPath: testsDir(),
      filters: [{ name: 'Bộ test ADB Kit', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (r.canceled || !r.filePaths[0]) return null
    return { path: r.filePaths[0], suite: readSuite(r.filePaths[0]) }
  })
  ipcMain.handle('suite:save', async (_e, suite: Suite, path: string | null) => {
    let target = path
    if (!target) {
      mkdirSync(testsDir(), { recursive: true })
      const r = await dialog.showSaveDialog(win!, {
        title: 'Lưu bộ test',
        defaultPath: join(testsDir(), `BoTest_${suite.name.replace(/[^\p{L}\p{N}_-]+/gu, '_')}.json`),
        filters: [{ name: 'Bộ test ADB Kit', extensions: ['json'] }]
      })
      if (r.canceled || !r.filePath) return null
      target = r.filePath
    }
    writeSuite(target, suite)
    return target
  })
  ipcMain.handle('suite:pick-scripts', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Chọn kịch bản',
      defaultPath: testsDir(),
      filters: [{ name: 'Kịch bản ADB Kit', extensions: ['json'] }],
      properties: ['openFile', 'multiSelections']
    })
    return r.canceled ? [] : r.filePaths.map(scriptInfo)
  })
  ipcMain.handle('suite:script-info', (_e, paths: string[]) => paths.map(scriptInfo))
  ipcMain.handle('suite:pick-data', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Chọn file dữ liệu CSV',
      filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }],
      properties: ['openFile']
    })
    if (r.canceled || !r.filePaths[0]) return null
    const rows = parseCsv(readFileSync(r.filePaths[0], 'utf8'))
    return { path: r.filePaths[0], rows: rows.length, columns: Object.keys(rows[0] ?? {}) }
  })
}

/* --------------------------------------------- live network / permissions */

let liveNet: WebViewInspector | null = null
let liveChucker: ChuckerWatcher | null = null
let netQueue: NetCall[] = []
setInterval(() => {
  if (!netQueue.length) return
  const batch = netQueue
  netQueue = []
  send('net:calls', batch)
}, 250)

/** The app being captured, and a counter so that the latest start / stop always wins. */
let liveFor: { serial: string; pkg: string } | null = null
let captureSeq = 0

async function stopCapture(): Promise<void> {
  captureSeq++
  const [n, c] = [liveNet, liveChucker]
  liveNet = null
  liveChucker = null
  liveFor = null
  await n?.stop()
  await c?.stop()
}

async function startCapture(serial: string, pkg: string): Promise<void> {
  await stopCapture()
  const mine = captureSeq
  netQueue = []
  const devNow = Number((await shell(serial, 'date +%s')).stdout.trim()) * 1000 || Date.now()
  if (mine !== captureSeq) return // another app was chosen meanwhile
  // Native apps (OkHttp + Chucker) have no WebView to inspect: read Chucker's database.
  const chk = new ChuckerWatcher(serial, pkg, { onCall: (c) => (netQueue.push(c), noteCall(serial, pkg, c)), onInfo: (m) => send('net:info', m) }, Date.now() - 1000)
  liveChucker = chk
  const chkReady = chk.start().catch(() => false)
  const insp = new WebViewInspector(
    serial,
    pkg,
    devNow,
    {
      onCall: (c) => {
        netQueue.push(c)
        noteCall(serial, pkg, c)
      },
      onInfo: (m) => {
        if (m !== NO_WEB) return send('net:info', m)
        // Only complain when neither source works.
        void chkReady.then((ok) => {
          if (!ok)
            send('net:info', 'Chưa đọc được API: app chưa mở trang web nào, hoặc không phải bản debug')
        })
      },
      onError: (e) => {
        noteError(serial, pkg, e)
        if (e.kind !== 'network') send('net:info', `⚠ ${e.kind === 'exception' ? 'Lỗi JS' : e.kind}: ${e.message}`)
      }
    },
    { errors: true, network: true, bridge: true, idleMs: 3000 }
  )
  liveNet = insp
  liveFor = { serial, pkg }
  insp.start()
}

/** Note the app's calls and errors on a phone that is not the selected one, without showing them. */
async function listenQuietly(serial: string, pkg: string): Promise<() => Promise<void>> {
  if (liveFor?.serial === serial && liveFor.pkg === pkg) return async () => {} // already listening
  const devNow = Number((await shell(serial, 'date +%s')).stdout.trim()) * 1000 || Date.now()
  const chk = new ChuckerWatcher(serial, pkg, { onCall: (c) => noteCall(serial, pkg, c), onInfo: () => {} }, Date.now() - 1000)
  void chk.start().catch(() => false)
  const web = new WebViewInspector(serial, pkg, devNow, { onCall: (c) => noteCall(serial, pkg, c), onInfo: () => {}, onError: (e) => noteError(serial, pkg, e) }, { errors: true, network: true, bridge: true, idleMs: 3000 })
  web.start()
  return async () => {
    await web.stop()
    await chk.stop()
  }
}

/** A test run listens to the app itself: hand the app over, and take it back afterwards. */
async function withoutCapture<T>(run: () => Promise<T>): Promise<T> {
  const was = liveFor
  if (was) await stopCapture()
  const seq = captureSeq
  try {
    return await run()
  } finally {
    if (was && seq === captureSeq) void startCapture(was.serial, was.pkg)
  }
}

/** Size of a directory tree in bytes. */
function dirSize(p: string): number {
  let total = 0
  for (const e of readdirSync(p, { withFileTypes: true })) {
    const f = join(p, e.name)
    total += e.isDirectory() ? dirSize(f) : statSync(f).size
  }
  return total
}

/** Run folders inside the ADB Kit reports directory (never anything else). */
function reportDirs(): { path: string; mtime: number; bytes: number }[] {
  const root = reportsRoot()
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d{4}-\d\d-\d\dT/.test(e.name))
    .map((e) => {
      const p = join(root, e.name)
      return { path: p, mtime: statSync(p).mtimeMs, bytes: dirSize(p) }
    })
}

function registerReportsIpc(): void {
  ipcMain.handle('reports:stats', () => {
    const dirs = reportDirs()
    return {
      count: dirs.length,
      bytes: dirs.reduce((a, d) => a + d.bytes, 0),
      oldest: dirs.length ? Math.min(...dirs.map((d) => d.mtime)) : null
    }
  })
  ipcMain.handle('reports:clean', (_e, olderThanDays: number) => {
    const cutoff = Date.now() - olderThanDays * 86_400_000
    let deleted = 0
    let freed = 0
    for (const d of reportDirs()) {
      if (d.mtime >= cutoff) continue
      rmSync(d.path, { recursive: true, force: true })
      deleted++
      freed += d.bytes
    }
    return { deleted, freed }
  })
}

function registerInspectIpc(): void {
  registerReportsIpc()
  ipcMain.handle('net:start', (_e, serial: string, pkg: string) => startCapture(serial, pkg))
  ipcMain.handle('proxy:start', (_e, serial: string, decrypt: boolean) =>
    startPhoneProxy(serial, decrypt, { onCall: (c) => (netQueue.push(c), noteCall(serial, '', c)), onInfo: (m) => send('net:info', m) })
  )
  ipcMain.handle('proxy:stop', () => stopPhoneProxy())
  ipcMain.handle('proxy:status', () => proxyStatus())
  ipcMain.handle('proxy:cert', (_e, serial: string) => pushProxyCa(serial))
  ipcMain.handle('desk:start', (_e, serial: string, config: Partial<DeskConfig>) => startDesk(serial, config))
  ipcMain.handle('desk:stop', () => stopDesk())
  ipcMain.handle('desk:uninstall', (_e, serial: string) => uninstallDeskApp(serial))
  ipcMain.handle('desk:config', (_e, config: Partial<DeskConfig>) => setDeskConfig(config))
  ipcMain.handle('desk:state', () => ({ status: deskStatus(), snapshot: deskSnapshot() }))
  ipcMain.handle('net:stop', () => stopCapture())
  ipcMain.handle('net:reload', async (_e, serial: string, pkg: string) => {
    liveNet?.eager()
    if (liveNet?.connected) return liveNet.reload()
    // Native app: restart it so its startup calls are captured too.
    if (liveChucker?.active && serial && pkg) {
      await shell(serial, `am force-stop ${q(pkg)}`)
      await shell(serial, `monkey -p ${q(pkg)} -c android.intent.category.LAUNCHER 1`)
      send('net:info', 'Đã khởi động lại app')
      return true
    }
    return false
  })
  // Recorded API answers ("bộ dữ liệu giả") as JSON files, for replay later or in scripts.
  ipcMain.handle('net:save-mock-set', async (_e, rules: MockRule[], name: string) => {
    mkdirSync(testsDir(), { recursive: true })
    const r = await dialog.showSaveDialog(win!, {
      title: 'Lưu bộ API đã ghi',
      defaultPath: join(testsDir(), `${name.replace(/[^\w-]+/g, '_') || 'api'}.mock.json`),
      filters: [{ name: 'Bộ API giả lập', extensions: ['json'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, JSON.stringify(rules, null, 1))
    return r.filePath
  })
  ipcMain.handle('net:open-mock-set', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Mở bộ API đã ghi', defaultPath: testsDir(), filters: [{ name: 'Bộ API giả lập', extensions: ['json'] }], properties: ['openFile'] })
    if (r.canceled || !r.filePaths[0]) return null
    const rules = JSON.parse(readFileSync(r.filePaths[0], 'utf8')) as MockRule[]
    if (!Array.isArray(rules) || rules.some((x) => typeof x?.match !== 'string' || !x.action)) throw new Error('File không phải bộ API giả lập của ADB Kit')
    return { path: r.filePaths[0], rules }
  })
  ipcMain.handle('net:mocks', async (_e, rules: MockRule[]) => {
    if (!liveNet) throw new Error('Chưa theo dõi app nào')
    await liveNet.setMocks(rules)
  })
  ipcMain.handle('net:send', (_e, req: ApiRequest) => sendApiRequest(req))
  ipcMain.handle(
    'net:export-kbkt',
    async (_e, runs: ApiProbeRun[], meta: { template: string; title: string; code: string; author: string }) => {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const dir = join(reportsRoot(), `${stamp}_KBKT-API`)
      mkdirSync(dir, { recursive: true })
      const template = templateFor({ template: meta.template } as Suite, templatesDir)
      const safeName = (meta.title || 'API').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60)
      const out = await exportApiProbeKbkt(template, join(dir, `KBKT_API_${safeName}.xlsx`), meta, runs)
      eShell.showItemInFolder(out)
      return out
    }
  )
  ipcMain.handle('net:import-postman', async (_e, pkg?: string) => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Nhập Postman Collection (.json)',
      filters: [{ name: 'Postman Collection', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (r.canceled || !r.filePaths[0]) return null
    const raw = readFileSync(r.filePaths[0], 'utf8')
    const parsed = importPostmanCollection(raw, pkg)
    return { path: r.filePaths[0], ...parsed }
  })
  ipcMain.handle('net:export-postman', async (_e, name: string, items: SavedApiItem[], vars: Record<string, string>) => {
    mkdirSync(testsDir(), { recursive: true })
    const safe = (name || 'adbkit_api').replace(/[^\w-]+/g, '_')
    const r = await dialog.showSaveDialog(win!, {
      title: 'Xuất Postman Collection v2.1',
      defaultPath: join(testsDir(), `${safe}.postman_collection.json`),
      filters: [{ name: 'Postman Collection', extensions: ['json'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, exportPostmanCollection(name, items, vars))
    eShell.showItemInFolder(r.filePath)
    return r.filePath
  })
  ipcMain.handle('auto:baselines-dir', () => {
    const dir = join(app.getPath('documents'), 'ADB Kit', 'baselines')
    mkdirSync(dir, { recursive: true })
    return eShell.openPath(dir)
  })

  ipcMain.handle('perm:list', (_e, serial: string, pkg: string) => getPermissions(serial, pkg))
  ipcMain.handle('perm:set', (_e, serial: string, pkg: string, perm: string, grant: boolean) => setRuntime(serial, pkg, perm, grant))
  ipcMain.handle('perm:appop', (_e, serial: string, pkg: string, op: string, mode: string) => setAppOp(serial, pkg, op, mode))
  ipcMain.handle('perm:revoke-all', (_e, serial: string, pkg: string) => revokeAllRuntime(serial, pkg))
  ipcMain.handle('perm:fresh', async (_e, serial: string, pkg: string, mode: FreshMode, perms: FreshPerms): Promise<CmdResult> => {
    try {
      const r = await freshApp(serial, pkg, mode, perms)
      return { ok: true, output: r.notes.join('\n') }
    } catch (e) {
      return { ok: false, output: (e as Error).message }
    }
  })
  ipcMain.handle('perm:settings', (_e, serial: string, pkg: string) => openAppSettings(serial, pkg))
}

function registerFigmaIpc(): void {
  ipcMain.handle('clipboard:read-image', async () => {
    try {
      const items = await clipboard.read()
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'))
        if (type) {
          const res = await item.getType(type)
          if (res && typeof (res as Blob).arrayBuffer === 'function') {
            const buf = Buffer.from(await (res as Blob).arrayBuffer())
            return `data:${type};base64,${buf.toString('base64')}`
          }
        }
      }
    } catch {
      /* fallback */
    }
    return null
  })
  ipcMain.handle('figma:has-token', () => !!getToken())
  ipcMain.handle('figma:set-token', (_e, token: string) => setToken(token))
  ipcMain.handle('figma:pages', (_e, fileKey: string) => listPages(fileKey))
  ipcMain.handle('figma:load', (_e, fileKey: string, nodeId: string, refresh: boolean) => loadPage(fileKey, nodeId, refresh))
  ipcMain.handle('figma:image', (_e, fileKey: string, nodeId: string) => frameImage(fileKey, nodeId))
  // dp = px / (density / 160); the override (Settings → display size) wins over the panel's.
  ipcMain.handle('device:density', async (_e, serial: string) => {
    const out = (await shell(serial, 'wm density')).stdout
    const m = /Override density:\s*(\d+)/.exec(out) ?? /Physical density:\s*(\d+)/.exec(out)
    return m ? Number(m[1]) : 160
  })
  ipcMain.handle('figma:fit-screen', (_e, serial: string, wDp: number, hDp: number) => fitPhoneToFigma(serial, wDp, hDp))
  ipcMain.handle('figma:reset-screen', (_e, serial: string) => resetFormFactor(serial))
}

function registerMiniAppIpc(): void {
  ipcMain.handle('mini:webviews', (_e, serial: string) => listWebViews(serial))
  ipcMain.handle('mini:devtools', (_e, serial: string, socket: string, page: WebPage) => openDevTools(serial, socket, page))
  ipcMain.handle('mini:list', (_e, serial: string, pkg: string) => listMiniApps(serial, pkg))
  ipcMain.handle('mini:clear-cache', (_e, serial: string, pkg: string, appId: string) => clearMiniAppCache(serial, pkg, appId))
  ipcMain.handle('mini:open-link', (_e, serial: string, url: string, pkg?: string) => openLink(serial, url, pkg))
  ipcMain.handle('mini:measure', (_e, serial: string, pkg: string, url: string, appId?: string, cold?: boolean) => measureOpen(serial, pkg, url, appId, cold))
  app.on('will-quit', () => void closeForwards())
}

function registerDevConfIpc(): void {
  ipcMain.handle('conf:get', (_e, serial: string) => getConfig(serial))
  ipcMain.handle('conf:set', (_e, serial: string, key: ConfKey, value: string) => setConfig(serial, key, value))
  ipcMain.handle('conf:restore', (_e, serial: string) => restoreConfig(serial))
  ipcMain.handle('net:cut', (_e, serial: string, seconds: number) => cutNetwork(serial, seconds))
  ipcMain.handle('conf:app-locale', (_e, serial: string, pkg: string, locale: string) => setAppLocale(serial, pkg, locale))
  ipcMain.handle('gps:set', (_e, serial: string, lat: number, lng: number) => setLocation(serial, lat, lng))
  ipcMain.handle('gps:route', (_e, serial: string, from: [number, number], to: [number, number], seconds: number) => moveRoute(serial, from, to, seconds))
  ipcMain.handle('gps:clear', (_e, serial: string) => clearLocation(serial))
  ipcMain.handle('gps:active', (_e, serial: string) => gpsActive(serial))
  ipcMain.handle('gps:search', (_e, query: string, near?: [number, number]) => searchPlace(query, near))
  setupMapRequests()
  ipcMain.handle('matrix:apply', (_e, serial: string, presetId: string) => applyFormFactor(serial, presetId))
  ipcMain.handle('matrix:reset', (_e, serial: string) => resetFormFactor(serial))
  ipcMain.handle('board:shoot', async (_e, serial: string, ids: string[]) => {
    if (runner || suiteRunner || multiRun || explorer || quick || sizeRun) throw new Error('Đang có test khác chạy')
    const r = new SizeRun(serial, ids, (ev) => send('board:event', ev))
    sizeRun = r
    try {
      await r.run()
    } finally {
      if (sizeRun === r) sizeRun = null
    }
  })
  ipcMain.handle('board:stop', () => sizeRun?.stop())
  ipcMain.handle('board:restore', (_e, serial: string) => restoreSize(serial))
  ipcMain.handle('board:save', (_e, rows: BoardRow[], about: string) => {
    const file = saveBoard(reportsRoot(), rows, about)
    eShell.showItemInFolder(file)
  })
  ipcMain.handle('matrix:cutouts', (_e, serial: string) => getAvailableCutouts(serial))
  // Never leave a fake location behind when ADB Kit closes.
  app.on('before-quit', () => void clearAllLocations())
  ipcMain.handle('net:profile', (_e, p: NetProfile | null) => liveNet?.setProfile(p))
}

/* Background crash / ANR watch for the phones on screen (outside test runs too). */
const bgCrash = new Map<string, CrashWatcher>()
function registerCrashIpc(): void {
  ipcMain.handle('crash:watch', (_e, serials: string[]) => {
    for (const [s, w] of bgCrash) {
      if (serials.includes(s)) continue
      w.stop()
      bgCrash.delete(s)
    }
    for (const serial of serials) {
      if (bgCrash.has(serial)) continue
      const last = new Map<string, number>()
      const w = new CrashWatcher(serial, (c: Crash) => {
        // A crash loop fires again and again: one notice per app every 30 s is enough.
        const key = `${c.type}|${c.pkg}`
        if (Date.now() - (last.get(key) ?? 0) < 30_000) return
        last.set(key, Date.now())
        send('crash:event', { serial, type: c.type, pkg: c.pkg, summary: c.summary, lines: c.lines.slice(0, 40), at: Date.now() })
      }, true)
      bgCrash.set(serial, w)
    }
  })
  app.on('will-quit', () => bgCrash.forEach((w) => w.stop()))
}

/* Manual screen recording (screenrecord on the phone → MP4 in Videos/ADB Kit). */
const manualRec = new Map<string, { rec: { stop: () => Promise<string[]> }; dir: string; started: number }>()
function registerRecordIpc(): void {
  ipcMain.handle('rec:start', async (_e, serial: string) => {
    if (manualRec.has(serial)) throw new Error('Đang quay rồi')
    const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const dir = join(app.getPath('videos'), 'ADB Kit', `quay-${stamp}-${serial.replace(/[^\w-]+/g, '_').slice(-6)}`)
    mkdirSync(dir, { recursive: true })
    let rec: { stop: () => Promise<string[]> }
    if (isIos(serial)) {
      const s = iosSession(serial)
      await s.record(join(dir, 'video.mp4'))
      rec = { stop: async () => (await s.stopRecording()).map((f) => basename(f)) }
    } else {
      const r = new ScreenRecorder(serial, dir)
      r.start()
      rec = r
    }
    const started = Date.now()
    manualRec.set(serial, { rec, dir, started })
    return started
  })
  ipcMain.handle('rec:stop', async (_e, serial: string) => {
    const r = manualRec.get(serial)
    manualRec.delete(serial)
    if (!r) return null
    const files = await r.rec.stop()
    if (!files.length) {
      rmSync(r.dir, { recursive: true, force: true })
      throw new Error('Không lấy được video từ máy')
    }
    return join(r.dir, files[0])
  })
  app.on('will-quit', () => manualRec.forEach((r) => void r.rec.stop()))
}

/* App data (debuggable apps) and one-time codes. */
const otpWatchers = new Map<string, OtpWatcher>()
function registerDataIpc(): void {
  ipcMain.handle('data:list', (_e, serial: string, pkg: string) => listAppData(serial, pkg))
  ipcMain.handle('data:prefs', (_e, serial: string, pkg: string, path: string) => readPrefs(serial, pkg, path))
  ipcMain.handle('data:save-prefs', (_e, serial: string, pkg: string, path: string, entries: PrefEntry[]) => writePrefs(serial, pkg, path, entries))
  ipcMain.handle('data:tables', (_e, serial: string, pkg: string, path: string) => dbTables(serial, pkg, path))
  ipcMain.handle('data:query', (_e, serial: string, pkg: string, path: string, sql: string) => dbQuery(serial, pkg, path, sql))
  ipcMain.handle('data:mmkv', (_e, serial: string, pkg: string, path: string) => readMmkv(serial, pkg, path))
  ipcMain.handle('links:list', (_e, serial: string, pkg: string) => appLinks(serial, pkg))
  ipcMain.handle('links:open-activity', (_e, serial: string, pkg: string, activity: string) => openActivity(serial, pkg, activity))
  // OTP: start() remembers the notifications already on the phone; poll() returns new codes.
  ipcMain.handle('login:fill', (_e, serial: string, user: string, password: string) => fillLogin(serial, user, password))
  ipcMain.handle('otp:start', (_e, serial: string) => void otpWatchers.set(serial, new OtpWatcher(serial)))
  ipcMain.handle('otp:poll', (_e, serial: string) => otpWatchers.get(serial)?.poll() ?? [])
  ipcMain.handle('otp:stop', (_e, serial: string) => void otpWatchers.delete(serial))
  // Type text on the phone with `input text` (ASCII); the renderer pastes anything else.
  ipcMain.handle('device:type', (_e, serial: string, text: string) => shell(serial, `input text ${q(text.replace(/ /g, '%s'))}`))
}

/* BA requirement documents: import, browse, check the phone screen against them, export KBKT. */
function registerReqDocIpc(): void {
  const store = new ReqDocStore(join(app.getPath('userData'), 'reqdocs'))
  ipcMain.handle('req:import', async (_e, path?: string) => {
    if (!path) {
      const r = await dialog.showOpenDialog({ title: 'Chọn tài liệu yêu cầu (TLNV / MTYCTD)', properties: ['openFile'], filters: [{ name: 'Word', extensions: ['docx'] }] })
      if (r.canceled || !r.filePaths[0]) return null
      path = r.filePaths[0]
    }
    return store.import(path)
  })
  ipcMain.handle('req:list', () => store.list())
  ipcMain.handle('req:get', (_e, id: string) => store.get(id))
  ipcMain.handle('req:remove', (_e, id: string) => store.remove(id))
  ipcMain.handle('req:image', (_e, id: string, name: string) => store.image(id, name))
  ipcMain.handle('req:scan', (_e, serial: string) => scanScreen(serial))
  ipcMain.handle('req:fill', (_e, serial: string, value: string, label?: string) => fillValue(serial, value, label))
  // Straight from the document to "Test tay": the KBKT is written next to the evidence and read back.
  ipcMain.handle('req:test-now', async (_e, id: string, cases: ReqCase[], meta: { template: string; code: string; author: string; tester: string }) => {
    const doc = store.get(id)
    const name = kbktNameOf(doc.file)
    const dir = join(testTayRoot(), kbktFolder(name), 'nguon')
    mkdirSync(dir, { recursive: true })
    const template = templateFor({ template: meta.template } as Suite, templatesDir)
    const about = { title: doc.title, code: meta.code, author: meta.author, tester: meta.tester }
    let file = join(dir, name)
    try {
      await exportCases(cases, file, template, about)
    } catch (e) {
      if (!/EBUSY|EPERM|EACCES/.test((e as NodeJS.ErrnoException).code ?? '')) throw e
      // Open in Excel: leave that copy alone and write another one.
      file = join(dir, name.replace(/(\.xlsx)?$/i, `_${Date.now()}.xlsx`))
      await exportCases(cases, file, template, about)
    }
    const { layout, rows } = await readKbkt(file)
    return { file, layout, rows }
  })
  ipcMain.handle('req:export-kbkt', async (_e, id: string, cases: ReqCase[], meta: { template: string; code: string; author: string; tester: string }) => {
    const doc = store.get(id)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const dir = join(reportsRoot(), `${stamp}_KBKT-TU-TAI-LIEU`)
    mkdirSync(dir, { recursive: true })
    const template = templateFor({ template: meta.template } as Suite, templatesDir)
    const out = await exportCases(cases, join(dir, kbktNameOf(doc.file)), template, { title: doc.title, code: meta.code, author: meta.author, tester: meta.tester })
    eShell.showItemInFolder(out)
    return out
  })
}

function registerJiraIpc(): void {
  ipcMain.handle('jira:get', () => getJira())
  ipcMain.handle('jira:set', (_e, conf: JiraConf, token?: string) => setJira(conf, token))
  ipcMain.handle('jira:test', (_e, conf?: JiraConf, token?: string) => testJira(conf, token))
  // Only files of a bug report folder inside ADB Kit's reports directory can be attached.
  ipcMain.handle('jira:create', (_e, input: { summary: string; markdown: string; severity: Severity; dir: string }) => {
    const root = reportsRoot()
    const dir = resolvePath(input.dir)
    if (!dir.startsWith(resolvePath(root)) || !existsSync(dir)) throw new Error('Thư mục báo cáo không hợp lệ')
    const files = readdirSync(dir)
      .filter((f) => f === 'screenshot.png' || f.endsWith('.zip'))
      .map((f) => join(dir, f))
    return createJiraIssue({ summary: input.summary, markdown: input.markdown, severity: input.severity, files })
  })
  ipcMain.handle('os:open-external', (_e, url: string) => {
    if (!/^https?:\/\//i.test(url)) throw new Error('Chỉ mở được link http(s)')
    return eShell.openExternal(url)
  })
}

/** Test-bench tools: manual KBKT testing with evidence, saved app states, and durability ("độ bền") tests. */
function registerToolsIpc(): void {
  const states = stateStore()
  const modelOf = async (serial: string): Promise<string> => (await listDevices()).find((d) => d.serial === serial)?.model ?? serial

  // Manual testing with evidence
  ipcMain.handle('manual:capture', (_e, serial: string, input: EvidenceInput) => captureEvidence(serial, testTayRoot(), input))
  ipcMain.handle('manual:open-root', async () => {
    mkdirSync(testTayRoot(), { recursive: true })
    return eShell.openPath(testTayRoot())
  })
  ipcMain.handle('manual:reveal', (_e, path: string) => {
    if (path) eShell.showItemInFolder(path)
  })

  // Saved app states (login, settings, local data)
  ipcMain.handle('state:list', (_e, pkg?: string) => states.list(pkg))
  ipcMain.handle('state:save', async (_e, serial: string, pkg: string, name: string, note: string) => states.save(serial, pkg, name, note, await modelOf(serial)))
  ipcMain.handle('state:restore', (_e, serial: string, id: string, launch?: boolean) => states.restore(serial, id, { launch }))
  ipcMain.handle('state:rename', (_e, id: string, name: string, note?: string) => states.rename(id, name, note))
  ipcMain.handle('state:remove', (_e, id: string) => states.remove(id))
  ipcMain.handle('state:export', async (_e, id: string) => {
    const meta = states.list().find((m) => m.id === id)
    if (!meta) throw new Error('Không tìm thấy trạng thái')
    const r = await dialog.showSaveDialog(win!, {
      title: 'Xuất trạng thái app',
      defaultPath: join(app.getPath('documents'), `${meta.name.replace(/[\\/:*?"<>|]+/g, '_')}.adbstate`),
      filters: [{ name: 'Trạng thái app ADB Kit', extensions: ['adbstate'] }]
    })
    if (r.canceled || !r.filePath) return null
    await states.exportTo(id, r.filePath)
    return r.filePath
  })
  ipcMain.handle('state:import', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Nhập trạng thái app', filters: [{ name: 'Trạng thái app ADB Kit', extensions: ['adbstate'] }], properties: ['openFile'] })
    if (r.canceled || !r.filePaths[0]) return null
    return states.importFrom(r.filePaths[0])
  })
  ipcMain.handle('state:usage', () => states.usage())

  // Durability tests
  ipcMain.handle('stress:status', (_e, serial: string) => stress.status(serial))
  ipcMain.handle('stress:apply', (_e, serial: string, id: string, value: string, pkg?: string) => stress.apply(serial, id, value, pkg))
  ipcMain.handle('stress:restore', (_e, serial: string, id?: string, pkg?: string) => stress.restore(serial, id, pkg))

  // Live performance of the app under test
  ipcMain.handle('perf:sample', (_e, serial: string, pkg: string, t0: number) => liveSample(serial, pkg, t0))
  ipcMain.handle('perf:reset', (_e, serial: string, pkg: string) => liveReset(serial, pkg))
  ipcMain.handle('perf:export', async (_e, pkg: string, samples: LiveSample[], marks: LiveMark[]) => {
    const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const r = await dialog.showSaveDialog(win!, {
      title: 'Lưu số liệu hiệu năng',
      defaultPath: join(app.getPath('documents'), `hieu-nang_${pkg.replace(/[^\w.-]+/g, '_') || 'app'}_${stamp}.csv`),
      filters: [{ name: 'CSV (mở bằng Excel)', extensions: ['csv'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, liveCsv(samples, marks))
    return r.filePath
  })

  // Notification tests (no server / Firebase key)
  ipcMain.handle('push:info', (_e, serial: string, pkg: string) => pushInfo(serial, pkg))
  ipcMain.handle('push:post', (_e, serial: string, input: PushInput) => pushPost(serial, input))
  ipcMain.handle('push:open', (_e, serial: string, input: PushInput) => pushOpen(serial, input))
}

function registerBugIpc(): void {
  registerDevConfIpc()
  registerJiraIpc()
  registerCrashIpc()
  registerDataIpc()
  registerRecordIpc()
  registerReqDocIpc()
  registerToolsIpc()
  ipcMain.handle('bug:snap', (_e, serial: string) => {
    if (!isIos(serial)) return snapBug(serial, reportsRoot())
    const s = iosSession(serial)
    const i = iosDevices.info(serial)
    const device = { manufacturer: 'Apple', model: i?.model ?? 'iPhone', android: '', sdk: '', abi: '', battery: '', screen: `${s.fullWidth}x${s.fullHeight}`, ios: i?.version ?? '' }
    return snapIos(serial, device, (file) => s.shot(file), reportsRoot())
  })
  ipcMain.handle('bug:save', (_e, id: string, input: BugInput) => saveBug(id, input))
  ipcMain.handle('bug:discard', (_e, id: string) => discardBug(id))
}

function registerAutomationIpc(): void {
  registerBugIpc()
  registerSuiteIpc()
  registerInspectIpc()
  registerFigmaIpc()
  registerMiniAppIpc()
  ipcMain.handle('ui:dump', (_e, serial: string) => dumpUi(serial))

  ipcMain.handle('auto:run', async (_e, serial: string, script: Script, opts: RunOptions) => {
    if (runner || suiteRunner || multiRun || explorer || quick) throw new Error('Đang có test chạy')
    const r = new Runner(serial, script, opts, () => sessionOf(serial), (ev) => send('auto:event', ev), reportsRoot())
    runner = r
    try {
      await withoutCapture(() => r.run())
    } catch (e) {
      send('auto:event', { kind: 'end', result: 'failed', message: `Lỗi bộ chạy: ${(e as Error).message}` })
    } finally {
      if (runner === r) runner = null
    }
  })
  ipcMain.handle('auto:stop', () => runner?.stop())

  ipcMain.handle('auto:open', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Mở kịch bản',
      filters: [{ name: 'ADB Kit test', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (r.canceled || !r.filePaths[0]) return null
    const script = JSON.parse(readFileSync(r.filePaths[0], 'utf8')) as Script
    if (!Array.isArray(script.steps)) throw new Error('Không phải kịch bản của ADB Kit')
    return { path: r.filePaths[0], script }
  })
  ipcMain.handle('auto:save', async (_e, script: Script, path: string | null) => {
    let target = path
    if (!target) {
      const dir = join(app.getPath('documents'), 'ADB Kit', 'tests')
      mkdirSync(dir, { recursive: true })
      const r = await dialog.showSaveDialog(win!, {
        title: 'Lưu kịch bản',
        defaultPath: join(dir, `${script.name.replace(/[^\w-]+/g, '_') || 'test'}.json`),
        filters: [{ name: 'ADB Kit test', extensions: ['json'] }]
      })
      if (r.canceled || !r.filePath) return null
      target = r.filePath
    }
    writeFileSync(target, JSON.stringify(script, null, 2))
    return target
  })
  ipcMain.handle('os:open', (_e, path: string) => eShell.openPath(path))
  ipcMain.handle('auto:reports-dir', () => {
    mkdirSync(reportsRoot(), { recursive: true })
    return eShell.openPath(reportsRoot())
  })
  ipcMain.handle('auto:trends', async () => {
    mkdirSync(reportsRoot(), { recursive: true })
    const file = writeTrends(reportsRoot())
    await eShell.openPath(file)
    return file
  })
  // Compare two runs: pick the older then the newer report folder.
  ipcMain.handle('auto:compare', async () => {
    mkdirSync(reportsRoot(), { recursive: true })
    const pick = async (title: string): Promise<string | null> => {
      const r = await dialog.showOpenDialog(win!, { title, defaultPath: reportsRoot(), properties: ['openDirectory'] })
      return r.canceled ? null : (r.filePaths[0] ?? null)
    }
    const a = await pick('Chọn thư mục báo cáo LẦN TRƯỚC (bản cũ)')
    if (!a) return null
    const b = await pick('Chọn thư mục báo cáo LẦN NÀY (bản mới)')
    if (!b) return null
    const file = compareReports(a, b, reportsRoot())
    await eShell.openPath(file)
    return file
  })
}

function registerIpc(): void {
  registerAutomationIpc()
  ipcMain.handle('adb:info', async () => ({ path: adbPath(), version: await adbVersion() }))
  ipcMain.handle('update:info', () => updateInfo())
  ipcMain.handle('update:check', () => checkForUpdate(true))
  ipcMain.handle('update:download', () => downloadUpdate())
  ipcMain.handle('update:install', () => installUpdate())
  ipcMain.handle('adb:install', async () => {
    const path = await installPlatformTools()
    await pollDevices()
    return { path, version: await adbVersion() }
  })
  ipcMain.handle('devices:list', async () => {
    const list: DeviceInfo[] = await withNames(await listDevices())
    lastDevices = JSON.stringify(list)
    return list
  })
  ipcMain.handle('ios:list', () => iosDevices.list())
  ipcMain.handle('ios:permission', () => eShell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Camera'))
  ipcMain.handle('device:details', (_e, serial: string) => deviceDetails(serial))
  ipcMain.handle('device:connect', async (_e, addr: string) => {
    const r = await adb(['connect', addr], 15_000)
    const out = (r.stdout + r.stderr).trim()
    return { ok: /connected to/.test(out) && !/cannot|failed/.test(out), output: out }
  })
  ipcMain.handle('device:pair', async (_e, addr: string, code: string) => {
    const r = await adb(['pair', addr, code], 30_000)
    const out = (r.stdout + r.stderr).trim()
    return { ok: /Successfully paired/.test(out), output: out }
  })
  ipcMain.handle('device:disconnect', async (_e, serial: string) => {
    const r = await adb(['disconnect', serial])
    return { ok: r.code === 0, output: (r.stdout + r.stderr).trim() }
  })
  ipcMain.handle('device:reconnect', async (_e, serial: string) => {
    // Wi-Fi phones have to be dialled again; a cable only needs its connection reset.
    const wifi = /:\d+$/.test(serial)
    if (wifi) await adb(['disconnect', serial])
    const r = await adb(wifi ? ['connect', serial] : ['-s', serial, 'reconnect'])
    const output = (r.stdout + r.stderr).trim()
    return { ok: r.code === 0 && !/failed|cannot|unable|error/i.test(output), output }
  })
  ipcMain.handle('device:page', async (_e, serial: string, page: string) => {
    await shell(serial, 'input keyevent WAKEUP')
    const action = page === 'dev-options' ? 'APPLICATION_DEVELOPMENT_SETTINGS' : page === 'storage' ? 'INTERNAL_STORAGE_SETTINGS' : ''
    if (action) await shell(serial, `am start -a android.settings.${action}`)
  })
  ipcMain.handle('device:tcpip', async (_e, serial: string) => {
    // Find the Wi-Fi IP first, switch adbd to TCP mode, then connect to it.
    const ip = await adb(['-s', serial, 'shell', 'ip -f inet addr show wlan0'])
    const m = /inet ([\d.]+)/.exec(ip.stdout)
    if (!m) return { ok: false, output: 'Thiết bị chưa có IP Wi-Fi (wlan0). Hãy kết nối Wi-Fi trước.' }
    await adb(['-s', serial, 'tcpip', '5555'])
    await new Promise((r) => setTimeout(r, 1500))
    const c = await adb(['connect', `${m[1]}:5555`], 15_000)
    const out = (c.stdout + c.stderr).trim()
    return { ok: /connected to/.test(out), output: out }
  })

  ipcMain.handle('mirror:start', (_e, serial: string, opts: MirrorOptions) => startMirror(serial, opts))
  ipcMain.handle('mirror:stop', (_e, serial: string) => endMirror(serial))
  ipcMain.on('mirror:focus', (_e, serial: string | null) => mirrors.focus(serial))
  ipcMain.handle('mirror:replay', (_e, serial?: string) => mirrors.clips(serial))
  ipcMain.on('mirror:replay-on', (_e, on: boolean) => mirrors.setReplay(on))
  ipcMain.on('mirror:control', (_e, bytes: Uint8Array, serial?: string) => mirrors.control(bytes, serial))

  // Auto-rotate would immediately undo a manual rotation (the phone lying flat reads as portrait),
  // so switch it off before asking scrcpy to rotate. Returns whether it was on.
  ipcMain.handle('device:disable-auto-rotate', async (_e, serial: string) => {
    const r = await shell(serial, 'settings get system accelerometer_rotation')
    const wasOn = r.stdout.trim() === '1'
    if (wasOn) await shell(serial, 'settings put system accelerometer_rotation 0')
    return wasOn
  })

  // Raw PNG, used as a placeholder until the encoder emits its first frame
  // (some devices only encode once the screen content changes).
  ipcMain.handle('device:screencap', (_e, serial: string) => adbBinary(['-s', serial, 'exec-out', 'screencap', '-p']))
  ipcMain.handle('device:screenshot', async (_e, serial: string) => {
    const png = isIos(serial) ? null : await adbBinary(['-s', serial, 'exec-out', 'screencap', '-p'])
    const dir = join(app.getPath('pictures'), 'ADB Kit')
    mkdirSync(dir, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const file = join(dir, `screenshot-${stamp}.png`)
    if (png) writeFileSync(file, png)
    else await iosSession(serial).shot(file)
    return file
  })
  ipcMain.handle('os:reveal', (_e, path: string) => eShell.showItemInFolder(path))

  ipcMain.handle('apk:pick', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Chọn file APK',
      filters: [{ name: 'Gói Android', extensions: ['apk'] }],
      properties: ['openFile']
    })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('apk:install', (_e, serial: string, apk: string, flags: InstallFlags) => installApk(serial, apk, flags))

  ipcMain.handle('apk:reinstall', async (_e, serial: string, apk: string, pkg: string, flags: InstallFlags) => {
    if (!/^[\w.]+$/.test(pkg)) return { ok: false, output: 'Tên app không hợp lệ' }
    const r = await adb(['-s', serial, 'uninstall', pkg], 60_000)
    if (!/Success/.test(r.stdout)) return { ok: false, output: `Không gỡ được bản cũ: ${(r.stdout + r.stderr).trim()}` }
    return installApk(serial, apk, flags)
  })

  ipcMain.handle('logcat:start', (_e, serial: string) => logcat.start(serial))
  ipcMain.handle('logcat:stop', () => logcat.stop())
  ipcMain.handle('logcat:clear', (_e, serial: string) => adb(['-s', serial, 'logcat', '-c']))
  ipcMain.handle('apps:list', (_e, serial: string) => listPackages(serial))
  ipcMain.handle('apps:catalog', (_e, serial: string) => packageCatalog(serial))
  ipcMain.handle('apps:names', (_e, serial: string) => appNames(serial, jarPath))
  ipcMain.handle('apps:restart', async (_e, serial: string, pkg: string) => {
    await shell(serial, `am force-stop ${q(pkg)}`)
    if (await launchTimed(serial, pkg)) return
    const r = await shell(serial, `monkey -p ${q(pkg)} -c android.intent.category.LAUNCHER 1`)
    if (/No activities found|Error/.test(r.stdout + r.stderr)) throw new Error(`không mở được ${pkg}`)
  })
  ipcMain.handle('apps:foreground', (_e, serial: string) => foregroundPackage(serial))
  ipcMain.handle('apps:debuggable', (_e, serial: string, pkg: string) => isDebuggable(serial, pkg))
  ipcMain.handle('apps:pids', (_e, serial: string, pkg: string) => pidsOf(serial, pkg))

  ipcMain.handle('shell:start', (_e, serial: string, cols: number, rows: number) => term.start(serial, cols, rows))
  ipcMain.on('shell:write', (_e, data: string) => term.write(data))
  ipcMain.handle('shell:stop', () => term.stop())

  ipcMain.handle('files:list', (_e, serial: string, path: string) => listDir(serial, path))
  ipcMain.handle('files:remove', (_e, serial: string, path: string) => removePath(serial, path))
  ipcMain.handle('files:mkdir', (_e, serial: string, path: string) => makeDir(serial, path))
  ipcMain.handle('files:push', (_e, serial: string, locals: string[], remoteDir: string) => push(serial, locals, remoteDir))
  ipcMain.handle('files:pick-and-push', async (_e, serial: string, remoteDir: string) => {
    const r = await dialog.showOpenDialog(win!, { title: 'Tải lên thiết bị', properties: ['openFile', 'multiSelections'] })
    if (r.canceled || !r.filePaths.length) return null
    return push(serial, r.filePaths, remoteDir)
  })
  ipcMain.handle('files:pull', async (_e, serial: string, remote: string, isDir: boolean) => {
    const name = basename(remote)
    const r = isDir
      ? await dialog.showOpenDialog(win!, { title: `Lưu "${name}" vào thư mục`, properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showSaveDialog(win!, { title: 'Tải về từ thiết bị', defaultPath: name })
    const target = 'filePaths' in r ? r.filePaths?.[0] : r.filePath
    if (r.canceled || !target) return null
    const res = await pull(serial, remote, target)
    return { ...res, path: isDir ? join(target, name) : target }
  })
}

/* ------------------------------------------------------------------ window */

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0b0d10',
    autoHideMenuBar: true,
    title: 'ADB Kit',
    // Window / taskbar icon (the installed .exe carries the same icon; macOS ignores this).
    icon: join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'resources', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      // Keep the mirror and long test runs updating while the window is behind others.
      backgroundThrottling: false
    }
  })
  // Ctrl + / Ctrl − / Ctrl 0 used to zoom the whole page (shrinking every panel to a few pixels
  // with no way to bring it back except Ctrl+0). They now zoom the phone mirror instead, and the
  // page itself stays at 100%.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.setZoomLevel(0) // undo a stuck page zoom
    void win?.webContents.setVisualZoomLevelLimits(1, 1) // rejected while there is no page yet
  })
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return
    const dir = input.key === '+' || input.key === '=' ? 'in' : input.key === '-' || input.key === '_' ? 'out' : input.key === '0' ? 'reset' : null
    if (!dir) return
    e.preventDefault()
    send('ui:zoom', dir)
  })
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
  // Pictures for a minimized or hidden window are not decoded at all.
  const visibility = (): void => mirrors.visibility()
  for (const ev of ['minimize', 'restore', 'hide', 'show'] as const) win.on(ev as 'show', visibility)
  win.on('closed', () => (win = null))
}

const cli = parseCli(process.argv)

// Only one GUI instance per user-data folder. Two copies (e.g. the installed app and a dev
// build) would both mirror the same phone and start two video encoders at once, which
// crashes Samsung's H.264 encoder (SIGABRT in ACodec) and freezes the mirror.
const gotLock = cli ? true : app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

protocol.registerSchemesAsPrivileged([{ scheme: MAP_SCHEME, privileges: { standard: true, secure: true } }])

app.whenReady().then(async () => {
  if (!gotLock) return
  protocol.handle(MAP_SCHEME, (r) => serveMap(r.url))
  setBaselinesRoot(join(app.getPath('documents'), 'ADB Kit', 'baselines'))
  if (cli) {
    // Headless run (CI / scheduled): no window, exit code tells the result.
    const code = await runCli(cli, reportsRoot(), templatesDir)
    app.exit(code)
    return
  }
  registerIpc()
  createWindow()
  initUpdater((s) => send('update:state', s))
})

let quitCleaned = false
app.on('before-quit', (e) => {
  // Give the phone its settings back (and sleep it if asked) before the process exits.
  const toEnd = mirrors.serials().filter((s) => !isIos(s)).filter((s) => touchesOn.has(s) || mirrors.options(s)?.powerOffOnClose)
  if (!quitCleaned && (toEnd.length || sizeRun || proxyStatus() || deskStatus())) {
    e.preventDefault()
    quitCleaned = true
    // The phone must not keep a proxy that dies with this process.
    void Promise.allSettled([...toEnd.map(endMirror), sizeRun?.end(), stopPhoneProxy(), stopDesk('quit')]).finally(() => app.quit())
    return
  }
  runner?.stop()
  suiteRunner?.stop()
  void liveNet?.stop()
  mirrors.stopAll()
  logcat.stop()
  term.stop()
})
app.on('window-all-closed', () => app.quit())
