/**
 * Báo sai bản ghi công — O21 (`../../../specs/org_entry_dispute/design.web.md`).
 *
 * Hàm thuần, không import React/Next — để `vitest` phủ được (ADR 005). Component
 * chỉ hiển thị thứ ở đây trả ra.
 */

export type DisputeReason =
  | 'missing_entry'
  | 'wrong_work_type'
  | 'wrong_hours'
  | 'wrong_date'
  | 'other'

export type DisputeStatus = 'pending' | 'resolved' | 'rejected'

/** Đúng thứ tự hiện trong form — `missing_entry` đứng đầu vì nó thường gặp nhất. */
export const DISPUTE_REASONS: readonly DisputeReason[] = [
  'missing_entry',
  'wrong_work_type',
  'wrong_hours',
  'wrong_date',
  'other',
]

export interface EntryDispute {
  id: string
  /** `yyyy-MM-dd` — đối tượng THẬT của báo sai, không phải `entry_id`. */
  date: string
  reason_code: DisputeReason
  note: string | null
  status: DisputeStatus
  resolution_note: string | null
  resolved_at: string | null
  /** `null` = báo thiếu công cho `date` (REQ-1.2). */
  entry_id: string | null
  member: { id: string; display_name: string | null }
}

/** Hàng chờ của quản lý — chỉ `pending`, ngày cũ lên trước (chờ lâu nhất, xử lý trước). */
export function pendingDisputes(disputes: EntryDispute[]): EntryDispute[] {
  return disputes
    .filter((d) => d.status === 'pending')
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Báo sai của **chính người xem** cho một ngày cụ thể — quyết định nút "Báo sai"
 * hiện hay bị thay bằng dòng trạng thái.
 *
 * 🔴 Ưu tiên hàng `pending`, không phải hàng mới nhất. Một ngày có thể có cả báo
 * sai cũ **đã xử lý** lẫn một cái **đang chờ** (REQ-2 chỉ cấm hai cái cùng chờ) —
 * và cái đang chờ mới là thứ người dùng cần biết, vì nó là lý do họ không gửi
 * thêm được.
 */
export function disputeForDay(
  disputes: EntryDispute[],
  memberId: string | null,
  date: string,
): EntryDispute | null {
  if (!memberId) return null
  const mine = disputes.filter((d) => d.member.id === memberId && d.date === date)
  return mine.find((d) => d.status === 'pending') ?? mine[0] ?? null
}
