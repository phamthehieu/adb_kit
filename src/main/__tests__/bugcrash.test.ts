import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, shell: {} }))
const { withoutHelpers } = await import('../bugquick')

const HELPER = `12-24 12:36:10.237 22037 22037 F libc    : Fatal signal 6 (SIGABRT), code -1 (SI_QUEUE) in tid 22037 (main), pid 22037 (main)
12-24 12:36:10.334 22062 22062 F DEBUG   : Cmdline: app_process / com.genymobile.scrcpy.Server 5.0.1 log_level=info
12-24 12:36:10.334 22062 22062 F DEBUG   : pid: 22037, tid: 22037, name: main  >>> app_process <<<
12-24 12:36:10.334 22062 22062 F DEBUG   : Abort message: 'No pending exception expected: java.lang.ClassNotFoundException'`.split('\n')
const APP = `12-24 12:36:20.605 31511 31511 E AndroidRuntime: FATAL EXCEPTION: main
12-24 12:36:20.605 31511 31511 E AndroidRuntime: Process: vn.demo.shop, PID: 31511
12-24 12:36:20.605 31511 31511 E AndroidRuntime: java.lang.IllegalStateException: Hoa don rong`.split('\n')

describe('withoutHelpers', () => {
  it("does not blame the app for the mirror helper's crash", () => {
    expect(withoutHelpers(HELPER)).toEqual([])
    expect(withoutHelpers([...HELPER, ...APP])).toEqual(APP)
  })
  it('does not blame the app for a command-line tool', () => {
    const tool = `12-25 09:23:54.904 14407 14407 E AndroidRuntime: FATAL EXCEPTION: main
12-25 09:23:54.904 14407 14407 E AndroidRuntime: PID: 14407
12-25 09:23:54.904 14407 14407 E AndroidRuntime: java.lang.IllegalStateException: UiAutomationService already registered!`.split('\n')
    expect(withoutHelpers([...tool, ...APP])).toEqual(APP)
  })
  it('keeps native crashes of apps', () => {
    const app = HELPER.map((l) => l.replace(/app_process \/ \S+ 5.0.1 log_level=info|app_process/, 'vn.demo.shop'))
    expect(withoutHelpers(app)).toEqual(app)
  })
})
