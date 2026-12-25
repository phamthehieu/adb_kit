import { EventEmitter, once } from 'node:events'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { systemPreferences } from 'electron'
import { ByteReader, readPackets, type ScrcpyEvents } from './scrcpy'
import type { MirrorSource } from './mirrors'
import { iosProblem } from '../shared/ios'
import type { MirrorOptions } from '../shared/types'

interface HelperEvent {
  event: string
  code?: string
  ok?: boolean
  files?: string[]
  width?: number
  height?: number
}

/** The screen of an iPhone over its cable (see ios/screen/main.swift). Looking only: no touches. */
export class IosSession extends EventEmitter<ScrcpyEvents> implements MirrorSource {
  private proc: ChildProcessWithoutNullStreams | null = null
  private closed = false
  private why = ''
  private readonly answers = new EventEmitter()
  recording = false
  /** Real size of the phone's picture; the stream is smaller. */
  fullWidth = 0
  fullHeight = 0

  constructor(
    readonly serial: string,
    private readonly helper: string,
    private readonly opts: MirrorOptions,
    private readonly name: string
  ) {
    super()
  }

  async start(): Promise<void> {
    if (process.platform !== 'darwin') throw new Error('Chỉ xem được màn hình iPhone khi dùng ADB Kit trên máy Mac.')
    const test = this.serial === 'ios:test'
    if (!test && systemPreferences.getMediaAccessStatus('camera') !== 'granted' && !(await systemPreferences.askForMediaAccess('camera'))) throw new Error(iosProblem('denied'))
    if (this.closed) throw new Error('cancelled')
    const p = spawn(this.helper, ['capture', test ? 'test' : 'phone', String(this.opts.maxSize), String(this.opts.bitRate), String(this.opts.maxFps), this.name])
    this.proc = p
    p.on('error', () => this.close(iosProblem('')))
    p.stdin.on('error', () => {})
    let line = ''
    p.stderr.on('data', (d: Buffer) => {
      line += d.toString()
      const lines = line.split('\n')
      line = lines.pop() ?? ''
      for (const l of lines) this.onLine(l)
    })
    p.on('exit', () => this.close(this.closed ? null : iosProblem(this.why)))
    void readPackets(new ByteReader(p.stdout), (v) => {
      if (!this.closed) this.emit('video', v)
    }).catch(() => {}) // the exit handler says why
  }

  private onLine(l: string): void {
    let e: HelperEvent
    try {
      e = JSON.parse(l) as HelperEvent
    } catch {
      return // something macOS itself printed
    }
    if (e.event === 'ready') {
      this.fullWidth = e.width ?? 0
      this.fullHeight = e.height ?? 0
      this.emit('ready', this.name)
    } else if (e.event === 'error') this.why = e.code ?? ''
    else this.answers.emit(e.event, e)
  }

  private async ask(command: string, answer: string, ms: number): Promise<HelperEvent> {
    if (!this.proc || this.closed) throw new Error('Màn hình iPhone chưa mở')
    const reply = once(this.answers, answer, { signal: AbortSignal.timeout(ms) })
    this.proc.stdin.write(`${command}\n`)
    try {
      return (await reply)[0] as HelperEvent
    } catch {
      throw new Error('iPhone không trả lời, hãy thử lại')
    }
  }

  /** The picture on screen now, at full size. */
  async shot(file: string): Promise<void> {
    if (!(await this.ask(`shot ${file}`, 'shot', 10_000)).ok) throw new Error('Chưa có hình từ iPhone')
  }

  async record(file: string): Promise<void> {
    if (!(await this.ask(`rec ${file}`, 'rec', 5000)).ok) throw new Error('Không bắt đầu quay được')
    this.recording = true
  }

  /** Files written; more than one when the phone was turned. */
  async stopRecording(): Promise<string[]> {
    this.recording = false
    return (await this.ask('recstop', 'recstop', 20_000)).files ?? []
  }

  sendControl(): void {
    /* an iPhone cannot be controlled over the cable */
  }

  requestKey(): void {
    this.proc?.stdin.write('key\n')
  }

  close(reason: string | null = null): void {
    if (this.closed) return
    this.closed = true
    const p = this.proc
    // Ending its input lets it finish a recording; it gets a moment before it is stopped.
    p?.stdin.end()
    if (p && p.exitCode === null) setTimeout(() => p.kill(), this.recording ? 5000 : 1500).unref()
    this.emit('closed', reason)
  }
}
