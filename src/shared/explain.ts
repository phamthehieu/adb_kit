/**
 * What went wrong, in words a tester can act on, and the button that fixes it. The raw text from
 * adb, Android or the network stays available for whoever wants to forward it to a developer.
 */
export type Fix =
  /** Reset the connection to the phone. */
  | 'reconnect'
  /** Open the guide on how to connect. */
  | 'guide'
  /** Uninstall the app that is there, then install the APK again. */
  | 'install-clean'
  /** Install again, allowing an older version. */
  | 'install-older'
  /** Pages of the phone's own settings. */
  | 'dev-options'
  | 'storage'
  /** Turn the phone's screen on. */
  | 'wake'
  /** Choose another app under test. */
  | 'pick-app'
  /** Where old reports can be cleaned up. */
  | 'reports'
  /** Copy the raw error. */
  | 'copy'

export const FIX_LABEL: Record<Fix, string> = {
  reconnect: 'Kết nối lại',
  guide: 'Xem cách bật',
  'install-clean': 'Gỡ bản cũ rồi cài lại',
  'install-older': 'Vẫn cài bản cũ hơn',
  'dev-options': 'Mở cài đặt đó trên điện thoại',
  storage: 'Xem bộ nhớ trên điện thoại',
  wake: 'Bật màn hình',
  'pick-app': 'Chọn app khác',
  reports: 'Dọn báo cáo cũ',
  copy: 'Chép lỗi'
}

export interface Explained {
  text: string
  fix?: Fix
}

const RULES: [RegExp, string, Fix?][] = [
  // Installing
  [/INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i, 'Bản này ký khác với bản đang có trên máy nên không cài đè được.', 'install-clean'],
  [/INSTALL_FAILED_VERSION_DOWNGRADE/i, 'Trên máy đang có bản mới hơn bản bạn cài.', 'install-older'],
  [/INSTALL_FAILED_USER_RESTRICTED|INSTALL_CANCELED_BY_USER|install canceled by user/i, 'Điện thoại chặn cài app qua cáp. Hãy bật “Cài đặt qua USB” trong Tùy chọn nhà phát triển (và bấm Cài đặt nếu điện thoại hỏi).', 'dev-options'],
  [/INSTALL_FAILED_INSUFFICIENT_STORAGE|No space left on device/i, 'Điện thoại hết chỗ trống.', 'storage'],
  [/INSTALL_FAILED_NO_MATCHING_ABIS/i, 'File APK này không dành cho loại chip của điện thoại. Hãy xin dev bản đúng (hoặc bản universal).'],
  [/INSTALL_FAILED_OLDER_SDK/i, 'App cần Android mới hơn bản trên điện thoại này.'],
  [/INSTALL_PARSE_FAILED_NO_CERTIFICATES/i, 'File APK chưa được ký nên Android không nhận. Hãy xin dev bản đã ký.'],
  [/INSTALL_PARSE_FAILED|INSTALL_FAILED_INVALID_APK/i, 'File APK bị hỏng hoặc tải chưa xong. Hãy tải lại file.'],
  // Rights of adb on the phone
  [/INJECT_EVENTS/i, 'Điện thoại chưa cho phép điều khiển từ máy tính. Hãy bật “Gỡ lỗi USB (Cài đặt bảo mật)” trong Tùy chọn nhà phát triển.', 'dev-options'],
  // Connection
  [/unauthorized/i, 'Điện thoại chưa cho phép máy tính này. Mở khóa điện thoại và bấm Cho phép.', 'guide'],
  [/device offline|device '[^']*' not found|no devices\/emulators found|error: closed|transport error|scrcpy server exited|protocol fault/i, 'Mất kết nối với điện thoại.', 'reconnect'],
  // Reading the screen
  [/could not get idle state|empty UI hierarchy|uiautomator dump failed|null root node/i, 'Không đọc được màn hình này. Thường là do app đang chạy video hoặc hiệu ứng liên tục: dừng lại rồi thử lần nữa.'],
  [/đang khóa màn hình|màn hình đang tắt|màn hình đang khóa/i, '', 'wake'],
  // App
  [/run-as bị chặn|not debuggable/i, 'App này là bản phát hành, Android không cho đọc dữ liệu bên trong. Hãy xin dev bản debug, hoặc chọn app khác.', 'pick-app'],
  [/Không tìm thấy app .*trên máy|Không tìm thấy app trên máy/i, '', 'pick-app'],
  // Computer and network
  [/ENOSPC|ENOSPC: no space/i, 'Ổ đĩa máy tính đã đầy.', 'reports'],
  [/ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED/i, 'Không tìm thấy địa chỉ máy chủ. Kiểm tra mạng, VPN hoặc địa chỉ đã nhập.'],
  [/ECONNREFUSED|ERR_CONNECTION_REFUSED/i, 'Máy chủ không nhận kết nối: có thể đang tắt, hoặc sai địa chỉ hay cổng.'],
  [/ETIMEDOUT|ECONNRESET|ERR_CONNECTION|ERR_TIMED_OUT|fetch failed|AbortError|aborted due to timeout|request timed out/i, 'Máy chủ không trả lời. Kiểm tra mạng hoặc VPN rồi thử lại.'],
  [/CERT_|self.signed|unable to verify the first certificate/i, 'Chứng chỉ của máy chủ không được tin cậy (thường gặp ở máy chủ test nội bộ).']
]

const VIETNAMESE = /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i

/** Electron puts its own prefix in front of errors that come from the main process. */
export const cleanError = (raw: string): string => raw.replace(/^(Error: )?Error invoking remote method '[^']*': (\w*Error: )?/, '').trim()

export function explain(raw: string): Explained {
  const text = cleanError(raw)
  for (const [re, plain, fix] of RULES) if (re.test(text)) return { text: plain || text, fix }
  // Written for people already; anything else came straight from a tool.
  return VIETNAMESE.test(text) || !text ? { text } : { text: `Có lỗi: ${text}`, fix: 'copy' }
}

/** The installed app an APK clashes with, as Android names it. */
export const clashingApp = (raw: string): string | null => /(?:package|app) ([A-Za-z]\w*(?:\.\w+)+)(?: signatures| that)/i.exec(raw)?.[1] ?? null
