import { useEffect, useRef, useState } from 'react'
import { Bug, Camera, Loader2, RefreshCw, Settings2, Video } from 'lucide-react'
import type { MirrorOptions } from '@shared/types'
import { iosProblem } from '@shared/ios'
import { autoStore, mayFollowClick } from '../lib/automation'
import { useMirror } from '../lib/useMirror'
import { FixNote } from './FixNote'
import type { StageStatus } from './ScreenView'

interface Props {
  serial: string
  name: string
  options: MirrorOptions
  active: boolean
  /** Set when other phones are on screen too. */
  onSelect?: () => void
  status: StageStatus
  onStatus: (s: StageStatus) => void
  onBug: () => void
}

const SIDES = 2 * (30 + 12)
const BEZEL = 6

/** The screen of an iPhone: to look at, photograph and record. Touches are made on the phone itself. */
export function IosScreen({ serial, name, options, active, onSelect, status, onStatus, onBug }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const { status: mirror, hasFrame, fps, dims, restart, gaveUp } = useMirror(serial, options, canvas, { active, onNotice: (text) => onStatus({ text, error: true }) })
  useEffect(() => {
    const el = boxRef.current!
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const scale = box.w && box.h ? Math.min((box.w - SIDES - 2 * BEZEL) / dims.w, (box.h - 2 * BEZEL) / dims.h) : 0

  const [recAt, setRecAt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!recAt) return
    const t = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [recAt])
  // The cable came out while recording: there is nothing left to stop.
  useEffect(() => {
    if (mirror.state === 'error') setRecAt(0)
  }, [mirror.state])
  const sec = recAt ? Math.floor((Date.now() - recAt) / 1000) : 0

  const shot = async (): Promise<void> => {
    try {
      const path = await window.api.screenshot(serial)
      onStatus({ text: `Đã lưu ảnh: ${path}`, path })
    } catch (e) {
      onStatus({ text: `Chụp màn hình thất bại: ${(e as Error).message}`, error: true })
    }
  }
  const toggleRec = async (): Promise<void> => {
    setBusy(true)
    try {
      if (!recAt) {
        setRecAt(await window.api.rec.start(serial))
        onStatus({ text: 'Đang quay màn hình… bấm lại nút quay để dừng' })
      } else {
        setRecAt(0)
        const path = await window.api.rec.stop(serial)
        if (path) onStatus({ text: `Đã lưu video: ${path}`, path })
      }
    } catch (e) {
      setRecAt(0)
      onStatus({ text: `Quay video lỗi: ${(e as Error).message}`, error: true })
    } finally {
      setBusy(false)
    }
  }

  const failed = mirror.state === 'error' ? mirror.message : ''
  const denied = failed === iosProblem('denied')
  const live = hasFrame && !failed
  return (
    <div
      className={`stage ${dims.w > dims.h ? 'land' : ''} ${onSelect ? (active ? 'on' : 'off') : ''}`}
      onPointerDownCapture={() => {
        if (onSelect && !active && mayFollowClick(autoStore.get())) onSelect()
      }}
    >
      <div className="stage-name">
        <span className={`dot ${live ? '' : 'warn'}`} />
        <b>{name}</b>
        {onSelect && active && <span className="stage-sel">đang chọn</span>}
      </div>
      {live && <div className="fps">{fps > 0 ? `${fps} fps` : 'đứng yên'}</div>}
      <div className="screen-box" ref={boxRef}>
        <div className="side">
          <button className="iconbtn" title="Chụp màn hình" disabled={!live} onClick={() => void shot()}><Camera size={15} /></button>
          <button className={`iconbtn ${recAt ? 'rec-on' : ''}`} title={recAt ? 'Dừng quay và lưu video' : 'Quay video màn hình (MP4, lưu vào Videos › ADB Kit)'} disabled={busy || (!live && !recAt)} onClick={() => void toggleRec()}>
            {busy ? <Loader2 size={15} className="spin" /> : <Video size={15} />}
          </button>
          <button className="iconbtn" title="Báo lỗi kèm ảnh và video vừa rồi" disabled={!live} onClick={onBug}><Bug size={15} /></button>
        </div>
        <div className="phone ios" onPointerDown={() => live && onStatus({ text: 'iPhone chỉ xem được từ đây, hãy bấm trên máy' })}>
          <canvas ref={canvas} width={1170} height={2532} style={{ width: Math.max(0, Math.floor(dims.w * scale)), height: Math.max(0, Math.floor(dims.h * scale)) }} />
          {recAt > 0 && <div className="rec-badge video">● QUAY {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</div>}
          {!live && (
            <div className="overlay">
              {failed ? (
                <>
                  <b>Chưa xem được màn hình iPhone</b>
                  <span>{failed}</span>
                  {denied && (
                    <button className="iconbtn primary" onClick={() => void window.api.ios.openPermission()}>
                      <Settings2 size={13} /> Mở phần cấp quyền
                    </button>
                  )}
                  {!denied && !gaveUp && <span className="muted">Đang tự thử lại…</span>}
                  <button className="iconbtn" onClick={restart}><RefreshCw size={13} /> Thử lại</button>
                </>
              ) : (
                <>
                  <Loader2 size={22} className="spin" />
                  <span>Đang mở màn hình iPhone…</span>
                  <span className="muted">Mở khóa iPhone. Nếu Mac hỏi quyền camera, bấm Cho phép: macOS coi hình từ iPhone là camera.</span>
                </>
              )}
            </div>
          )}
        </div>
        <div className="side" style={{ width: 30 }} />
      </div>
      <div className={`status-line ${status?.error ? 'err' : ''}`} title={status?.text}>
        {status && (status.path ? <a onClick={() => window.api.reveal(status.path!)}>{status.text}</a> : status.error ? <FixNote text={status.text} /> : status.text)}
      </div>
    </div>
  )
}

/** Takes the place of the tools while an iPhone is selected: what works with it, and what does not. */
export function IosPanel({ name, os, onBug, androids }: { name: string; os?: string; onBug: () => void; androids: number }) {
  return (
    <div className="ios-panel">
      <h2>{name}{os ? <span className="muted"> · iOS {os}</span> : null}</h2>
      <p>ADB Kit hiện màn hình iPhone để xem, chụp, quay và báo lỗi. Bấm và gõ thì làm trên chính iPhone.</p>
      <button className="iconbtn primary" onClick={onBug}><Bug size={14} /> Báo lỗi kèm ảnh và 30 giây video vừa rồi</button>
      <p className="muted">
        Các công cụ khác (kiểm tra nhanh, kịch bản, API, OTP, log, dữ liệu app) chỉ dùng được với điện thoại Android vì iOS không cho đọc.
        {androids > 0 && ' Bấm vào điện thoại Android để dùng chúng.'}
      </p>
    </div>
  )
}
