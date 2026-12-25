/**
 * In-app user guide: one topic per feature (shown in the "Hướng dẫn" tab) and, for most
 * topics, a guided tour that dims the window and points at the real buttons one by one.
 * Wording follows the labels on screen exactly, so testers can find what the text says.
 */

/** Panels a tour step can open (same ids as App's panels). */
export type HelpPanel = 'none' | 'quick' | 'files' | 'logcat' | 'shell' | 'net' | 'perm' | 'auto' | 'figma' | 'mini' | 'check' | 'help' | 'install' | 'data' | 'req' | 'stress' | 'perf' | 'push' | 'desk'

/** Where a step points: a CSS selector, or a button / label whose text contains `text`. */
export type Target = string | { text: string; within?: string }

export interface TourStep {
  target?: Target
  /** Open this panel first (the element lives inside it). */
  panel?: HelpPanel
  /** …and show this tab of it (localStorage key, value). */
  tab?: [string, string]
  title: string
  body: string
}

export interface HelpTopic {
  id: string
  group: 'Cơ bản' | 'Kiểm thử' | 'Super app & giao diện' | 'Báo lỗi'
  title: string
  /** One line shown in the table of contents. */
  summary: string
  /** Real situations where this feature helps. */
  when?: string[]
  /** Quick step-by-step usage. */
  steps: string[]
  /** What each button / field does: [label on screen, explanation]. */
  buttons?: [string, string][]
  /** A worked example from start to finish. */
  example?: { title: string; steps: string[] }
  /** Common problems: [what you see, what to do]. */
  faq?: [string, string][]
  tips?: string[]
  tour?: TourStep[]
}

export const GROUPS: HelpTopic['group'][] = ['Cơ bản', 'Kiểm thử', 'Super app & giao diện', 'Báo lỗi']

const tool = (id: string): string => `[data-tour~="tool-${id}"]`

export const TOPICS: HelpTopic[] = [
  /* ================================================================ Cơ bản */
  {
    id: 'start',
    group: 'Cơ bản',
    title: 'Bắt đầu: kết nối điện thoại',
    summary: 'Bật gỡ lỗi USB, cắm máy, hiểu màn hình chính',
    when: ['Lần đầu dùng ADB Kit với một điện thoại mới.', 'Điện thoại không hiện trên thanh trên cùng.'],
    steps: [
      'Trên điện thoại: Cài đặt › Thông tin điện thoại › Thông tin phần mềm › bấm 7 lần vào "Số hiệu bản tạo" (Build number). Máy báo "Đã bật chế độ nhà phát triển".',
      'Quay lại Cài đặt › Tùy chọn nhà phát triển › bật "Gỡ lỗi USB".',
      'Cắm cáp USB (cáp có truyền dữ liệu, không phải cáp chỉ sạc). Trên điện thoại hiện hộp thoại "Cho phép gỡ lỗi USB?" → tick "Luôn cho phép từ máy tính này" → Cho phép.',
      'Tên máy hiện ở thanh trên cùng (chấm xanh = sẵn sàng). Màn hình điện thoại tự hiện bên trái sau 1–2 giây.',
      'Điều khiển bằng chuột và bàn phím như đang cầm máy (xem mục "Điều khiển màn hình").'
    ],
    buttons: [
      ['Tên máy (thanh trên cùng)', 'Bấm để chuyển giữa nhiều máy đang cắm. Biểu tượng cáp = USB, sóng = Wi-Fi. Chữ vàng "unauthorized" = chưa bấm Cho phép trên điện thoại.'],
      ['+', 'Kết nối máy qua Wi-Fi (nhập ip:cổng) hoặc ghép đôi Gỡ lỗi không dây (Android 11+).'],
      ['⚙ (góc phải)', 'Chất lượng hình. Mặc định "Cân bằng" (1024 / 4 Mbps / 30 fps). Máy tính yếu hoặc mạng Wi-Fi chậm → chọn "Nhẹ máy nhất"; cần hình thật mượt → "Mượt và nét".'],
      ['Thanh công cụ', 'Năm nhóm: Kiểm thử, Giao diện, API & mạng, Dữ liệu app, Điện thoại. Bấm một nhóm để thấy các công cụ bên trong (mỗi dòng có một câu mô tả); bấm một dòng để mở bảng bên cạnh màn hình điện thoại. '],
      ['Vai trò (Tester / BA, PM / Dev)', 'Lần mở đầu tiên ADB Kit hỏi bạn làm việc gì nhiều nhất, rồi đưa công cụ của việc đó lên trước. Công cụ còn lại không mất: chúng nằm trong nhóm “Thêm” cuối thanh công cụ. Đổi vai trò ở nút trên cùng, cạnh “Hướng dẫn”.'],
      ['Tên app', 'ADB Kit hiện tên app như trên điện thoại. Rê chuột vào tên để xem mã gói (vd. vn.congty.app). Ô chọn app tìm được theo cả hai, gõ không dấu cũng được.'],
      ['Nút cạnh thông báo lỗi', 'Lỗi thường gặp có sẵn nút sửa: kết nối lại, gỡ bản cũ rồi cài lại, mở đúng trang cài đặt trên điện thoại… Rê chuột vào lỗi để xem nguyên văn (gửi cho dev khi cần).'],
      ['App đang test (góc phải thanh công cụ)', 'Mở app cần test trên điện thoại là ADB Kit tự nhận; mọi công cụ dùng chung ô này, không phải chọn lại ở từng bảng. Muốn giữ nguyên một app dù mở app khác: bấm hình ghim. Lướt qua app khác vài giây (đọc tin nhắn…) không làm đổi app; ở lại 10 giây thì mới đổi, hoặc bấm “Chuyển sang …” để đổi ngay.'],
      ['Màn hình "Bạn muốn làm gì?"', 'Khi chưa mở bảng nào, bên phải điện thoại hiện danh sách việc hay làm theo vai trò của bạn. Bấm một thẻ để mở đúng công cụ ở đúng tab.'],
      ['Thanh tiêu đề của bảng', 'Mỗi bảng có tên và một dòng mô tả. "Cách dùng" mở đúng mục hướng dẫn của bảng đó; dấu × đóng bảng.'],
      ['Hộp thoại xác nhận', 'Việc xóa hoặc đổi dữ liệu luôn hỏi lại. Nút an toàn (Hủy) được chọn sẵn khi hành động không hoàn tác được; Esc = hủy.'],
      ['Thanh kéo giữa hai khung', 'Các khung xếp chồng (danh sách ↔ chi tiết, các bước ↔ nhật ký…) kéo được để đổi chiều cao / độ rộng. Hai nút mũi tên ở giữa thanh ẩn khung này để khung kia chiếm hết chỗ; bấm lại để mở. Bấm đúp thanh để về mặc định. Kích thước được nhớ.'],
      ['Dòng chữ dưới cùng', 'Thông báo kết quả gần nhất (ví dụ đường dẫn ảnh vừa chụp — bấm để mở thư mục).']
    ],
    faq: [
      ['Không thấy máy nào', 'Thử cáp khác / cổng USB khác; trên điện thoại kéo thanh thông báo, chọn chế độ USB "Truyền tệp" (MTP). Máy Xiaomi/Oppo: bật thêm "Gỡ lỗi USB (Cài đặt bảo mật)".'],
      ['Máy báo "unauthorized"', 'Mở khóa điện thoại, chờ hộp thoại "Cho phép gỡ lỗi USB?" rồi bấm Cho phép. Không thấy hộp thoại: Tùy chọn nhà phát triển › "Thu hồi ủy quyền gỡ lỗi USB" rồi rút cắm lại.'],
      ['Máy này chưa có adb', 'Bấm "Tải adb từ Google" (khoảng 7 MB, bản chính thức), không cần cài Android SDK.'],
      ['Màn hình đen / "Đang mở màn hình điện thoại…" mãi', 'Bấm "Thử lại" trên màn hình; nếu vẫn vậy, giảm độ phân giải trong ⚙. Một số app (ngân hàng) chặn chụp màn hình nên hiện màu đen — đó là bình thường.']
    ],
    tour: [
      { target: '.topbar', title: 'Thiết bị', body: 'Điện thoại đã kết nối hiện ở đây (chấm xanh = sẵn sàng). Bấm để chuyển máy; dấu + để kết nối qua Wi-Fi; ⚙ chỉnh chất lượng hình.' },
      { target: '.phone', panel: 'none', title: 'Màn hình điện thoại', body: 'Điều khiển trực tiếp: bấm = chạm, kéo = vuốt, cuộn chuột = cuộn, gõ phím = nhập chữ. Chuột phải = Back, chuột giữa = Home.' },
      { target: '.screen-box .side', title: 'Nút bên trái', body: 'Cài APK, chụp màn hình (lưu vào Pictures › ADB Kit), kéo thanh thông báo xuống.' },
      { target: '.screen-box .side:last-child', title: 'Nút bên phải', body: 'Nút nguồn, tăng / giảm âm lượng, xoay màn hình, và tắt màn hình điện thoại (vẫn điều khiển được từ đây — tiết kiệm pin, đỡ nóng máy).' },
      { target: '.navbar', title: 'Quay lại · Màn hình chính · Đa nhiệm', body: 'Ba nút điều hướng của Android.' },
      { target: '.toolbar', title: 'Các công cụ', body: 'Công cụ chia thành nhóm, xếp theo việc bạn hay làm; phần còn lại ở nút Thêm. Bấm một nhóm rồi chọn việc cần làm; bảng mở bên cạnh màn hình điện thoại. Kéo thanh dọc giữa hai bên để đổi độ rộng.' },
      { target: '.target', title: 'App đang test', body: 'Mở app trên điện thoại là tự nhận. Mọi công cụ dùng chung app này; bấm hình ghim để giữ nguyên.' },
      { target: '[data-tour="bug"]', title: 'Báo lỗi (F8)', body: 'Gặp lỗi lúc đang test tay: bấm đây hoặc F8 — ảnh, video vừa rồi, log, API được lưu ngay.' },
      { target: tool('help'), title: 'Hướng dẫn', body: 'Mở lại hướng dẫn bất cứ lúc nào. Mỗi mục có nút "Chỉ cho tôi" để xem trực tiếp trên giao diện.' }
    ]
  },
  {
    id: 'control',
    group: 'Cơ bản',
    title: 'Điều khiển màn hình điện thoại',
    summary: 'Chuột, bàn phím, dán chữ, xoay, tắt màn hình, chụp ảnh',
    steps: [
      'Bấm chuột trái = chạm. Giữ và kéo = vuốt. Giữ lâu (≥ 0,5 giây) = nhấn giữ.',
      'Cuộn chuột = cuộn danh sách / trang.',
      'Bấm vào màn hình điện thoại một lần rồi gõ phím: chữ được gõ vào ô đang chọn trên điện thoại. Enter, Backspace, phím mũi tên, Home/End, PageUp/PageDown đều dùng được.',
      'Ctrl + V: dán chữ đang copy trên máy tính vào điện thoại (dùng cho chữ tiếng Việt có dấu, mật khẩu dài, link).',
      'Chuột phải = Back, chuột giữa = Home.'
    ],
    buttons: [
      ['Cài APK (bên trái, nút đầu)', 'Mở bảng cài APK.'],
      ['Chụp màn hình', 'Lưu ảnh PNG đúng độ phân giải của máy vào Pictures › ADB Kit; bấm vào dòng thông báo dưới cùng để mở thư mục.'],
      ['Quay video (máy quay)', 'Quay màn hình thành MP4 (Videos › ADB Kit); bấm lại để dừng.'],
      ['Kéo thanh thông báo', 'Mở thanh thông báo của điện thoại.'],
      ['Nút nguồn', 'Như bấm nút nguồn thật (tắt / mở màn hình).'],
      ['Tăng / giảm âm lượng', 'Như nút âm lượng thật.'],
      ['Xoay màn hình', 'Xoay dọc ⇄ ngang (tự tắt "Tự động xoay"). Màn hình chính và nhiều app khóa chiều dọc nên có thể không xoay.'],
      ['Tắt màn hình điện thoại', 'Màn hình thật tối đi nhưng vẫn điều khiển và xem được trên máy tính. Màn hình sáng lại khi dừng mirror.'],
      ['Số fps (góc trên)', 'Số khung hình mỗi giây đang nhận; "đứng yên" = màn hình không đổi (bình thường).']
    ],
    faq: [
      ['Gõ phím không ra chữ trên điện thoại', 'Bấm vào màn hình điện thoại trên ADB Kit một lần (để nó nhận phím), và chạm vào ô nhập trên điện thoại cho bàn phím hiện lên.'],
      ['Gõ tiếng Việt có dấu bị lỗi', 'Gõ bên ngoài (Notepad) rồi Ctrl + V vào điện thoại.'],
      ['Bấm không ăn, có khung "Đang chạy test"', 'Một kịch bản đang chạy nên thao tác tay bị khóa. Đợi chạy xong hoặc bấm "Vẫn cho phép thao tác tay".']
    ],
    tour: [
      { target: '.phone', panel: 'none', title: 'Chạm, vuốt, gõ', body: 'Bấm = chạm, kéo = vuốt, cuộn chuột = cuộn. Bấm vào đây rồi gõ phím để nhập chữ; Ctrl + V để dán.' },
      { target: '.screen-box .side:last-child', title: 'Nút phần cứng', body: 'Nguồn, âm lượng, xoay, và tắt màn hình thật (vẫn điều khiển từ máy tính).' },
      { target: '.fps', title: 'FPS', body: '"đứng yên" nghĩa là màn hình không đổi — không phải lỗi.' }
    ]
  },
  {
    id: 'side',
    group: 'Cơ bản',
    title: 'Xem nhiều điện thoại cùng lúc',
    summary: 'Hiện tối đa 3 máy cạnh nhau, bấm máy nào thì công cụ theo máy đó',
    when: ['Test một tính năng trên nhiều máy cùng lúc.', 'Thử luồng cần hai tài khoản: chat, chuyển tiền, duyệt yêu cầu…'],
    steps: [
      'Cắm từ 2 điện thoại trở lên (hoặc kết nối qua Wi-Fi).',
      'Bấm "Xem cả 2 máy" ở thanh trên cùng. ADB Kit nhớ lựa chọn này.',
      'Bấm thẳng vào màn hình máy nào cũng được. Máy vừa bấm có viền xanh và chữ "đang chọn": app đang test, API, OTP, log, báo lỗi đều theo máy đó.',
      'Bấm lại nút trên cùng để về xem một máy.'
    ],
    faq: [
      ['Đang chạy test hoặc đang ghi kịch bản', 'Bấm vào máy khác vẫn điều khiển được máy đó, nhưng công cụ ở lại với máy đang chạy hoặc đang ghi.'],
      ['App crash ở máy không được chọn', 'Vẫn có thông báo kèm tên máy, và nút tạo báo cáo lỗi của đúng máy đó.'],
      ['Hình có vẻ kém nét hơn', 'Khi xem nhiều máy, mỗi máy dùng hình nhỏ hơn và máy không được chọn vẽ ít hình mỗi giây hơn, để máy tính không nặng.'],
      ['Cắm hơn 3 máy', 'Hiện 3 máy, luôn có máy đang chọn. Bấm tên máy khác ở thanh trên để đưa nó vào.']
    ]
  },
  {
    id: 'iphone',
    group: 'Cơ bản',
    title: 'Xem màn hình iPhone (trên máy Mac)',
    summary: 'Chiếu, chụp, quay và báo lỗi iPhone qua cáp',
    when: ['So cùng một màn hình trên iPhone và Android.', 'Báo lỗi iOS có ảnh và video mà không phải gửi file từ iPhone sang.'],
    steps: [
      'Cắm iPhone vào máy Mac bằng cáp, mở khóa, bấm "Tin cậy" nếu máy hỏi. Tên iPhone hiện ở thanh trên cùng.',
      'Bấm vào tên iPhone. Lần đầu Mac hỏi quyền camera cho ADB Kit: bấm Cho phép. macOS coi hình từ iPhone là camera; ADB Kit không dùng camera của máy Mac.',
      'Nút bên trái màn hình: chụp ảnh, quay video, báo lỗi. F8 cũng mở báo lỗi, kèm ảnh và 30 giây video vừa rồi.',
      'Bấm "Xem cả … máy" để đặt iPhone cạnh điện thoại Android.'
    ],
    faq: [
      ['Bấm vào màn hình iPhone không có gì xảy ra', 'iPhone chỉ xem được từ máy tính. Hãy bấm và gõ trên chính iPhone.'],
      ['Không thấy tên iPhone', 'Cáp có thể chỉ sạc được. Thử cáp khác, cắm thẳng vào Mac thay vì qua hub.'],
      ['Báo chưa có quyền', 'Bấm "Mở phần cấp quyền", bật ADB Kit rồi bấm Thử lại. Mac có thể yêu cầu mở lại ADB Kit.'],
      ['Kiểm tra nhanh, API, OTP, log có dùng được không', 'Không. iOS không cho đọc những thứ đó qua cáp. ADB Kit trên Windows cũng chưa xem được iPhone.']
    ]
  },
  {
    id: 'install',
    group: 'Cơ bản',
    title: 'Cài APK',
    summary: 'Kéo thả hoặc chọn file APK, các tùy chọn cài',
    steps: [
      'Cách nhanh nhất: kéo file .apk từ thư mục Windows thả vào màn hình điện thoại. App được cài với tùy chọn mặc định.',
      'Hoặc bấm nút Cài APK (bên trái màn hình) → "Chọn APK…" hoặc kéo file vào ô → chọn tùy chọn → "Cài đặt".',
      'Kết quả hiện ở mục "Gần đây" (đã cài / thất bại kèm lý do).'
    ],
    buttons: [
      ['Ghi đè app đang có (-r)', 'Cập nhật app mà giữ dữ liệu (đăng nhập, cài đặt). Bỏ tick nếu muốn báo lỗi khi app đã có.'],
      ['Cho phép hạ phiên bản (-d)', 'Cài bản cũ hơn bản đang có (chỉ được với app debug).'],
      ['Cấp sẵn mọi quyền runtime (-g)', 'Không hiện hộp thoại xin quyền — dùng khi không test luồng xin quyền.'],
      ['Cho phép APK chỉ để test (-t)', 'Cần cho APK build từ Android Studio (testOnly).']
    ],
    faq: [
      ['INSTALL_FAILED_UPDATE_INCOMPATIBLE', 'APK ký khác với app đang có (ví dụ bản Store vs bản debug). Gỡ app cũ trước (mất dữ liệu).'],
      ['INSTALL_FAILED_VERSION_DOWNGRADE', 'Bản cài cũ hơn bản đang có: tick "Cho phép hạ phiên bản" (chỉ app debug) hoặc gỡ app trước.'],
      ['Thả file khác (ảnh, pdf…)', 'Không phải APK thì được chép vào /sdcard/Download của điện thoại.']
    ],
    tour: [{ target: '.screen-box .side .iconbtn', panel: 'none', title: 'Cài APK', body: 'Bấm để mở bảng cài APK, hoặc kéo file .apk thả thẳng vào màn hình điện thoại.' }]
  },
  {
    id: 'wifi',
    group: 'Cơ bản',
    title: 'Điều khiển qua Wi-Fi (không cần cáp)',
    summary: 'Chuyển sang Wi-Fi, kết nối bằng ip:cổng, ghép đôi Android 11+',
    when: ['Cần test chức năng liên quan cổng USB / sạc.', 'Điện thoại ở xa máy tính.'],
    steps: [
      'Cách 1 (mọi Android): đang cắm cáp → bấm "Chuyển sang Wi-Fi" trên thanh công cụ → khi máy hiện thêm một dòng có biểu tượng Wi-Fi, rút cáp.',
      'Cách 2 (Android 11+): trên điện thoại Tùy chọn nhà phát triển › Gỡ lỗi không dây › "Ghép đôi thiết bị bằng mã" → trong ADB Kit bấm + → nhập ip:cổng-ghép-đôi và mã → Ghép đôi → rồi nhập ip:cổng hiển thị trên màn Gỡ lỗi không dây → Kết nối.',
      'Máy tính và điện thoại phải cùng mạng Wi-Fi.'
    ],
    faq: [
      ['Mất kết nối sau khi khởi động lại điện thoại', 'Bình thường: chế độ Wi-Fi (cách 1) mất khi điện thoại khởi động lại — cắm cáp và chuyển lại.'],
      ['Mirror giật qua Wi-Fi', 'Giảm độ phân giải / bitrate trong ⚙.'],
      ['Không dùng được "Ngắt mạng thật"', 'Đúng vậy: tắt Wi-Fi khi đang nối adb qua Wi-Fi sẽ mất kết nối, nên chức năng này chỉ cho dùng khi cắm cáp.']
    ],
    tour: [
      { target: { text: 'Chuyển sang Wi-Fi' }, title: 'Chuyển sang Wi-Fi', body: 'Bấm khi đang cắm cáp, rồi rút cáp — vẫn điều khiển được qua Wi-Fi.' },
      { target: '.topbar .pop-wrap', title: 'Kết nối bằng địa chỉ', body: 'Nút +: nhập ip:cổng hoặc ghép đôi bằng mã (Android 11+).' }
    ]
  },
  {
    id: 'files',
    group: 'Cơ bản',
    title: 'Tệp trên điện thoại',
    summary: 'Duyệt, tải lên, tải về, tạo thư mục, xóa',
    steps: [
      'Mở tab Tệp. Chọn gốc: Bộ nhớ trong (/sdcard), Tải xuống, hoặc Gốc (/).',
      'Bấm mũi tên cạnh thư mục để mở. Bấm một dòng để chọn.',
      'Tải lên: chọn thư mục đích → "Tải lên" → chọn file trên máy tính. Hoặc kéo file từ Windows thả vào bảng Tệp (vào thư mục đang chọn).',
      'Tải về: chọn file / thư mục → "Tải về", hoặc nhấp đúp vào file.'
    ],
    buttons: [
      ['Tải lên', 'Chép file từ máy tính vào thư mục đang chọn trên điện thoại.'],
      ['Tải về', 'Chép file / thư mục đang chọn về máy tính.'],
      ['Thư mục mới', 'Tạo thư mục trong thư mục đang chọn (gõ tên rồi Enter).'],
      ['Xóa (đỏ)', 'Xóa file / thư mục đang chọn — có hỏi lại, không thể hoàn tác.'],
      ['Tải lại', 'Đọc lại nội dung thư mục.']
    ],
    faq: [['Không vào được /data', 'Dữ liệu riêng của app bị Android khóa. App bản debug: dùng mục Dòng lệnh (Shell) với lệnh "run-as <package>".']],
    tour: [
      { target: tool('files'), panel: 'files', title: 'Tệp', body: 'Duyệt bộ nhớ điện thoại; kéo file từ Windows thả vào bảng để tải lên.' },
      { target: '.roots', panel: 'files', title: 'Chọn gốc', body: 'Bộ nhớ trong, Tải xuống, hoặc gốc hệ thống.' },
      { target: { text: 'Tải lên' }, panel: 'files', title: 'Tải lên / Tải về', body: 'Chọn thư mục rồi Tải lên; chọn file rồi Tải về (hoặc nhấp đúp vào file).' }
    ]
  },
  {
    id: 'logcat',
    group: 'Cơ bản',
    title: 'Log của máy (Logcat)',
    summary: 'Log thời gian thực, lọc theo app, mức log, từ khóa',
    when: ['App crash / treo và cần biết lý do.', 'Dev nhờ "gửi log" khi tái hiện lỗi.'],
    steps: [
      'Mở Logcat. Mặc định chỉ hiện log của app đang test (đổi ở ô "Lọc theo app…"; theo PID của app, kiểm tra lại mỗi 2 giây nên vẫn đúng khi app khởi động lại).',
      'Chọn mức log tối thiểu: Verbose < Debug < Info < Warn < Error < Fatal. Chọn Error để chỉ xem lỗi.',
      'Gõ từ khóa vào ô tìm (nội dung hoặc tag). Bật "Aa" để phân biệt hoa thường, ".*" để dùng biểu thức chính quy.',
      'Tái hiện lỗi trên điện thoại, đọc các dòng đỏ (E/F).'
    ],
    buttons: [
      ['Mức log', 'Lọc theo mức tối thiểu.'],
      ['Aa', 'Phân biệt chữ hoa / chữ thường khi tìm.'],
      ['.*', 'Tìm bằng regex, ví dụ: Exception|ANR.'],
      ['Tạm dừng / Tiếp tục', 'Dừng cập nhật để đọc; log mới trong lúc dừng bị bỏ qua.'],
      ['Xóa (cục tẩy)', 'Xóa log trên thiết bị — dùng ngay trước khi tái hiện lỗi để log gọn.'],
      ['Tự cuộn', 'Luôn nhảy tới dòng mới nhất.']
    ],
    example: {
      title: 'Tìm lý do app bị crash',
      steps: ['Mở app cần xem trên điện thoại, chọn mức Error.', 'Bấm Xóa (cục tẩy).', 'Tái hiện thao tác làm crash.', 'Tìm dòng "FATAL EXCEPTION" màu đỏ — vài dòng ngay dưới là tên lỗi và vị trí trong code.', 'Hoặc bấm F8 để Báo lỗi: crash được đính kèm tự động.']
    },
    tour: [
      { target: tool('logcat'), panel: 'logcat', title: 'Logcat', body: 'Log thời gian thực của điện thoại.' },
      { target: '.log-tools', panel: 'logcat', title: 'Bộ lọc', body: 'Mức log, ô tìm (Aa = phân biệt hoa thường, .* = regex), lọc theo app, tạm dừng, xóa, tự cuộn.' }
    ]
  },
  {
    id: 'shell',
    group: 'Cơ bản',
    title: 'Dòng lệnh (Shell)',
    summary: 'adb shell đầy đủ ngay trong app',
    steps: ['Mở mục Dòng lệnh (Shell), gõ lệnh như trong terminal của điện thoại.'],
    example: {
      title: 'Vài lệnh hay dùng',
      steps: [
        'pm list packages | grep tammi — tìm tên package.',
        'dumpsys package <package> | grep version — xem phiên bản app.',
        'am force-stop <package> — tắt hẳn app.',
        'pm clear <package> — xóa sạch dữ liệu app (như mới cài).',
        'run-as <package> ls files — xem dữ liệu app (chỉ bản debug).'
      ]
    },
    tour: [{ target: tool('shell'), panel: 'shell', title: 'Shell', body: 'Dòng lệnh adb shell của điện thoại.' }]
  },

  /* ================================================================ Kiểm thử */
  {
    id: 'net',
    group: 'Kiểm thử',
    title: 'Mạng / API',
    summary: 'Xem mọi request của app; giả lập lỗi, 500, chậm',
    when: ['Màn hình hiện sai dữ liệu — cần biết API trả về gì.', 'Muốn xem app xử lý ra sao khi server lỗi / chậm.', 'Dev hỏi "request gửi đi body gì".'],
    steps: [
      'Mở app trên điện thoại: với app bản debug, ADB Kit tự ghi API ở nền ngay cả khi chưa mở bảng này (chip “… API” cạnh ô App đang test). Mở Mạng / API để xem danh sách.',
      'Bấm "Tải lại app" để bắt cả các API gọi lúc mở app.',
      'Bấm một dòng để xem chi tiết: URL, header, body gửi đi, body nhận về (JSON được trình bày đẹp).',
      'Lọc: chọn HTTP / Lệnh, gõ vào ô lọc URL, bấm "Lỗi" để chỉ xem lời gọi lỗi.'
    ],
    buttons: [
      ['HTTP', 'Request của WebView (fetch / XHR).'],
      ['HTTP·App', 'Request của app native, đọc từ Chucker (app phải có Chucker).'],
      ['HTTP·Bridge', 'API miniapp gọi qua native (WVFetch) — không đi qua mạng của WebView.'],
      ['Bridge / Sự kiện', 'Lệnh miniapp gọi sang native (JSAPI) / native báo cho miniapp.'],
      ['Lệnh', 'Lệnh Tauri (JS → Rust).'],
      ['Tạo bước kiểm tra', 'Thêm bước "Kiểm tra API này được gọi" vào kịch bản tự động.'],
      ['Giả lập lỗi / 500 / chậm', 'Từ giờ các lời gọi giống thế này bị lỗi mạng / trả 500 / chậm 5 giây. Dòng bị ảnh hưởng có nhãn GIẢ. Hộp vàng phía trên liệt kê các giả lập đang bật, "Bỏ hết" để gỡ.'],
      ['Tạm dừng / Xóa', 'Dừng nhận lời gọi mới / xóa danh sách.']
    ],
    example: {
      title: 'Kiểm tra app khi server lỗi 500',
      steps: ['Thao tác tới màn cần test để thấy API của màn đó.', 'Bấm vào dòng API đó → "Giả lập 500".', 'Thao tác lại trên điện thoại: app phải hiện thông báo lỗi thân thiện, không trắng màn hay crash.', 'Xong bấm "Bỏ hết" trong hộp vàng.']
    },
    faq: [
      ['"Chưa đọc được API"', 'App là bản release, hoặc app native không gắn Chucker. Xin dev bản debug/staging.'],
      ['Danh sách trống', 'Thao tác trên app để có lời gọi, hoặc bấm "Tải lại app".']
    ],
    tour: [
      { target: tool('net'), panel: 'net', title: 'Mạng / API', body: 'Theo dõi mọi request của app đang test theo thời gian thực.' },
      { target: '.log-tools', panel: 'net', title: 'Lọc', body: 'Tải lại app để bắt API lúc khởi động, lọc theo loại / URL / chỉ lỗi.' },
      { target: '.net-body', panel: 'net', title: 'Danh sách lời gọi', body: 'Bấm một dòng để xem header, body; ở khung chi tiết có Tạo bước kiểm tra và các nút Giả lập.' }
    ]
  },
  {
    id: 'netsim',
    group: 'Kiểm thử',
    title: 'Giả lập mạng xấu & mất mạng',
    summary: 'Chậm, chập chờn, mất mạng cho app; ngắt mạng thật cả máy',
    when: ['Test màn hình chờ (loading), nút thử lại, thông báo mất mạng.', 'Kiểm tra app không bị treo / crash khi mạng yếu.'],
    steps: [
      'Mở app cần test trên điện thoại, rồi mở Mạng / API.',
      'Bấm "Giả lập & phát lại" để mở hộp giả lập. Ở mục "Giả lập mạng cho app" chọn: Chậm (mỗi API trễ ~2,5 giây), Chập chờn (30% API lỗi, còn lại trễ ngẫu nhiên tới 3 giây), Mất mạng (mọi API lỗi).',
      'Thao tác trên app và quan sát. Chọn "Bình thường" để tắt.',
      'Cần mất mạng thật (cả app native, cả ảnh / video): chọn số giây → "Ngắt mạng". Wi-Fi và dữ liệu di động tắt rồi tự bật lại.'
    ],
    tips: [
      'Giả lập cho app chỉ ảnh hưởng API, không ảnh hưởng file giao diện của trang — trang vẫn mở được.',
      'Giả lập tự hết sau 15 phút và tắt khi ngừng theo dõi.',
      '"Ngắt mạng" chạy lệnh bật lại ngay trên điện thoại: kể cả khi tắt ADB Kit, mạng vẫn tự về. Chỉ dùng được khi cắm cáp USB.'
    ],
    tour: [
      {
        target: '.net-sim-bar',
        panel: 'net',
        title: 'Giả lập & phát lại',
        body: 'Bấm nút này để mở hộp giả lập: mạng Chậm / Chập chờn / Mất mạng cho mọi API của app (WebView, miniapp, Tauri); ghi & phát lại phản hồi; và "Ngắt mạng" thật — tắt Wi-Fi + dữ liệu di động của cả máy rồi tự bật lại, áp cho cả app native.'
      }
    ]
  },
  {
    id: 'perm',
    group: 'Kiểm thử',
    title: 'Quyền của app',
    summary: 'Bật / tắt quyền, quyền đặc biệt, đưa app về như mới cài',
    when: ['Test luồng "người dùng từ chối quyền máy ảnh / vị trí".', 'Test lần đầu mở app (hộp thoại xin quyền).'],
    steps: [
      'Mở app cần test trên điện thoại, rồi mở Quyền.',
      'Nhóm "Quyền cần người dùng cho phép": bật / tắt bằng công tắc. Mỗi quyền ghi tên dễ hiểu (ví dụ "Vị trí chính xác") kèm tên kỹ thuật bên dưới (ACCESS_FINE_LOCATION). Chữ "dùng … trước" = lần cuối app dùng quyền đó.',
      'Nhóm "Quyền đặc biệt" (hiển thị trên app khác, báo thức chính xác…): chọn cho phép / chặn / từ chối / mặc định.',
      'Nhóm "Quyền tự cấp khi cài đặt": chỉ xem, không đổi được.'
    ],
    buttons: [
      ['Cấp hết', 'Cấp mọi quyền runtime còn thiếu (camera, vị trí, thông báo…) để hộp thoại hệ thống không chen vào lúc test. Quyền do hệ thống khóa thì bỏ qua và được báo lại.'],
      ['Làm sạch app', 'Xóa toàn bộ dữ liệu app (đăng nhập, cài đặt, cache — như vừa cài mới), tắt app, rồi cấp lại các quyền đang cấp. Có hỏi xác nhận. Dùng được cho app bất kỳ; từ chối với app hệ thống quan trọng (Cài đặt, SystemUI, Google Play services…).'],
      ['Thu hồi tất cả', 'Thu hồi mọi quyền runtime — lần mở sau app sẽ xin quyền lại. Android sẽ tắt app.'],
      ['Cài đặt app', 'Mở trang Thông tin ứng dụng trên điện thoại.'],
      ['Thêm vào kịch bản (biểu tượng danh sách)', 'Thêm bước kiểm tra trạng thái quyền này vào kịch bản tự động.']
    ],
    faq: [['Công tắc bị mờ', 'Quyền do hệ thống / chính sách cố định, không đổi được.']],
    tour: [
      { target: tool('perm'), panel: 'perm', title: 'Quyền', body: 'Bật/tắt từng quyền của app đang test.' },
      { target: { text: 'Thu hồi tất cả' }, panel: 'perm', title: 'Như mới cài', body: 'Thu hồi mọi quyền để test lại luồng xin quyền lần đầu.' }
    ]
  },
  {
    id: 'quick',
    group: 'Kiểm thử',
    title: 'Kiểm tra nhanh cả app',
    summary: 'Một nút: tự dùng thử app rồi viết một báo cáo',
    when: ['Vừa nhận bản build mới, muốn biết ngay có hỏng gì rõ ràng không.', 'Trước khi gửi bản cho người khác test.'],
    steps: [
      'Mở app cần test trên điện thoại, đăng nhập sẵn bằng tài khoản test.',
      'Kiểm thử › Kiểm tra nhanh, chọn kỹ đến đâu (2, 5 hoặc 15 phút) rồi bấm "Bắt đầu kiểm tra". Để điện thoại yên.',
      'ADB Kit đo thời gian mở app, bấm lần lượt các nút trên từng màn hình, rồi đi lại với cỡ chữ to và với chế độ tối. Crash, API lỗi, RAM, CPU, khung hình giật được ghi trong lúc đó.',
      'Xong thì cỡ chữ và chế độ sáng tối được trả về như cũ, và hiện kết quả. "Mở báo cáo" để xem đầy đủ ảnh từng màn hình; "Sơ đồ màn hình" để xem nút nào dẫn tới màn nào; crash có nút "Báo lỗi" điền sẵn các bước.'
    ],
    buttons: [
      ['Không bấm thêm các nút', 'Các nút có chữ đăng xuất, xóa, thanh toán, mua, chuyển tiền, gọi… luôn được bỏ qua. Thêm chữ khác ở đây, cách nhau dấu phẩy.'],
      ['Kiểm tra trên', 'Cắm nhiều điện thoại thì tick các máy cần kiểm tra; máy chưa cài app không chọn được. Các máy chạy cùng lúc, xong có bảng so sánh: lỗi nào có ở mọi máy, lỗi nào chỉ có ở một máy.'],
      ['Dừng', 'Dừng sớm: vẫn trả máy về như cũ và viết báo cáo cho phần đã làm.']
    ],
    faq: [
      ['Chỉ xem được vài màn hình', 'ADB Kit không điền ô nhập chữ, nên không tự qua được màn đăng nhập. Hãy đăng nhập sẵn, hoặc chọn thời gian dài hơn.'],
      ['"Chưa mở màn này" trong bảng so sánh', 'Trên máy đó ADB Kit chưa đi tới màn hình có vấn đề, nên chưa biết máy đó có bị hay không. Chọn thời gian dài hơn để xem được nhiều màn hình hơn.'],
      ['Đang chạy thì rút cáp', 'Cỡ chữ và chế độ tối được trả lại khi cắm lại máy đó và mở ADB Kit.'],
      ['Không thấy phần chế độ tối', 'Một số máy (vd. Samsung) chỉ cho đổi trong Cài đặt của điện thoại; báo cáo ghi rõ phần bị bỏ qua.']
    ],
    tips: ['Đây là kiểm tra tự động để biết chỗ nào cần xem kỹ, không thay cho test theo nghiệp vụ.'],
    tour: [
      { target: tool('quick'), panel: 'quick', title: 'Kiểm tra nhanh', body: 'Nằm đầu nhóm Kiểm thử.' },
      { target: '.qk-go', panel: 'quick', title: 'Bắt đầu', body: 'Bấm rồi để điện thoại yên, xong sẽ có báo cáo.' }
    ]
  },
  {
    id: 'req',
    group: 'Kiểm thử',
    title: 'Tài liệu yêu cầu (BA) → testcase & soát màn hình',
    summary: 'Nhập file Word TLNV / MTYCTD: xem quy tắc từng trường, API, sinh KBKT, soát màn hình trên máy theo tài liệu',
    when: [
      'BA gửi tài liệu mô tả (TLNV / MTYCTD .docx) và bạn cần viết testcase nhanh.',
      'Đang test một màn hình, muốn biết trường nào bắt buộc, tối đa bao nhiêu ký tự, định dạng gì — không phải lật tài liệu 50 trang.',
      'Muốn kiểm tra app làm đúng tài liệu: đủ thành phần, ô khoá / cho sửa, maxlength đúng.',
      'Dev muốn xem nhanh API của màn hình: tham số bắt buộc, các nhánh xử lý, mã lỗi.'
    ],
    steps: [
      'Mở mục Tài liệu yêu cầu (BA), bấm Nhập .docx (hoặc kéo thả file Word vào bảng). File .doc cũ: mở bằng Word → Lưu thành .docx.',
      'Màn hình: chọn màn ở cột trái để xem từng thành phần, loại, cho sửa, bắt buộc và quy tắc (≤ 20 ký tự, dd/MM/yyyy, email…). Bấm một dòng để xem mô tả gốc.',
      'Dấu ⚠ = tài liệu tự mâu thuẫn (ví dụ cột Editable = No nhưng mô tả ghi “cho phép chỉnh sửa”) — nên hỏi lại BA.',
      'Bấm "Test ngay" để chấm luôn các testcase này trong Test tay, không cần xuất Excel. Muốn chọn bớt: mở Testcase, lọc theo loại (Giao diện / Validate trường / Xử lý / API), bỏ chọn ca không cần, chọn mẫu BES hoặc BCCS, nhập tiền tố mã, rồi Test ngay hoặc Xuất KBKT.',
      'Soát trên máy: mở đúng màn hình trên điện thoại, bấm Quét màn hình — ADB Kit đoán màn trong tài liệu và đánh dấu thành phần thấy / không thấy, ô khoá sai, maxlength lệch.',
      'Giá trị thử: ở dòng một ô nhập, bấm nút như “21 ký tự (vượt 1)” để điền thẳng vào ô đó trên điện thoại, rồi xem app có chặn / báo lỗi đúng không.',
      'API: bấm Bắt API (theo dõi app đang mở), thao tác trên app, rồi chọn API trong tài liệu và ô “API trên máy” (ADB Kit tự ghép nếu tài liệu có đường dẫn / tên kiểu find-staff). Bảng đối chiếu cho biết tham số bắt buộc app không gửi, trường trả về sai kiểu, trường thừa / chưa thấy.',
      'Tài liệu TLNV chỉ ghi tên tiếng Việt (“Số giấy tờ”): chọn một lần trường thật tương ứng (idNo…) ở ô “ghép với trường…”, ADB Kit nhớ cho lần sau.',
      'Giả lập nhánh lỗi: bấm một nhánh (Bước 3: Không hợp lệ, success = false, HTTP 500, Mất mạng, Chậm 15 giây…) → app nhận phản hồi giả cho đúng API đó; thao tác lại và so với dòng “kỳ vọng” lấy từ tài liệu. Bấm lại hoặc Bỏ giả lập để tắt; dừng theo dõi / đóng tab cũng tự gỡ.'
    ],
    buttons: [
      ['Nhập .docx', 'Đọc tài liệu Word; lưu bản phân tích trên máy này (không gửi đi đâu).'],
      ['Màn hình / API / Testcase / Soát trên máy', 'Bốn góc nhìn của cùng tài liệu.'],
      ['Test ngay', 'Đưa testcase sang Test tay. Bấm lại sau khi tài liệu đổi: testcase giống hệt giữ kết quả đã chấm.'],
      ['Xuất KBKT', 'Ghi file Excel theo mẫu KBKT (tên file = tên tài liệu đổi tiền tố thành KBKT) vào thư mục báo cáo và mở thư mục.'],
      ['Quét màn hình', 'Đọc chữ và ô nhập đang hiện (giao diện native + WebView miniapp). Không đọc giá trị người dùng đã nhập.'],
      ['✓ / ✗ giá trị thử', '✓ = tài liệu nói phải chấp nhận, ✗ = phải chặn hoặc báo lỗi.'],
      ['Bắt API (tab API)', 'Theo dõi API của app đang mở trên điện thoại khi bảng này mở (giống mục Mạng / API).'],
      ['API trên máy', 'Đường dẫn thật ứng với API trong tài liệu; “tự ghép” = ADB Kit đoán, chọn lại nếu sai.'],
      ['✓ / ✗ / ⚠ / – (đối chiếu)', 'Khớp / app không gửi tham số bắt buộc / sai kiểu so với tài liệu / chưa thấy trong lần trả về này.'],
      ['Giả lập nhánh lỗi', 'Phản hồi giả theo nhánh lỗi tài liệu mô tả (dùng đúng tên trường success / code / message nếu tài liệu có), tự hết sau 15 phút.']
    ],
    example: {
      title: 'Test màn “Nhập thông tin” của miniapp MySign',
      steps: [
        'Nhập file TLNV_85714 … .docx → tab Màn hình hiện 7 màn, 9 API.',
        'Trên điện thoại mở miniapp tới màn Nhập thông tin, sang tab Soát trên máy, bấm Quét màn hình → “Bước 2. Nhập thông tin” 80%.',
        '“Số giấy tờ” báo “tài liệu: không cho sửa, nhưng ô đang cho nhập” → ghi bug (F8).',
        'Ở “Nơi cấp” bấm “51 ký tự (vượt 1)” → ô chỉ nhận 50 ký tự = đúng tài liệu.',
        'Sang tab Testcase, Xuất KBKT → gửi file cho trưởng nhóm.'
      ]
    },
    faq: [
      ['Không màn nào khớp khi quét', 'Màn hình đang mở có thể chưa có trong tài liệu, hoặc chữ trên app khác tài liệu. Chọn tay màn ở ô “Màn hình trong tài liệu”.'],
      ['“App không mở WebView gỡ lỗi được”', 'Miniapp trên bản release thường tắt gỡ lỗi WebView: dùng bản staging / debug. Phần native vẫn soát được.'],
      ['Giả lập không có tác dụng', 'Chỉ áp được cho API gọi từ WebView / miniapp. App native (API đọc qua Chucker) chỉ đối chiếu được.'],
      ['Đối chiếu báo “phản hồi bị cắt”', 'Phản hồi quá dài nên chỉ giữ phần đầu: chỉ kiểm tra được tên trường xuất hiện ở đó.'],
      ['Nút điền giá trị có dấu không chạy', 'Khi không tìm thấy ô trong WebView, ADB Kit dán qua clipboard của màn hình phản chiếu: chạm vào ô cần điền trước.'],
      ['Thiếu màn hoặc API', 'ADB Kit nhận bảng theo dòng tiêu đề (Title/Component Type, Tên/Loại Control, Tham số/Kiểu dữ liệu, Danh mục/Nội dung chi tiết, Step/Description). Bảng kiểu khác được liệt kê ở dòng “Bỏ qua … bảng”.']
    ],
    tour: [
      { target: tool('req'), panel: 'req', title: 'Tài liệu yêu cầu', body: 'Nhập file Word của BA để xem quy tắc từng trường, API và sinh testcase.' },
      { target: { text: 'Nhập .docx' }, panel: 'req', title: 'Nhập tài liệu', body: 'Chọn file TLNV / MTYCTD (.docx) hoặc kéo thả vào bảng.' },
      { target: '.rq-head .seg', panel: 'req', title: 'Bốn góc nhìn', body: 'Màn hình, API, Testcase (xuất KBKT) và Soát trên máy (so màn hình đang mở với tài liệu).' }
    ]
  },
  {
    id: 'auto',
    group: 'Kiểm thử',
    title: 'Kịch bản tự động',
    summary: 'Ghi thao tác, soi phần tử, thêm bước kiểm tra, chạy, báo cáo',
    when: ['Một luồng phải test lại sau mỗi bản build (đăng nhập, thanh toán…).', 'Cần chạy lặp nhiều lần để bắt lỗi thỉnh thoảng mới xảy ra.'],
    steps: [
      'Mở app cần test trên điện thoại, rồi mở Kiểm thử › Kịch bản tự động. Kịch bản mới tự nhận app đang test.',
      'Bấm "Ghi thao tác" (chấm đỏ): ADB Kit mở lại app từ đầu. Dùng điện thoại bên trái: mỗi chạm, vuốt, cuộn, gõ chữ, Back/Home thành một bước. Chờ dòng "✓ Sẵn sàng" trước mỗi lần chạm để bước được gắn với phần tử (không chỉ toạ độ).',
      'Bấm "Dừng ghi": bước kiểm tra cuối (phải thấy chữ mới của màn hình cuối) tự được thêm. Chỗ bạn đã dừng lâu thành bước chờ phần tử xuất hiện. Thêm bước kiểm tra khác: "Soi phần tử" → bấm lên chữ / nút trên điện thoại → chọn "+ Kiểm tra có hiển thị", "+ Kiểm tra không hiển thị", "+ Chờ xuất hiện", "+ Bấm" hoặc "+ Nếu thấy thì bấm".',
      'Muốn chèn cả một tình huống dựng sẵn (mất mạng giữa chừng, app bị giết rồi mở lại, xoay màn hình, từ chối quyền, đo tốc độ mở…): bấm "Mẫu có sẵn" cạnh "Thêm bước". Mẫu chỉ chuẩn bị và chụp màn hình từng giai đoạn; bạn thêm các bước kiểm tra riêng của app vào giữa.',
      'Thêm bước khác bằng nút "Thêm bước": menu chia nhóm (Hay dùng, Thao tác, Chờ & kiểm tra, App & môi trường, Giả lập & API), mỗi mục có mô tả một dòng và ô tìm ở trên cùng.',
      'Bấm vào một bước để mở ô sửa nội dung của nó; các bước còn lại thu gọn một dòng. Biểu tượng màu cho biết nhóm: xanh dương = thao tác, xanh lá = chờ & kiểm tra, tím = app & môi trường, cam = giả lập.',
      'Không cần bấm lưu: kịch bản tự lưu sau mỗi thay đổi (Documents/ADB Kit/tests; bản trước khi sửa nằm trong thư mục ban-cu). Bấm "Mở" để chọn lại từ danh sách, biểu tượng đĩa để lưu một bản sang chỗ khác.',
      'Bấm "Chạy". Theo dõi từng bước xanh / đỏ. Xong sẽ có báo cáo HTML.'
    ],
    buttons: [
      ['Ghi thao tác', 'Ghi thao tác tay thành các bước.'],
      ['Soi phần tử', 'Bấm lên phần tử trên điện thoại để xem loại / id / chữ và cách app sẽ tìm nó, rồi thêm bước (+ Bấm, + Chờ xuất hiện, + Kiểm tra có / không hiển thị…). Alt + bấm để vẫn thao tác thật.'],
      ['Lên / Xuống / Nhân bản / Xóa', 'Ở cuối mỗi bước: đổi thứ tự, nhân đôi, xóa bước. Bấm vào một bước để chọn — bước mới được thêm sau bước đang chọn.'],
      ['Chạy / Dừng', 'Chạy kịch bản; trong lúc chạy thao tác tay bị khóa.'],
      ['Lượt', 'Chạy cả kịch bản bao nhiêu lần (bắt lỗi thỉnh thoảng).'],
      ['Tốc độ', 'Nhân thời gian các bước chờ đã ghi (chậm ×0.5 … rất nhanh ×4).'],
      ['KBKT', 'Nhập Mục đích kiểm thử / Kết quả mong muốn — dùng khi xuất file KBKT.'],
      ['Tìm lại phần tử khi bấm', 'Trước khi bấm, tìm lại phần tử theo chữ / id — chạy đúng dù giao diện xê dịch.'],
      ['Dừng khi crash/ANR, Dừng khi kiểm tra lỗi', 'Dừng ngay khi có lỗi thay vì chạy tiếp.'],
      ['Quay video', 'Quay màn hình suốt lần chạy, đính kèm vào báo cáo.'],
      ['Bắt lỗi WebView, Ghi API', 'Ghi lỗi JS và mọi request vào báo cáo (cần cho bước Kiểm tra API).'],
      ['Đo hiệu năng', 'Thời gian mở app, RAM / CPU mỗi 2 giây, tỉ lệ khung hình giật — có biểu đồ trong báo cáo.'],
      ['Cập nhật ảnh chuẩn', 'Bước "So sánh màn hình" lưu ảnh mới làm chuẩn (khi giao diện đổi có chủ đích).'],
      ['Trước khi chạy', 'Đưa "App cần test" về cùng một trạng thái ở đầu mỗi lượt: Giữ nguyên / Tắt hẳn app / Xóa dữ liệu (như mới cài — mất đăng nhập, có hỏi xác nhận trước khi chạy). Áp dụng cho app nào cũng được.'],
      ['Quyền (trước khi chạy)', 'Giữ như hiện tại / Cấp hết (hộp thoại xin quyền không chen vào luồng) / Thu hồi hết (để test đúng lúc app xin quyền).']
    ],
    example: {
      title: 'Kịch bản đăng nhập',
      steps: [
        '+ Thêm bước › "Mở app" (tick xóa dữ liệu nếu muốn như mới cài).',
        'Ghi thao tác: chạm ô số điện thoại, gõ số, bấm "Đăng nhập với OTP"… Dừng ghi.',
        'Soi phần tử: bấm lên chữ "Trang chủ" → "+ Chờ xuất hiện" (đăng nhập thành công).',
        'Lưu, Chạy 5 lượt, mở "Tùy chọn chạy" và bật Quay video + Ghi API.',
        'Nếu lỗi: báo cáo có ảnh lúc lỗi, video, log, API và nội dung lỗi để dán vào ticket.'
      ]
    },
    faq: [
      ['Bước "Bấm" bấm trượt khi chạy lại', 'Bật "Tìm lại phần tử khi bấm"; khi ghi, chờ "✓ Sẵn sàng" rồi mới chạm.'],
      ['Có popup quảng cáo / đánh giá lúc có lúc không', 'Thêm bước "Nếu thấy chữ thì bấm (popup…)".'],
      ['Mỗi lần chạy dữ liệu khác nhau', 'Dùng Bộ test với file CSV để chạy cùng kịch bản với nhiều bộ dữ liệu.']
    ],
    tour: [
      { target: tool('auto'), panel: 'auto', title: 'Kịch bản tự động', body: 'Ghi lại thao tác thành kịch bản và chạy lại bao nhiêu lần cũng được.' },
      { target: '.auto .seg', panel: 'auto', title: 'Kịch bản / Bộ test', body: 'Kịch bản = một luồng test. Bộ test = nhiều kịch bản, gắn với file KBKT.' },
      { target: '.auto-row', panel: 'auto', tab: ['autoTab', 'script'], title: 'App cần test', body: 'Tự nhận theo app đang test (kịch bản đã lưu giữ app của nó): crash, lỗi JS, API của app này sẽ được ghi lại khi chạy.' },
      { target: { text: 'Ghi thao tác' }, panel: 'auto', tab: ['autoTab', 'script'], title: 'Ghi thao tác', body: 'Bấm rồi dùng điện thoại bên trái — mỗi thao tác thành một bước. Chờ "✓ Sẵn sàng" trước mỗi lần chạm.' },
      { target: { text: 'Soi phần tử' }, panel: 'auto', tab: ['autoTab', 'script'], title: 'Soi phần tử', body: 'Bấm lên phần tử trên màn hình, rồi chọn + Kiểm tra có hiển thị / không hiển thị / Chờ xuất hiện / Bấm.' },
      { target: { text: 'Chạy' }, panel: 'auto', tab: ['autoTab', 'script'], title: 'Chạy', body: 'Chạy kịch bản; chọn số Lượt và tốc độ bên phải.' },
      { target: { text: 'Tùy chọn chạy' }, panel: 'auto', tab: ['autoTab', 'script'], title: 'Tùy chọn khi chạy', body: 'Bấm để mở: quay video, bắt lỗi WebView, ghi API, đo hiệu năng, và trạng thái app trước khi chạy. Dòng ngay bên dưới luôn tóm tắt đang bật gì. Nút "Thêm bước" nằm ở đầu danh sách bước.' },
      { target: '.steps', panel: 'auto', tab: ['autoTab', 'script'], title: 'Danh sách bước', body: 'Bấm để chọn bước; Lên / Xuống / Nhân bản / Xóa ở cuối dòng. Khi chạy, bước xanh = đạt, đỏ = lỗi.' }
    ]
  },
  {
    id: 'steps',
    group: 'Kiểm thử',
    title: 'Các loại bước trong kịch bản',
    summary: 'Các bước trong menu "Thêm bước" và dùng khi nào',
    steps: ['Mở mục Kịch bản tự động, bấm nút "Thêm bước", gõ vài chữ để tìm hoặc chọn theo nhóm. Bước được thêm sau bước đang chọn.'],
    buttons: [
      ['Mở app / Tắt hẳn app', 'Khởi động app (có thể xóa dữ liệu trước) / force-stop.'],
      ['Khôi phục trạng thái app (đăng nhập sẵn)', 'Đưa dữ liệu app về một bản đã lưu (mục Dữ liệu app › Đăng nhập sẵn) rồi mở app — để mỗi kịch bản bắt đầu từ tài khoản đã đăng nhập. Chỉ app bản debug; có hỏi xác nhận trước khi chạy.'],
      ['Chờ (ms) / Chờ chữ xuất hiện', 'Đợi cố định / đợi tới khi một chữ hiện ra (có giới hạn thời gian).'],
      ['Kiểm tra chữ có hiển thị', 'Bước kiểm tra: đạt nếu chữ có (hoặc không có) trên màn hình.'],
      ['Nếu thấy chữ thì bấm (popup…)', 'Bấm nếu có, bỏ qua nếu không — cho popup lúc có lúc không.'],
      ['Nhập chữ, Phím Back / Home / Enter / Đa nhiệm', 'Gõ chữ / bấm phím.'],
      ['Chụp màn hình', 'Thêm ảnh vào báo cáo.'],
      ['So sánh màn hình với ảnh chuẩn', 'Lần đầu lưu ảnh chuẩn; các lần sau báo lỗi nếu khác quá ngưỡng. Nút "Vùng bỏ qua" để khoanh vùng hay đổi (giờ, quảng cáo).'],
      ['Môi trường: tắt / bật Wi-Fi + 4G', 'Test offline trong kịch bản.'],
      ['Môi trường: cấp quyền, Thu hồi tất cả quyền, Đặt quyền đặc biệt, Kiểm tra quyền', 'Chuẩn bị và kiểm tra trạng thái quyền.'],
      ['Hiệu năng: … ≤ ngưỡng', 'Báo lỗi nếu thời gian mở app / RAM / CPU / tỉ lệ giật vượt ngưỡng.'],
      ['Giả lập: API lỗi / status / chậm, Bỏ mọi giả lập', 'Giả lập server xấu ngay trong kịch bản.'],
      ['Tải lại giao diện app (WebView)', 'Để giả lập có tác dụng ngay từ lúc trang khởi động.'],
      ['Kiểm tra API / lệnh được gọi, Kiểm tra KHÔNG gọi API', 'Đạt nếu API khớp được gọi (đúng status) / không được gọi. Cần bật "Ghi API".'],
      ['Mở deep link / URL', 'Vào thẳng một màn bằng link.'],
      ['Chờ mã OTP (SMS / thông báo) rồi điền', 'Đợi mã mới trong thông báo (mã có từ trước khi chạy bị bỏ qua) rồi gõ vào ô đang chọn. Đặt sau bước chạm vào ô nhập mã.'],
      ['Lệnh adb shell', 'Lệnh tùy ý.']
    ]
  },
  {
    id: 'suite',
    group: 'Kiểm thử',
    title: 'Bộ test & file KBKT',
    summary: 'Gom kịch bản, nhập testcase từ KBKT, ghi kết quả, chạy lại khi lỗi',
    when: ['Chạy cả bộ testcase hồi quy trước khi release.', 'Đánh kết quả test vào file KBKT (mẫu BES / BCCS).'],
    steps: [
      'Kiểm thử › Bộ test. Điền Tên bộ test. Bấm "Chi tiết bộ test" để đặt Mã testcase (tiền tố), Người lập, Người test, Chạy lại khi lỗi, Mẫu KBKT (ghi vào file KBKT); khi thu gọn có một dòng tóm tắt các giá trị này.',
      'Cách 1: "Thêm kịch bản…" chọn các file .json đã lưu — mỗi kịch bản là một testcase.',
      'Cách 2: "Nhập testcase từ file KBKT…" chọn file Excel tester đã viết. Mỗi dòng: gắn kịch bản tự động, hoặc đánh kết quả test tay (P / F / PE).',
      'Gắn file CSV vào một kịch bản để chạy nó với nhiều bộ dữ liệu (dùng ${tên_cột} trong các bước).',
      'Bấm "Chạy bộ test". Kết quả ghi vào một bản sao của file KBKT trong thư mục báo cáo (file gốc không đổi).'
    ],
    buttons: [
      ['Chạy lại khi lỗi', 'Testcase lỗi chạy lại 1–2 lần; kết quả vào cột KQ lần 2 / lần 3.'],
      ['Mẫu KBKT', 'BES, BCCS, hoặc file mẫu riêng cho file xuất ra.'],
      ['Trước khi chạy / Quyền', 'Áp dụng trước MỖI testcase (và mỗi lần chạy lại): Tắt hẳn app (mặc định), Xóa dữ liệu để như mới cài, và cấp hết / thu hồi hết quyền. Mỗi kịch bản dùng "App cần test" của chính nó nên bộ test nhiều app vẫn đúng. Cũng áp dụng khi chạy trên nhiều máy.'],
      ['Ghi kết quả test tay', 'Ghi ngay kết quả test tay vào bản sao file KBKT mà không chạy gì. Muốn kèm ảnh / log / video cho từng kết quả, dùng tab "Test tay" (xem mục Test tay theo KBKT).'],
      ['Nhập lại', 'Đọc lại file KBKT, giữ các liên kết / kết quả đã đánh.']
    ],
    tips: ['Chạy hằng đêm không cần mở cửa sổ: "ADB Kit.exe" --run "đường-dẫn\\bo-test.json" [--serial máy] [--out thư-mục] [--fresh off|stop|clear] [--perms keep|all|none]. Mã thoát 0 = đạt, 1 = có lỗi, 2 = không chạy được.'],
    tour: [
      { target: { text: 'Bộ test', within: '.auto .seg' }, panel: 'auto', title: 'Bộ test', body: 'Bấm để chuyển sang Bộ test (gom nhiều kịch bản, xuất KBKT).' }
    ]
  },
  {
    id: 'manual',
    group: 'Kiểm thử',
    title: 'Test tay theo KBKT, tự lưu bằng chứng',
    summary: 'Chấm Đạt / Lỗi / Xem xét từng dòng KBKT; ảnh, log, video tự gắn vào file',
    when: [
      'Tester test tay cả bộ testcase và phải đính kèm bằng chứng cho từng dòng.',
      'Dev hỏi "lỗi này trông thế nào, log đâu?" — mọi thứ đã nằm sẵn trong một thư mục.',
      'Cần bàn giao kết quả test cho khách / PM kèm file KBKT đã điền.'
    ],
    steps: [
      'Kiểm thử › Test tay theo KBKT. Lần đầu bấm "Nhập file KBKT…" và chọn file Excel (mẫu BES hoặc BCCS). File gốc không bị sửa.',
      'Chọn một testcase ở danh sách bên trái (mở sẵn dòng chưa test đầu tiên). Đọc "Các bước" và "Kết quả mong muốn".',
      'Làm theo các bước trên điện thoại (thao tác ngay trên màn hình mirror).',
      'Bấm Đạt (Alt+1), Lỗi (Alt+2) hoặc Xem xét (Alt+3). Ghi chú gõ ở ô "Ghi chú" trước khi bấm sẽ đi kèm kết quả.',
      'ADB Kit tự chụp màn hình lúc bấm; với Lỗi kèm thêm log (và crash nếu có) và video khoảng 30 giây vừa rồi. Rồi tự nhảy sang testcase chưa test kế tiếp.',
      'Xong bấm "Ghi vào KBKT": tạo một bản sao file KBKT có cột kết quả đã điền, ô ghi chú là liên kết mở thẳng trang bằng chứng.'
    ],
    buttons: [
      ['Tất cả / Chưa test / Lỗi / Đạt', 'Lọc danh sách; số trong ngoặc là số testcase.'],
      ['Tìm testcase…', 'Lọc theo mã, nhóm hoặc nội dung.'],
      ['Đạt, Lỗi, Xem xét', 'Ghi kết quả (PE = cần xem xét lại / đạt có ngoại lệ). Phím tắt Alt+1 / Alt+2 / Alt+3; Alt+↑ / Alt+↓ đổi testcase.'],
      ['Lỗi: kèm video 30 giây', 'Khi chấm Lỗi, gắn video màn hình khoảng 30 giây ngay trước đó (cần đang mirror).'],
      ['Lỗi: kèm log', 'Khi chấm Lỗi / Xem xét, lưu logcat 4000 dòng cuối và bộ đệm crash.'],
      ['Tự chuyển testcase kế', 'Chấm xong tự chọn testcase chưa test tiếp theo.'],
      ['Bằng chứng', 'Mở thư mục Documents\\ADB Kit\\test-tay chứa mọi bằng chứng.'],
      ['Ghi vào KBKT', 'Ghi các kết quả vào bản sao file KBKT (trong thư mục test-tay của file đó). Ô liên kết tới trang bằng chứng.'],
      ['Xem bằng chứng / Bỏ kết quả', 'Mở trang bằng chứng của kết quả hiện tại / xóa kết quả để chấm lại.'],
      ['Tạo báo lỗi', 'Hiện sau khi chấm Lỗi: mở hộp Báo lỗi với tiêu đề, các bước và kết quả mong muốn đã điền sẵn để đẩy lên Jira.']
    ],
    example: {
      title: 'Test 20 dòng nạp tiền',
      steps: [
        'Nhập KBKT_ThanhToan.xlsx. Danh sách hiện 20 dòng, thanh tiến độ 0/20.',
        'Dòng TT_01: làm theo bước, thấy "Thành công" → bấm Đạt (Alt+1). Tự sang TT_02.',
        'TT_02: nhập -1, app crash → gõ ghi chú "Nhập số âm bị crash" → bấm Lỗi. Bấm "Tạo báo lỗi" để gửi Jira.',
        'Cuối buổi bấm "Ghi vào KBKT", mở file Excel: cột kết quả đã điền, bấm vào ô ghi chú dòng TT_02 để xem ảnh, log, video.'
      ]
    },
    faq: [
      ['Báo "CHƯA có bằng chứng"', 'Điện thoại tắt màn hình / mất kết nối nên không chụp được. Kết quả vẫn được ghi; mở khóa máy rồi bấm lại nút kết quả để chụp bù.'],
      ['Không có video dù đã tick', 'Video chỉ có khi đang mirror và màn hình có chuyển động trong 30 giây vừa rồi.'],
      ['Mở link trong Excel không được', 'Giữ nguyên cấu trúc thư mục test-tay khi chuyển máy (file KBKT và các thư mục bằng chứng cạnh nhau); nén cả thư mục để gửi.'],
      ['Kết quả có hiện bên tab Bộ test không?', 'Có — cùng một danh sách; ô "test tay…" của dòng đó hiện đúng kết quả đã chấm.']
    ],
    tips: ['Tick đủ ba ô tùy chọn thì mỗi lần chấm Lỗi bạn có đủ ảnh + log + video mà không phải làm gì thêm.', 'Bằng chứng nằm ở Documents\\ADB Kit\\test-tay\\<tên KBKT>\\<mã testcase>\\<giờ>_<kết quả>\\ (index.html, screenshot.png, logcat.txt, video, info.json).'],
    tour: [
      { target: { text: 'Test tay', within: '.auto .seg' }, panel: 'auto', title: 'Test tay', body: 'Chuyển sang tab Test tay để chấm từng dòng KBKT.' },
      { target: '.mt-actions', panel: 'auto', tab: ['autoTab', 'manual'], title: 'Đạt / Lỗi / Xem xét', body: 'Bấm sau khi làm xong các bước trên điện thoại (Alt+1 / 2 / 3). Ảnh, log, video tự được lưu.' },
      { target: { text: 'Ghi vào KBKT', within: '.mt-head' }, panel: 'auto', tab: ['autoTab', 'manual'], title: 'Ghi vào KBKT', body: 'Tạo bản sao file KBKT có kết quả và liên kết tới bằng chứng.' }
    ]
  },
  {
    id: 'appstate',
    group: 'Kiểm thử',
    title: 'Lưu & khôi phục trạng thái app (đăng nhập sẵn)',
    summary: 'Chép dữ liệu app về máy tính, đổi qua lại giữa các tài khoản trong vài giây',
    when: [
      'Mỗi lần test phải đăng nhập lại (OTP, eKYC…) mất nhiều phút.',
      'Cần nhiều tài khoản mẫu: A đủ số dư, B chưa xác thực, C bị khóa — đổi qua lại liên tục.',
      'Muốn mỗi testcase tự động bắt đầu từ cùng một tài khoản đã đăng nhập.',
      'Cần tái hiện lỗi từ một trạng thái dữ liệu đặc biệt mà đồng nghiệp đã chuẩn bị.'
    ],
    steps: [
      'Dùng app bản debug. Đăng nhập và đưa app tới trạng thái muốn lưu.',
      'Mở Dữ liệu app › Đăng nhập sẵn. Đặt tên (ví dụ "Tài khoản A – đã đăng nhập"), bấm "Lưu trạng thái". App sẽ được tắt hẳn trong lúc chép.',
      'Khi cần dùng lại: bấm "Khôi phục" ở dòng đó. Dữ liệu hiện tại của app bị thay bằng bản đã lưu và app tự mở lại.',
      'Trong kịch bản tự động: "Thêm bước" › "Khôi phục trạng thái app", chọn app và tên trạng thái. Đặt bước này ngay đầu kịch bản.'
    ],
    buttons: [
      ['Lưu trạng thái', 'Chép databases, files, shared_prefs, no_backup, datastore và các thư mục app_* (gồm cả dữ liệu WebView) về máy tính. Thư mục cache không được lưu.'],
      ['Khôi phục', 'Xóa dữ liệu hiện tại của app (trừ cache) rồi giải nén bản đã lưu. Có hỏi xác nhận vì dữ liệu hiện tại sẽ mất.'],
      ['Mở app sau khi khôi phục', 'Tick để app tự mở sau khi khôi phục.'],
      ['Bút chì', 'Đổi tên / ghi chú.'],
      ['Mũi tên xuống (Xuất)', 'Xuất thành file .adbstate để gửi đồng nghiệp.'],
      ['Nhập từ file', 'Nhập file .adbstate nhận được.'],
      ['Chỉ app đang chọn', 'Chỉ hiện các trạng thái của app đang test.']
    ],
    example: {
      title: 'Hai tài khoản, một bộ test',
      steps: [
        'Đăng nhập tài khoản A trên app staging → lưu "Tài khoản A". Đăng xuất, đăng nhập tài khoản B → lưu "Tài khoản B".',
        'Tạo kịch bản "Đổi gói cước": bước 1 "Khôi phục trạng thái app" chọn "Tài khoản A", các bước sau thao tác đổi gói.',
        'Nhân đôi kịch bản, đổi bước 1 thành "Tài khoản B". Cả hai chạy từ trạng thái sạch, không phải đăng nhập.'
      ]
    },
    faq: [
      ['Báo "không phải bản debug"', 'Android chỉ cho đọc dữ liệu riêng của app build debuggable (run-as). Bản release không làm được.'],
      ['Khôi phục xong app vẫn đòi đăng nhập', 'Token đã hết hạn phía server, hoặc app lưu phiên trong nơi khác (Keystore / tài khoản hệ thống). Lưu lại trạng thái mới khi vừa đăng nhập.'],
      ['"Lưu từ bản x, máy đang cài bản y"', 'App đã cập nhật nên cấu trúc dữ liệu có thể khác. Thử dùng; nếu lỗi lạ, lưu lại bằng bản hiện tại.'],
      ['Dung lượng bao nhiêu?', 'Thường vài chục MB vì đã bỏ cache (một app thật giảm từ 174 MB còn 43 MB). Giới hạn mỗi bản lưu là 200 MB.']
    ],
    tips: ['Bản lưu chứa token đăng nhập: chỉ để trên máy bạn, đừng gửi công khai.', 'Lệnh chạy tự động: bước "Khôi phục trạng thái app" dùng được cả khi chạy bằng dòng lệnh --run trên chính máy tính đã lưu.'],
    tour: [
      { target: { text: 'Đăng nhập sẵn', within: '.dt-panel .seg' }, panel: 'data', title: 'Đăng nhập sẵn', body: 'Tab này lưu và khôi phục dữ liệu / đăng nhập của app.' },
      { target: '.st-form', panel: 'data', tab: ['dataTab', 'state'], title: 'Lưu', body: 'Với app bản debug: đặt tên rồi bấm Lưu trạng thái.' }
    ]
  },
  {
    id: 'stress',
    group: 'Kiểm thử',
    title: 'Tình huống khó: thử độ bền của app',
    summary: 'Giết tiến trình, thiếu RAM, Doze, đổi ngôn ngữ / giờ, đầy bộ nhớ — bắt lỗi chỉ có ở máy người dùng',
    when: [
      'App "mở lại là mất màn hình / mất dữ liệu đang nhập" sau khi để nền một lúc.',
      'Khách báo lỗi chỉ xảy ra trên máy yếu, máy đầy bộ nhớ, đổi múi giờ hay bật tiết kiệm pin.',
      'Thông báo / đồng bộ nền chậm hoặc ngừng khi máy để yên (Doze).',
      'Muốn test giao diện tiếng Ả Rập (phải sang trái) hoặc văn bản tiếng Đức quá dài.'
    ],
    steps: [
      'Mở mục Tình huống khó. Chọn "App cần test" ở ô phía trên (cho các mục có ghi theo app).',
      'Chọn một mục, bấm "Chạy" / "Áp dụng" hoặc gạt công tắc. Kết quả hiện ngay bên dưới mục đó, kèm gợi ý nên quan sát gì.',
      'Mục đổi thiết lập được ghi nhớ trong thanh "Đang thay đổi trên máy" ở trên cùng.',
      'Test xong bấm "Bình thường" ở từng mục, hoặc "Khôi phục tất cả" để trả máy về như ban đầu.'
    ],
    buttons: [
      ['Giết tiến trình rồi quay lại app', 'Về màn hình chính, hệ điều hành giết tiến trình của app, rồi mở lại. App phải khôi phục đúng màn hình và dữ liệu đang nhập.'],
      ['Báo thiếu bộ nhớ cho app', 'Gửi tín hiệu hết RAM theo mức (vừa → sắp bị giết) để app giải phóng bộ nhớ.'],
      ['Giết mọi app đang chạy nền', 'Dọn mọi tiến trình nền (cả máy).'],
      ['Không giữ hoạt động', 'Mỗi màn hình bị hủy ngay khi rời đi — lộ lỗi không lưu trạng thái màn hình.'],
      ['Chế độ Doze sâu', 'Giả lập máy để yên lâu: mạng, báo thức, tác vụ nền bị chặn. Thoát bằng công tắc hoặc Khôi phục.'],
      ['Nhóm chờ của app / Cấm app chạy nền', 'Hạn chế tác vụ nền của riêng app như khi người dùng bật hạn chế hoạt động nền.'],
      ['Giả lập mức pin / Tiết kiệm pin', 'Pin 5%, 15%, 50% giả (không rút sạc thật) và chế độ tiết kiệm pin.'],
      ['Xoay màn hình, Tắt hiệu ứng, Hiện điểm chạm', 'Khóa hướng ngang / dọc; tắt hiệu ứng cho test tự động ổn định; hiện chấm khi chạm để quay video lỗi.'],
      ['Ngôn ngữ riêng của app', 'Đổi ngôn ngữ chỉ cho app này (Android 13 trở lên). Máy cũ dùng "Mở cài đặt ngôn ngữ của máy".'],
      ['Múi giờ / Đổi đồng hồ máy', 'Đổi múi giờ hoặc đẩy giờ tới / lui để thử token hết hạn, OTP, ưu đãi theo ngày. Một số hãng máy chặn — khi đó có thông báo rõ.'],
      ['Chế độ máy bay', 'Cắt mạng ở mức hệ thống. Không dùng khi đang nối adb qua Wi-Fi.'],
      ['Làm đầy bộ nhớ máy', 'Tạo tệp lớn để chỉ còn 1 GB / 500 MB / 200 MB / 100 MB. Luôn chừa tối thiểu 100 MB.'],
      ['Khôi phục tất cả', 'Trả mọi thay đổi về đúng giá trị ban đầu.']
    ],
    example: {
      title: 'Kiểm tra app giữ dữ liệu khi bị hệ điều hành giết',
      steps: [
        'Mở app, vào màn hình thanh toán và nhập dở số tiền.',
        'Tình huống khó › "Giết tiến trình rồi quay lại app" › Chạy.',
        'App mở lại: về đúng màn hình thanh toán? Số tiền đã nhập còn? Phiên đăng nhập còn? Không → ghi lỗi (bấm F8).',
        'Bật tiếp "Không giữ hoạt động" rồi chuyển qua lại các màn hình để tìm các màn không lưu trạng thái.'
      ]
    },
    faq: [
      ['Đã đóng ADB Kit nhưng máy vẫn bị đổi', 'Thay đổi được ghi nhớ trong file trên máy tính. Mở lại ADB Kit › Tình huống khó, thanh "Đang thay đổi trên máy" còn đó, bấm "Khôi phục tất cả".'],
      ['"Máy không cho đổi múi giờ / đồng hồ qua adb"', 'Hãng máy chặn quyền này. Đổi tay trong Cài đặt. ADB Kit đã trả thiết lập giờ tự động về như cũ.'],
      ['Ngôn ngữ riêng của app bị mờ', 'Cần Android 13 trở lên (máy hiện tại ghi trên mục đó).'],
      ['Giết tiến trình báo "không giết được"', 'Android không giết app đang ở nền trước hoặc còn dịch vụ đang chạy. Về màn hình chính vài giây rồi thử lại.'],
      ['Làm đầy bộ nhớ báo lỗi fallocate', 'Một số máy không có lệnh này; mục không tạo gì và đã dọn sạch.']
    ],
    tips: ['Mục có biểu tượng cảnh báo "cả máy" tác động lên cả điện thoại nên có hỏi xác nhận trước.', 'Đổi đồng hồ không để lâu: đăng nhập và chứng chỉ HTTPS có thể lỗi khi giờ lệch.'],
    tour: [
      { target: tool('stress'), panel: 'stress', title: 'Tình huống khó', body: 'Đưa máy hoặc app vào tình huống khó rồi xem app xử lý ra sao.' },
      { target: '.sx-body', panel: 'stress', title: 'Các tình huống', body: 'Chia theo nhóm: tiến trình & bộ nhớ, pin & chờ, màn hình, ngôn ngữ & giờ, kết nối, bộ nhớ trống.' },
      { target: { text: 'Khôi phục tất cả' }, panel: 'stress', title: 'Trả về như cũ', body: 'Mọi thay đổi đều được ghi nhớ và có thể trả lại bằng một nút, kể cả sau khi tắt ADB Kit.' }
    ]
  },

  {
    id: 'perf',
    group: 'Kiểm thử',
    title: 'Hiệu năng: theo dõi RAM, CPU, FPS trực tiếp',
    summary: 'Xem app “khỏe” hay “mệt” khi bạn dùng nó; đánh dấu thời điểm lạ và lưu số liệu ra Excel',
    when: [
      'App giật, nóng máy hoặc “càng dùng càng nặng” nhưng chưa rõ ở màn hình nào.',
      'Nghi rò rỉ bộ nhớ: lặp một thao tác thấy RAM chỉ tăng, không giảm.',
      'Cần số liệu thật để gửi dev thay vì nói “máy bị chậm”.'
    ],
    steps: [
      'Mở app cần đo trên điện thoại, rồi mở Hiệu năng.',
      'Bấm "Bắt đầu đo", rồi dùng app trên điện thoại như bình thường. Mỗi giây có một điểm mới trên biểu đồ. Chuyển sang bảng khác vẫn đo tiếp; chip “Đang đo” cạnh ô App đang test để quay lại hoặc dừng.',
      'Khi vừa làm việc đáng ngờ, gõ ghi chú rồi bấm "Đánh dấu" — dấu hiện thành đường đứt trên mọi biểu đồ.',
      'Xem khung "Đáng chú ý" (nếu có), rồi bấm "Lưu CSV" để gửi dev hoặc đính vào báo cáo lỗi.'
    ],
    buttons: [
      ['Bắt đầu đo / Dừng / Đo tiếp', 'Chỉ đọc số liệu, không thay đổi gì trên máy. Đo tiếp sẽ nối vào cùng trục thời gian.'],
      ['Bộ nhớ (RAM)', 'Bộ nhớ app đang dùng (PSS). Tăng đều khi lặp thao tác = nghi rò rỉ.'],
      ['CPU của app', '100% là dùng hết một lõi. Cao liên tục khi bạn không thao tác = có việc chạy ngầm.'],
      ['Khung hình / giây', 'Số khung app vẽ mỗi giây. Bằng 0 lúc màn hình đứng yên là bình thường; khi cuộn mà dưới 50 là giật.'],
      ['Nhiệt độ pin', 'Tăng nhanh khi test lâu = app ngốn pin.'],
      ['Đánh dấu', 'Ghim một ghi chú vào thời điểm hiện tại. Cũng được ghi vào cột “ghi chú” của file CSV.'],
      ['Lưu CSV', 'Mỗi dòng một giây, mở được bằng Excel.']
    ],
    example: {
      title: 'Tìm màn hình ngốn RAM',
      steps: [
        'Bắt đầu đo. Mở app và về trang chủ, bấm Đánh dấu “trang chủ”.',
        'Vào Giỏ hàng, thoát ra, lặp 5 lần, đánh dấu “xong 5 lần giỏ hàng”.',
        'Nhìn biểu đồ RAM: nếu sau mỗi lần vào Giỏ hàng RAM lại cao hơn và không hạ xuống, gửi file CSV cho dev kèm các dấu đánh.'
      ]
    },
    faq: [
      ['Biểu đồ trống, báo “App chưa chạy”', 'Mở app trên điện thoại; số liệu sẽ tự xuất hiện. Chỉ đo được app đang chạy.'],
      ['FPS luôn bằng 0', 'Màn hình đứng yên thì không có khung mới. Cuộn hoặc chạm để thấy giá trị.'],
      ['CPU hiện hơn 100%', 'Bình thường: 100% là một lõi; app dùng nhiều lõi có thể cao hơn.']
    ],
    tips: ['Đáng chú ý chỉ là gợi ý “nên xem”, không phải kết luận lỗi.', 'Máy cắm sạc thường nóng hơn nên đừng so nhiệt độ giữa lần có sạc và không sạc.'],
    tour: [
      { target: tool('perf'), panel: 'perf', title: 'Hiệu năng', body: 'Theo dõi app bạn đang dùng theo thời gian thực.' },
      { target: '.pf-panel .log-tools', panel: 'perf', title: 'Bắt đầu', body: 'Bấm Bắt đầu đo. Hoàn toàn chỉ đọc.' }
    ]
  },
  {
    id: 'push',
    group: 'Kiểm thử',
    title: 'Thông báo: thử chạm vào thông báo không cần server',
    summary: 'Đăng thông báo thử lên máy, xem app mở đúng màn hình khi chạm vào — không cần server hay khóa Firebase',
    when: [
      'Muốn xem thông báo hiển thị ra sao (tiêu đề dài, nội dung dài) mà không đợi server gửi.',
      'Kiểm tra chạm vào thông báo thì app mở đúng màn hình, kể cả khi app đã bị tắt hẳn.',
      'Thử deep link và dữ liệu đính kèm (orderId, type…) mà push thật sẽ mang theo.'
    ],
    steps: [
      'Mở app cần test trên điện thoại, rồi mở Thông báo.',
      'Nhập tiêu đề và nội dung, chọn kiểu hiển thị.',
      'Chọn "Khi chạm vào thông báo": mở app, mở liên kết (deep link) hoặc không làm gì. Thêm dữ liệu đính kèm nếu cần.',
      'Bấm "Đăng thông báo lên điện thoại", kéo thanh thông báo xuống và chạm vào. Hoặc bấm "Chỉ mô phỏng lúc chạm" để mở app ngay.'
    ],
    buttons: [
      ['Đăng thông báo lên điện thoại', 'Máy hiện một thông báo thật. Chạm vào sẽ mở app đúng như đã chọn.'],
      ['Chỉ mô phỏng lúc chạm', 'Bỏ qua thông báo, mở app đúng như khi chạm vào nó.'],
      ['Dữ liệu đính kèm', 'Cặp khóa = giá trị giống phần data của tin push. Không dùng dấu cách.']
    ],
    faq: [
      ['Có gửi được tin FCM thẳng vào app không?', 'Không. Android chỉ cho Google Play Services gửi. Muốn thử đúng đường FCM: lấy FCM token (nhờ dev in ra log) rồi dùng Send test message trong Firebase Console.'],
      ['Thông báo không hiện', 'Android 13 trở lên cần cấp quyền thông báo; thông báo do máy đăng nên cũng bị chặn nếu bật Không làm phiền.'],
      ['Báo lỗi “có dấu cách”', 'Máy cắt lệnh ở dấu cách. Bỏ dấu cách trong link / dữ liệu đính kèm.']
    ],
    tips: ['Kết hợp với mục Tình huống khó: giết app trước, rồi chạm thông báo để thử mở nguội.'],
    tour: [
      { target: tool('push'), panel: 'push', title: 'Thông báo', body: 'Đăng thông báo thử và xem app xử lý khi chạm.' },
      { target: '.pu-body', panel: 'push', title: 'Ba bước', body: 'Nội dung → khi chạm vào → thử.' }
    ]
  },

  {
    id: 'desk',
    group: 'Cơ bản',
    title: 'Bảng theo dõi: điện thoại làm màn hình phụ',
    summary: 'Lúc máy cắm dây mà không test, cho nó hiện đồng hồ, CPU, RAM, GPU, mạng, nhạc, CI và token AI của máy tính',
    when: [
      'Điện thoại test đang cắm trên bàn nhưng chưa dùng tới.',
      'Muốn liếc nhanh CPU, RAM hoặc số token Claude Code đã dùng mà không mở thêm cửa sổ.'
    ],
    steps: [
      'Mở tab Bảng theo dõi, tick các thông tin muốn hiện.',
      'Chọn cách hiện: "App của ADB Kit" (toàn màn hình thật) hoặc "Trình duyệt" (không cài gì).',
      'Bấm "Bật bảng theo dõi". Lần đầu với cách "App", ADB Kit cài một app nhỏ lên máy rồi mở nó; màn hình tự giữ sáng.',
      'Muốn dùng máy để test: bấm Home trên điện thoại, hoặc bấm "Tắt bảng theo dõi".'
    ],
    buttons: [
      ['Bật / Tắt bảng theo dõi', 'Mở bảng trên điện thoại, hoặc ngắt đường nối. Khi tắt, app hiển thị tự đóng; nếu dùng trình duyệt thì trang báo mất kết nối, đóng tab là xong.'],
      ['App của ADB Kit / Trình duyệt', 'App: toàn màn hình thật, không thanh địa chỉ. Trình duyệt: không cài gì, ADB Kit chạm một lần vào giữa màn hình để vào toàn màn hình.'],
      ['Gỡ app khỏi điện thoại', 'Gỡ app "ADB Kit Bảng theo dõi" (dev.adbkit.desk) khỏi máy đang chọn.'],
      ['Độ sáng trang', 'Làm tối nội dung trang để đỡ chói và đỡ lưu ảnh trên màn hình cũ. Không đổi độ sáng của điện thoại.'],
      ['GPU, Tốc độ mạng, Pin laptop', 'Lấy từ Windows (mạng và pin có cả trên Linux). Thứ nào máy tính không có, ví dụ pin trên máy bàn, thì ô đó tự ẩn.'],
      ['Nhạc đang phát', 'Tên bài, ca sĩ, tiến độ của bài đang phát trên máy tính (Windows). Không có gì đang phát thì ô tự ẩn.'],
      ['Trạng thái build CI', 'Nhập repo GitHub dạng chủ/repo. Bảng hiện lần chạy GitHub Actions mới nhất: thành công, thất bại hay đang chạy.'],
      ['Token AI', 'Số token đã dùng hôm nay và trong 5 giờ qua của Claude Code và Antigravity (Gemini), mỗi công cụ một dòng, đọc từ nhật ký của chúng trên máy tính này. Công cụ chưa từng dùng trên máy thì không hiện.']
    ],
    faq: [
      ['Có cài gì lên điện thoại không?', 'Cách "App" cài một app nhỏ (khoảng 25 KB, chỉ xin quyền mạng, chỉ mở được trang của ADB Kit trên 127.0.0.1). Cách "Trình duyệt" không cài gì. Cả hai đều không đổi cài đặt nào của máy.'],
      ['Không cài được app', 'Một số máy (Xiaomi, Oppo…) cần bật "Cài đặt qua USB" trong Tùy chọn nhà phát triển. Hoặc chọn cách "Trình duyệt".'],
      ['Điện thoại điều khiển được máy tính không?', 'Không. Trang chỉ hiển thị, không gửi lệnh nào về máy tính.'],
      ['Token có phải hạn mức còn lại không?', 'Không. Đó là số token đã dùng trên máy này. Các công cụ AI không ghi hạn mức còn lại ra máy.'],
      ['Không thấy Codex, Copilot, Cursor', 'Hiện mới đọc được Claude Code và Antigravity. Công cụ khác sẽ thêm khi biết chắc chúng ghi token ở đâu.'],
      ['Không thấy ô nhạc', 'Phải có một bài đang phát hoặc tạm dừng trong app hỗ trợ phím media của Windows (Spotify, trình duyệt…). macOS và Linux chưa hỗ trợ.'],
      ['CI không hiện', 'Kiểm tra tên repo và mạng. Repo riêng tư cần cài GitHub CLI và đã chạy gh auth login. ADB Kit hỏi GitHub 2 phút một lần.'],
      ['Trang báo mất kết nối', 'Kiểm tra dây USB và ADB Kit còn bật bảng theo dõi. Cắm lại dây thì trang tự hiện lại.'],
      ['Màn hình vẫn tự tắt', 'Một số trình duyệt cũ không hỗ trợ giữ màn hình sáng. Dùng Chrome bản mới và chạm vào trang một lần.']
    ],
    tips: ['Máy cũ cắm sạc và sáng màn hình cả ngày dễ nóng và chai pin: nên giảm độ sáng trang và tắt bảng khi rời bàn.'],
    tour: [
      { target: tool('desk'), panel: 'desk', title: 'Bảng theo dõi', body: 'Biến điện thoại đang cắm thành màn hình phụ hiện thông tin máy tính.' },
      { target: '.dk-body', panel: 'desk', title: 'Hai bước', body: 'Chọn thông tin → bật lên điện thoại.' }
    ]
  },

  /* ============================================== Super app & giao diện */
  {
    id: 'figma',
    group: 'Super app & giao diện',
    title: 'So với Figma',
    summary: 'Đo kích thước, khoảng cách (dp) của phần tử so với thiết kế',
    when: ['Kiểm tra màn hình làm có đúng thiết kế không (lề, khoảng cách, kích thước).', 'Designer nói "nút này phải cách 16dp" — đo nhanh trên máy thật.'],
    steps: [
      'Lần đầu: bấm biểu tượng chìa khóa, dán Figma Personal Access Token (Figma › Settings › Security › Personal access tokens, quyền "File content: Read-only"). Token được mã hóa trên máy này.',
      'Trong Figma, chuột phải vào trang / frame › Copy link. Dán vào ô link trong ADB Kit → Mở (lần đầu với trang lớn có thể mất ~1 phút).',
      'Mở cùng màn hình đó trên điện thoại. Chọn frame trong danh sách, hoặc bấm "Tìm màn giống" để app tự gợi ý.',
      'Bật "Theo dõi" rồi bấm vào phần tử trên điện thoại: bấm lúc này chỉ để đo, không vào app. Alt + bấm để thao tác thật. Frame tự đổi khi màn hình điện thoại đổi.',
      'Đọc bảng bên phải. Ô lệch quá sai số (±, mặc định 2 dp) tô đỏ.'
    ],
    buttons: [
      ['Mở', 'Tải trang / frame Figma theo link.'],
      ['Tải lại (mũi tên vòng)', 'Lấy thiết kế mới nhất (khi designer vừa sửa).'],
      ['Chìa khóa', 'Đổi Figma token.'],
      ['Trang › Lọc màn › Frame', 'Chọn trang trong file, gõ để lọc, chọn frame (nhóm theo section).'],
      ['Tìm màn giống', 'Đọc chữ trên điện thoại, chọn frame có nhiều chữ trùng nhất.'],
      ['Theo dõi', 'Bấm lên điện thoại để đo; chấm màu = trạng thái đọc màn hình.'],
      ['± dp', 'Sai số cho phép.'],
      ['Thanh kéo giữa ảnh Figma và bảng số đo', 'Đổi độ rộng; bấm đúp để về mặc định.']
    ],
    example: {
      title: 'Đo nút "Đăng nhập"',
      steps: ['Mở màn đăng nhập trên máy, mở frame Login trong Figma.', 'Bật Theo dõi, bấm vào nút Đăng nhập trên điện thoại.', 'Phần tử được tô vàng trên máy, node tương ứng nhấp nháy hồng trên ảnh Figma.', 'Bảng cho biết: cao 48 vs 52 dp (lệch 4 → đỏ), lề trái 16 vs 16 (khớp).']
    },
    faq: [
      ['Ghép nhầm node', 'Bấm thẳng vào node đúng trên ảnh Figma để chọn tay.'],
      ['Chiều rộng lệch nhưng ghi "giãn theo màn"', 'Thiết kế vẽ trên khung iPhone, máy thật rộng khác: hai mép trái/phải vẫn khớp nên không phải lỗi.'],
      ['Figma báo 403 / 404', 'Token sai / hết hạn, hoặc tài khoản không có quyền xem file.']
    ],
    tour: [
      { target: tool('figma'), panel: 'figma', title: 'So với Figma', body: 'So phần tử trên máy thật với thiết kế Figma, theo dp.' },
      { target: '.fg-url', panel: 'figma', title: 'Link Figma', body: 'Dán link trang hoặc frame Figma rồi Enter / Mở. Chìa khóa bên phải để đổi token.' },
      { target: '.fg-bar', panel: 'figma', title: 'Chọn frame', body: 'Chọn trang › frame, hoặc "Tìm màn giống".' },
      { target: '.fg-follow', panel: 'figma', title: 'Theo dõi', body: 'Bật rồi bấm vào phần tử trên điện thoại để đo (Alt + bấm = thao tác thật).' },
      { target: '.fg-info', panel: 'figma', title: 'Bảng số đo', body: 'Kích thước, lề trong cha, khoảng cách tới phần tử bên cạnh, mép màn hình — ô đỏ là lệch quá sai số.' }
    ]
  },
  {
    id: 'mini',
    group: 'Super app & giao diện',
    title: 'Miniapp: WebView, DevTools, danh sách',
    summary: 'Soi trang WebView, mở Chrome DevTools, mở / xóa cache miniapp',
    when: ['Miniapp hiện sai, cần xem DOM / console / lỗi JS.', 'Cần vào thẳng một miniapp không phải bấm 5 màn.', 'Miniapp không lên bản mới — muốn tải lại gói.'],
    steps: [
      'Mở super app (bản debug / staging) trên điện thoại, rồi mở Miniapp.',
      '"WebView đang mở": mỗi trang đang chạy; chấm xanh = đang hiển thị trên màn hình. Bấm "DevTools" để mở Chrome DevTools cho trang đó (Elements, Console, Network, Sources, Application…).',
      '"Miniapp đã tải về máy": tên, appId, phiên bản, dung lượng, lần cập nhật.',
      'Nhập mẫu deep link (Tammi điền sẵn tammi://miniapp?appId={appId}). Bấm "Mở" ở một dòng để vào thẳng miniapp đó.',
      'Nút cục tẩy = xóa gói đã tải (app bị đóng, lần mở sau tải bản mới nhất).'
    ],
    buttons: [
      ['Chỉ app đã chọn', 'Bỏ tick để thấy WebView của mọi app, kể cả Chrome.'],
      ['DevTools', 'Chrome DevTools đầy đủ cho trang, trong cửa sổ riêng, không cần internet.'],
      ['Deep link mở miniapp', 'Dùng {appId}, {miniAppId}, {name}. Được nhớ theo từng super app.'],
      ['Mở link nhanh', 'Lưu deep link / URL hay dùng: ▶ để mở, ⏱ để đo thời gian mở.'],
      ['Theo dõi API & bridge', 'Chuyển sang mục Mạng / API cho super app này.']
    ],
    faq: [
      ['"App này chưa mở WebView nào có thể soi"', 'Mở một miniapp trên máy, chờ vài giây. Bản release thường tắt debug WebView.'],
      ['"App không phải bản debug — không đọc được dữ liệu miniapp"', 'Danh sách miniapp cần bản debug (run-as). DevTools vẫn dùng được nếu WebView bật debug.'],
      ['Bấm Mở không vào miniapp', 'Super app chưa đăng nhập, hoặc mẫu deep link sai — hỏi dev scheme đúng.']
    ],
    tour: [
      { target: tool('mini'), panel: 'mini', title: 'Miniapp', body: 'Công cụ cho super app có miniapp chạy trên WebView.' },
      { target: '.mini-sec:nth-of-type(1)', panel: 'mini', title: 'WebView đang mở', body: 'Các trang WebView có thể soi; bấm DevTools để mở Chrome DevTools cho trang.' },
      { target: '.mini-tpl', panel: 'mini', title: 'Mẫu deep link', body: 'Mẫu link để mở thẳng một miniapp; {appId} được thay bằng appId của từng dòng.' },
      { target: '.mini-sec:nth-of-type(2)', panel: 'mini', title: 'Miniapp đã tải', body: '▶ Mở thẳng, ⏱ đo thời gian mở, cục tẩy xóa gói đã tải.' },
      { target: { text: 'Theo dõi API' }, panel: 'mini', title: 'API & bridge', body: 'Xem API và lệnh bridge của miniapp ở mục Mạng / API.' }
    ]
  },
  {
    id: 'minitime',
    group: 'Super app & giao diện',
    title: 'Đo thời gian mở miniapp',
    summary: 'Container, HTML, dựng trang, tải xong, mạng yên — so sánh các bản',
    when: ['Người dùng phàn nàn miniapp mở chậm.', 'So sánh trước / sau khi tối ưu, hoặc giữa hai phiên bản miniapp.'],
    steps: [
      'Tab Miniapp. Cần mẫu deep link (xem mục Miniapp).',
      'Bấm ⏱ ở dòng miniapp. App mở miniapp bằng link, chờ trang tải xong và mạng yên (tối đa ~60 giây).',
      'Tick "Như lần đầu" để đo như mở lần đầu sau khi cài / cập nhật (xóa gói, mở lại app — số liệu gồm cả thời gian tải gói).',
      'Kết quả: biểu đồ thanh từng giai đoạn + bảng lịch sử. Bấm một dòng lịch sử để xem lại biểu đồ.'
    ],
    buttons: [
      ['Container + WebView', 'Từ lúc mở link đến khi trang bắt đầu tải: app xử lý link, tải / giải nén gói, tạo WebView. Dài ở lần đầu là bình thường.'],
      ['Tải HTML', 'Nhận xong file HTML.'],
      ['Dựng trang (DOM)', 'Chạy script, DOM sẵn sàng.'],
      ['Tải tài nguyên (load)', 'Ảnh, font, script còn lại.'],
      ['Đến khi mạng yên', 'Request cuối cùng xong — gần với lúc người dùng thấy đủ nội dung.'],
      ['FCP / LCP', 'Lần đầu hiện nội dung / nội dung chính hiện ra (khi trình duyệt ghi được).'],
      ['Chậm nhất', '5 tài nguyên tốn thời gian nhất — gợi ý chỗ cần tối ưu.']
    ],
    tips: ['Đo 3 lần và lấy số ở giữa: lần đo có thể dao động do mạng.', 'API gọi qua bridge (WVFetch) không tính vào "Tài nguyên" — xem ở mục Mạng / API.'],
    tour: [{ target: '.mini-sec:nth-of-type(3)', panel: 'mini', title: 'Thời gian mở miniapp', body: 'Kết quả đo và lịch sử; tick "Như lần đầu" để đo cả lúc tải gói.' }]
  },
  {
    id: 'check',
    group: 'Super app & giao diện',
    title: 'Soát giao diện & đổi cấu hình máy',
    summary: 'Chế độ tối, cỡ chữ, kích thước hiển thị; tự tìm lỗi giao diện',
    when: ['Kiểm tra app với người dùng để chữ to / chế độ tối.', 'Soát nhanh lỗi giao diện trước khi báo cáo.'],
    steps: [
      'Mở mục Soát giao diện. Panel có bốn tab: "Soát giao diện" (mở sẵn), "Đa màn hình & Máy gập", "Cấu hình máy" và "Vị trí GPS".',
      'Soát giao diện: mở màn cần kiểm tra trên điện thoại → bấm "Soát". Danh sách vấn đề hiện ra, lỗi nặng chấm đỏ.',
      'Cấu hình máy: bấm để đổi ngay (chữ to, chế độ tối…). Khi có thay đổi, nút "Khôi phục (N)" hiện ra.',
      'Rê chuột / bấm vào từng mục để khoanh phần tử trên màn hình điện thoại.',
      'Bấm các nhãn phía trên danh sách để lọc theo loại.',
      'Xem nhiều cỡ màn hình: mở màn cần xem trên điện thoại, vào tab "Đa màn hình & Máy gập" → "Xem nhiều cỡ cùng lúc". Điện thoại đổi qua từng cỡ để chụp rồi tự về cỡ cũ; các ảnh nằm cạnh nhau trên một sơ đồ.',
      'Test xong bấm "Khôi phục" để máy về như cũ.'
    ],
    buttons: [
      ['Chụp thêm màn đang mở', 'Mở màn khác của app rồi bấm: sơ đồ có thêm một hàng.'],
      ['Dùng cỡ này', 'Đổi điện thoại sang cỡ đó để bấm và dùng app. Xong bấm "Khôi phục màn hình gốc".'],
      ['Chế độ tối', 'Sáng / Tối. Máy Samsung khóa thiết lập này: app mở trang Cài đặt để bạn bật tay.'],
      ['Cỡ chữ', '0.85× – 2×. Người lớn tuổi hay để 1.3× trở lên.'],
      ['Kích thước hiển thị', 'Thu nhỏ / phóng to toàn bộ giao diện.'],
      ['Hiệu ứng chuyển động', 'Tắt để test tự động ổn định và nhanh hơn.'],
      ['Hiện viền layout', 'Vẽ khung mọi phần tử (công cụ dev Android) — thấy rõ lề, căn chỉnh.'],
      ['Hiện điểm chạm', 'Vòng tròn ở chỗ chạm — hữu ích khi quay video.'],
      ['Bố cục phải-sang-trái', 'Lật bố cục như tiếng Ả Rập (mở lại app để thấy) — tìm lề căn cứng, mũi tên sai chiều.'],
      ['Ngôn ngữ của app', 'Android 13+: đổi riêng ngôn ngữ một app (Tiếng Việt / English / chữ dài giả en-XA / phải-sang-trái giả ar-XB) để tìm chữ bị cắt và chữ quên dịch.'],
      ['Vị trí GPS giả lập', 'Android 12+. "Đặt 1 điểm": kéo / cuộn bản đồ, bấm vào chỗ muốn đặt, rồi "Đặt vị trí ở đây". "Đi từ A → B": bấm điểm A rồi điểm B trên bản đồ, nhập số giây (app tính luôn tốc độ km/h) → "Bắt đầu đi"; chấm xanh chạy theo vị trí của điện thoại. Có ô tìm địa chỉ, ô dán tọa độ "vĩ độ, kinh độ" từ Google Maps, và các địa điểm có sẵn. "Tắt giả lập" để về GPS thật; tự tắt khi đóng ADB Kit.'],
      ['Thử chữ to 1.3× + soát', 'Đặt cỡ chữ 1.3× rồi soát luôn.'],
      ['Vùng bấm nhỏ', 'Nhỏ hơn 48×48 dp (dưới 32 dp = lỗi nặng) — khó bấm.'],
      ['Thiếu nhãn', 'Nút bấm được nhưng không có chữ / mô tả — TalkBack không đọc được.'],
      ['Đè / chồng nhau', 'Chữ đè lên chữ, hoặc hai vùng bấm chồng nhau.'],
      ['Chữ bị cắt / tràn', 'Có "…", hoặc chữ vượt ra ngoài khung chứa.'],
      ['Tương phản thấp', 'Màu chữ quá gần màu nền (chuẩn WCAG: ≥ 4.5:1, chữ lớn ≥ 3:1).']
    ],
    faq: [
      ['"Màn hình đang là giao diện hệ thống"', 'Đang ở màn khóa / thanh thông báo — mở app rồi soát lại.'],
      ['Báo lỗi nhưng nhìn thấy ổn', 'Đây là kiểm tra tự động theo kinh nghiệm; xem lại bằng mắt trước khi báo lỗi.'],
      ['Bấm trực tiếp trên nhiều cỡ cùng lúc', 'Một điện thoại chỉ chạy được một cỡ tại một thời điểm, nên sơ đồ là ảnh chụp. Có nhiều máy thì cho mỗi máy "Thử" một cỡ rồi bấm "Xem cả N máy" ở thanh trên cùng.'],
      ['"App có thể đã sang màn khác"', 'Một số app mở lại từ đầu khi cỡ màn hình đổi, nên ảnh ở cỡ đó không phải màn bạn đang xem. Bấm "Dùng cỡ này" rồi tự mở lại màn cần xem.'],
      ['Quên khôi phục rồi tắt app', 'Mở lại ADB Kit, mục Soát giao diện vẫn còn nút Khôi phục (giá trị gốc được lưu theo từng máy).']
    ],
    tour: [
      { target: tool('check'), panel: 'check', title: 'Soát giao diện', body: 'Đổi cấu hình máy và tự tìm lỗi giao diện trên màn đang mở.' },
      { target: { text: 'Soát', within: '.ck-panel .ck-body' }, panel: 'check', tab: ['checkTab', 'scan'], title: 'Soát màn hình', body: 'Đọc màn hình đang mở và liệt kê lỗi; rê chuột vào từng mục để khoanh trên điện thoại.' },
      { target: { text: 'Thử chữ to' }, panel: 'check', tab: ['checkTab', 'scan'], title: 'Chữ to + soát', body: 'Cách nhanh nhất để thấy giao diện vỡ khi người dùng để chữ to.' },
      { target: { text: 'Cấu hình máy', within: '.ck-panel .seg' }, panel: 'check', title: 'Cấu hình máy', body: 'Tab này đổi chế độ tối, cỡ chữ, kích thước hiển thị, hiệu ứng; nút Khôi phục xuất hiện khi có thay đổi.' },
      { target: { text: 'Vị trí GPS', within: '.ck-panel .seg' }, panel: 'check', title: 'Vị trí GPS', body: 'Tab này giả vị trí của điện thoại: đặt một điểm hoặc đi từ A tới B.' }
    ]
  },

  {
    id: 'data',
    group: 'Kiểm thử',
    title: 'OTP & tài khoản test',
    summary: 'Tự lấy mã OTP từ thông báo, điền một chạm; lưu tài khoản test',
    when: ['Đăng nhập bằng OTP nhiều lần mỗi ngày.', 'Tự động hóa luồng đăng nhập có OTP.'],
    steps: [
      'Không cần mở bảng nào: cắm máy là ADB Kit tự chờ mã. Khi có mã mới, ngay dưới màn hình điện thoại hiện mã và nút “Điền”.',
      'Chạm vào ô nhập mã trên điện thoại rồi bấm “Điền”. Thông báo đã có từ trước khi cắm máy bị bỏ qua, nên không điền nhầm mã cũ.',
      'Khi tin nhắn / thông báo có mã tới, mã hiện ở đây (to, màu xanh). Chạm vào ô nhập mã trên điện thoại, rồi bấm "Điền". Hoặc bật "Tự điền" để mã được gõ ngay khi tới.',
      'Tài khoản test: thêm một lần (tên gợi nhớ, tài khoản, mật khẩu). Sau đó mở màn hình đăng nhập của app và bấm nút chìa khóa cạnh màn hình điện thoại: cả hai ô được điền cùng lúc. Màn hình hỏi tài khoản trước, mật khẩu sau thì bấm lại ở bước thứ hai.',
      'Trong kịch bản tự động: thêm bước "Chờ mã OTP (SMS / thông báo) rồi điền" ngay sau bước chạm vào ô nhập mã.'
    ],
    tips: [
      'Chỉ lấy mã số (4–8 chữ số đứng gần chữ OTP / mã / code / xác thực), không lưu nội dung tin nhắn.',
      'Không thấy mã: kiểm tra điện thoại có hiện thông báo tin nhắn không (một số máy ẩn nội dung thông báo trên màn khóa — mở khóa máy).',
      'Mật khẩu tài khoản test lưu dạng thường trên máy tính này — chỉ dùng tài khoản test.'
    ],
    tour: [
      { target: tool('data'), panel: 'data', title: 'Dữ liệu app', body: 'OTP & tài khoản test, và xem / sửa dữ liệu của app bản debug.' },
      { target: { text: 'Tự nhận mã' }, panel: 'data', tab: ['dataTab', 'otp'], title: 'Tự nhận mã', body: 'Đang bật thì mã mới tự hiện dưới màn hình điện thoại. “Tự điền” = điền luôn, không cần bấm.' }
    ]
  },
  {
    id: 'appdata',
    group: 'Kiểm thử',
    title: 'Xem & sửa dữ liệu app',
    summary: 'SharedPreferences (sửa được), database SQLite, MMKV — bản debug',
    when: ['Bật / tắt feature flag, đổi môi trường dev / staging mà không build lại app.', 'Xóa token để test hết phiên đăng nhập.', 'Kiểm tra app đã lưu đúng dữ liệu vào database chưa.'],
    steps: [
      'Mở app bản debug trên điện thoại, rồi mở Dữ liệu app › Xem dữ liệu app.',
      'Bên trái là các file, chia nhóm SharedPreferences / Database / MMKV.',
      'SharedPreferences: sửa giá trị, đổi kiểu, thêm / xóa khóa → "Lưu (đóng app)". App bị đóng để ghi file; mở lại app để áp dụng.',
      'Database: bấm tên bảng để xem 200 dòng đầu, hoặc gõ câu SELECT rồi Ctrl + Enter. Đây là bản sao chỉ đọc.',
      'MMKV: xem khóa và giá trị (kiểu giá trị là đoán; file mã hóa thì không đọc được).'
    ],
    faq: [
      ['"App không phải bản debug"', 'Android chỉ cho đọc dữ liệu riêng của app debuggable (run-as). Xin dev bản debug / staging.'],
      ['Sửa xong mở app vẫn giá trị cũ', 'App có thể đọc từ server hoặc cache khác; kiểm tra lại khóa đúng file chưa.'],
      ['Muốn sửa database', 'Bản này chỉ xem database (an toàn). Dùng mục Dòng lệnh (Shell) với run-as + sqlite3 nếu thật cần.']
    ],
    tips: ['Muốn lưu cả đăng nhập để quay lại sau, hoặc đổi qua lại giữa nhiều tài khoản: dùng Đăng nhập sẵn.'],
    tour: [{ target: { text: 'Xem dữ liệu', within: '.dt-panel .seg' }, panel: 'data', title: 'Dữ liệu app', body: 'Với app bản debug: xem prefs, database, MMKV.' }]
  },
  {
    id: 'explore',
    group: 'Kiểm thử',
    title: 'Tự khám phá app',
    summary: 'Không cần kịch bản: tự bấm khắp app, tìm crash và lỗi giao diện',
    when: ['Có bản build mới, muốn "quét" nhanh xem có crash không trước khi test kỹ.', 'Cần danh sách / ảnh tất cả các màn của app.'],
    steps: [
      'Mở khóa điện thoại (và tăng "Thời gian tắt màn hình" nếu chạy lâu). Nên đăng nhập sẵn bằng tài khoản test.',
      'Mở Kiểm thử › Tự khám phá app. Đặt số phút, thêm các chữ không được bấm (nếu có) → "Bắt đầu khám phá".',
      'ADB Kit tự: bấm lần lượt các nút chưa bấm trên mỗi màn (trên xuống dưới), cuộn thử một lần, rồi Back; tự đồng ý hộp thoại xin quyền; app crash thì ghi lại và mở lại app.',
      'Xong bấm "Mở báo cáo khám phá": số màn, thao tác, crash / ANR (kèm các bước tái hiện từ lúc mở app và stacktrace), lưới ảnh từng màn với "đến từ / dẫn tới" và các vấn đề giao diện tìm thấy.',
      'Bấm "Xem sơ đồ màn hình" để thấy cả app trên một trang, ngay trong ADB Kit: đi từ trái sang phải, mỗi thẻ là một màn, chữ phía trên là nút đã bấm để tới đó. Bấm vào một màn để xem đường đi từ lúc mở app, các điểm đã bấm và vấn đề của màn đó.'
    ],
    faq: [
      ['Gửi sơ đồ cho người khác', 'Trong sơ đồ bấm "Lấy file để gửi", rồi gửi riêng file so-do-man-hinh.html là đủ, người nhận mở bằng trình duyệt: ảnh nhỏ đã nằm trong file. Muốn xem ảnh to thì gửi cả thư mục.'],
      ['Một màn hiện thành nhiều thẻ', 'ADB Kit nhận ra màn qua chữ và nút trên đó. Nội dung đổi nhiều (vd. danh sách mới tải) thì có thể bị tính là màn khác.']
    ],
    tips: [
      'Không bao giờ bấm các nút có chữ như đăng xuất, xóa, thanh toán, mua, đặt hàng, chuyển tiền, nạp tiền, gọi… Ô nhập chữ không được điền.',
      'Chạy kèm "Thử chữ to 1.3×" (Soát giao diện) hoặc "Mạng chập chờn" (Mạng / API) để tìm thêm lỗi.',
      'Điện thoại tự khóa giữa chừng thì khám phá dừng lại và báo.'
    ],
    tour: [{ target: { text: 'Tự khám phá', within: '.auto .seg' }, panel: 'auto', title: 'Tự khám phá', body: 'Bấm để mở chế độ tự khám phá app.' }]
  },
  {
    id: 'replay',
    group: 'Kiểm thử',
    title: 'Ghi API rồi phát lại',
    summary: 'Cho app nhận lại đúng phản hồi đã ghi — test ổn định, không phụ thuộc server',
    when: ['Test tự động hay lỗi vì dữ liệu server thay đổi.', 'Cần màn hình với dữ liệu khó tạo (đơn 50 sản phẩm, số dư âm…).', 'Server staging đang chết mà vẫn cần test giao diện.'],
    steps: [
      'Mở Mạng / API, dùng app bình thường để ghi các API (phản hồi được giữ tới 64 KB mỗi lời gọi).',
      '"Phát lại N": từ giờ app nhận đúng các phản hồi vừa ghi thay vì gọi server. Hoặc chọn một lời gọi → "Giữ phản hồi này" để chỉ cố định API đó.',
      '"Lưu bộ…": lưu thành file .mock.json (mở bằng Notepad để sửa body / status, ví dụ đổi số dư thành âm). "Mở bộ…" để phát lại file đã lưu.',
      'Trong kịch bản: bước "Giả lập: phát lại API đã ghi (file)" → chọn file .mock.json, rồi bước "Tải lại giao diện app" để áp dụng từ lúc khởi động.',
      'Hộp vàng "Đang giả lập…" liệt kê các API đang được phát lại; "Bỏ hết" để về server thật.'
    ],
    tips: ['Áp dụng cho API của WebView và miniapp (WVFetch). App native đọc qua Chucker thì chỉ xem được, không phát lại được.', 'Phản hồi bị cắt (quá 64 KB) hoặc nhị phân thì không phát lại.']
  },
  {
    id: 'links',
    group: 'Kiểm thử',
    title: 'Deep link & màn hình của app',
    summary: 'Mọi deep link và màn hình app khai báo — bấm là vào thẳng',
    steps: [
      'Tab Dữ liệu › "Deep link & màn hình" (không cần bản debug).',
      'Danh sách deep link (App Link = link https đã xác minh, Web = mở được từ trình duyệt, Intent = chỉ qua intent): sửa phần sau link (id, tham số) rồi "Mở". Nút + lưu vào "Mở link nhanh" (mục Miniapp).',
      'Danh sách màn hình (activity): "Mở" để vào thẳng — chỉ được với màn exported, các màn khác Android sẽ từ chối.'
    ]
  },
  {
    id: 'multi',
    group: 'Kiểm thử',
    title: 'Chạy trên nhiều máy & so sánh 2 lần chạy',
    summary: 'Một bộ test trên nhiều điện thoại cùng lúc; so bản cũ / bản mới',
    when: ['Kiểm tra trên nhiều đời Android / hãng máy trước khi release.', 'Bản build mới có làm hỏng gì không so với bản trước.'],
    steps: [
      'Cắm (hoặc kết nối Wi-Fi) nhiều điện thoại.',
      'Kiểm thử › Bộ test › "Nhiều máy…" → tick các máy → "Chạy trên N máy". Máy đang hiển thị dùng mirror, các máy khác dùng adb input.',
      'Bảng tiến độ cho thấy từng máy đang chạy testcase nào, bao nhiêu đạt / lỗi. Xong bấm "Mở bảng tổng hợp": testcase × máy, dòng vàng = kết quả khác nhau giữa các máy.',
      'So sánh 2 lần chạy: cuối mục Kịch bản tự động bấm "So sánh 2 lần chạy…" → chọn thư mục báo cáo lần trước, rồi lần này (cùng kịch bản).',
      'Trang so sánh: bước mới lỗi / đã hết lỗi / chậm hơn, hiệu năng (mở app, RAM, CPU, giật), API mới / không còn gọi / mới lỗi / chậm hơn, ảnh chụp cùng tên khác bao nhiêu % (kèm ảnh tô đỏ chỗ khác), lỗi JS mới.'
    ],
    tips: [
      'Chỉ so được báo cáo tạo từ bản ADB Kit này trở đi (có report.json).',
      'Đặt tên bước "Chụp màn hình" giống nhau ở hai lần chạy để so ảnh.',
      '"Xu hướng kết quả…" (cuối mục Kịch bản tự động): tỉ lệ đạt từng kịch bản 30 ngày, dải màu 20 lần gần nhất, và danh sách test "chập chờn" (lúc đạt lúc lỗi).',
      'Rò rỉ bộ nhớ: chạy kịch bản ≥ 4 lượt với "Đo hiệu năng" — nếu RAM cuối mỗi lượt cứ tăng mà không giảm, báo cáo có cảnh báo vàng "Có dấu hiệu rò rỉ bộ nhớ".'
    ]
  },

  /* ================================================================ Báo lỗi */
  {
    id: 'bug',
    group: 'Báo lỗi',
    title: 'Báo lỗi nhanh (F8)',
    summary: 'Một chạm: ảnh, video vừa rồi, log, API, thao tác',
    when: ['Đang test tay thì gặp lỗi — muốn lưu bằng chứng trước khi màn hình đổi.', 'Lỗi thỉnh thoảng mới xảy ra, khó tái hiện lại.'],
    steps: [
      'Thấy lỗi: bấm "Báo lỗi" hoặc phím F8 ngay. Ảnh màn hình, video 30 giây gần nhất, logcat, crash, cây giao diện, API và các thao tác vừa làm được lưu NGAY lúc bấm.',
      'Nhập tiêu đề (để trống thì dùng tiêu đề gợi ý), chọn mức độ, app (tự điền app đang mở), kết quả thực tế, kết quả mong muốn.',
      'Xem "Các bước tái hiện" (tự ghi từ thao tác trên màn mirror) để kiểm tra.',
      'Đã kết nối Jira: bấm "Tạo ticket Jira" là xong, ảnh và zip tự đính kèm. Chưa kết nối: bấm "Tạo báo cáo" (Ctrl + Enter), nội dung lỗi tự được sao chép.',
      'Dùng Redmine / Teams: dán nội dung, đính kèm file zip ("Mở thư mục (file zip)").'
    ],
    buttons: [
      ['Các nhãn dưới ảnh', 'Cho biết đã lưu được gì: video bao nhiêu giây, bao nhiêu thao tác, bao nhiêu API / lỗi, có crash không.'],
      ['Quay sẵn video', 'Luôn giữ 30 giây video gần nhất trong RAM (khoảng 15 MB, gần như không tốn CPU).'],
      ['Mở báo cáo', 'report.html: ảnh, video, thao tác, API, crash, logcat tô màu.'],
      ['Sao chép nội dung', 'Chép lại nội dung lỗi (Markdown).'],
      ['Hủy', 'Bỏ báo cáo — thư mục tạm bị xóa.']
    ],
    faq: [
      ['"Không có API"', 'API được ghi ở nền với app bản debug. App bản phát hành: bật proxy trong Mạng / API trước khi làm lại lỗi.'],
      ['"Chưa có video (màn hình đứng yên)"', 'Màn hình không đổi trong lúc đó nên không có khung hình mới — ảnh chụp vẫn có.'],
      ['Các bước tái hiện chỉ có toạ độ "Bấm tại 50%, 45%"', 'Đúng: báo lỗi nhanh ghi vị trí bấm; xem video đính kèm để biết bấm vào đâu.']
    ],
    tour: [{ target: '[data-tour="bug"]', title: 'Báo lỗi', body: 'Bấm (hoặc F8) ngay khi thấy lỗi — bằng chứng được lưu trước khi màn hình kịp thay đổi.' }]
  },
  {
    id: 'crash',
    group: 'Báo lỗi',
    title: 'Tự bắt crash / ANR',
    summary: 'App crash hay treo là được báo ngay, kèm bằng chứng',
    steps: [
      'Không cần bật gì: khi điện thoại đang hiển thị trong ADB Kit, mọi crash (Java, native) và ANR (app treo) đều được phát hiện qua logcat.',
      'Ngay lúc đó ADB Kit chụp màn hình, giữ video 30 giây trước đó, log và crash; góc dưới bên phải hiện thông báo đỏ.',
      'Bấm "Tạo báo cáo lỗi": hộp thoại Báo lỗi mở với tiêu đề và mô tả (tên lỗi, vài dòng stacktrace) điền sẵn. Hoặc bấm X để bỏ qua.'
    ],
    tips: ['Trong lúc chạy test tự động, crash được ghi vào báo cáo của lần chạy thay vì hiện thông báo.', 'App crash liên tục: mỗi app chỉ báo một lần mỗi 30 giây.']
  },
  {
    id: 'record',
    group: 'Báo lỗi',
    title: 'Quay video màn hình',
    summary: 'Quay MP4 rõ nét bằng chính điện thoại',
    steps: [
      'Bấm nút máy quay (cột nút bên trái màn hình điện thoại). Góc trên màn hình hiện "● QUAY 0:12".',
      'Thao tác như bình thường. Bấm lại nút để dừng: video MP4 được lưu vào Videos › ADB Kit; bấm dòng thông báo dưới cùng để mở thư mục.'
    ],
    tips: ['Video quay bằng screenrecord của điện thoại (đúng độ phân giải máy); quá 3 phút sẽ được chia thành nhiều file.', 'Muốn video NGAY TRƯỚC lúc lỗi: dùng Báo lỗi (F8) — luôn có 30 giây gần nhất.'],
    tour: [{ target: '.screen-box .side .iconbtn:nth-child(3)', panel: 'none', title: 'Quay video', body: 'Bấm để bắt đầu / dừng quay màn hình.' }]
  },
  {
    id: 'jira',
    group: 'Báo lỗi',
    title: 'Tạo ticket Jira',
    summary: 'Tạo ticket kèm ảnh và zip ngay từ báo cáo lỗi',
    steps: [
      'Đã kết nối một lần thì hộp thoại Báo lỗi có sẵn nút "Tạo ticket Jira". Lần đầu: bấm "Tạo báo cáo", phần Kết nối Jira hiện ra.',
      'Nhập Địa chỉ Jira (https://tenteam.atlassian.net), E-mail + API token (Jira Cloud: id.atlassian.com › Security › API tokens) — hoặc để trống e-mail và dùng Personal Access Token (Jira Server / Data Center), Mã dự án (ví dụ TAMMI).',
      'Bấm "Kiểm tra kết nối": hiện tên tài khoản, tên dự án và danh sách loại ticket để chọn. Bấm "Lưu".',
      'Bấm "Tạo ticket Jira". Xong bấm "Mở trên Jira" để xem.'
    ],
    buttons: [
      ['Đặt Priority theo mức độ lỗi', 'Nghiêm trọng → Highest, Cao → High, Trung bình → Medium, Thấp → Low. Dự án không cho đặt Priority thì ticket vẫn được tạo, chỉ không có Priority.'],
      ['Bánh răng', 'Đổi cấu hình Jira.']
    ],
    faq: [
      ['Lỗi 401', 'Sai e-mail hoặc token (token Cloud phải đi kèm đúng e-mail tài khoản).'],
      ['Lỗi 404', 'Sai địa chỉ Jira hoặc sai mã dự án.'],
      ['Đã tạo ticket nhưng không đính kèm được', 'File quá lớn hoặc dự án tắt đính kèm — đính kèm tay file zip trong thư mục báo cáo.']
    ],
    tips: ['Token được mã hóa bằng kho khóa của máy tính và chỉ gửi tới địa chỉ Jira đã nhập.']
  }
]

export const SHORTCUTS: [string, string][] = [
  ['F8', 'Báo lỗi nhanh'],
  ['Chuột phải', 'Back'],
  ['Chuột giữa', 'Home'],
  ['Ctrl + V', 'Dán chữ từ máy tính vào điện thoại'],
  ['Alt + bấm', 'Thao tác thật khi đang Soi phần tử / Theo dõi Figma'],
  ['Ctrl + Enter', 'Tạo báo cáo (hoặc ticket Jira nếu đã kết nối) trong hộp thoại Báo lỗi'],
  ['Alt + 1 / 2 / 3', 'Test tay: chấm Đạt / Lỗi / Xem xét; Alt + ↑ / ↓ đổi testcase'],
  ['Shift + Lưu', 'Lưu bộ test thành file khác'],
  ['← → Enter', 'Lùi / tiếp trong "Chỉ cho tôi"'],
  ['Esc', 'Đóng hộp thoại / hướng dẫn']
]
