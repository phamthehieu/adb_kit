import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Ellipsis } from 'lucide-react'
import { inRole, useRole } from '../lib/role'
import { ALL_TOOLS, TOOL_GROUPS, isOpen, useTabChanges, type Panel, type Tool, type ToolGroup } from '../lib/tools'

/**
 * The tools as a handful of named groups. Each opens a list with one plain sentence per tool, so
 * nobody has to know what an icon means; the group of the open tool shows that tool's name.
 * Tools somebody's role rarely needs wait in the last group, "Thêm".
 */
export function ToolBar({ panel, ready, onOpen, children }: { panel: Panel; ready: boolean; onOpen: (t: Tool) => void; children?: React.ReactNode }) {
  useTabChanges()
  const role = useRole()
  const rest = ALL_TOOLS.filter((t) => !inRole(t.id, role))
  const groups: ToolGroup[] = [
    ...TOOL_GROUPS.map((g) => ({ ...g, tools: g.tools.filter((t) => inRole(t.id, role)) })),
    { id: 'more', name: 'Thêm', icon: <Ellipsis size={15} />, tools: rest }
  ]
  const [open, setOpen] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null)
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setOpen(null)
        ref.current?.querySelector<HTMLElement>(`[data-group="${open}"]`)?.focus()
      }
    }
    window.addEventListener('mousedown', away)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', away)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  /** ↑ / ↓ inside a list, ← / → between groups. */
  const onKeyDown = (e: React.KeyboardEvent): void => {
    const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp'
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(vertical ? '.tm-item:not(:disabled)' : '.tm-group') ?? [])]
    if (!items.length) return
    e.preventDefault()
    const at = items.indexOf(document.activeElement as HTMLElement)
    items[at < 0 ? 0 : (at + step + items.length) % items.length].focus()
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Công cụ" ref={ref} onKeyDown={onKeyDown}>
      {groups.map((g) => {
        const tools = g.tools
        if (!tools.length) return null
        const current = tools.find((t) => isOpen(t, panel))
        return (
          <div key={g.id} className="tm-wrap">
            <button
              className={`iconbtn tm-group ${current ? 'on' : ''}`}
              data-group={g.id}
              data-tour={tools.map((t) => `tool-${t.panel}`).join(' ')}
              aria-haspopup="menu"
              aria-expanded={open === g.id}
              onClick={() => setOpen(open === g.id ? null : g.id)}
              // Once a list is open, moving along the bar shows the others.
              onMouseEnter={() => open && open !== g.id && setOpen(g.id)}
            >
              {g.icon} {g.name}
              {current && <span className="tm-cur">{current.name}</span>}
              <ChevronDown size={13} className="muted-ic" />
            </button>
            {open === g.id && (
              <div className="tm-menu" role="menu" aria-label={g.name}>
                {tools.map((t) => (
                  <button
                    key={t.id}
                    role="menuitem"
                    className={`tm-item ${t === current ? 'on' : ''}`}
                    data-tool={t.id}
                    disabled={!ready && t.panel !== 'apilab'}
                    onClick={() => {
                      setOpen(null)
                      onOpen(t)
                    }}
                  >
                    <span className="tm-ico">{t.icon}</span>
                    <span className="tm-txt">
                      <b>{t.name}</b>
                      <span>{t.desc}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
      <span className="spacer" />
      {children}
    </div>
  )
}
