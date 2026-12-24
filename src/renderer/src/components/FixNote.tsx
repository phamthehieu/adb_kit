import { useState } from 'react'
import { explain, FIX_LABEL, type Fix } from '@shared/explain'
import { openPanel } from '../lib/tools'
import { targetStore } from '../lib/target'

/** Fixes that need what the app shell knows (the last APK, the guide); see App. */
export const FIX_EVENT = 'adbkit:fix'

async function apply(fix: Fix, raw: string): Promise<string> {
  const serial = targetStore.get().serial
  switch (fix) {
    case 'reconnect': {
      if (!serial) return 'Hãy cắm lại cáp'
      const r = await window.api.reconnect(serial)
      return r.ok ? 'Đang kết nối lại…' : 'Chưa được. Hãy rút cáp ra cắm lại.'
    }
    case 'dev-options':
    case 'storage':
    case 'wake':
      if (!serial) return 'Chưa có điện thoại'
      await window.api.phonePage(serial, fix)
      return fix === 'wake' ? 'Đã bật, hãy thử lại' : 'Đã mở trên điện thoại'
    case 'guide':
      localStorage.setItem('helpTopic', 'start')
      openPanel('help')
      return ''
    case 'reports':
      openPanel('auto')
      return ''
    case 'pick-app':
      document.querySelector<HTMLInputElement>('.t-pick input')?.focus()
      return ''
    case 'copy':
      await navigator.clipboard.writeText(raw)
      return 'Đã chép'
    default:
      window.dispatchEvent(new CustomEvent(FIX_EVENT, { detail: { fix, raw } }))
      return ''
  }
}

/** An error in plain words with the button that fixes it; hover for the raw text. */
export function FixNote({ text, only }: { text: string; /** Just these fixes make sense here. */ only?: Fix[] }) {
  const [said, setSaid] = useState<{ for: string; text: string }>({ for: '', text: '' })
  const e = explain(text)
  const fix = e.fix && (!only || only.includes(e.fix)) ? e.fix : null
  const done = said.for === text ? said.text : ''
  return (
    <span className="fixnote" title={text}>
      <span>{e.text}</span>
      {fix &&
        (done ? (
          <span className="muted">{done}</span>
        ) : (
          <button className="iconbtn" onClick={() => void apply(fix, text).then((t) => setSaid({ for: text, text: t }), (err: Error) => setSaid({ for: text, text: err.message }))}>
            {FIX_LABEL[fix]}
          </button>
        ))}
    </span>
  )
}
