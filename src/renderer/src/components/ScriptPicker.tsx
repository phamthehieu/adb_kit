import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Search, Trash2 } from 'lucide-react'
import type { SavedScript } from '@shared/automation'
import { ask, tell } from '../lib/dialog'
import { useTarget } from '../lib/target'
import { explain } from '@shared/explain'

const when = (at: number): string => {
  const d = new Date(at)
  const today = new Date().toDateString() === d.toDateString()
  return today ? `hôm nay ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : d.toLocaleDateString('vi-VN')
}

/** Choose a saved script by name instead of hunting for a file. Scripts of the app under test come first. */
export function ScriptPicker({
  label,
  icon,
  className = '',
  title,
  current,
  disabled,
  onPick,
  onBrowse
}: {
  label: React.ReactNode
  icon?: React.ReactNode
  className?: string
  title?: string
  /** Path that is open now. */
  current?: string | null
  disabled?: boolean
  onPick: (path: string) => void
  /** "Chọn file khác…": scripts kept outside ADB Kit's folder. */
  onBrowse: () => void
}) {
  const { pkg } = useTarget()
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<SavedScript[] | null>(null)
  const [q, setQ] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const reload = (): void => void window.api.automation.list().then(setList, () => setList([]))
  useEffect(() => {
    if (!open) return
    setQ('')
    reload()
    const away = (e: MouseEvent): void => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', away)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', away)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  const want = q.trim().toLowerCase()
  const shown = (list ?? []).filter((s) => !want || `${s.name} ${s.app}`.toLowerCase().includes(want))
  const groups: [string, SavedScript[]][] = [
    ['Của app đang test', shown.filter((s) => pkg && s.app === pkg)],
    ['Kịch bản khác', shown.filter((s) => !pkg || s.app !== pkg)]
  ]
  const remove = async (s: SavedScript): Promise<void> => {
    if (!(await ask(`Xóa kịch bản “${s.name}”?\n\nFile được chuyển vào thùng rác của máy tính.`, { danger: true, ok: 'Xóa' }))) return
    await window.api.automation.remove(s.path).then(reload, (e: Error) => tell(explain(e.message).text))
  }

  return (
    <div className="asm-wrap" ref={root}>
      <button className={`iconbtn ${className}`} disabled={disabled} title={title} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {icon} {label}
      </button>
      {open && (
        <div className="asm-pop sp-pop" role="menu">
          <div className="asm-search">
            <Search size={14} />
            <input className="input" autoFocus placeholder="Tìm theo tên kịch bản hoặc app" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="asm-list">
            {list && !shown.length && <div className="asm-empty">{list.length ? `Không có kịch bản nào có “${q}”` : 'Chưa có kịch bản nào. Ghi thao tác một lần là có, ADB Kit tự lưu.'}</div>}
            {groups.map(
              ([name, items]) =>
                items.length > 0 && (
                  <div key={name} className="asm-group">
                    <div className="asm-cap">{name}</div>
                    {items.map((s) => (
                      <div key={s.path} className={`sp-row ${s.path === current ? 'cur' : ''}`}>
                        <button
                          className="asm-item"
                          role="menuitem"
                          onClick={() => {
                            setOpen(false)
                            onPick(s.path)
                          }}
                        >
                          <span className="asm-txt">
                            <span className="asm-name">{s.name}</span>
                            <span className="asm-hint">
                              {s.steps} bước · {when(s.savedAt)}
                              {s.app && s.app !== pkg ? ` · ${s.app}` : ''}
                            </span>
                          </span>
                        </button>
                        {s.path !== current && (
                          <button className="iconbtn ghost" title={`Xóa ${s.name}`} aria-label={`Xóa ${s.name}`} onClick={() => void remove(s)}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )
            )}
          </div>
          <button
            className="asm-item sp-more"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onBrowse()
            }}
          >
            <FolderOpen size={14} /> Chọn file ở chỗ khác…
          </button>
        </div>
      )}
    </div>
  )
}
