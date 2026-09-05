/**
 * Đơn nghỉ phép — O8 (`../../../specs/org_leave_request/design.web.md`).
 *
 * Hàm thuần, không import React/Next — để `vitest` phủ được (ADR 005).
 */

export type LeaveType = 'annual' | 'unpaid' | 'sick' | 'personal'
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

/** Đúng thứ tự hiện trong form. */
export const LEAVE_TYPES: readonly LeaveType[] = ['annual', 'unpaid', 'sick', 'personal']

export interface LeaveRequest {
  id: string
  leave_type: LeaveType
  /** `yyyy-MM-dd` */
  start_date: string
  end_date: string
  half_day: boolean
  /** Server tính sẵn — web **không** đếm lại, hai bản đếm là hai kết quả. */
  days: number
  reason: string | null
  status: LeaveStatus
  decision_note: string | null
  decided_at: string | null
  member: { id: string; display_name: string | null }
}

export interface LeaveBalance {
  year: number
  quota: number
  used: number
  remaining: number
  /** 0.6 / REQ-3.2 — ngày phép đã duyệt nhưng vẫn đi làm, đã trả lại quỹ. `?` vì backend cũ. */
  returned_days?: number
}

/** Hàng chờ của quản lý — ngày bắt đầu gần nhất lên trước (sắp đến hạn). */
export function pendingLeaves(leaves: LeaveRequest[]): LeaveRequest[] {
  return leaves
    .filter((l) => l.status === 'pending')
    .slice()
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
}

/**
 * Map `"<memberId>|<yyyy-MM-dd>"` → loại nghỉ, cho nhãn trên bảng công (REQ-8).
 *
 * 🔴 Chỉ đơn **đã duyệt**. Đơn đang chờ **không** được vẽ lên bảng công: nó chưa
 * phải sự thật, và một nhãn "nghỉ" ở ngày chưa ai duyệt sẽ làm quản lý tưởng
 * người đó đã được cho nghỉ.
 */
export function approvedLeaveDays(leaves: LeaveRequest[]): Map<string, LeaveType> {
  const out = new Map<string, LeaveType>()
  for (const l of leaves) {
    if (l.status !== 'approved') continue
    const cursor = new Date(`${l.start_date}T00:00:00Z`)
    const end = new Date(`${l.end_date}T00:00:00Z`)
    while (cursor.getTime() <= end.getTime()) {
      out.set(`${l.member.id}|${cursor.toISOString().slice(0, 10)}`, l.leave_type)
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
  }
  return out
}

export function leaveOnDay(
  map: Map<string, LeaveType>,
  memberId: string,
  date: string,
): LeaveType | null {
  return map.get(`${memberId}|${date}`) ?? null
}
