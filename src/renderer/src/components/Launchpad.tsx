import { BookOpen, Zap } from 'lucide-react'
import { HOME, useRole } from '../lib/role'
import { ALL_TOOLS, type Tool } from '../lib/tools'

/**
 * What the empty workspace offers: the things this person actually comes to do, under the same
 * names as in the toolbar. Disappears as soon as a panel is open.
 */
export function Launchpad({ onOpen, onHelp }: { onOpen: (t: Tool) => void; onHelp: () => void }) {
  const groups = HOME[useRole() ?? 'tester']
  const tool = (id: string): Tool => ALL_TOOLS.find((t) => t.id === id)!
  return (
    <aside className="launch" aria-label="Bắt đầu nhanh">
      <h2>Bạn muốn làm gì?</h2>
      <div className="l-sub">Chọn một việc. Điện thoại đã sẵn sàng ở bên trái.</div>
      <button className="l-card l-hero" onClick={() => onOpen(tool('quick'))}>
        <span className="l-ico"><Zap size={20} /></span>
        <span className="l-txt">
          <b>Kiểm tra nhanh cả app</b>
          <span>Một nút: ADB Kit tự dùng thử app, tìm crash, lỗi giao diện, API lỗi, đo hiệu năng rồi viết báo cáo</span>
        </span>
      </button>
      {groups.map((g) => (
        <div key={g.title}>
          <div className="l-cap">{g.title}</div>
          <div className="l-grid">
            {g.tools.map(tool).map((t) => (
              <button key={t.id} className="l-card" data-tool={t.id} onClick={() => onOpen(t)}>
                <span className="l-ico">{t.icon}</span>
                <span className="l-txt">
                  <b>{t.name}</b>
                  <span>{t.desc}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="l-foot">
        <button className="l-card" onClick={onHelp}>
          <span className="l-ico"><BookOpen size={18} /></span>
          <span className="l-txt">
            <b>Mới dùng lần đầu?</b>
            <span>Mở Hướng dẫn: có từng bước và nút “Chỉ cho tôi” trực tiếp trên giao diện</span>
          </span>
        </button>
        <p>
          Gặp lỗi khi đang test? Bấm <kbd>F8</kbd> để báo lỗi: ảnh, video vừa rồi, log và các thao tác được lưu ngay. Chuột phải trên màn hình điện thoại = Quay lại, chuột giữa = Màn hình chính.
        </p>
      </div>
    </aside>
  )
}
