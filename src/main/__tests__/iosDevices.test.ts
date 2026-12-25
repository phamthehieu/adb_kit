import { createServer, type Server, type Socket } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { IosDevices, parsePlist, toPlist } from '../iosDevices'
import type { DeviceInfo } from '../../shared/types'

describe('property lists', () => {
  it('reads nested values', () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE plist PUBLIC "x" "y">\n<plist version="1.0">\n<dict>\n\t<key>A &amp; B</key>\n\t<string>x &lt; y</string>\n\t<key>N</key><integer>42</integer><key>T</key><true/><key>L</key><array><string>a</string><dict/></array><key>E</key><string></string></dict></plist>`
    expect(parsePlist(xml)).toEqual({ 'A & B': 'x < y', N: 42, T: true, L: ['a', {}], E: '' })
  })
  it('reads back what it writes', () => {
    expect(parsePlist(toPlist({ Label: 'a<b&c', Port: 7 }))).toEqual({ Label: 'a<b&c', Port: 7 })
  })
})

/** A stand-in for macOS' usbmuxd with one phone behind it. */
function fakeMux(path: string): { server: Server; send: (o: string) => void } {
  let listener: Socket | null = null
  const mux = (body: string): Buffer => {
    const h = Buffer.alloc(16)
    h.writeUInt32LE(16 + Buffer.byteLength(body), 0)
    h.writeUInt32LE(1, 4)
    h.writeUInt32LE(8, 8)
    return Buffer.concat([h, Buffer.from(body)])
  }
  const server = createServer((s) => {
    s.on('error', () => {})
    let phone = false
    s.on('data', (d: Buffer) => {
      if (phone) {
        expect(d.subarray(4).toString()).toContain('GetValue')
        const b = Buffer.from('<plist version="1.0"><dict><key>Value</key><dict><key>DeviceName</key><string>Máy của Lan</string><key>ProductType</key><string>iPhone13,2</string><key>ProductVersion</key><string>26.7</string></dict></dict></plist>')
        const h = Buffer.alloc(4)
        h.writeUInt32BE(b.length)
        const all = Buffer.concat([h, b])
        s.write(all.subarray(0, 30)) // arrives in pieces
        return void setTimeout(() => s.write(all.subarray(30)), 10)
      }
      const t = d.toString()
      s.write(mux('<plist><dict><key>MessageType</key><string>Result</string><key>Number</key><integer>0</integer></dict></plist>'))
      if (t.includes('Listen')) listener = s
      if (t.includes('Connect')) {
        expect(t).toContain('<integer>32498</integer>') // port 62078, bytes swapped
        phone = true
      }
    })
  })
  server.listen(path)
  return { server, send: (o) => listener?.write(mux(`<plist><dict>${o}</dict></plist>`)) }
}

describe('IosDevices', () => {
  let end = (): void => {}
  afterEach(() => end())
  it('follows phones on a cable and ignores Wi-Fi ones', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mux-'))
    const { server, send } = fakeMux(join(dir, 's'))
    const seen: DeviceInfo[][] = []
    const d = new IosDevices((l) => seen.push(l), join(dir, 's'), 150)
    end = () => {
      d.stop()
      server.close()
      rmSync(dir, { recursive: true, force: true })
    }
    const until = async (f: () => boolean): Promise<void> => {
      for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 20))
    }
    const attached = (id: number, how: string): string => `<key>MessageType</key><string>Attached</string><key>DeviceID</key><integer>${id}</integer><key>Properties</key><dict><key>ConnectionType</key><string>${how}</string><key>SerialNumber</key><string>U${id}</string></dict>`
    d.start()
    await new Promise((r) => setTimeout(r, 50))
    send(attached(3, 'Network'))
    send(attached(4, 'USB'))
    await until(() => seen.length > 0)
    expect(seen[0]).toEqual([{ serial: 'ios:U4', state: 'device', model: 'iPhone 12', name: 'Máy của Lan', transport: 'usb', platform: 'ios', os: '26.7' }])
    const detached = (id: number): string => `<key>MessageType</key><string>Detached</string><key>DeviceID</key><integer>${id}</integer>`
    // Opening its screen makes the phone leave USB for a moment and come back under another number.
    send(detached(4))
    await new Promise((r) => setTimeout(r, 40))
    send(attached(9, 'USB').replace('U9', 'U4'))
    await new Promise((r) => setTimeout(r, 300))
    expect(seen).toHaveLength(1)
    expect(d.info('ios:U4')?.name).toBe('Máy của Lan')
    send(detached(9))
    await until(() => seen.length > 1)
    expect(seen[1]).toEqual([])
  })
})
