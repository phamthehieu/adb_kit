import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const stdout = Object.assign(new EventEmitter(), { setEncoding: () => {} })
vi.mock('electron', () => ({ app: { getPath: () => '/tmp', getAppPath: () => '/tmp', isPackaged: false } }))
vi.mock('../adb', async (real) => ({ ...(await real<object>()), adbSpawn: () => ({ stdout, kill: () => {} }) }))
import { CrashWatcher, type Crash } from '../runner'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  stdout.removeAllListeners()
})

const L = (tag: string, m: string): string => `12-24 10:00:00.000  1  1 E ${tag}: ${m}\n`

it('keeps the stack trace of a crash while a chatty log pushes old lines out', () => {
  const got: Crash[] = []
  new CrashWatcher('x', (c) => got.push(c))
  stdout.emit('data', L('Noise', 'a').repeat(4990))
  stdout.emit('data', L('AndroidRuntime', 'FATAL EXCEPTION: main') + L('AndroidRuntime', 'Process: vn.a, PID: 5') + L('AndroidRuntime', 'java.lang.IllegalStateException: hong'))
  stdout.emit('data', L('Noise', 'b').repeat(500))
  vi.advanceTimersByTime(1000)
  expect(got).toHaveLength(1)
  expect(got[0].summary).toContain('IllegalStateException: hong')
  expect(got[0].lines).toHaveLength(3)
})

it('ignores helpers started over adb, such as the mirror itself', () => {
  const got: Crash[] = []
  new CrashWatcher('x', (c) => got.push(c))
  stdout.emit('data', L('DEBUG', 'pid: 1, tid: 1, name: main  >>> app_process <<<') + L('DEBUG', 'pid: 2, tid: 2, name: main  >>> vn.a <<<'))
  vi.advanceTimersByTime(1000)
  expect(got.map((c) => c.pkg)).toEqual(['vn.a'])
})
