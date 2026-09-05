/**
 * `specs/org_time_blocks/` — bảng hệ số của tổ chức + bóc tách khối giờ (web).
 *
 * Tên file cố ý khác `org-rates.ts` (đơn giá theo công trình, O12) — hai khái niệm khác nhau.
 *
 * Thuần TS, không gọi mạng. Backend là nơi **sinh** khối và áp hệ số lúc ghi; web chỉ
 * **đọc** `weighted_hours` / `premium_hours` / `blocks` và cộng. Không có công thức nhân
 * hệ số nào ở đây — nếu có, hai bên sẽ lệch (đúng lỗi F-009).
 */

export type RateScheme = 'flat' | 'by_time'

export const RATE_KEYS = [
  'rate_day_regular',
  'rate_night_regular',
  'rate_day_ot',
  'rate_night_ot',
  'rate_rest_day',
  'rate_rest_night',
  'rate_holiday_day',
  'rate_holiday_night',
] as const
export type RateKey = (typeof RATE_KEYS)[number]
export type RateTable = Record<RateKey, number>

/** Mặc định theo Điều 98/106 BLLĐ — đồng thời là **sàn luật** (REQ-8.2). Gương của backend `RATE_DEFAULTS`. */
export const RATE_DEFAULTS: RateTable = {
  rate_day_regular: 1,
  rate_night_regular: 1.3,
  rate_day_ot: 1.5,
  rate_night_ot: 2,
  rate_rest_day: 2,
  rate_rest_night: 2.7,
  rate_holiday_day: 3,
  rate_holiday_night: 3.9,
}
export const LEGAL_FLOOR: RateTable = { ...RATE_DEFAULTS }

export function isRateScheme(value: unknown): value is RateScheme {
  return value === 'flat' || value === 'by_time'
}

export function readRateScheme(org: { rate_scheme?: unknown } | null | undefined): RateScheme {
  return org?.rate_scheme === 'by_time' ? 'by_time' : 'flat'
}

/** DECIMAL về từ Postgres là string; cột vắng (backend cũ) ⇒ mặc định luật. */
export function readRates(org: Record<string, unknown> | null | undefined): RateTable {
  const out: RateTable = { ...RATE_DEFAULTS }
  if (!org) return out
  for (const k of RATE_KEYS) {
    const n = Number(org[k])
    if (org[k] != null && org[k] !== '' && Number.isFinite(n)) out[k] = n
  }
  return out
}

export type RateLabelKey =
  | 'rateLabelDayRegular'
  | 'rateLabelNightRegular'
  | 'rateLabelDayOt'
  | 'rateLabelNightOt'
  | 'rateLabelRestDay'
  | 'rateLabelRestNight'
  | 'rateLabelHolidayDay'
  | 'rateLabelHolidayNight'

export function rateLabelKey(key: RateKey): RateLabelKey {
  switch (key) {
    case 'rate_day_regular':
      return 'rateLabelDayRegular'
    case 'rate_night_regular':
      return 'rateLabelNightRegular'
    case 'rate_day_ot':
      return 'rateLabelDayOt'
    case 'rate_night_ot':
      return 'rateLabelNightOt'
    case 'rate_rest_day':
      return 'rateLabelRestDay'
    case 'rate_rest_night':
      return 'rateLabelRestNight'
    case 'rate_holiday_day':
      return 'rateLabelHolidayDay'
    case 'rate_holiday_night':
      return 'rateLabelHolidayNight'
  }
}

export function isRateKey(value: string): value is RateKey {
  return (RATE_KEYS as readonly string[]).includes(value)
}

/** Một hệ số hợp lệ về MIỀN (server: 1..10). Dưới sàn luật vẫn hợp lệ, chỉ cảnh báo. */
export function isValidRate(value: number): boolean {
  return Number.isFinite(value) && value >= 1 && value <= 10
}

export function belowLegalFloor(key: RateKey, value: number): boolean {
  return value < LEGAL_FLOOR[key] - 1e-9
}

/** Khối giờ như backend trả trong `blocks` của một bản ghi. */
export interface TimeBlockJson {
  seq: number
  from_ts: string | null
  to_ts: string | null
  day_kind: string
  hour_kind: string
  is_ot: boolean
  coefficient: number
  hours: number
}

export type BlockLabelKey =
  | 'blockDay'
  | 'blockNight'
  | 'blockOt'
  | 'blockOtNight'
  | 'blockRest'
  | 'blockRestNight'
  | 'blockHoliday'
  | 'blockHolidayNight'

export function blockLabelKey(b: Pick<TimeBlockJson, 'day_kind' | 'hour_kind' | 'is_ot'>): BlockLabelKey {
  const night = b.hour_kind === 'night'
  if (b.day_kind === 'holiday') return night ? 'blockHolidayNight' : 'blockHoliday'
  if (b.day_kind === 'weekly_rest') return night ? 'blockRestNight' : 'blockRest'
  if (b.is_ot) return night ? 'blockOtNight' : 'blockOt'
  return night ? 'blockNight' : 'blockDay'
}

/**
 * Có gì đáng hiện không: nhiều khối, hoặc một khối hệ số ≠ 1. `flat` ⇒ một khối ×1 ⇒ `false`
 * — màn hình giống hệt hôm nay (REQ-1.1).
 */
export function hasBreakdown(blocks: readonly TimeBlockJson[] | null | undefined): boolean {
  if (!blocks || blocks.length === 0) return false
  if (blocks.length > 1) return true
  return Math.abs(Number(blocks[0].coefficient) - 1) > 1e-9
}

export interface BlockPart {
  hours: number
  labelKey: BlockLabelKey
  /** `null` khi hệ số = 1 — không in "×1" cho phần thường. */
  coefficient: number | null
}

/** Dữ liệu cho một dòng bóc tách; component ghép chữ qua `t(labelKey)` + format số theo locale. */
export function blockParts(blocks: readonly TimeBlockJson[]): BlockPart[] {
  return [...blocks]
    .sort((a, b) => a.seq - b.seq)
    .map((b) => ({
      hours: Number(b.hours),
      labelKey: blockLabelKey(b),
      coefficient: Math.abs(Number(b.coefficient) - 1) > 1e-9 ? Number(b.coefficient) : null,
    }))
}

export function formatCoefficient(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(value)
}

/** Dòng bóc tách theo K7: `4h ngày · 8h đêm ×1,3` — `label` là `t` của namespace `org`. */
export function blockSummary(
  blocks: readonly TimeBlockJson[],
  label: (key: BlockLabelKey) => string,
  locale: string,
): string {
  const hours = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  return blockParts(blocks)
    .map((p) => `${hours.format(p.hours)}h ${label(p.labelKey)}${p.coefficient === null ? '' : ` ×${formatCoefficient(p.coefficient, locale)}`}`)
    .join(' · ')
}
