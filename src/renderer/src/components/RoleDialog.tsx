import { useEffect, useRef } from 'react'
import { ClipboardCheck, Code2, FileText } from 'lucide-react'
import { ROLES, setRole, useRole, type Role } from '../lib/role'

const ICON: Record<Role, React.ReactNode> = {
  tester: <ClipboardCheck size={22} />,
  ba: <FileText size={22} />,
  dev: <Code2 size={22} />
}

/** Asked once, at the first start; can be opened again from the button at the top. */
export function RoleDialog({ onClose }: { onClose: () => void }) {
  const role = useRole()
  const box = useRef<HTMLDivElement>(null)
  const pick = (r: Role): void => {
    setRole(r)
    onClose()
  }
  useEffect(() => {
    box.current?.querySelector<HTMLElement>(role ? '.role-card.on' : '.role-card')?.focus()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="dlg-backdrop">
      <div
        className="dlg role-dlg"
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label="Bạn làm việc gì nhiều nhất?"
        onKeyDown={(e) => {
          const cards = [...(box.current?.querySelectorAll<HTMLElement>('.role-card') ?? [])]
          const at = cards.indexOf(document.activeElement as HTMLElement)
          const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key] ?? (e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0)
          if (step) {
            e.preventDefault()
            cards[(at + step + cards.length) % cards.length]?.focus()
          } else if (e.key === 'Escape') {
            e.stopPropagation()
            // Not choosing the first time means seeing everything.
            role ? onClose() : pick('dev')
          }
        }}
      >
        <h2>Bạn làm việc gì nhiều nhất?</h2>
        <p>ADB Kit sẽ đưa những công cụ bạn hay cần lên trước. Các công cụ còn lại vẫn nằm trong nút “Thêm”.</p>
        {ROLES.map((r) => (
          <button key={r.id} className={`role-card ${role === r.id ? 'on' : ''}`} data-role={r.id} onClick={() => pick(r.id)}>
            <span className="l-ico">{ICON[r.id]}</span>
            <span className="l-txt">
              <b>{r.title}</b>
              <span>{r.desc}</span>
            </span>
          </button>
        ))}
        <p className="role-foot">Đổi lại lúc nào cũng được ở nút trên cùng, cạnh “Hướng dẫn”.</p>
      </div>
    </div>
  )
}
