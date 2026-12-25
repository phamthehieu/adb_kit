import { FixNote } from './FixNote'
import { useEffect, useState } from 'react'
import { autoStore } from '../lib/automation'
import { DEVICE_PRESETS, type DevicePreset } from '@shared/formfactors'
import { Camera, CheckCircle2, FoldHorizontal, Loader2, Network, RotateCcw, Smartphone, Tablet } from 'lucide-react'
import { boardStore, openBoard, setTrying, shootBoard, SizeBoard } from './SizeBoard'
import { useStore } from '../lib/store'

export function MatrixSection({ serial }: { serial: string }) {
  const [working, setBusy] = useState<string | null>(null)
  const board = useStore(boardStore)
  // Pictures may still be stopping after the board was closed.
  const busy = working ?? (board.busy ? 'board' : null)
  const activePreset = board.trying[serial] ?? null
  const setActivePreset = (id: string | null): void => setTrying(serial, id)
  const rows = board.rows.filter((r) => r.serial === serial).length
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const [supportedCutouts, setSupportedCutouts] = useState<string[]>([])

  useEffect(() => {
    window.api.matrix.cutouts(serial).then(setSupportedCutouts).catch(() => {})
    return () => {
      autoStore.set({ activeCutout: null })
    }
  }, [serial])

  const apply = async (p: DevicePreset): Promise<void> => {
    setBusy(`apply_${p.id}`)
    setNote(null)
    try {
      const res = await window.api.matrix.apply(serial, p.id)
      if (!res.ok) {
        setNote({ text: res.message, bad: true })
        return
      }
      setActivePreset(p.id)
      autoStore.set({ activeCutout: p.category === 'cutout' ? p.id : null })
      setNote({ text: res.message })
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true })
    } finally {
      setBusy(null)
    }
  }

  const reset = async (): Promise<void> => {
    setBusy('reset')
    setNote(null)
    try {
      const res = await window.api.matrix.reset(serial)
      setActivePreset(null)
      autoStore.set({ activeCutout: null })
      setNote({ text: res.message })
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true })
    } finally {
      setBusy(null)
    }
  }

  const foldables = DEVICE_PRESETS.filter((p) => p.category === 'foldable')
  const tablets = DEVICE_PRESETS.filter((p) => p.category === 'tablet')
  const phones = DEVICE_PRESETS.filter((p) => p.category === 'phone')
  const cutouts = DEVICE_PRESETS.filter((p) => p.category === 'cutout')

  return (
    <div className="matrix-section">
      <div className="matrix-head">
        <div>
          <b>App trên nhiều cỡ màn hình</b>
          <div className="muted text-xs">
            Mở màn cần xem trên điện thoại, rồi xem nó ở nhiều cỡ cạnh nhau trên một sơ đồ. Hoặc bấm Thử để dùng app ở một cỡ.
          </div>
        </div>
        <div className="matrix-actions">
          {activePreset && (
            <button className="iconbtn warn" disabled={!!busy} onClick={() => void reset()} title="Đưa màn hình điện thoại về lại kích thước vật lý ban đầu">
              <RotateCcw size={13} /> Khôi phục màn hình gốc
            </button>
          )}
          {rows > 0 && (
            <button className="iconbtn" onClick={openBoard} title="Mở lại các màn đã chụp">
              <Network size={13} /> Mở sơ đồ ({rows} màn)
            </button>
          )}
          <button
            className="iconbtn primary"
            disabled={!!busy}
            onClick={() => void shootBoard(serial)}
            title="Chụp màn đang mở ở nhiều cỡ màn hình rồi xếp cạnh nhau trên một sơ đồ. Xong thì điện thoại về cỡ cũ."
          >
            <Network size={13} /> {rows > 0 ? 'Chụp thêm màn đang mở' : 'Xem nhiều cỡ cùng lúc'}
          </button>
        </div>
      </div>

      {note && <div className={`ck-note ${note.bad ? 'bad' : ''}`}>{note.bad ? <FixNote text={note.text} /> : note.text}</div>}

      {/* Danh mục Preset */}
      <div className="matrix-groups">
        {/* Nhóm Màn hình gập */}
        <div className="matrix-group">
          <div className="matrix-group-title">
            <FoldHorizontal size={15} /> <b>Màn hình gập (Foldable)</b>
          </div>
          <div className="matrix-preset-list">
            {foldables.map((p) => {
              const isCurrent = activePreset === p.id
              return (
                <div key={p.id} className={`matrix-preset-item ${isCurrent ? 'active' : ''}`}>
                  <div className="matrix-preset-text">
                    <div className="matrix-preset-name">
                      {p.name} {isCurrent && <CheckCircle2 size={13} className="text-accent" />}
                    </div>
                    <div className="matrix-preset-sub">{p.desc}</div>
                  </div>
                  <button
                    className={`iconbtn ${isCurrent ? 'ghost' : 'sm'}`}
                    disabled={!!busy}
                    onClick={() => void (isCurrent ? reset() : apply(p))}
                  >
                    {busy === `apply_${p.id}` ? <Loader2 size={12} className="spin" /> : isCurrent ? 'Khôi phục' : 'Thử'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        {/* Nhóm Tablet */}
        <div className="matrix-group">
          <div className="matrix-group-title">
            <Tablet size={15} /> <b>Máy tính bảng (Tablet)</b>
          </div>
          <div className="matrix-preset-list">
            {tablets.map((p) => {
              const isCurrent = activePreset === p.id
              return (
                <div key={p.id} className={`matrix-preset-item ${isCurrent ? 'active' : ''}`}>
                  <div className="matrix-preset-text">
                    <div className="matrix-preset-name">
                      {p.name} {isCurrent && <CheckCircle2 size={13} className="text-accent" />}
                    </div>
                    <div className="matrix-preset-sub">{p.desc}</div>
                  </div>
                  <button
                    className={`iconbtn ${isCurrent ? 'ghost' : 'sm'}`}
                    disabled={!!busy}
                    onClick={() => void (isCurrent ? reset() : apply(p))}
                  >
                    {busy === `apply_${p.id}` ? <Loader2 size={12} className="spin" /> : isCurrent ? 'Khôi phục' : 'Thử'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        {/* Nhóm Tỷ lệ đặc thù */}
        <div className="matrix-group">
          <div className="matrix-group-title">
            <Smartphone size={15} /> <b>Điện thoại đặc thù</b>
          </div>
          <div className="matrix-preset-list">
            {phones.map((p) => {
              const isCurrent = activePreset === p.id
              return (
                <div key={p.id} className={`matrix-preset-item ${isCurrent ? 'active' : ''}`}>
                  <div className="matrix-preset-text">
                    <div className="matrix-preset-name">
                      {p.name} {isCurrent && <CheckCircle2 size={13} className="text-accent" />}
                    </div>
                    <div className="matrix-preset-sub">{p.desc}</div>
                  </div>
                  <button
                    className={`iconbtn ${isCurrent ? 'ghost' : 'sm'}`}
                    disabled={!!busy}
                    onClick={() => void (isCurrent ? reset() : apply(p))}
                  >
                    {busy === `apply_${p.id}` ? <Loader2 size={12} className="spin" /> : isCurrent ? 'Khôi phục' : 'Thử'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        {/* Nhóm Khuyết đỉnh */}
        <div className="matrix-group">
          <div className="matrix-group-title">
            <Camera size={15} /> <b>Khuyết đỉnh & Viền cong (Display Cutouts)</b>
          </div>
          <div className="matrix-preset-list">
            {cutouts.map((p) => {
              const isCurrent = activePreset === p.id
              const isSupported = !p.cutout || supportedCutouts.length === 0 || supportedCutouts.includes(p.cutout)
              return (
                <div key={p.id} className={`matrix-preset-item ${isCurrent ? 'active' : ''} ${!isSupported ? 'dimmed' : ''}`}>
                  <div className="matrix-preset-text">
                    <div className="matrix-preset-name">
                      {p.name} {isCurrent && <CheckCircle2 size={13} className="text-accent" />}
                      {!isSupported && <span className="muted" style={{ fontSize: 10, fontWeight: 'normal' }}> · Cần Android 11+</span>}
                    </div>
                    <div className="matrix-preset-sub">{p.desc}</div>
                  </div>
                  <button
                    className={`iconbtn ${isCurrent ? 'ghost' : 'sm'}`}
                    disabled={!!busy || !isSupported}
                    onClick={() => void (isCurrent ? reset() : apply(p))}
                    title={!isSupported ? 'Thiết bị này chưa hỗ trợ kiểu cutout này (cần Android 11+)' : undefined}
                  >
                    {busy === `apply_${p.id}` ? <Loader2 size={12} className="spin" /> : isCurrent ? 'Tắt' : 'Bật'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <SizeBoard
        serial={serial}
        onUse={(id) => {
          const p = DEVICE_PRESETS.find((x) => x.id === id)
          void (p ? apply(p) : reset())
        }}
      />
    </div>
  )
}
