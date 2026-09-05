/**
 * `specs/org_work_calendar/` — lịch làm việc & ngày lễ của tổ chức (O33).
 *
 * Kiểu + helper thuần, không gọi mạng. Mọi field từ backend là **tuỳ chọn** với
 * backend cũ: `GET /organizations/calendar` 404 ⇒ trang ẩn card, không lỗi.
 */

export type DayKind = 'normal' | 'weekly_rest' | 'holiday'

export interface OrgHoliday {
  id: string
  /** `yyyy-MM-dd` */
  date: string
  name: string
  /** Tắt = ngày thường **kể từ lần chấm tiếp theo**; công đã chấm giữ dấu cũ (REQ-2.1). */
  enabled: boolean
  /** `statutory` (gieo từ bảng tra) · `custom` (Chủ thêm). */
  source: string
  statutory_key: string | null
}

export interface OrgCalendar {
  /** ISO weekday 1 = Thứ Hai … 7 = Chủ nhật. */
  weekly_rest_days: number[]
  year: number
  holidays: OrgHoliday[]
  /** Năm có trong bảng tra — gieo được bằng một nút (REQ-2.5). */
  years_seedable: number[]
  has_holidays_in_year: boolean
}

export const ISO_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const

export type WeekdayShortKey =
  | 'weekdayShort1'
  | 'weekdayShort2'
  | 'weekdayShort3'
  | 'weekdayShort4'
  | 'weekdayShort5'
  | 'weekdayShort6'
  | 'weekdayShort7'

/** Khoá i18n (namespace `org`) của thứ trong tuần — union literal để `t()` kiểm tĩnh được. */
export function weekdayShortKey(n: number): WeekdayShortKey {
  switch (n) {
    case 1:
      return 'weekdayShort1'
    case 2:
      return 'weekdayShort2'
    case 3:
      return 'weekdayShort3'
    case 4:
      return 'weekdayShort4'
    case 5:
      return 'weekdayShort5'
    case 6:
      return 'weekdayShort6'
    default:
      return 'weekdayShort7'
  }
}

/** ISO weekday của `yyyy-MM-dd`, không phụ thuộc múi giờ máy (gương của backend `iso_weekday`). */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay()
  return d === 0 ? 7 : d
}

export function isDayKind(value: unknown): value is DayKind {
  return value === 'normal' || value === 'weekly_rest' || value === 'holiday'
}

/** Khoá i18n (namespace `org`) cho dấu loại ngày; `normal` không có nhãn — không hiện gì. */
export function dayKindLabelKey(kind: unknown): 'dayKindHoliday' | 'dayKindWeeklyRest' | null {
  if (kind === 'holiday') return 'dayKindHoliday'
  if (kind === 'weekly_rest') return 'dayKindWeeklyRest'
  return null
}

/** Lọc về 1..7, bỏ trùng, sắp tăng — đúng dạng server lưu. */
export function normalizeRestDays(days: readonly number[]): number[] {
  return [...new Set(days.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
}

/** Lễ thắng nghỉ tuần (REQ-3.2) — dùng khi một ô ma trận gom nhiều bản ghi. */
export function strongerDayKind(a: DayKind | undefined, b: unknown): DayKind | undefined {
  if (a === 'holiday' || b === 'holiday') return 'holiday'
  if (a === 'weekly_rest' || b === 'weekly_rest') return 'weekly_rest'
  return a ?? (isDayKind(b) ? b : undefined)
}
