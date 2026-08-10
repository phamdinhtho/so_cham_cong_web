import { describe, expect, it } from 'vitest'
import { combineClock, formatShiftMinutes, hhmmFromIso, isNextDay, lateEarlyTotals } from './org-shift'
import type { OrgEntry } from './org-timesheet'
import { UNKNOWN_MEMBER_ROW_ID } from './org-timesheet'

const entry = (over: Partial<OrgEntry> = {}): OrgEntry => ({
  id: 'e1',
  date: '2026-08-04',
  hours: 8,
  work_type_id: 'wt',
  member_id: 'm1',
  workplace_id: null,
  status: 'approved',
  ...over,
})

describe('formatShiftMinutes', () => {
  it('dưới 60 phút: chỉ số phút', () => {
    expect(formatShiftMinutes(45)).toBe('45′')
    expect(formatShiftMinutes(0)).toBe('0′')
  })
  it('từ 60 phút: giờ + phút hai chữ số', () => {
    expect(formatShiftMinutes(65)).toBe('1g 05′')
    expect(formatShiftMinutes(120)).toBe('2g 00′')
  })
})

describe('hhmmFromIso / isNextDay', () => {
  it('đọc theo giờ VN, không theo UTC', () => {
    // 01:05 UTC = 08:05 VN
    expect(hhmmFromIso('2026-08-04T01:05:00.000Z')).toBe('08:05')
    expect(hhmmFromIso(null)).toBe('')
  })
  it('isNextDay: mốc ra sang ngày kế theo giờ VN (ca đêm)', () => {
    // 22:00 VN 04/08 vào — ra 06:00 VN 05/08 = 23:00Z 04/08
    expect(isNextDay('2026-08-04', '2026-08-04T23:00:00.000Z')).toBe(true)
    // ra 17:00 VN cùng ngày = 10:00Z
    expect(isNextDay('2026-08-04', '2026-08-04T10:00:00.000Z')).toBe(false)
    expect(isNextDay('2026-08-04', null)).toBe(false)
  })
})

describe('combineClock', () => {
  it("ghép ngày + 'HH:mm' giờ VN thành ISO UTC", () => {
    expect(combineClock('2026-08-04', '08:00')).toBe('2026-08-04T01:00:00.000Z')
  })
  it('nextDay: cộng đúng một ngày, kể cả qua cuối tháng', () => {
    expect(combineClock('2026-08-31', '06:00', true)).toBe('2026-08-31T23:00:00.000Z')
  })
})

describe('lateEarlyTotals', () => {
  it('cộng theo người, bỏ bản ghi đang mở, bỏ bản ghi không muộn/sớm', () => {
    const totals = lateEarlyTotals([
      entry({ id: 'a', late_minutes: 10, early_leave_minutes: 0 }),
      entry({ id: 'b', late_minutes: 5, early_leave_minutes: 30 }),
      entry({ id: 'c', member_id: 'm2', late_minutes: 7 }),
      // đang mở — server vẫn trả late_minutes nhưng KHÔNG được cộng (REQ-5)
      entry({ id: 'd', late_minutes: 99, is_open: true }),
      // kiểu tick — không có khung, không đóng góp
      entry({ id: 'e', member_id: 'm3' }),
    ])
    expect(totals.get('m1')).toEqual({ late: 15, early: 30 })
    expect(totals.get('m2')).toEqual({ late: 7, early: 0 })
    expect(totals.has('m3')).toBe(false)
  })

  it('bản ghi không rõ chủ gộp về UNKNOWN_MEMBER_ROW_ID, không biến mất', () => {
    const totals = lateEarlyTotals([entry({ member_id: null, late_minutes: 3 })])
    expect(totals.get(UNKNOWN_MEMBER_ROW_ID)).toEqual({ late: 3, early: 0 })
  })
})
