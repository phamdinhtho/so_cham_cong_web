/**
 * Xếp ca (O7 — `../specs/org_shift_schedule/`): kiểu dữ liệu + tuần helpers +
 * công thức đối chiếu kế hoạch vs thực tế.
 *
 * 🔴 `shiftReconcile` là bản TS của `shift_reconcile.dart` bên
 * `so_cham_cong_app` — **cùng bộ ca test giữ chúng khớp** (xem
 * `org-shifts.test.ts`, tiền lệ `monthlySalaryIncome`). Sửa một bên phải sửa
 * bên kia trong cùng một lượt.
 */

/** Nguyên văn một hàng `GET /shift-assignments?scope=org`. */
export interface ShiftAssignment {
  id: string
  /** `organization_members.id` — KHÔNG phải users.id. */
  member_id: string
  work_type_id: string
  /** `yyyy-MM-dd`. */
  date: string
  note: string | null
  /**
   * Xác nhận ca (`../specs/org_shift_swap/` REQ-4) — ISO timestamp, `null` =
   * chưa xác nhận. `?` vì deploy: backend đang chạy có thể chưa có cột; vắng
   * đối xử như `null`. Server RESET về `null` khi ca đổi chủ (REQ-4.2).
   */
  confirmed_at?: string | null
}

/**
 * Một đề nghị đổi ca (`GET /shift-swaps?scope=org` —
 * `../specs/org_shift_swap/design.api.md`). Mọi vai đọc nguyên vẹn: đề nghị
 * mở phải thấy được toàn đội mới có người nhận.
 */
export interface ShiftSwap {
  id: string
  status: 'open' | 'claimed' | 'approved' | 'rejected' | 'cancelled'
  shift_assignment_id: string
  /** `yyyy-MM-dd` của ca — server join sẵn, client khỏi tự tra. */
  date: string
  work_type_id: string
  from_member_id: string
  from_display_name: string
  to_member_id: string | null
  to_display_name: string | null
  claimed_at: string | null
  resolved_at: string | null
  /** Server tính cho NGƯỜI GỌI — client chỉ phản chiếu, không tự suy. */
  can_claim: boolean
}

/** Đề nghị còn sống (chip "đang nhường" + panel) — hai trạng thái khác là vết. */
export function activeSwaps(swaps: readonly ShiftSwap[]): ShiftSwap[] {
  return swaps.filter((s) => s.status === 'open' || s.status === 'claimed')
}

/**
 * Một SUẤT CA MỞ cho nhân viên tự đăng ký (vòng 2, REQ-6) — nguyên văn
 * `GET /shift-openings?scope=org`. `registered_count` do server đếm: gồm
 * MỌI ca xếp của (ca, ngày), kể cả xếp tay; `>= capacity` = không nhận thêm.
 */
export interface ShiftOpening {
  id: string
  work_type_id: string
  /** `yyyy-MM-dd`. */
  date: string
  capacity: number
  registered_count: number
  note: string | null
}

/**
 * Bốn con số đối chiếu của một kỳ, đơn vị **ngày-người** (REQ-4.1 đã chốt):
 * một người xếp ca sáng nhưng chấm ca tối vẫn là "có đến làm" — đếm theo
 * từng-ca sẽ ra họ vừa vắng vừa phát sinh trong cùng một ngày.
 */
export interface ShiftReconcile {
  scheduled: number
  worked: number
  absent: number
  unplanned: number
  /** 0.6 / REQ-1 — ngày được xếp ca, có đơn nghỉ đã duyệt, không có công: **không** là vắng. */
  onLeave: number
}

export interface MemberDatePair {
  memberId: string
  date: string
}

/**
 * [entries] phải **đã loại `rejected`** — người gọi lọc trước, vì "công bị
 * từ chối" không phải là có đến làm. Nhận cặp thay vì model để test thuần
 * và dùng được cho mọi nguồn.
 */
export function shiftReconcile(
  assignments: readonly MemberDatePair[],
  entries: readonly MemberDatePair[],
  /**
   * 0.6 / `org_absence_precedence` REQ-1 — ngày **nghỉ có phép** (đơn đã duyệt, đã nở
   * ra từng ngày). Ca xếp là kế hoạch: người đang nghỉ phép hợp lệ **không** là "vắng".
   * Ngày vừa có phép vừa có công ⇒ *đã làm* (thực tế thắng), không phải *nghỉ có phép*.
   */
  leaveDays: readonly MemberDatePair[] = [],
): ShiftReconcile {
  const scheduledKeys = new Set(assignments.map((a) => `${a.memberId}|${a.date}`))
  const workedKeys = new Set(entries.map((e) => `${e.memberId}|${e.date}`))
  const leaveKeys = new Set(leaveDays.map((l) => `${l.memberId}|${l.date}`))

  let worked = 0
  let onLeave = 0
  for (const key of scheduledKeys) {
    if (workedKeys.has(key)) worked += 1
    else if (leaveKeys.has(key)) onLeave += 1
  }
  let unplanned = 0
  for (const key of workedKeys) {
    if (!scheduledKeys.has(key)) unplanned += 1
  }
  return {
    scheduled: scheduledKeys.size,
    worked,
    absent: scheduledKeys.size - worked - onLeave,
    unplanned,
    onLeave,
  }
}

/**
 * Nở đơn nghỉ **đã duyệt** thành từng ngày (người, ngày) trong `span` — đầu vào cho
 * `shiftReconcile`. Chỉ đơn `approved`; đơn chờ duyệt chưa phải là nghỉ.
 */
export function expandLeaveDays(
  requests: readonly { status: string; start_date: string; end_date: string; member: { id: string } }[],
  span: { start: string; end: string },
): MemberDatePair[] {
  const out: MemberDatePair[] = []
  for (const r of requests) {
    if (r.status !== 'approved') continue
    const from = r.start_date < span.start ? span.start : r.start_date
    const to = r.end_date > span.end ? span.end : r.end_date
    if (from > to) continue
    for (let d = from; d <= to; d = addDays(d, 1)) out.push({ memberId: r.member.id, date: d })
  }
  return out
}

/** `yyyy-MM-dd` của thứ Hai tuần chứa [iso] — tuần VN bắt đầu thứ Hai. */
export function mondayOf(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  const weekday = d.getUTCDay() === 0 ? 7 : d.getUTCDay() // 1=T2..7=CN
  d.setUTCDate(d.getUTCDate() - (weekday - 1))
  return d.toISOString().slice(0, 10)
}

/** `yyyy-MM-dd` + n ngày — số học ngày thuần trên UTC, không dính múi giờ. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** 7 ngày của tuần bắt đầu [weekStart] (thứ Hai), theo thứ tự. */
export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
}
