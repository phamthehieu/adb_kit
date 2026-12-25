import { useEffect, useRef } from 'react'
import { FolderOpen, Network, X } from 'lucide-react'
import { createStore, useStore } from '../lib/store'
import { tell } from '../lib/dialog'

const store = createStore<{ file: string; address: string }>({ file: '', address: '' })

/** Show a map of an app's screens over the whole window. */
export async function openScreenMap(file: string): Promise<void> {
  try {
    store.set({ file, address: await window.api.suite.openMap(file) })
  } catch (e) {
    void tell((e as Error).message, { title: 'Sơ đồ màn hình' })
  }
}

const close = (): void => store.set({ file: '', address: '' })

export function ScreenMapHost() {
  const { file, address } = useStore(store)
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!address) return
    const before = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close()
    }
    // Esc pressed inside the map, with no screen picked there.
    const onMessage = (e: MessageEvent): void => {
      if (e.source === frame.current?.contentWindow && e.data === 'screen-map:close') close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('message', onMessage)
      before?.focus()
    }
  }, [address])
  if (!address) return null
  return (
    <div className="smap" role="dialog" aria-modal="true" aria-label="Sơ đồ màn hình">
      <div className="smap-head">
        <Network size={16} />
        <b>Sơ đồ màn hình</b>
        <span className="muted">Các màn của app và nút nào dẫn tới màn nào</span>
        <span className="spacer" />
        <button className="iconbtn" onClick={() => void window.api.reveal(file)} title="Mở thư mục có file sơ đồ. Gửi riêng file này là người khác xem được bằng trình duyệt.">
          <FolderOpen size={13} /> Lấy file để gửi
        </button>
        <button className="iconbtn" onClick={close} title="Đóng sơ đồ (Esc)">
          <X size={14} /> Đóng
        </button>
      </div>
      <iframe ref={frame} src={address} title="Sơ đồ màn hình" sandbox="allow-scripts allow-same-origin" onLoad={() => frame.current?.focus()} />
    </div>
  )
}
