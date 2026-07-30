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

export type AppNavKey = 'entries' | 'reconcile' | 'workTypes' | 'workplaces'

export interface AppNavItem {
  /** Khớp key con dưới `common.nav` trong src/messages/*.json. */
  key: AppNavKey
  href: string
}

/**
 * Nav của người đã đăng nhập (`AppShell`) — TÁCH RIÊNG khỏi `NAV` ở trên.
 * `NAV` là nav công khai cho 4 trang pháp lý; gộp 2 cái là hiện link pháp lý
 * trong app và hiện link chấm công cho người chưa đăng nhập.
 *
 * 🔴 **Gom lại 2026-07-30: 7 mục → 4, đích là 3.**
 *
 * Yêu cầu của chủ dự án: *"ít màn hình nhưng mỗi màn hình phải thể hiện tổng quát
 * đầy đủ các tính năng liên quan và số liệu liên quan với nhau, giảm bớt ẩn tính
 * năng bên trong các màn hình khác."* Bản 7 mục trước đó là 7 danh sách CRUD mỏng
 * — mỗi resource của backend một trang, đúng cái bị phê.
 *
 * Đã gộp:
 * - **`entries`** ("Chấm công") = `/entries` + `/day-offs`. Liệt kê **mọi ngày**
 *   của kỳ; đánh dấu nghỉ và chấm công là 2 thao tác trên **cùng một dòng ngày**,
 *   vì ngày nghỉ và bản ghi công cùng tồn tại được (`day_off` REQ-5).
 * - **`reconcile`** ("Đối soát") = `/stats` + `/allowances` + `/advance-deductions`.
 *   Số tiền và chỗ sửa nó nằm cùng một màn.
 *
 * Còn lại: `workTypes` + `workplaces` → **"Thiết lập"**, kèm **ma trận đơn giá
 * nơi × loại công** (`workplace` REQ-5) — thứ hiện chưa có nhà.
 */
export const APP_NAV: AppNavItem[] = [
  { key: 'entries', href: '/entries' },
  { key: 'reconcile', href: '/reconcile' },
  { key: 'workTypes', href: '/work-types' },
  { key: 'workplaces', href: '/workplaces' },
]

export const CONTACT_EMAIL = 'support.attendance@gmail.com'
