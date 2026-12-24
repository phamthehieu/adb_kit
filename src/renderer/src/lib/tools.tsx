import { useEffect, useState } from 'react'
import {
  AppWindow,
  BellRing,
  Bot,
  ClipboardCheck,
  Compass,
  Database,
  FileText,
  FlaskConical,
  FolderTree,
  Gauge,
  Hammer,
  KeyRound,
  Layers,
  Link2,
  ListChecks,
  MapPin,
  MessageSquareText,
  MonitorSmartphone,
  Network,
  Ruler,
  ScanEye,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  SquareTerminal,
  Zap
} from 'lucide-react'

export type Panel = 'none' | 'quick' | 'files' | 'logcat' | 'shell' | 'install' | 'auto' | 'net' | 'perm' | 'figma' | 'mini' | 'check' | 'help' | 'data' | 'req' | 'stress' | 'perf' | 'push' | 'desk'

/** One thing a tester can open: a panel, and which tab of it. `apilab` is a window, not a panel. */
export interface Tool {
  id: string
  panel: Panel | 'apilab'
  /** localStorage key and value of the tab to show. */
  tab?: [string, string]
  icon: React.ReactNode
  name: string
  desc: string
  /** Topic of the guide behind "Cách dùng". */
  help: string
}
export interface ToolGroup {
  id: string
  name: string
  icon: React.ReactNode
  tools: Tool[]
}

const i = 16
/** The toolbar: a few groups named after the job, each listing its tools in plain words. */
export const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'test',
    name: 'Kiểm thử',
    icon: <ClipboardCheck size={15} />,
    tools: [
      { id: 'quick', help: 'quick', panel: 'quick', icon: <Zap size={i} />, name: 'Kiểm tra nhanh', desc: 'Một nút: tự dùng thử cả app rồi viết báo cáo' },
      { id: 'manual', help: 'manual', panel: 'auto', tab: ['autoTab', 'manual'], icon: <ClipboardCheck size={i} />, name: 'Test tay theo KBKT', desc: 'Bấm Đạt / Lỗi, bằng chứng tự lưu và gắn vào Excel' },
      { id: 'script', help: 'auto', panel: 'auto', tab: ['autoTab', 'script'], icon: <Bot size={i} />, name: 'Kịch bản tự động', desc: 'Ghi thao tác một lần, chạy lại bao nhiêu lần cũng được' },
      { id: 'suite', help: 'suite', panel: 'auto', tab: ['autoTab', 'suite'], icon: <ListChecks size={i} />, name: 'Bộ test', desc: 'Chạy nhiều kịch bản liền nhau, xuất KBKT' },
      { id: 'explore', help: 'explore', panel: 'auto', tab: ['autoTab', 'explore'], icon: <Compass size={i} />, name: 'Tự khám phá app', desc: 'ADB Kit tự bấm khắp app để tìm crash và lỗi giao diện' },
      { id: 'req', help: 'req', panel: 'req', icon: <FileText size={i} />, name: 'Tài liệu yêu cầu (BA)', desc: 'Từ file Word ra testcase, soát màn hình theo tài liệu' },
      { id: 'perf', help: 'perf', panel: 'perf', icon: <Gauge size={i} />, name: 'Hiệu năng', desc: 'App có giật, nặng, nóng máy không' },
      { id: 'stress', help: 'stress', panel: 'stress', icon: <Hammer size={i} />, name: 'Tình huống khó', desc: 'App bị tắt đột ngột, thiếu RAM, đổi giờ, đầy bộ nhớ' }
    ]
  },
  {
    id: 'ui',
    name: 'Giao diện',
    icon: <ScanEye size={15} />,
    tools: [
      { id: 'scan', help: 'check', panel: 'check', tab: ['checkTab', 'scan'], icon: <ScanEye size={i} />, name: 'Soát giao diện', desc: 'Tìm chữ bị cắt, vùng bấm quá nhỏ, chữ khó đọc' },
      { id: 'conf', help: 'check', panel: 'check', tab: ['checkTab', 'conf'], icon: <SlidersHorizontal size={i} />, name: 'Chữ to, chế độ tối, ngôn ngữ', desc: 'Đổi nhanh cấu hình máy rồi khôi phục lại' },
      { id: 'matrix', help: 'check', panel: 'check', tab: ['checkTab', 'matrix'], icon: <Layers size={i} />, name: 'Máy gập và tablet', desc: 'Xem app trên nhiều cỡ màn hình bằng một máy' },
      { id: 'figma', help: 'figma', panel: 'figma', icon: <Ruler size={i} />, name: 'So với Figma', desc: 'Đo màn hình thật so với bản thiết kế' }
    ]
  },
  {
    id: 'api',
    name: 'API & mạng',
    icon: <Network size={15} />,
    tools: [
      { id: 'net', help: 'net', panel: 'net', icon: <Network size={i} />, name: 'Mạng / API', desc: 'Xem API app đang gọi; giả lập lỗi server, mạng chậm' },
      { id: 'apilab', help: 'net', panel: 'apilab', icon: <FlaskConical size={i} />, name: 'Thử API', desc: 'Tự gửi API lên server và kiểm tra kết quả' },
      { id: 'mini', help: 'mini', panel: 'mini', icon: <AppWindow size={i} />, name: 'Miniapp', desc: 'Soi trang web trong app, đo thời gian mở' }
    ]
  },
  {
    id: 'app',
    name: 'Dữ liệu app',
    icon: <Database size={15} />,
    tools: [
      { id: 'otp', help: 'data', panel: 'data', tab: ['dataTab', 'otp'], icon: <MessageSquareText size={i} />, name: 'OTP và tài khoản test', desc: 'Điền mã và tài khoản bằng một chạm' },
      { id: 'state', help: 'appstate', panel: 'data', tab: ['dataTab', 'state'], icon: <KeyRound size={i} />, name: 'Đăng nhập sẵn', desc: 'Lưu và khôi phục trạng thái đã đăng nhập' },
      { id: 'data', help: 'appdata', panel: 'data', tab: ['dataTab', 'app'], icon: <Database size={i} />, name: 'Xem dữ liệu app', desc: 'Cài đặt đã lưu và cơ sở dữ liệu (bản debug)' },
      { id: 'links', help: 'links', panel: 'data', tab: ['dataTab', 'links'], icon: <Link2 size={i} />, name: 'Mở thẳng một màn hình', desc: 'Deep link và các màn hình của app' },
      { id: 'perm', help: 'perm', panel: 'perm', icon: <ShieldCheck size={i} />, name: 'Quyền của app', desc: 'Máy ảnh, vị trí, thông báo… hoặc như mới cài' },
      { id: 'push', help: 'push', panel: 'push', icon: <BellRing size={i} />, name: 'Thông báo thử', desc: 'Chạm vào thông báo xem app mở đúng màn hình không' },
      { id: 'gps', help: 'check', panel: 'check', tab: ['checkTab', 'gps'], icon: <MapPin size={i} />, name: 'Vị trí GPS giả', desc: 'Đặt điện thoại ở nơi khác, hoặc đi từ A đến B' }
    ]
  },
  {
    id: 'phone',
    name: 'Điện thoại',
    icon: <Smartphone size={15} />,
    tools: [
      { id: 'files', help: 'files', panel: 'files', icon: <FolderTree size={i} />, name: 'Tệp', desc: 'Chép tệp giữa điện thoại và máy tính' },
      { id: 'logcat', help: 'logcat', panel: 'logcat', icon: <ScrollText size={i} />, name: 'Log của máy (Logcat)', desc: 'Tìm lý do app bị crash' },
      { id: 'shell', help: 'shell', panel: 'shell', icon: <SquareTerminal size={i} />, name: 'Dòng lệnh (Shell)', desc: 'Chạy lệnh adb shell' },
      { id: 'desk', help: 'desk', panel: 'desk', icon: <MonitorSmartphone size={i} />, name: 'Bảng theo dõi', desc: 'Biến điện thoại thành màn hình phụ của máy tính' }
    ]
  }
]

export const ALL_TOOLS: Tool[] = TOOL_GROUPS.flatMap((g) => g.tools)

/** Is this the tool that is open now? Panels with tabs are told apart by the tab they remember. */
export const isOpen = (t: Tool, panel: Panel): boolean => t.panel === panel && (!t.tab || localStorage.getItem(t.tab[0]) === t.tab[1])

/** The tool a panel is showing (the first of its tabs until one was chosen). */
export const openTool = (panel: Panel): Tool | undefined => ALL_TOOLS.find((t) => isOpen(t, panel)) ?? ALL_TOOLS.find((t) => t.panel === panel)

const TAB_EVENT = 'adbkit:tab'

/** Choose the tab a panel shows, whether it is open already or about to open. */
export function showTab(key: string, value: string): void {
  localStorage.setItem(key, value)
  window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: key }))
}

const OPEN_EVENT = 'adbkit:open'

/** Open a tool from inside another one. */
export function openPanel(panel: Panel, tab?: [string, string]): void {
  if (tab) showTab(tab[0], tab[1])
  window.dispatchEvent(new CustomEvent<Panel>(OPEN_EVENT, { detail: panel }))
}
export function onOpenPanel(cb: (p: Panel) => void): () => void {
  const h = (e: Event): void => cb((e as CustomEvent<Panel>).detail)
  window.addEventListener(OPEN_EVENT, h)
  return () => window.removeEventListener(OPEN_EVENT, h)
}

/** Tab of a panel: remembered, and changeable from the toolbar while the panel is open. */
export function useTab<T extends string>(key: string, tabs: readonly T[]): [T, (t: T) => void] {
  const read = (): T => {
    const v = localStorage.getItem(key) as T | null
    return v && tabs.includes(v) ? v : tabs[0]
  }
  const [tab, setTab] = useState<T>(read)
  useEffect(() => {
    const h = (e: Event): void => {
      if ((e as CustomEvent<string>).detail === key) setTab(read())
    }
    window.addEventListener(TAB_EVENT, h)
    return () => window.removeEventListener(TAB_EVENT, h)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return [tab, (t) => showTab(key, t)]
}

/** Re-render when any panel changes tab (the toolbar shows which tool is open). */
export function useTabChanges(): void {
  const [, bump] = useState(0)
  useEffect(() => {
    const h = (): void => bump((n) => n + 1)
    window.addEventListener(TAB_EVENT, h)
    return () => window.removeEventListener(TAB_EVENT, h)
  }, [])
}
