import { connect, type Socket } from 'node:net'
import { iosModel } from '../shared/ios'
import type { DeviceInfo } from '../shared/types'

/**
 * iPhones and iPads on a cable, from macOS' own service for them (usbmuxd): it announces each phone
 * as it is plugged in, and passes a connection on to the phone, which tells its name, model and iOS.
 */
const SOCKET = '/var/run/usbmuxd'
const LOCKDOWN_PORT = 62078

export type Plist = string | number | boolean | Plist[] | { [k: string]: Plist }

const escXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function toPlist(o: Record<string, string | number>): string {
  const body = Object.entries(o)
    .map(([k, v]) => `<key>${escXml(k)}</key>${typeof v === 'number' ? `<integer>${v}</integer>` : `<string>${escXml(v)}</string>`}`)
    .join('')
  return `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${body}</dict></plist>`
}

/** The parts of XML property lists these two services use. */
export function parsePlist(xml: string): Plist {
  const tokens = xml.match(/<[^>]+>|[^<]+/g) ?? []
  let i = tokens.findIndex((t) => t.startsWith('<plist')) + 1
  const skip = (): void => {
    while (i < tokens.length && (!tokens[i].trim() || tokens[i].startsWith('<!'))) i++
  }
  const text = (): string => {
    const t = tokens[i].startsWith('<') ? '' : tokens[i++]
    i++ // closing tag
    return t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  }
  const value = (): Plist => {
    skip()
    const tag = tokens[i++] ?? ''
    if (/^<(dict|array|string|data|key)\s*\/>$/.test(tag)) return tag.startsWith('<dict') ? {} : tag.startsWith('<array') ? [] : ''
    if (tag === '<true/>') return true
    if (tag === '<false/>') return false
    if (tag === '<dict>') {
      const o: { [k: string]: Plist } = {}
      for (skip(); i < tokens.length && tokens[i] !== '</dict>'; skip()) {
        i++ // <key>
        const k = text()
        o[k] = value()
      }
      i++
      return o
    }
    if (tag === '<array>') {
      const a: Plist[] = []
      for (skip(); i < tokens.length && tokens[i] !== '</array>'; skip()) a.push(value())
      i++
      return a
    }
    const t = text()
    return tag === '<integer>' || tag === '<real>' ? Number(t) : t
  }
  return value()
}

const dict = (p: Plist | undefined): { [k: string]: Plist } => (p && typeof p === 'object' && !Array.isArray(p) ? p : {})

function muxMessage(o: Record<string, string | number>): Buffer {
  const body = Buffer.from(toPlist({ ClientVersionString: 'adbkit', ProgName: 'adbkit', kLibUSBMuxVersion: 3, ...o }))
  const head = Buffer.alloc(16)
  head.writeUInt32LE(16 + body.length, 0)
  head.writeUInt32LE(1, 4) // property lists
  head.writeUInt32LE(8, 8)
  head.writeUInt32LE(1, 12)
  return Buffer.concat([head, body])
}

/** Calls back for each whole message; `head` bytes in front, of which `size` reads the total length. */
function split(sock: Socket, head: number, size: (b: Buffer) => number, on: (p: { [k: string]: Plist }) => void): () => void {
  let buf = Buffer.alloc(0)
  const read = (d: Buffer): void => {
    buf = Buffer.concat([buf, d])
    while (buf.length >= head && buf.length >= size(buf)) {
      const n = size(buf)
      const body = buf.subarray(head, n).toString('utf8')
      buf = buf.subarray(n)
      on(dict(parsePlist(body)))
    }
  }
  sock.on('data', read)
  return () => sock.off('data', read)
}

/** Ask the phone who it is. Works before "Trust this computer", with fewer answers. */
function askPhone(id: number, socket: string): Promise<{ [k: string]: Plist }> {
  return new Promise((resolve, reject) => {
    const s = connect(socket)
    s.setTimeout(5000, () => s.destroy(new Error('timeout')))
    s.on('error', reject)
    s.on('close', () => reject(new Error('closed')))
    s.write(muxMessage({ MessageType: 'Connect', DeviceID: id, PortNumber: ((LOCKDOWN_PORT & 0xff) << 8) | (LOCKDOWN_PORT >> 8) }))
    const stop = split(s, 16, (b) => b.readUInt32LE(0), (r) => {
      stop()
      if (r.Number !== 0) return s.destroy(new Error('refused'))
      split(s, 4, (b) => 4 + b.readUInt32BE(0), (a) => {
        resolve(dict(a.Value))
        s.destroy()
      })
      const body = Buffer.from(toPlist({ Label: 'adbkit', Request: 'GetValue' }))
      const len = Buffer.alloc(4)
      len.writeUInt32BE(body.length)
      s.write(Buffer.concat([len, body]))
    })
  })
}

export interface IosInfo {
  udid: string
  name: string
  model: string
  version: string
}

/** Follows which iPhones are plugged in. */
export class IosDevices {
  private readonly phones = new Map<string, IosInfo>()
  /** The service's number for each connection; a phone gets a new one every time. */
  private readonly ids = new Map<number, string>()
  private readonly leaving = new Map<string, NodeJS.Timeout>()
  private closed = false
  private sock: Socket | null = null

  constructor(
    private readonly changed: (list: DeviceInfo[]) => void,
    private readonly socket = SOCKET,
    /** A phone leaves USB for a moment when its screen is opened: only call it gone after this long. */
    private readonly graceMs = 6000
  ) {}

  start(): void {
    if (this.closed) return
    const s = connect(this.socket)
    this.sock = s
    s.on('error', () => {})
    s.on('close', () => {
      for (const id of [...this.ids.keys()]) this.left(id)
      // The service restarts now and then (after a macOS update, for one).
      if (!this.closed) setTimeout(() => this.start(), 5000).unref()
    })
    split(s, 16, (b) => b.readUInt32LE(0), (m) => {
      const id = Number(m.DeviceID)
      if (m.MessageType === 'Detached') this.left(id)
      if (m.MessageType === 'Attached') {
        const p = dict(m.Properties)
        if (p.ConnectionType === 'USB') void this.add(id, String(p.SerialNumber)) // Wi-Fi cannot show the screen
      }
    })
    s.write(muxMessage({ MessageType: 'Listen' }))
  }

  /** A phone that is not there; its screen is the helper's test picture. */
  pretend(): void {
    this.phones.set('test', { udid: 'test', name: 'iPhone thử', model: 'iPhone 12', version: '26.0' })
  }

  private left(id: number): void {
    const udid = this.ids.get(id)
    if (!udid) return
    this.ids.delete(id)
    if ([...this.ids.values()].includes(udid)) return // already back under a new number
    clearTimeout(this.leaving.get(udid))
    this.leaving.set(
      udid,
      setTimeout(() => {
        this.leaving.delete(udid)
        if (this.phones.delete(udid)) this.tell()
      }, this.graceMs)
    )
  }

  private async add(id: number, udid: string): Promise<void> {
    this.ids.set(id, udid)
    clearTimeout(this.leaving.get(udid))
    this.leaving.delete(udid)
    if (this.phones.has(udid)) return // back after a blink
    for (let i = 0; i < 4; i++) {
      const v = await askPhone(id, this.socket).catch(() => null)
      if (this.ids.get(id) !== udid) return // unplugged meanwhile
      if (v?.ProductType) {
        const model = iosModel(String(v.ProductType))
        this.phones.set(udid, { udid, name: String(v.DeviceName || model), model, version: String(v.ProductVersion ?? '') })
        break
      }
      await new Promise((r) => setTimeout(r, 1000)) // still starting its USB side
    }
    if (!this.phones.has(udid)) this.phones.set(udid, { udid, name: 'iPhone', model: 'iPhone', version: '' })
    this.tell()
  }

  private tell(): void {
    this.changed(this.list())
  }

  list(): DeviceInfo[] {
    return [...this.phones.values()].map((p) => ({ serial: `ios:${p.udid}`, state: 'device', model: p.model, name: p.name, transport: 'usb', platform: 'ios', os: p.version }))
  }

  info(serial: string): IosInfo | null {
    return [...this.phones.values()].find((p) => `ios:${p.udid}` === serial) ?? null
  }

  stop(): void {
    this.closed = true
    this.leaving.forEach((t) => clearTimeout(t))
    this.sock?.destroy()
  }
}
