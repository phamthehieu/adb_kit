import { useEffect, useRef, useState } from 'react'
import { Columns2, Plus, Settings2, Smartphone, Usb, Wifi } from 'lucide-react'
import { FixNote } from './FixNote'
import type { CmdResult, DeviceInfo, MirrorOptions } from '@shared/types'
import { UpdateRow } from './UpdateBox'
import { isReady, MAX_SHOWN, phoneName } from '@shared/multi'

function usePopover(): [boolean, (v: boolean) => void, React.RefObject<HTMLDivElement | null>] {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', h)
    return () => window.removeEventListener('mousedown', h)
  }, [open])
  return [open, setOpen, ref]
}

interface Props {
  devices: DeviceInfo[]
  active: string | null
  onSelect: (serial: string) => void
  options: MirrorOptions
  onOptions: (o: MirrorOptions) => void
  /** Show the connected phones next to each other instead of one at a time. */
  sideBySide: boolean
  onSideBySide: () => void
  /** Info and actions about the selected phone (model chip, Wi-Fi switch), shown before the settings button. */
  extra?: React.ReactNode
}

export function TopBar({ devices, active, onSelect, options, onOptions, sideBySide, onSideBySide, extra }: Props) {
  const count = devices.filter(isReady).length
  return (
    <div className="topbar">
      <div className="logo">
        <Smartphone size={16} />
        ADB KIT <small>DESKTOP</small>
      </div>
      <div className="tabs">
        {devices.map((d) => (
          <div
            key={d.serial}
            className={`tab ${d.serial === active ? 'active' : ''}`}
            role="tab"
            tabIndex={0}
            aria-selected={d.serial === active}
            onClick={() => onSelect(d.serial)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(d.serial)
              }
            }}
            title={d.platform ? `${d.model} · iOS ${d.os}` : `${d.model} — ${d.serial} (${d.state})`}
          >
            <span className={`dot ${d.state !== 'device' ? 'warn' : ''}`} />
            {d.transport === 'wifi' ? <Wifi size={12} /> : <Usb size={12} />}
            <span>{phoneName(d, devices)}</span>
            {devices.length === 1 && !d.platform && <span className="serial">{d.serial}</span>}
            {d.state !== 'device' && <span className="kind">{d.state}</span>}
          </div>
        ))}
        <ConnectButton />
      </div>
      {count > 1 && (
        <button
          className={`iconbtn side-btn ${sideBySide ? 'on' : ''}`}
          aria-pressed={sideBySide}
          onClick={onSideBySide}
          title={sideBySide ? 'Chỉ hiện máy đang chọn' : 'Hiện các điện thoại cạnh nhau; bấm vào máy nào thì các công cụ làm việc với máy đó'}
        >
          <Columns2 size={14} /> {sideBySide ? `Đang xem ${Math.min(count, MAX_SHOWN)} máy` : `Xem cả ${Math.min(count, MAX_SHOWN)} máy`}
        </button>
      )}
      {extra}
      <SettingsButton options={options} onOptions={onOptions} />
    </div>
  )
}

function ConnectButton() {
  const [open, setOpen, ref] = usePopover()
  const [addr, setAddr] = useState('')
  const [pairAddr, setPairAddr] = useState('')
  const [code, setCode] = useState('')
  const [out, setOut] = useState<CmdResult | null>(null)
  const [busy, setBusy] = useState(false)

  const go = async (fn: () => Promise<CmdResult>): Promise<void> => {
    setBusy(true)
    setOut(null)
    try {
      setOut(await fn())
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pop-wrap" ref={ref}>
      <button className="iconbtn ghost" title="Kết nối thiết bị qua Wi-Fi" onClick={() => setOpen(!open)}>
        <Plus size={15} />
      </button>
      {open && (
        <div className="popover left">
          <h4>Kết nối qua Wi-Fi</h4>
          <div className="row">
            <input className="input" placeholder="192.168.1.20:5555" value={addr} onChange={(e) => setAddr(e.target.value)} />
            <button className="iconbtn primary" disabled={busy || !addr} onClick={() => go(() => window.api.connect(addr.trim()))}>
              Kết nối
            </button>
          </div>
          <h4>Ghép đôi (Android 11+ — Gỡ lỗi không dây)</h4>
          <div className="row">
            <input className="input" placeholder="ip:cổng-ghép-đôi" value={pairAddr} onChange={(e) => setPairAddr(e.target.value)} />
            <input className="input" placeholder="mã" value={code} onChange={(e) => setCode(e.target.value)} style={{ maxWidth: 80 }} />
            <button className="iconbtn" disabled={busy || !pairAddr || !code} onClick={() => go(() => window.api.pair(pairAddr.trim(), code.trim()))}>
              Ghép đôi
            </button>
          </div>
          <div className="note">
            Android 10 trở xuống: cắm cáp USB rồi bấm “Chuyển sang Wi-Fi” trên thanh công cụ.
          </div>
          {out && <div className={`out ${out.ok ? 'ok' : 'err'}`}>{out.ok ? out.output || 'Thành công' : <FixNote text={out.output || 'Không kết nối được. Kiểm tra lại địa chỉ, và điện thoại phải cùng mạng Wi-Fi với máy tính.'} />}</div>}
        </div>
      )}
    </div>
  )
}

/** One choice for how hard the mirror works the PC; the three selects below it fine-tune. */
const PRESETS: { label: string; maxSize: number; bitRate: number; maxFps: number }[] = [
  { label: 'Nhẹ máy nhất (720 · 20 fps)', maxSize: 720, bitRate: 2_000_000, maxFps: 20 },
  { label: 'Cân bằng (1024 · 30 fps)', maxSize: 1024, bitRate: 4_000_000, maxFps: 30 },
  { label: 'Mượt và nét (1280 · 60 fps)', maxSize: 1280, bitRate: 8_000_000, maxFps: 60 }
]

function SettingsButton({ options, onOptions }: { options: MirrorOptions; onOptions: (o: MirrorOptions) => void }) {
  const [open, setOpen, ref] = usePopover()
  const preset = PRESETS.findIndex((p) => p.maxSize === options.maxSize && p.bitRate === options.bitRate && p.maxFps === options.maxFps)
  const sel = <K extends 'maxSize' | 'bitRate' | 'maxFps'>(k: K, label: string, values: [number, string][]) => (
    <label className="field">
      {label}
      <select className="input" value={options[k]} onChange={(e) => onOptions({ ...options, [k]: Number(e.target.value) })}>
        {values.map(([v, t]) => (
          <option key={v} value={v}>{t}</option>
        ))}
      </select>
    </label>
  )
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="iconbtn" title="Cài đặt: chất lượng hình, âm thanh, cập nhật" onClick={() => setOpen(!open)}>
        <Settings2 size={14} />
      </button>
      {open && (
        <div className="popover">
          <h4>Hiển thị màn hình điện thoại</h4>
          <label className="field">
            Mức dùng máy tính
            <select
              className="input"
              value={preset}
              onChange={(e) => {
                const p = PRESETS[Number(e.target.value)]
                if (p) onOptions({ ...options, maxSize: p.maxSize, bitRate: p.bitRate, maxFps: p.maxFps })
              }}
            >
              {PRESETS.map((p, i) => (
                <option key={i} value={i}>{p.label}</option>
              ))}
              {preset < 0 && <option value={-1}>Tùy chỉnh</option>}
            </select>
          </label>
          {sel('maxSize', 'Độ phân giải tối đa (cạnh dài)', [[720, '720p'], [1024, '1024'], [1280, '1280'], [1600, '1600'], [1920, '1920'], [0, 'Gốc']])}
          {sel('bitRate', 'Chất lượng hình (bitrate)', [[2_000_000, '2 Mbps'], [4_000_000, '4 Mbps'], [8_000_000, '8 Mbps'], [16_000_000, '16 Mbps']])}
          {sel('maxFps', 'Số hình mỗi giây (fps)', [[20, '20'], [30, '30'], [60, '60'], [90, '90'], [120, '120']])}
          <label className="field">
            Nguồn hình
            <select
              className="input"
              value={options.source ?? 'display'}
              onChange={(e) => onOptions({ ...options, source: e.target.value as NonNullable<MirrorOptions['source']> })}
            >
              <option value="display">Màn hình điện thoại</option>
              <option value="camera-back">Camera sau (Android 12+, không điều khiển được)</option>
              <option value="camera-front">Camera trước (Android 12+, không điều khiển được)</option>
            </select>
          </label>
          <label className="field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={options.audio === true}
              onChange={(e) => onOptions({ ...options, audio: e.target.checked })}
            />
            Phát âm thanh điện thoại ra máy tính (Android 11+)
          </label>
          <label className="field">
            Kiểu nén hình
            <select
              className="input"
              value={options.codec === 'h265' ? 'h265' : 'h264'}
              onChange={(e) => onOptions({ ...options, codec: e.target.value as 'h264' | 'h265' })}
            >
              <option value="h264">H.264 (mặc định, ổn định)</option>
              <option value="h265">H.265 (thử nghiệm, nhẹ hơn)</option>
            </select>
          </label>
          <label className="field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={options.clipboardSync === true}
              onChange={(e) => onOptions({ ...options, clipboardSync: e.target.checked })}
            />
            Chép trên điện thoại thì dán được ở máy tính
          </label>
          <label className="field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={options.showTouches === true}
              onChange={(e) => onOptions({ ...options, showTouches: e.target.checked })}
            />
            Hiện chấm tròn ở chỗ chạm
          </label>
          <label className="field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={options.powerOffOnClose === true}
              onChange={(e) => onOptions({ ...options, powerOffOnClose: e.target.checked })}
            />
            Tắt màn hình điện thoại khi ngắt kết nối
          </label>
          <div className="note">Đổi xong, màn hình điện thoại sẽ tải lại vài giây.</div>
          <UpdateRow />
        </div>
      )}
    </div>
  )
}
