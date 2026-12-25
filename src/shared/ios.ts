/** Serial of an iPhone inside ADB Kit: never a valid adb serial, so it cannot reach adb by mistake. */
export const isIos = (serial: string): boolean => serial.startsWith('ios:')

const MODELS: Record<string, string> = {
  'iPhone10,1': 'iPhone 8', 'iPhone10,4': 'iPhone 8', 'iPhone10,2': 'iPhone 8 Plus', 'iPhone10,5': 'iPhone 8 Plus', 'iPhone10,3': 'iPhone X', 'iPhone10,6': 'iPhone X',
  'iPhone11,2': 'iPhone XS', 'iPhone11,4': 'iPhone XS Max', 'iPhone11,6': 'iPhone XS Max', 'iPhone11,8': 'iPhone XR',
  'iPhone12,1': 'iPhone 11', 'iPhone12,3': 'iPhone 11 Pro', 'iPhone12,5': 'iPhone 11 Pro Max', 'iPhone12,8': 'iPhone SE (2020)',
  'iPhone13,1': 'iPhone 12 mini', 'iPhone13,2': 'iPhone 12', 'iPhone13,3': 'iPhone 12 Pro', 'iPhone13,4': 'iPhone 12 Pro Max',
  'iPhone14,4': 'iPhone 13 mini', 'iPhone14,5': 'iPhone 13', 'iPhone14,2': 'iPhone 13 Pro', 'iPhone14,3': 'iPhone 13 Pro Max', 'iPhone14,6': 'iPhone SE (2022)',
  'iPhone14,7': 'iPhone 14', 'iPhone14,8': 'iPhone 14 Plus', 'iPhone15,2': 'iPhone 14 Pro', 'iPhone15,3': 'iPhone 14 Pro Max',
  'iPhone15,4': 'iPhone 15', 'iPhone15,5': 'iPhone 15 Plus', 'iPhone16,1': 'iPhone 15 Pro', 'iPhone16,2': 'iPhone 15 Pro Max',
  'iPhone17,3': 'iPhone 16', 'iPhone17,4': 'iPhone 16 Plus', 'iPhone17,1': 'iPhone 16 Pro', 'iPhone17,2': 'iPhone 16 Pro Max', 'iPhone17,5': 'iPhone 16e',
  'iPhone18,3': 'iPhone 17', 'iPhone18,1': 'iPhone 17 Pro', 'iPhone18,2': 'iPhone 17 Pro Max', 'iPhone18,4': 'iPhone Air'
}

/** "iPhone 12" for "iPhone13,2"; a model newer than this list keeps a readable family name. */
export const iosModel = (type: string): string => MODELS[type] ?? (type.startsWith('iPad') ? 'iPad' : type.startsWith('iPhone') ? `iPhone (${type})` : type)

/** What went wrong with the picture of an iPhone, and what to do about it. */
export function iosProblem(code: string): string {
  switch (code) {
    case 'denied':
      return 'macOS chưa cho ADB Kit xem màn hình iPhone (macOS coi hình từ iPhone là camera).'
    case 'not-found':
    case 'no-picture':
      return 'iPhone chưa cho xem màn hình. Mở khóa iPhone, bấm "Tin cậy" nếu máy hỏi, rồi rút ra cắm lại cáp.'
    case 'busy':
      return 'Màn hình iPhone đang được app khác dùng (QuickTime Player?). Đóng app đó rồi thử lại.'
    case 'same-name':
      return 'Có 2 iPhone trùng tên nên không biết lấy máy nào. Rút bớt một máy, hoặc đổi tên trong Cài đặt › Cài đặt chung › Giới thiệu.'
    case 'gone':
      return 'iPhone đã bị rút cáp.'
    default:
      return 'Chưa lấy được hình từ iPhone.'
  }
}
