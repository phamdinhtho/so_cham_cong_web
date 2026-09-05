import { describe, expect, it } from 'vitest'
import {
  RATE_DEFAULTS,
  belowLegalFloor,
  blockLabelKey,
  blockParts,
  blockSummary,
  hasBreakdown,
  isValidRate,
  readRateScheme,
  readRates,
} from './org-rate-scheme'

const block = (over: Record<string, unknown>) => ({
  seq: 0,
  from_ts: null,
  to_ts: null,
  day_kind: 'normal',
  hour_kind: 'day',
  is_ot: false,
  coefficient: 1,
  hours: 8,
  ...over,
})

describe('org-rate-scheme — đọc cấu hình', () => {
  it('readRates: DECIMAL dạng string, cột vắng ⇒ mặc định luật', () => {
    const r = readRates({ rate_day_ot: '1.75', rate_holiday_day: 4 })
    expect(r.rate_day_ot).toBe(1.75)
    expect(r.rate_holiday_day).toBe(4)
    expect(r.rate_night_regular).toBe(RATE_DEFAULTS.rate_night_regular)
    expect(readRates(undefined)).toEqual(RATE_DEFAULTS)
  })
  it('readRateScheme: chỉ by_time là by_time, còn lại flat', () => {
    expect(readRateScheme({ rate_scheme: 'by_time' })).toBe('by_time')
    expect(readRateScheme({ rate_scheme: 'flat' })).toBe('flat')
    expect(readRateScheme({})).toBe('flat')
    expect(readRateScheme(null)).toBe('flat')
  })
  it('isValidRate 1..10; belowLegalFloor so với sàn', () => {
    expect(isValidRate(0.99)).toBe(false)
    expect(isValidRate(10)).toBe(true)
    expect(belowLegalFloor('rate_night_regular', 1.2)).toBe(true)
    expect(belowLegalFloor('rate_night_regular', 1.3)).toBe(false)
  })
})

describe('org-rate-scheme — bóc tách khối', () => {
  it('flat: một khối ×1 ⇒ không có gì để hiện', () => {
    expect(hasBreakdown([block({})])).toBe(false)
    expect(hasBreakdown([])).toBe(false)
    expect(hasBreakdown(undefined)).toBe(false)
  })
  it('nhiều khối hoặc hệ số ≠ 1 ⇒ hiện', () => {
    expect(hasBreakdown([block({ coefficient: 1.5 })])).toBe(true)
    expect(hasBreakdown([block({}), block({ seq: 1, is_ot: true, coefficient: 1.5, hours: 2 })])).toBe(true)
  })
  it('nhãn theo (loại ngày, loại giờ, làm thêm) — lễ và nghỉ tuần không cần is_ot', () => {
    expect(blockLabelKey(block({ day_kind: 'holiday', hour_kind: 'night' }))).toBe('blockHolidayNight')
    expect(blockLabelKey(block({ day_kind: 'weekly_rest' }))).toBe('blockRest')
    expect(blockLabelKey(block({ is_ot: true, hour_kind: 'night' }))).toBe('blockOtNight')
    expect(blockLabelKey(block({ hour_kind: 'night' }))).toBe('blockNight')
    expect(blockLabelKey(block({}))).toBe('blockDay')
  })
  it('blockSummary: sắp theo seq, ẩn ×1, format hệ số theo locale', () => {
    const labels: Record<string, string> = { blockDay: 'ngày', blockOtNight: 'làm thêm đêm', blockNight: 'đêm' }
    const line = blockSummary(
      [
        block({ seq: 1, hour_kind: 'night', is_ot: true, coefficient: 2, hours: 2 }),
        block({ seq: 0, hours: 8 }),
      ],
      (k) => labels[k] ?? k,
      'vi',
    )
    expect(line).toBe('8h ngày · 2h làm thêm đêm ×2,0')
    expect(blockParts([block({ coefficient: 1.3, hour_kind: 'night', hours: 1 })])[0]).toEqual({
      hours: 1,
      labelKey: 'blockNight',
      coefficient: 1.3,
    })
  })
})
