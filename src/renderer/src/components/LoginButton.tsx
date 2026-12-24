import { useEffect, useRef, useState } from 'react'
import { KeyRound, Loader2, Plus } from 'lucide-react'
import { logIn, useAccounts, type Account } from '../lib/accounts'
import { openPanel } from '../lib/tools'

/** Next to the phone: fill a saved test account into the login screen, both fields at once. */
export function LoginButton({ serial, disabled, onStatus }: { serial: string; disabled?: boolean; onStatus: (s: { text: string; error?: boolean }) => void }) {
  const { list, busy } = useAccounts()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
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

  const fill = (a: Account): void => {
    setOpen(false)
    onStatus({ text: `Đang điền ${a.label || a.user}…` })
    void logIn(serial, a).then(onStatus)
  }
  const manage = (): void => {
    setOpen(false)
    openPanel('data', ['dataTab', 'otp'])
  }

  return (
    <div className="login-btn" ref={root}>
      <button
        className="iconbtn"
        disabled={disabled || busy}
        title={list.length === 1 ? `Điền tài khoản ${list[0].label || list[0].user} vào màn hình đăng nhập` : 'Điền tài khoản test vào màn hình đăng nhập'}
        aria-haspopup={list.length === 1 ? undefined : 'menu'}
        aria-expanded={open}
        onClick={() => (list.length === 1 ? fill(list[0]) : list.length ? setOpen(!open) : manage())}
      >
        {busy ? <Loader2 size={15} className="spin" /> : <KeyRound size={15} />}
      </button>
      {open && (
        <div className="login-menu" role="menu">
          <div className="asm-cap">Điền tài khoản nào?</div>
          {list.map((a, i) => (
            <button key={i} className="asm-item" role="menuitem" onClick={() => fill(a)}>
              <span className="asm-txt">
                <span className="asm-name">{a.label || a.user}</span>
                <span className="asm-hint">{[a.label && a.user, a.note].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          ))}
          <button className="asm-item" role="menuitem" onClick={manage}>
            <Plus size={13} /> Thêm hoặc sửa tài khoản
          </button>
        </div>
      )}
    </div>
  )
}
