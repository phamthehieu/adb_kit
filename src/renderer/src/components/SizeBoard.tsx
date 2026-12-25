import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, ChevronLeft, ChevronRight, FolderOpen, Loader2, Maximize, Minus, Network, Plus, Square, Trash2, X } from 'lucide-react'
import { ALL_SIZES, onlyHere, OWN, SIZE_GROUPS, type BoardRow, type SizeShot } from '@shared/sizeBoard'
import { createStore, useStore } from '../lib/store'
import { ask, tell } from '../lib/dialog'
import { autoStore } from '../lib/automation'
import { targetStore } from '../lib/target'
import { FixNote } from './FixNote'

/** "Nhiều cỡ màn hình": screens of the app, each shown at many screen sizes at one scale. */

interface BoardState {
  open: boolean
  rows: BoardRow[]
  /** Sizes switched off by the tester. */
  off: string[]
  /** What is being photographed now. */
  busy: { key: string; id: string; step: number; total: number; stopping?: boolean } | null
  err: string
  /** Size each phone is trying out through "Thử" / "Dùng cỡ này". */
  trying: Record<string, string | null>
}
export const boardStore = createStore<BoardState>({ open: false, rows: [], off: [], busy: null, err: '', trying: {} })

export const openBoard = (): void => boardStore.set({ open: true })
export const setTrying = (serial: string, id: string | null): void => boardStore.set({ trying: { ...boardStore.get().trying, [serial]: id } })

const patchRow = (key: string, f: (r: BoardRow) => BoardRow): void => boardStore.set({ rows: boardStore.get().rows.map((r) => (r.key === key ? f(r) : r)) })

/** Photograph the screen that is open now at every chosen size, as a new row. */
export async function shootBoard(serial: string): Promise<void> {
  const s = boardStore.get()
  if (s.busy) return boardStore.set({ open: true })
  const key = `${Date.now()}`
  const ids = ALL_SIZES.filter((id) => !s.off.includes(id))
  const title = `Màn ${s.rows.filter((r) => r.serial === serial).length + 1}`
  boardStore.set({ open: true, err: '', rows: [...s.rows, { key, serial, title, shots: [] }], busy: { key, id: OWN, step: 1, total: ids.length } })
  const off = window.api.board.onEvent((e) => {
    if (e.kind === 'now') boardStore.set({ busy: { key, id: e.id, step: e.step, total: e.total, stopping: boardStore.get().busy?.stopping } })
    else if (e.kind === 'title') patchRow(key, (r) => (e.title && r.title === title ? { ...r, title: e.title } : r))
    else patchRow(key, (r) => ({ ...r, shots: [...r.shots, e.shot] }))
  })
  try {
    await window.api.board.shoot(serial, ids)
  } catch (e) {
    boardStore.set({ err: (e as Error).message })
  } finally {
    off()
    // Emulated notches are switched off for the pictures.
    if (s.trying[serial]?.startsWith('cutout_')) {
      setTrying(serial, null)
      autoStore.set({ activeCutout: null })
    }
    boardStore.set({ busy: null, rows: boardStore.get().rows.filter((r) => r.key !== key || r.shots.length) })
  }
}

const stop = (): void => {
  const { busy } = boardStore.get()
  if (busy) boardStore.set({ busy: { ...busy, stopping: true } })
  void window.api.board.stop()
}

const close = (): void => {
  if (boardStore.get().busy) stop()
  boardStore.set({ open: false })
}

const NAMES = new Map(SIZE_GROUPS.flatMap((g) => g.sizes.map((s) => [s.id, s.name] as const)))
const MIN_CARD = 132

export function SizeBoard({ serial, onUse }: { serial: string; onUse: (id: string) => void }) {
  const { open, rows: all, off, busy, err } = useStore(boardStore)
  const rows = all.filter((r) => r.serial === serial)
  const view = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.34)
  const [big, setBig] = useState<{ key: string; id: string } | null>(null)
  const [saving, setSaving] = useState(false)

  /** Every size of a row next to each other in the window, as large as that allows. */
  const fit = (): void => {
    const w = view.current?.clientWidth ?? 0
    const row = rows.find((r) => r.shots.length > 1)
    if (!w || !row) return
    const shots = row.shots.filter((s) => !off.includes(s.id))
    const groups = SIZE_GROUPS.filter((g) => g.sizes.some((x) => shots.some((s) => s.id === x.id))).length
    const room = w - 50 - groups * 34 - (shots.length - groups) * 16
    // Small ones keep room for their name, so the width does not simply follow the scale.
    let best = 0.6
    while (best > 0.14 && shots.reduce((n, s) => n + Math.max(MIN_CARD, s.dpWidth * best), 0) > room) best -= 0.005
    setScale(best)
  }
  const zoom = (f: number): void => setScale((s) => Math.min(1.2, Math.max(0.12, s * f)))
  // Whenever a row is complete.
  const ready = open && !busy && rows.some((r) => r.shots.length > 1)
  useLayoutEffect(() => {
    if (ready) fit()
  }, [ready])

  const bigRow = big && rows.find((r) => r.key === big.key)
  const bigShots = bigRow ? ALL_SIZES.flatMap((id) => bigRow.shots.filter((s) => s.id === id && !off.includes(id))) : []
  const at = bigShots.findIndex((s) => s.id === big?.id)
  const go = (d: number): void => {
    if (big && bigShots.length) setBig({ key: big.key, id: bigShots[(at + d + bigShots.length) % bigShots.length].id })
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || document.querySelector('.dlg-backdrop')) return
      if (e.key === 'Escape') big ? setBig(null) : close()
      else if (big && e.key === 'ArrowLeft') go(-1)
      else if (big && e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Ctrl + wheel zooms; React's own wheel listener cannot stop the page from scrolling.
  useEffect(() => {
    const el = view.current
    if (!open || !el) return
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * 0.004))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [open])

  /** Drag the empty space to move around. */
  const drag = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button || (e.target as HTMLElement).closest('button, input')) return
    const el = e.currentTarget
    const from = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop }
    const move = (m: PointerEvent): void => {
      el.classList.add('drag')
      el.scrollTo(from.x - m.clientX, from.y - m.clientY)
    }
    const end = (): void => {
      el.classList.remove('drag')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      const shown = rows.map((r) => ({ ...r, shots: r.shots.filter((s) => !off.includes(s.id)) }))
      await window.api.board.save(shown, targetStore.get().pkg || 'App đang mở')
    } catch (e) {
      void tell((e as Error).message, { title: 'Lưu sơ đồ' })
    } finally {
      setSaving(false)
    }
  }

  const use = (id: string): void => {
    setBig(null)
    close()
    onUse(id)
  }

  const remove = async (r: BoardRow): Promise<void> => {
    if (await ask(`Bỏ màn “${r.title}” khỏi sơ đồ?`, { title: 'Nhiều cỡ màn hình', ok: 'Bỏ' })) boardStore.set({ rows: boardStore.get().rows.filter((x) => x.key !== r.key) })
  }

  if (!open) return null
  return createPortal(
    <div className="smap" role="dialog" aria-modal="true" aria-label="Nhiều cỡ màn hình">
      <div className="smap-head">
        <Network size={16} />
        <b>Nhiều cỡ màn hình</b>
        <span className="muted">
          {busy ? (busy.stopping ? 'Đang dừng và trả điện thoại về cỡ cũ…' : `Đang chụp ${busy.step}/${busy.total}: ${NAMES.get(busy.id)}. Đừng chạm vào điện thoại.`) : 'Các cỡ được vẽ cùng tỷ lệ. Bấm vào ảnh để phóng to.'}
        </span>
        <span className="spacer" />
        {busy ? (
          <button className="iconbtn" disabled={busy.stopping} onClick={stop}>
            {busy.stopping ? <Loader2 size={13} className="spin" /> : <Square size={12} />} Dừng
          </button>
        ) : (
          <>
            <button className="iconbtn primary" onClick={() => void shootBoard(serial)} title="Mở màn khác của app trên điện thoại trước, rồi bấm nút này để thêm một hàng">
              <Camera size={13} /> Chụp thêm màn đang mở
            </button>
            <button className="iconbtn" disabled={!rows.length || saving} onClick={() => void save()} title="Lưu thành một file, người nhận mở bằng trình duyệt">
              <FolderOpen size={13} /> Lấy file để gửi
            </button>
          </>
        )}
        <button className="iconbtn" onClick={close} title="Về lại điện thoại, sơ đồ vẫn được giữ (Esc)">
          <X size={14} /> Đóng
        </button>
      </div>
      <div className="sb-sizes">
        <span className="muted">Cỡ hiện:</span>
        {SIZE_GROUPS.slice(1).flatMap((g) => g.sizes).map((s) => (
          <button
            key={s.id}
            className={`fg-chip ${off.includes(s.id) ? '' : 'on'}`}
            aria-pressed={!off.includes(s.id)}
            disabled={!!busy}
            onClick={() => boardStore.set({ off: off.includes(s.id) ? off.filter((x) => x !== s.id) : [...off, s.id] })}
            title={off.includes(s.id) ? 'Đang ẩn, lần chụp sau cũng bỏ qua' : 'Bấm để ẩn, lần chụp sau cũng bỏ qua'}
          >
            {s.name}
          </button>
        ))}
        <span className="spacer" />
        <button className="iconbtn" onClick={() => zoom(1 / 1.2)} aria-label="Thu nhỏ" title="Thu nhỏ (Ctrl + lăn chuột)"><Minus size={13} /></button>
        <button className="iconbtn" onClick={() => zoom(1.2)} aria-label="Phóng to" title="Phóng to (Ctrl + lăn chuột)"><Plus size={13} /></button>
        <button className="iconbtn" onClick={fit} title="Cho mọi cỡ nằm vừa bề ngang"><Maximize size={12} /> Vừa khung</button>
      </div>
      {err && <div className="ck-note bad"><FixNote text={err} /></div>}
      <div className="sb-view" ref={view} onPointerDown={drag}>
        {!rows.length && <div className="steps-empty">Chưa có màn nào. Mở màn cần xem trên điện thoại rồi bấm <b>Chụp thêm màn đang mở</b>.</div>}
        {rows.map((r) => (
          <section key={r.key} className="sb-row">
            <div className="sb-title">
              <input value={r.title} aria-label="Tên màn" title="Bấm để đổi tên" onChange={(e) => patchRow(r.key, (x) => ({ ...x, title: e.target.value }))} />
              {busy?.key !== r.key && (
                <button className="iconbtn ghost" onClick={() => void remove(r)} aria-label={`Bỏ màn ${r.title}`} title="Bỏ màn này khỏi sơ đồ"><Trash2 size={13} /></button>
              )}
            </div>
            <div className="sb-tree">
              {SIZE_GROUPS.map((g) => {
                const cards = g.sizes.filter((s) => !off.includes(s.id) && (busy?.key === r.key || r.shots.some((x) => x.id === s.id)))
                if (!cards.length) return null
                return (
                  <div key={g.id} className={`sb-group ${g.id === 'own' ? 'own' : ''}`}>
                    <span className="sb-pill">{g.name}</span>
                    <div className="sb-cards">
                      {cards.map((s) => (
                        <Card
                          key={s.id}
                          name={s.name}
                          shot={r.shots.find((x) => x.id === s.id)}
                          issues={r.shots.filter((x) => x.id === s.id).flatMap((x) => onlyHere(x, r)).length}
                          now={busy?.key === r.key && busy.id === s.id}
                          scale={scale}
                          onOpen={() => setBig({ key: r.key, id: s.id })}
                          onUse={busy || s.id === OWN ? undefined : () => use(s.id)}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
      {bigRow && at >= 0 && (
        <Big key={bigShots[at].id} row={bigRow} shot={bigShots[at]} onGo={go} onClose={() => setBig(null)} onUse={busy || bigShots[at].id === OWN ? undefined : () => use(bigShots[at].id)} />
      )}
    </div>,
    document.body
  )
}

function Card(p: { name: string; shot?: SizeShot; issues: number; now: boolean; scale: number; onOpen: () => void; onUse?: () => void }) {
  const { shot } = p
  if (!shot) {
    return (
      <div className="sb-card" style={{ width: MIN_CARD }}>
        <div className="sb-pic wait" style={{ width: MIN_CARD, height: MIN_CARD * 2 }}>{p.now ? <Loader2 size={18} className="spin" /> : 'Chờ chụp'}</div>
        <div className="sb-cap"><b>{p.name}</b></div>
      </div>
    )
  }
  const w = Math.round(shot.dpWidth * p.scale)
  return (
    <div className="sb-card" style={{ width: Math.max(MIN_CARD, w) }}>
      <button className="sb-pic" style={{ width: w, height: Math.round(shot.dpHeight * p.scale) }} onClick={p.onOpen} aria-label={`Phóng to ${p.name}`}>
        <img src={shot.img} alt="" decoding="async" draggable={false} />
      </button>
      <div className="sb-cap">
        <b>{p.name}</b>
        <span className="muted">{shot.dpWidth}×{shot.dpHeight} dp</span>
        {shot.moved && <span className="sb-warn" title="Đổi cỡ màn hình làm app mở lại, nên ảnh này có thể không cùng màn với ảnh đầu">App có thể đã sang màn khác</span>}
        {p.issues > 0 && <span className="sb-warn">{p.issues} chỗ nên xem</span>}
        {!shot.issues && <span className="muted">Không soát được lỗi</span>}
        {p.onUse && <button className="iconbtn" onClick={p.onUse} title="Đổi điện thoại sang cỡ này để bấm và dùng app">Dùng cỡ này</button>}
      </div>
    </div>
  )
}

function Big({ row, shot, onGo, onClose, onUse }: { row: BoardRow; shot: SizeShot; onGo: (d: number) => void; onClose: () => void; onUse?: () => void }) {
  const [on, setOn] = useState(-1)
  const issues = onlyHere(shot, row)
  return (
    <div className="sb-big">
      <div className="sb-big-pic" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="sb-big-frame">
          <img src={shot.img} alt={`${row.title}, ${NAMES.get(shot.id)}`} />
          {issues.map((x, i) => (
            <span key={i} className={`sb-mark ${on === i ? 'on' : ''}`} style={{ left: `${x.b[0] * 100}%`, top: `${x.b[1] * 100}%`, width: `${(x.b[2] - x.b[0]) * 100}%`, height: `${(x.b[3] - x.b[1]) * 100}%` }} />
          ))}
        </div>
      </div>
      <div className="sb-side">
        <div className="sb-side-head">
          <b>{NAMES.get(shot.id)}</b>
          <button className="iconbtn" onClick={() => onGo(-1)} aria-label="Cỡ trước" title="Cỡ trước (←)"><ChevronLeft size={14} /></button>
          <button className="iconbtn" onClick={() => onGo(1)} aria-label="Cỡ sau" title="Cỡ sau (→)"><ChevronRight size={14} /></button>
          <button className="iconbtn" onClick={onClose} aria-label="Đóng ảnh" title="Đóng ảnh (Esc)"><X size={14} /></button>
        </div>
        <span className="muted">{row.title} · {shot.dpWidth}×{shot.dpHeight} dp</span>
        {onUse && <button className="iconbtn primary" onClick={onUse}>Dùng cỡ này trên điện thoại</button>}
        {shot.moved && <span className="sb-warn">Đổi cỡ màn hình làm app mở lại, nên ảnh này có thể không cùng màn với ảnh đầu.</span>}
        {!shot.issues && <span className="muted">Không đọc được màn hình ở cỡ này nên chưa soát lỗi. Hãy xem bằng mắt.</span>}
        {shot.issues && !issues.length && <span className="muted">{shot.id === OWN ? 'Không thấy chữ bị cắt hay đè nhau.' : 'Không thấy lỗi bố cục nào riêng ở cỡ này.'}</span>}
        {issues.length > 0 && <span className="muted">{shot.id === OWN ? 'Chỗ nên xem lại:' : 'Chỗ nên xem lại, trên máy đang cắm không bị:'}</span>}
        {issues.map((x, i) => (
          <div key={i} className="sb-issue" onMouseEnter={() => setOn(i)} onMouseLeave={() => setOn(-1)}>
            <b>{x.title}</b>
            <div className="muted">{x.detail}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
