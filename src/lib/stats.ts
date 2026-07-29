import type { Entry, WorkType } from './models'

/**
 * Tính kỳ "Tháng" và các con số thống kê (REQ-6, REQ-6.1).
 *
 * ⚠️ Công thức + thuật toán kỳ COPY 1:1 từ app di động
 * (`so_cham_cong_app/lib/features/stats/stats_calculations.dart`) — cùng 1 tài
 * khoản xem trên web và trên app phải ra CÙNG một số. Sửa bên nào thì phải sửa
 * cả bên kia.
 *
 * Hàm thuần, không phụ thuộc React/Next — dễ kiểm bằng tay khi cần.
 */

export interface DateSpan {
  /** `yyyy-MM-dd`, bao gồm cả ngày này. */
  start: string
  /** `yyyy-MM-dd`, bao gồm cả ngày này. */
  end: string
}

/** `pay_period_end_day` hợp lệ (1..28) mới coi là kỳ tuỳ chỉnh — xem REQ-1.2 của `pay_period`. */
export function hasCustomPayPeriod(payPeriodEndDay: number): boolean {
  return Number.isInteger(payPeriodEndDay) && payPeriodEndDay >= 1 && payPeriodEndDay <= 28
}

function toIso(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Kỳ "Tháng" chứa `anchor`.
 *
 * Mặc định = tháng dương lịch. Nếu có ngày chốt công N thì kỳ = (N+1) tháng
 * trước → N tháng này. `new Date(y, m, d)` tự xử lý tràn tháng (m = 12 → tháng
 * 1 năm sau; d = 0 → ngày cuối tháng trước), giống `DateTime` của Dart.
 */
export function resolveMonthSpan(anchor: Date, payPeriodEndDay: number): DateSpan {
  if (!hasCustomPayPeriod(payPeriodEndDay)) {
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)
    return { start: toIso(start), end: toIso(end) }
  }

  const endMonthOffset = anchor.getDate() <= payPeriodEndDay ? 0 : 1
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + endMonthOffset, payPeriodEndDay)
  const start = new Date(end.getFullYear(), end.getMonth() - 1, payPeriodEndDay + 1)
  return { start: toIso(start), end: toIso(end) }
}

/**
 * Kỳ liền trước/liền sau.
 *
 * Cố tình KHÔNG tự cộng/trừ 1 tháng: lấy 1 ngày chắc chắn nằm trong kỳ cần tìm
 * rồi để `resolveMonthSpan` phân giải lại. Nhờ vậy logic kỳ tuỳ chỉnh chỉ tồn
 * tại ở MỘT chỗ — nếu nhân đôi thì chính bản sao thứ hai sẽ lệch khi ngày chốt
 * công khác mặc định (bên app cũng ghi đúng lý do này).
 */
export function shiftMonthSpan(
  span: DateSpan,
  payPeriodEndDay: number,
  direction: -1 | 1,
): DateSpan {
  const anchor =
    direction === -1
      ? addDays(parseIso(span.start), -1) // ngày trước ngày đầu kỳ → luôn thuộc kỳ trước
      : addDays(parseIso(span.end), 1) // ngày sau ngày cuối kỳ → luôn thuộc kỳ sau
  return resolveMonthSpan(anchor, payPeriodEndDay)
}

function parseIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  // Dựng theo giờ LOCAL (không `new Date(iso)` — chuỗi `yyyy-MM-dd` bị parse
  // như UTC, lệch 1 ngày ở múi giờ VN).
  return new Date(year, month - 1, day)
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/** Nhãn kỳ: tên theo tháng của ngày KẾT THÚC (REQ-2.1 của `pay_period`). */
export function monthSpanLabelParts(span: DateSpan): {
  /** 1..12 — tháng dùng để gọi tên kỳ. */
  month: number
  year: number
  /** `dd/MM` của ngày đầu và ngày cuối kỳ, để hiện kèm khi kỳ khác mặc định. */
  startShort: string
  endShort: string
} {
  const start = parseIso(span.start)
  const end = parseIso(span.end)
  const short = (d: Date) =>
    `${`${d.getDate()}`.padStart(2, '0')}/${`${d.getMonth() + 1}`.padStart(2, '0')}`
  return {
    month: end.getMonth() + 1,
    year: end.getFullYear(),
    startShort: short(start),
    endShort: short(end),
  }
}

export interface WorkTypeBreakdown {
  workType: WorkType
  /** Số lần chấm công thuộc loại này trong kỳ. */
  entryCount: number
  /** Số công quy đổi. */
  workUnits: number
  income: number
}

export interface PeriodStats {
  span: DateSpan
  entryCount: number
  /** Số ngày KHÁC NHAU có chấm công (không phải số entry). */
  dayCount: number
  totalHours: number
  /** Tổng công quy đổi = Σ coefficient × (hours / standard_hours). */
  totalWorkUnits: number
  /** Tổng thu nhập ước tính = Σ công quy đổi × unit_rate của loại công. */
  totalIncome: number
  /** Bóc tách theo loại công, giảm dần theo số công. */
  breakdown: WorkTypeBreakdown[]
}

/** `start`/`end` bao gồm cả 2 đầu; so sánh chuỗi `yyyy-MM-dd` là đủ (cùng định dạng, cùng độ dài). */
export function isWithinSpan(date: string, span: DateSpan): boolean {
  return date >= span.start && date <= span.end
}

/**
 * Công thức (khớp `congFor`/`incomeFor` bên app):
 * - công quy đổi = `coefficient × (hours / standard_hours)`
 * - thu nhập     = công quy đổi × `unit_rate`
 *
 * `standard_hours` = 0 thì bỏ qua entry đó thay vì chia cho 0 → `Infinity`/`NaN`
 * lan ra toàn bộ tổng. Backend cho phép `standard_hours` ≥ 0 nên trường hợp này
 * có thể xảy ra thật.
 */
export function computePeriodStats(
  entries: Entry[],
  workTypes: WorkType[],
  span: DateSpan,
): PeriodStats {
  const workTypeById = new Map(workTypes.map((wt) => [wt.id, wt]))
  const inSpan = entries.filter((entry) => isWithinSpan(entry.date, span))

  let totalHours = 0
  let totalWorkUnits = 0
  let totalIncome = 0
  const days = new Set<string>()
  const perType = new Map<string, { entryCount: number; workUnits: number; income: number }>()

  for (const entry of inSpan) {
    days.add(entry.date)
    totalHours += entry.hours

    const workType = workTypeById.get(entry.work_type_id)
    // Loại công đã xoá mềm: entry vẫn tính vào số giờ/số ngày (nó có thật), nhưng
    // không quy đổi được ra công/tiền vì thiếu hệ số + đơn giá.
    if (!workType || workType.standard_hours <= 0) continue

    const workUnits = workType.coefficient * (entry.hours / workType.standard_hours)
    const income = workUnits * workType.unit_rate
    totalWorkUnits += workUnits
    totalIncome += income

    const bucket = perType.get(workType.id) ?? { entryCount: 0, workUnits: 0, income: 0 }
    bucket.entryCount += 1
    bucket.workUnits += workUnits
    bucket.income += income
    perType.set(workType.id, bucket)
  }

  const breakdown: WorkTypeBreakdown[] = [...perType.entries()]
    .map(([id, bucket]) => ({ workType: workTypeById.get(id)!, ...bucket }))
    .sort((a, b) => b.workUnits - a.workUnits)

  return {
    span,
    entryCount: inSpan.length,
    dayCount: days.size,
    totalHours,
    totalWorkUnits,
    totalIncome,
    breakdown,
  }
}
