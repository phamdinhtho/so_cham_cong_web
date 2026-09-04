/**
 * Tiền công DỰ KIẾN của các ca đã xếp — O7 mở rộng
 * (`../../../specs/org_shift_swap/` REQ-5, OQ3: web-tính).
 *
 * Hàm thuần, không import React/Next (ADR 005). Đây là **ước tính kế hoạch**,
 * không phải số trả lương: nó nhân theo `standard_hours` của ca (giờ KẾ HOẠCH),
 * còn số thật đến từ bản ghi công. Vì vậy copy hiển thị bắt buộc kèm chú thích
 * "ước tính, chưa gồm phụ trội làm thêm" (REQ-5.2).
 *
 * 🔴 Không cộng bừa: ca nào thiếu dữ liệu để tính (loại công mất/hỏng, không
 * resolve được đơn giá, thiếu `hourly_rate`) thì đếm vào `uncomputable` — một
 * tổng thiếu vài ca mà trông như đủ là con số sai nguy hiểm hơn không có số.
 */

import type { OrgMember } from './org'
import type { OrgWorkplaceRate } from './org-rates'
import type { ShiftAssignment } from './org-shifts'
import { workUnitsFor } from './stats'

/** Structural — khớp `OrgWorkType` (`org-catalog.ts`); `unit_rate` mất key với Quản lý. */
export interface CostWorkType {
  id: string
  coefficient: number
  standard_hours: number
  unit_rate?: number
  /** O23 — khung giờ ca, `HH:mm`. Có thì nó mới là ĐỘ DÀI THẬT của ca. */
  shift_start?: string | null
  shift_end?: string | null
}

/**
 * Độ dài thật của một ca, tính giờ — F-096, chốt 2026-09-05.
 *
 * 🔴 Một loại công mang **hai** con số độ dài mà không chỗ nào bắt chúng khớp:
 * `standard_hours` (đơn vị quy đổi ra công) và cặp `shift_start`/`shift_end`
 * (khung giờ thật). Ca `22:00→06:00` với `standard_hours: 8` là hợp lệ, và cũng
 * là ca 8 giờ — nhưng `06:00→18:00` với `standard_hours: 8` thì lệch 4 giờ, và
 * mọi ước tính tiền + cảnh báo làm thêm đều đọc nhầm con số ngắn hơn.
 *
 * Không có khung giờ thì lùi về `standard_hours` — không bịa ra số nào.
 *
 * ⚠️ Chỉ dùng cho nhóm **lương giờ**. Nhóm khoán ăn theo `standard_hours` như
 * đơn vị quy đổi, không phải như thời lượng; đổi chỗ đó là đổi tiền thật.
 */
export function shiftLengthHours(wt: CostWorkType): number {
  const { shift_start: start, shift_end: end } = wt
  if (!start || !end) return wt.standard_hours
  const toMinutes = (hm: string): number | null => {
    const [h, m] = hm.split(':').map(Number)
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null
    return h * 60 + m
  }
  const a = toMinutes(start)
  const b = toMinutes(end)
  if (a === null || b === null) return wt.standard_hours
  // Qua đêm: `22:00→06:00` là 8 giờ, không phải −16.
  const minutes = b > a ? b - a : b + 24 * 60 - a
  return minutes / 60
}

/**
 * `hourly_rate`/`salary_model` lấy từ `GET /organizations/members` — với vai
 * không thấy tiền, key tiền **biến mất** (⛔ không `?? 0`, xem `org.ts`).
 */
export type CostMember = Pick<OrgMember, 'id' | 'salary_model' | 'hourly_rate'>

export interface ShiftCostEstimate {
  /** Tổng ước tính (đ) của các ca TÍNH ĐƯỢC — chưa gồm phụ trội OT. */
  total: number
  /** Số ca KHÔNG tính được — hiển thị riêng, không lẫn vào tổng. */
  uncomputable: number
}

/**
 * Ước tính tiền công của [assignments] — REQ-5.
 *
 * - Khoán: `workUnitsFor(wt, wt.standard_hours) × đơn giá` — đơn giá resolve
 *   đơn giá riêng theo người (tầng 3, `workplace_rates`) trước, rồi đơn giá
 *   chung của loại công (tầng 4) — cùng thứ tự `resolve_rate` của backend.
 * - Lương giờ (O22): `standard_hours × hourly_rate` — phần phụ trội vượt
 *   ngưỡng OT KHÔNG cộng ở đây (xem `shiftOtWarnings`).
 * - Lương tháng: **bỏ qua hẳn** — xếp thêm ca không đổi lương tháng, đếm họ
 *   vào `uncomputable` sẽ báo động giả.
 */
export function projectedShiftCost(input: {
  assignments: readonly ShiftAssignment[]
  workTypes: readonly CostWorkType[]
  members: readonly CostMember[]
  memberRates: readonly OrgWorkplaceRate[]
}): ShiftCostEstimate {
  const workTypesById = new Map(input.workTypes.map((w) => [w.id, w]))
  const membersById = new Map(input.members.map((m) => [m.id, m]))
  const rateByMemberWorkType = new Map(
    input.memberRates.map((r) => [`${r.member_id}|${r.work_type_id}`, r.unit_rate]),
  )

  let total = 0
  let uncomputable = 0

  for (const a of input.assignments) {
    const member = membersById.get(a.member_id)
    const workType = workTypesById.get(a.work_type_id)
    if (!member || !workType) {
      uncomputable += 1
      continue
    }
    if (member.salary_model === 'MONTHLY') continue

    if (member.salary_model === 'HOURLY') {
      // `<= 0` cùng lý do workUnitsFor: ca không có độ dài thì không ước được.
      // F-096 — độ dài THẬT của ca, không phải đơn vị quy đổi.
      const shiftHours = shiftLengthHours(workType)
      if (shiftHours <= 0 || member.hourly_rate === undefined) {
        uncomputable += 1
        continue
      }
      total += shiftHours * member.hourly_rate
      continue
    }

    const units = workUnitsFor(workType, workType.standard_hours)
    const rate = rateByMemberWorkType.get(`${a.member_id}|${a.work_type_id}`) ?? workType.unit_rate
    if (units === null || rate === undefined) {
      uncomputable += 1
      continue
    }
    total += units * rate
  }

  return { total, uncomputable }
}

export interface ShiftOtWarning {
  memberId: string
  /** `yyyy-MM-dd`. */
  date: string
  /** Tổng giờ CHUẨN đã xếp trong ngày đó. */
  plannedHours: number
}

/**
 * Các (nhân sự lương giờ, ngày) có tổng giờ chuẩn XẾP vượt ngưỡng OT — REQ-5.1.
 * Chỉ cảnh báo nhóm `HOURLY`: OT theo ngày là khái niệm của O22; nhóm khoán
 * tính theo công quy đổi, xếp 2 ca/ngày là chuyện thường.
 */
export function shiftOtWarnings(
  assignments: readonly ShiftAssignment[],
  workTypes: readonly CostWorkType[],
  members: readonly CostMember[],
  otThresholdHours: number,
): ShiftOtWarning[] {
  const workTypesById = new Map(workTypes.map((w) => [w.id, w]))
  const hourlyIds = new Set(members.filter((m) => m.salary_model === 'HOURLY').map((m) => m.id))

  const hoursByKey = new Map<string, number>()
  for (const a of assignments) {
    if (!hourlyIds.has(a.member_id)) continue
    const wt = workTypesById.get(a.work_type_id)
    if (!wt) continue
    // F-096 — cùng lẽ: cảnh báo làm thêm phải đo bằng giờ thật của ca.
    const shiftHours = shiftLengthHours(wt)
    if (shiftHours <= 0) continue
    const key = `${a.member_id}|${a.date}`
    hoursByKey.set(key, (hoursByKey.get(key) ?? 0) + shiftHours)
  }

  const warnings: ShiftOtWarning[] = []
  for (const [key, plannedHours] of hoursByKey) {
    if (plannedHours <= otThresholdHours) continue
    const [memberId, date] = key.split('|')
    warnings.push({ memberId, date, plannedHours })
  }
  // Thứ tự ổn định để render không nhảy chỗ giữa hai lần refresh.
  return warnings.sort((a, b) => a.date.localeCompare(b.date) || a.memberId.localeCompare(b.memberId))
}
