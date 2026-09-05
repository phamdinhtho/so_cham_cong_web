import { describe, expect, it } from 'vitest'
import {
  dayKindLabelKey,
  isDayKind,
  isoWeekday,
  normalizeRestDays,
  strongerDayKind,
} from './org-calendar'

describe('org-calendar — isoWeekday', () => {
  it('1 = Thứ Hai … 7 = Chủ nhật, khớp backend iso_weekday', () => {
    expect(isoWeekday('2026-09-05')).toBe(6) // Thứ Bảy
    expect(isoWeekday('2026-09-06')).toBe(7) // Chủ nhật
    expect(isoWeekday('2026-09-07')).toBe(1) // Thứ Hai
  })
})

describe('org-calendar — nhãn + chuẩn hoá', () => {
  it('dayKindLabelKey: normal không có nhãn, giá trị lạ không có nhãn', () => {
    expect(dayKindLabelKey('holiday')).toBe('dayKindHoliday')
    expect(dayKindLabelKey('weekly_rest')).toBe('dayKindWeeklyRest')
    expect(dayKindLabelKey('normal')).toBeNull()
    expect(dayKindLabelKey(undefined)).toBeNull()
    expect(dayKindLabelKey('festival')).toBeNull()
  })

  it('isDayKind chỉ nhận ba giá trị', () => {
    expect(isDayKind('holiday')).toBe(true)
    expect(isDayKind('HOLIDAY')).toBe(false)
    expect(isDayKind(null)).toBe(false)
  })

  it('normalizeRestDays: bỏ trùng, bỏ ngoài 1..7, sắp tăng', () => {
    expect(normalizeRestDays([7, 6, 7, 0, 8, 3.5])).toEqual([6, 7])
    expect(normalizeRestDays([])).toEqual([])
  })

  it('strongerDayKind: lễ thắng nghỉ tuần thắng thường (REQ-3.2)', () => {
    expect(strongerDayKind(undefined, 'normal')).toBe('normal')
    expect(strongerDayKind('normal', 'weekly_rest')).toBe('weekly_rest')
    expect(strongerDayKind('weekly_rest', 'holiday')).toBe('holiday')
    expect(strongerDayKind('holiday', 'normal')).toBe('holiday')
    expect(strongerDayKind(undefined, 'lạ')).toBeUndefined()
  })
})
