import { describe, expect, it } from 'vitest'
import { hourlyIncome, monthlyPremium } from './stats'

describe('hourlyIncome — org_time_blocks REQ-2 / REQ-9.1', () => {
  const days = [
    { date: '2026-09-10', hours: 11, weighted_hours: 12.5 },
    { date: '2026-09-11', hours: 4, weighted_hours: null },
  ]
  it('flat (mặc định): giữ công thức O22 — ngưỡng 8h/ngày ×1.5, KHÔNG đọc weighted_hours', () => {
    expect(hourlyIncome({ entries: days, hourlyRate: 100_000, otThresholdHours: 8, otMultiplier: 1.5 })).toBe(
      8 * 100_000 + 3 * 100_000 * 1.5 + 4 * 100_000,
    )
  })
  it('by_time: Σ (weighted_hours ?? hours) × đơn giá; ca mở bỏ qua', () => {
    expect(
      hourlyIncome({
        entries: [...days, { date: '2026-09-12', hours: 0, is_open: true, weighted_hours: 9 }],
        hourlyRate: 100_000,
        otThresholdHours: 8,
        otMultiplier: 1.5,
        rateScheme: 'by_time',
      }),
    ).toBe(12.5 * 100_000 + 4 * 100_000)
  })
  it('đơn giá ≤ 0 ⇒ 0 ở cả hai chế độ', () => {
    expect(hourlyIncome({ entries: days, hourlyRate: 0, otThresholdHours: 8, otMultiplier: 1.5, rateScheme: 'by_time' })).toBe(0)
  })
})

describe('monthlyPremium — org_time_blocks REQ-9', () => {
  it('4,5 giờ × 10.400.000 ÷ 26 ÷ 8 = 225.000; 0 giờ ⇒ 0; lương ≤ 0 ⇒ 0', () => {
    expect(monthlyPremium({ baseSalary: 10_400_000, standardWorkDays: 26, premiumHours: 4.5 })).toBe(225_000)
    expect(monthlyPremium({ baseSalary: 10_400_000, standardWorkDays: 26, premiumHours: 0 })).toBe(0)
    expect(monthlyPremium({ baseSalary: null, standardWorkDays: 26, premiumHours: 4.5 })).toBe(0)
  })
})
