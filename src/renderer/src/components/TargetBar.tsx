import { Gauge, Network, Pin, PinOff, Smartphone, TriangleAlert, Waypoints, X } from 'lucide-react'
import { useAppName } from '../lib/apps'
import { clearFakes, netStore, sayNet, useNet } from '../lib/net'
import { stopPerf, usePerf } from '../lib/perf'
import { setPinned, setTarget, useTarget } from '../lib/target'
import type { Panel } from '../lib/tools'
import { PackagePicker } from './PackagePicker'

/**
 * "App đang test", once for the whole of ADB Kit, plus what is going on in the background —
 * so nothing keeps running (or keeps faking answers) without the tester seeing it.
 */
export function TargetBar({ serial, onOpen }: { serial: string; onOpen: (p: Panel) => void }) {
  const t = useTarget()
  const net = useNet()
  const perf = usePerf()
  const name = useAppName()
  /** The end of a package says more than its beginning. */
  const short = (pkg: string): string => (name(pkg) === pkg ? pkg.split('.').slice(-2).join('.') : name(pkg))
  const fakes = net.mocks.length + (net.profile ? 1 : 0)
  return (
    <div className="target" data-tour="target">
      {net.proxy && (
        <span className="t-chip bad" title="Mạng của cả điện thoại đang đi qua ADB Kit">
          <Waypoints size={13} /> Proxy bật
          <button
            title="Tắt proxy, trả lại mạng của điện thoại"
            aria-label="Tắt proxy"
            onClick={() =>
              void window.api.proxy.stop().then((ok) => {
                netStore.set({ proxy: null })
                if (!ok) sayNet('Chưa trả lại được thiết lập proxy (máy mất kết nối). ADB Kit sẽ tự trả khi thấy lại máy.')
              })
            }
          >
            <X size={12} />
          </button>
        </span>
      )}
      {fakes > 0 && (
        <span className="t-chip bad" title="App đang nhận kết quả giả từ ADB Kit, không phải từ server">
          <TriangleAlert size={13} /> Đang giả lập
          <button title="Tắt mọi giả lập" aria-label="Tắt mọi giả lập" onClick={() => void clearFakes()}>
            <X size={12} />
          </button>
        </span>
      )}
      {perf.running && (
        <span className="t-chip" title={`Đang đo hiệu năng của ${name(perf.pkg)}`}>
          <Gauge size={13} /> <button className="t-link" onClick={() => onOpen('perf')}>Đang đo</button>
          <button title="Dừng đo" aria-label="Dừng đo hiệu năng" onClick={stopPerf}>
            <X size={12} />
          </button>
        </span>
      )}
      {net.running && (
        <button className="t-chip live" title={`Đang ghi API của ${name(net.pkg)} — bấm để xem`} onClick={() => onOpen('net')}>
          <Network size={13} /> {net.calls.size} API
        </button>
      )}
      {t.other && (
        <button className="t-chip" title={`${name(t.other)} đang mở trên điện thoại`} onClick={() => setTarget(t.other)}>
          Chuyển sang {short(t.other)}
        </button>
      )}
      <span className="t-label">
        <Smartphone size={14} /> App đang test
      </span>
      <PackagePicker serial={serial} value={t.pkg} onChange={setTarget} placeholder="Mở app trên điện thoại…" className="t-pick" />
      <button
        className={`iconbtn ${t.pinned ? 'on' : ''}`}
        disabled={!t.pkg}
        aria-pressed={t.pinned}
        onClick={() => setPinned(!t.pinned)}
        title={t.pinned ? 'Đang ghim: luôn test app này. Bấm để tự theo app đang mở trên điện thoại.' : 'Đang tự theo app mở trên điện thoại. Bấm để ghim app này lại.'}
      >
        {t.pinned ? <Pin size={14} /> : <PinOff size={14} />} <span className="t-pin">{t.pinned ? 'Đã ghim' : 'Tự nhận'}</span>
      </button>
    </div>
  )
}

/** Which app a panel is working on (chosen once, at the top). */
export function TargetName({ pkg }: { pkg: string }) {
  const name = useAppName()
  return (
    <span className={`t-name ${pkg ? '' : 'none'}`} title={`${pkg ? `${pkg}. ` : ''}Đổi ở ô “App đang test” phía trên`}>
      <Smartphone size={13} /> {pkg ? name(pkg) : 'Chưa có app đang test'}
    </span>
  )
}

/** Shown by a panel that needs an app while none is known. */
export function NeedApp({ serial, why }: { serial: string; why: string }) {
  return (
    <div className="need-app">
      <Smartphone size={30} className="muted-ic" />
      <b>Mở app cần test trên điện thoại</b>
      <span>ADB Kit tự nhận ra app {why}. Hoặc chọn ở đây:</span>
      <PackagePicker serial={serial} value="" onChange={setTarget} placeholder="Chọn app…" style={{ width: 300 }} />
    </div>
  )
}
