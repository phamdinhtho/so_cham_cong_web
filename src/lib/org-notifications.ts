/**
 * Thông báo trong app — O10 (`../../../specs/org_notification/design.web.md`).
 *
 * Hàm thuần, không import React/Next — để `vitest` phủ được (ADR 005).
 */

export interface AppNotification {
  id: string
  /** `STRING(40)` phía server — **không** phải union đóng, xem `notificationKey`. */
  type: string
  group_key: string
  params: Record<string, unknown>
  target_type: string | null
  target_id: string | null
  read_at: string | null
  created_at: string
}

/**
 * Các loại web **biết dựng câu**. Danh sách này cố ý là một `Set` chứ không phải
 * kiểu union: cột phía server là `STRING(40)` và sẽ mọc thêm loại mỗi lần có
 * feature mới.
 */
const KNOWN_TYPES = new Set([
  'entry_approved',
  'entry_rejected',
  'entry_updated',
  'entry_deleted',
  'pending_entry',
  'dispute_resolved',
  'dispute_rejected',
  'pending_dispute',
  'leave_approved',
  'leave_rejected',
  'pending_leave',
  'member_joined',
  // O7 mở rộng — đổi ca (`specs/org_shift_swap/`). 5 loại, kể cả cancelled:
  // người đã nhận lời phải biết đề nghị không còn, không im lặng.
  'shift_swap_requested',
  'shift_swap_claimed',
  'shift_swap_approved',
  'shift_swap_rejected',
  'shift_swap_cancelled',
])

/**
 * Khoá i18n cho một loại, hoặc `null` nếu web chưa biết loại đó.
 *
 * 🔴 `null` ⇒ **không render dòng đó**. Server mới hơn client là chuyện bình
 * thường (web deploy sau backend); một loại lạ phải **biến mất êm**, không được
 * thành ô trống hay một chuỗi khoá thô hiện ra cho người dùng.
 */
export function notificationKey(type: string): string | null {
  return KNOWN_TYPES.has(type) ? `notif.${type}` : null
}

/** Chỉ giữ dòng web dựng được câu — dùng chung cho mọi nơi hiển thị. */
export function renderable(list: AppNotification[]): AppNotification[] {
  return list.filter((n) => notificationKey(n.type) !== null)
}

export function unreadOf(list: AppNotification[]): AppNotification[] {
  return list.filter((n) => !n.read_at)
}

/**
 * Đường dẫn mở khi chạm một thông báo — `null` nghĩa là **không điều hướng**,
 * chỉ đánh dấu đã đọc.
 *
 * ⚠️ `entry`/`dispute` đi tới `/entries?date=…` chứ không tới một trang chi tiết
 * bản ghi: web không có route đó, và ngày là thứ người dùng thật sự muốn mở.
 * Thiếu `params.date` thì **không** đoán — về `/entries` trống còn hơn mở nhầm
 * một ngày khác.
 */
export function notificationHref(n: AppNotification): string | null {
  const date = typeof n.params?.date === 'string' ? n.params.date : null
  switch (n.target_type) {
    case 'entry':
    case 'dispute':
      return date ? `/entries?date=${date}` : '/entries'
    case 'leave':
      return '/entries'
    case 'member':
      return '/org'
    case 'shift_swap':
      // `?week=` giữa tuần vẫn đúng — page tự chuẩn hoá về thứ Hai.
      return date ? `/org/shifts?week=${date}` : '/org/shifts'
    default:
      return null
  }
}
