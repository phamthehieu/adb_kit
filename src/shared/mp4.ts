/**
 * Minimal MP4 writer for the phone's own H.264 / H.265 stream. The video is already compressed by
 * the phone, so wrapping it costs next to nothing: no decoding and no re-encoding on the PC.
 */
export interface Mp4Sample {
  /** One access unit in Annex-B form (start codes), as scrcpy sends it. */
  data: Uint8Array
  key: boolean
  /** Milliseconds from the start of the clip; must not go backwards. */
  at: number
}

export interface Mp4Track {
  codec: 'h264' | 'h265'
  width: number
  height: number
  /** Annex-B parameter sets (SPS/PPS, plus VPS for H.265). */
  config: Uint8Array
  samples: Mp4Sample[]
  /** Length of the clip in milliseconds: the last picture stays on screen until then. */
  duration: number
}

const TIMESCALE = 90_000

/** NAL units of an Annex-B buffer, without their start codes. */
export function splitNals(b: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = []
  let start = -1
  for (let i = 0; i + 2 < b.length; i++) {
    if (b[i + 2] > 1) {
      i += 2 // no start code can begin at i, i+1 or i+2
      continue
    }
    if (b[i] !== 0 || b[i + 1] !== 0 || b[i + 2] !== 1) continue
    if (start >= 0) out.push(trimZeros(b.subarray(start, i)))
    start = i + 3
    i += 2
  }
  if (start >= 0) out.push(trimZeros(b.subarray(start)))
  return out.filter((n) => n.length > 0)
}

/** Zero bytes before the next start code are padding: a NAL unit never ends with 0x00. */
function trimZeros(n: Uint8Array): Uint8Array {
  let end = n.length
  while (end > 0 && n[end - 1] === 0) end--
  return n.subarray(0, end)
}

const nalType = (codec: Mp4Track['codec'], n: Uint8Array): number => (codec === 'h264' ? n[0] & 0x1f : (n[0] >> 1) & 0x3f)
/** Parameter sets and delimiters live in the header of the file, not in the samples. */
const inHeader = (codec: Mp4Track['codec'], t: number): boolean => (codec === 'h264' ? t >= 7 && t <= 9 : t >= 32 && t <= 35)

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
const u16 = (n: number): number[] => [(n >>> 8) & 255, n & 255]
const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0))
const bytes = (...parts: (number[] | Uint8Array)[]): Uint8Array => concat(parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p))))
const box = (type: string, ...parts: (number[] | Uint8Array)[]): Uint8Array => {
  const body = bytes(...parts)
  return bytes(u32(body.length + 8), ascii(type), body)
}

function avcC(nals: Uint8Array[]): Uint8Array {
  const sps = nals.filter((n) => nalType('h264', n) === 7)
  const pps = nals.filter((n) => nalType('h264', n) === 8)
  if (!sps.length || !pps.length) throw new Error('missing SPS/PPS')
  const list = (l: Uint8Array[]): Uint8Array => bytes(...l.flatMap((n) => [u16(n.length), n]))
  const high = [100, 110, 122, 144].includes(sps[0][1]) ? [0xfd, 0xf8, 0xf8, 0] : [] // 4:2:0, 8 bit
  return box('avcC', [1, sps[0][1], sps[0][2], sps[0][3], 0xff, 0xe0 | sps.length], list(sps), [pps.length], list(pps), high)
}

function hvcC(nals: Uint8Array[]): Uint8Array {
  const of = (t: number): Uint8Array[] => nals.filter((n) => nalType('h265', n) === t)
  const sps = of(33)[0]
  if (!sps || !of(34).length) throw new Error('missing SPS/PPS')
  // The 12 profile/tier/level bytes follow the 2-byte NAL header and one byte of the SPS, once the
  // emulation prevention bytes (00 00 03) are taken out.
  const raw: number[] = []
  for (let i = 0, zeros = 0; i < sps.length && raw.length < 15; i++) {
    if (zeros >= 2 && sps[i] === 3) {
      zeros = 0
      continue
    }
    zeros = sps[i] === 0 ? zeros + 1 : 0
    raw.push(sps[i])
  }
  const layers = ((raw[2] >> 1) & 7) + 1
  const arrays = [32, 33, 34].filter((t) => of(t).length)
  return box(
    'hvcC',
    [1, ...raw.slice(3, 15), 0xf0, 0, 0xfc, 0xfd, 0xf8, 0xf8, 0, 0, (layers << 3) | ((raw[2] & 1) << 2) | 3, arrays.length],
    ...arrays.flatMap((t) => [[0x80 | t, ...u16(of(t).length)], ...of(t).flatMap((n) => [u16(n.length), n])])
  )
}

export function writeMp4(t: Mp4Track): Uint8Array {
  if (!t.samples.length) throw new Error('no video')
  const data = t.samples.map((s) =>
    bytes(...splitNals(s.data).filter((n) => !inHeader(t.codec, nalType(t.codec, n))).flatMap((n) => [u32(n.length), n]))
  )
  // Strictly increasing: phones send some frames in bursts, and players reject equal times.
  const starts: number[] = []
  for (const s of t.samples) starts.push(Math.max((starts.at(-1) ?? -1) + 1, Math.round((s.at * TIMESCALE) / 1000)))
  const total = Math.max(starts[starts.length - 1] + 1, Math.round((t.duration * TIMESCALE) / 1000))
  const matrix = [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)]

  const entry = box(
    t.codec === 'h264' ? 'avc1' : 'hvc1',
    [0, 0, 0, 0, 0, 0, 0, 1],
    new Uint8Array(16),
    [...u16(t.width), ...u16(t.height), ...u32(0x480000), ...u32(0x480000), ...u32(0), ...u16(1)],
    new Uint8Array(32),
    [0, 0x18, 0xff, 0xff],
    t.codec === 'h264' ? avcC(splitNals(t.config)) : hvcC(splitNals(t.config))
  )
  const keys = t.samples.flatMap((s, i) => (s.key ? [i + 1] : []))
  const stbl = (offset: number): Uint8Array =>
    box(
      'stbl',
      box('stsd', u32(0), u32(1), entry),
      box('stts', u32(0), u32(starts.length), starts.flatMap((s, i) => [...u32(1), ...u32((starts[i + 1] ?? total) - s)])),
      box('stss', u32(0), u32(keys.length), keys.flatMap(u32)),
      box('stsc', u32(0), u32(1), u32(1), u32(data.length), u32(1)),
      box('stsz', u32(0), u32(0), u32(data.length), data.flatMap((d) => u32(d.length))),
      box('stco', u32(0), u32(1), u32(offset))
    )
  const moov = (offset: number): Uint8Array =>
    box(
      'moov',
      box('mvhd', u32(0), u32(0), u32(0), u32(TIMESCALE), u32(total), u32(0x10000), [1, 0], new Uint8Array(10), matrix, new Uint8Array(24), u32(2)),
      box(
        'trak',
        box('tkhd', u32(3), u32(0), u32(0), u32(1), u32(0), u32(total), new Uint8Array(16), matrix, u32(t.width << 16), u32(t.height << 16)),
        box(
          'mdia',
          box('mdhd', u32(0), u32(0), u32(0), u32(TIMESCALE), u32(total), [0x55, 0xc4, 0, 0]),
          box('hdlr', u32(0), u32(0), ascii('vide'), new Uint8Array(12), [0]),
          box('minf', box('vmhd', u32(1), new Uint8Array(8)), box('dinf', box('dref', u32(0), u32(1), box('url ', u32(1)))), stbl(offset))
        )
      )
    )
  const ftyp = box('ftyp', ascii('isom'), u32(0x200), ascii('isomiso2mp41'))
  // The index goes first (players can start at once); its size does not depend on the offset in it.
  const offset = ftyp.length + moov(0).length + 8
  return concat([ftyp, moov(offset), Uint8Array.from([...u32(data.reduce((n, d) => n + d.length, 8)), ...ascii('mdat')]), ...data])
}
