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
  /** O7 vòng 3 — buổi ca chứa người này. `?` vì backend đang chạy có thể chưa có cột. */
  shift_id?: string | null
}

/**
 * Buổi ca trên lịch (O7 vòng 3) — nguyên văn `GET /shifts?scope=org`. Có trước
 * người; người đọc qua `GET /shift-assignments` (siết MEMBER giữ nguyên).
 */
export interface Shift {
  id: string
  work_type_id: string
  workplace_id: string | null
  /** `yyyy-MM-dd`. */
  date: string
  series_id: string | null
  is_detached: boolean
  capacity: number | null
  open_for_registration: boolean
  note: string | null
  /** Giờ riêng của buổi (O7 vòng 4); `null` = theo khung giờ của mẫu ca. */
  start_time: string | null
  end_time: string | null
  assigned_count: number
  /** Chuỗi lặp của buổi — `null` = không lặp. */
  repeat: { weekdays: number[]; end_date: string | null } | null
}

export type ShiftApplyTo = 'this' | 'following'

/** ISO 1..7, 7 = Chủ nhật — cùng khuôn `weekly_rest_days` của backend. */
export function isoWeekday(iso: string): number {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return day === 0 ? 7 : day
}

/**
 * Buổi còn LẶP tiếp sau nó không — cho dấu ↻ và ô "Lặp lại" của hộp thoại.
 *
 * Khác `needsScopeChoice`: tắt lặp ở buổi X thì chuỗi kết thúc đúng ngày X, buổi X vẫn
 * mang `series_id` nhưng không còn buổi nào sau nó — hiện ↻ ở đó là nói sai.
 */
export function isRepeating(shift: Pick<Shift, 'series_id' | 'repeat' | 'date'>): boolean {
  if (!shift.series_id || !shift.repeat) return false
  return shift.repeat.end_date == null || shift.repeat.end_date > shift.date
}

/**
 * Giờ ĐANG ÁP của một buổi: giờ riêng của buổi trước, khung giờ của mẫu ca sau
 * (O7 vòng 4 REQ-25). `null` = không bên nào có giờ.
 *
 * 🔴 Bản Dart `shiftHours` trong `so_cham_cong_app/lib/core/utils/shift_schedule.dart`
 * là CÙNG công thức — sửa một bên phải sửa bên kia, không compiler nào bắt hộ.
 */
export function shiftHours(
  shift: Pick<Shift, 'start_time' | 'end_time'>,
  workType?: { shift_start?: string | null; shift_end?: string | null } | null,
): string | null {
  if (shift.start_time && shift.end_time) return `${shift.start_time}–${shift.end_time}`
  if (workType?.shift_start && workType?.shift_end) {
    return `${workType.shift_start}–${workType.shift_end}`
  }
  return null
}

/**
 * Phần giờ ca của payload **TẠO** buổi ca — rỗng khi người dùng không đặt giờ.
 *
 * 🔴 Không được gửi `start_time: null`. Guard server (`assert_shift_hours_fields`)
 * bắt theo `payload[f] !== undefined`, mà `null` lọt qua phép đó, nên chỉ cần có
 * mặt khoá là Quản lý ăn 403 ORG_068 dù hai ô giờ đang khoá và để trống — tức
 * không tạo được ca nào. Bắt trên app 18/09, web cùng lỗi.
 *
 * ⚠️ Khác hẳn đường **SỬA**: ở đó `null` nghĩa là *"xoá giờ riêng, quay về mẫu
 * ca"* — đó VẪN là đổi giờ ca, nên vẫn phải gửi và vẫn phải qua guard.
 */
export function shiftHoursCreatePayload(
  startTime: string,
  endTime: string,
): { start_time: string; end_time: string } | Record<string, never> {
  return startTime && endTime ? { start_time: startTime, end_time: endTime } : {}
}

/** Buổi thuộc chuỗi lặp thì mọi thao tác sửa/xoá/người phải hỏi "chỉ buổi này / các buổi sau". */
export function needsScopeChoice(shift: Pick<Shift, 'series_id'> | null | undefined): boolean {
  return Boolean(shift?.series_id)
}

/** Bản ghi công cho đối chiếu — cặp ngày-người + đủ thông tin để khớp buổi ca. */
export interface ReconcileEntry extends MemberDatePair {
  workTypeId?: string
  workplaceId?: string | null
  /** `entries.shift_id` — có ⇒ khớp ĐÚNG buổi đó (vòng 3b REQ-21). */
  shiftId?: string | null
}

/** Buổi ca KHÔNG gán ai — người chấm vào nó là đúng kế hoạch (REQ-14). */
export interface ShiftSlot {
  id: string
  date: string
  workTypeId: string
  workplaceId: string | null
}

/** Bản ghi có thuộc buổi ca này không — `shift_id` thắng, không có thì khớp mẫu ca + ngày + chi nhánh (REQ-17). */
export function entryMatchesSlot(entry: ReconcileEntry, slot: ShiftSlot): boolean {
  if (entry.shiftId) return entry.shiftId === slot.id
  return (
    entry.date === slot.date &&
    entry.workTypeId === slot.workTypeId &&
    (slot.workplaceId == null || slot.workplaceId === (entry.workplaceId ?? null))
  )
}

/** Số người KHÁC NHAU đã chấm vào buổi — "đã chấm / cần" (F-094). */
export function shiftStaffing(slot: ShiftSlot, entries: readonly ReconcileEntry[]): number {
  return new Set(entries.filter((e) => entryMatchesSlot(e, slot)).map((e) => e.memberId)).size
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
  entries: readonly ReconcileEntry[],
  /**
   * 0.6 / `org_absence_precedence` REQ-1 — ngày **nghỉ có phép** (đơn đã duyệt, đã nở
   * ra từng ngày). Ca xếp là kế hoạch: người đang nghỉ phép hợp lệ **không** là "vắng".
   * Ngày vừa có phép vừa có công ⇒ *đã làm* (thực tế thắng), không phải *nghỉ có phép*.
   */
  leaveDays: readonly MemberDatePair[] = [],
  /**
   * O7 vòng 3 REQ-14 — buổi ca KHÔNG gán ai. Ngày-người không có ca xếp mà có bản ghi
   * khớp một buổi như vậy là **đúng kế hoạch**, không đếm phát sinh.
   */
  openShifts: readonly ShiftSlot[] = [],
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
  const inOpenShift = new Set(
    openShifts.length === 0
      ? []
      : entries
          .filter((e) => openShifts.some((slot) => entryMatchesSlot(e, slot)))
          .map((e) => `${e.memberId}|${e.date}`),
  )
  let unplanned = 0
  for (const key of workedKeys) {
    if (!scheduledKeys.has(key) && !inOpenShift.has(key)) unplanned += 1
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
