export type NavKey = 'home' | 'privacy' | 'terms' | 'deleteAccount' | 'contact'

export interface NavItem {
  /** Khớp key con dưới `common.nav` trong src/messages/*.json. */
  key: NavKey
  href: string
}

/**
 * Nav công khai — hiện ở hàng link trên các trang tài liệu (`TopBar` khi có
 * `current`) VÀ ở hàng link chân trang (`Footer` khi `nav` bật).
 *
 * ⚠️ `contact` bắt buộc phải ở đây, không chỉ ở nút header: nút `cta` của
 * `TopBar` tự ẩn ở ≤720px (bug overflow đã đo, xem `TopBar.tsx` prop `cta`), nên
 * nếu `/contact` chỉ có lối vào từ nút đó thì trên điện thoại **không có đường
 * nào tới trang liên hệ**. `Footer` đọc chính mảng này → thêm vào đây là có luôn
 * lối đi mobile (specs/contact REQ-11, REQ-11.1).
 */
export const NAV: NavItem[] = [
  { key: 'home', href: '/' },
  { key: 'privacy', href: '/privacy' },
  { key: 'terms', href: '/terms' },
  { key: 'deleteAccount', href: '/delete-account' },
  { key: 'contact', href: '/contact' },
]

export type AppNavKey = 'entries' | 'workTypes' | 'allowances' | 'dayOffs' | 'workplaces' | 'stats' | 'advanceDeductions'

export interface AppNavItem {
  /** Khớp key con dưới `common.nav` trong src/messages/*.json. */
  key: AppNavKey
  href: string
}

/**
 * Nav của người đã đăng nhập (`AppShell`) — TÁCH RIÊNG khỏi `NAV` ở trên.
 * `NAV` là nav công khai cho 4 trang pháp lý; gộp 2 cái là hiện link pháp lý
 * trong app và hiện link chấm công cho người chưa đăng nhập.
 */
export const APP_NAV: AppNavItem[] = [
  { key: 'entries', href: '/entries' },
  { key: 'workTypes', href: '/work-types' },
  { key: 'allowances', href: '/allowances' },
  { key: 'dayOffs', href: '/day-offs' },
  { key: 'workplaces', href: '/workplaces' },
  // Đặt TRƯỚC `stats` có chủ đích: "Thực nhận" ở Thống kê tính từ dữ liệu nhập ở
  // đây, nên thứ tự nav đi theo thứ tự người dùng cần dùng (nhập → xem kết quả).
  { key: 'advanceDeductions', href: '/advance-deductions' },
  { key: 'stats', href: '/stats' },
]

export const CONTACT_EMAIL = 'support.attendance@gmail.com'
