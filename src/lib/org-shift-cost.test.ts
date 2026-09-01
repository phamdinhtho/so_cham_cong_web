import { describe, expect, it } from 'vitest'
import { projectedShiftCost, shiftOtWarnings, type CostWorkType } from './org-shift-cost'
import type { ShiftAssignment } from './org-shifts'
import type { OrgWorkplaceRate } from './org-rates'

const wt = (over: Partial<CostWorkType> = {}): CostWorkType => ({
  id: 'wt1',
  coefficient: 1,
  standard_hours: 8,
  unit_rate: 300_000,
  ...over,
})

const shift = (over: Partial<ShiftAssignment> = {}): ShiftAssignment => ({
  id: 's1',
  member_id: 'm1',
  work_type_id: 'wt1',
  date: '2026-09-07',
  note: null,
  ...over,
})

const rate = (over: Partial<OrgWorkplaceRate> = {}): OrgWorkplaceRate => ({
  id: 'r1',
  workplace_id: null,
  work_type_id: 'wt1',
  member_id: 'm1',
  unit_rate: 250_000,
  ...over,
})

describe('projectedShiftCost', () => {
  it('khoán: công quy đổi × đơn giá chung của loại công', () => {
    // hệ số 1.5, xếp đủ giờ chuẩn ⇒ 1.5 công × 200k = 300k
    const result = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt({ coefficient: 1.5, unit_rate: 200_000 })],
      members: [{ id: 'm1' }],
      memberRates: [],
    })
    expect(result).toEqual({ total: 300_000, uncomputable: 0 })
  })

  it('đơn giá riêng theo người THẮNG đơn giá chung (thứ tự resolve_rate)', () => {
    const result = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt({ unit_rate: 300_000 })],
      members: [{ id: 'm1' }],
      memberRates: [rate({ unit_rate: 250_000 })],
    })
    expect(result.total).toBe(250_000)
  })

  it('đơn giá riêng = 0 là "làm không lương", KHÔNG rơi về đơn giá chung', () => {
    const result = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt({ unit_rate: 300_000 })],
      members: [{ id: 'm1' }],
      memberRates: [rate({ unit_rate: 0 })],
    })
    expect(result).toEqual({ total: 0, uncomputable: 0 })
  })

  it('lương giờ: standard_hours × hourly_rate, bỏ qua unit_rate của loại công', () => {
    const result = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt({ standard_hours: 6 })],
      members: [{ id: 'm1', salary_model: 'HOURLY', hourly_rate: 40_000 }],
      memberRates: [],
    })
    expect(result).toEqual({ total: 240_000, uncomputable: 0 })
  })

  it('lương tháng: bỏ qua HẲN — không vào tổng, không vào uncomputable', () => {
    const result = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt()],
      members: [{ id: 'm1', salary_model: 'MONTHLY' }],
      memberRates: [],
    })
    expect(result).toEqual({ total: 0, uncomputable: 0 })
  })

  it('không resolve được đơn giá (Quản lý bị strip / chưa khai) ⇒ uncomputable, không cộng 0', () => {
    const result = projectedShiftCost({
      assignments: [shift(), shift({ id: 's2', member_id: 'm2' })],
      workTypes: [wt({ unit_rate: undefined })],
      members: [{ id: 'm1' }, { id: 'm2' }],
      memberRates: [rate({ unit_rate: 100_000 })], // chỉ m1 có đơn giá riêng
    })
    expect(result).toEqual({ total: 100_000, uncomputable: 1 })
  })

  it('standard_hours = 0 (khoán lẫn lương giờ) và loại công mất ⇒ uncomputable', () => {
    const result = projectedShiftCost({
      assignments: [
        shift(), // khoán, wt hỏng
        shift({ id: 's2', member_id: 'm2' }), // lương giờ, wt hỏng
        shift({ id: 's3', work_type_id: 'wt-gone' }), // loại công không còn
      ],
      workTypes: [wt({ standard_hours: 0 })],
      members: [{ id: 'm1' }, { id: 'm2', salary_model: 'HOURLY', hourly_rate: 40_000 }],
      memberRates: [],
    })
    expect(result).toEqual({ total: 0, uncomputable: 3 })
  })

  it('thiếu hourly_rate (key biến mất) ⇒ uncomputable, không phải lương 0 đồng', () => {
    const result = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt()],
      members: [{ id: 'm1', salary_model: 'HOURLY' }],
      memberRates: [],
    })
    expect(result).toEqual({ total: 0, uncomputable: 1 })
  })
})

describe('shiftOtWarnings', () => {
  const hourly = { id: 'm1', salary_model: 'HOURLY' as const, hourly_rate: 40_000 }

  it('2 ca 6h cùng ngày = 12h > ngưỡng 8 ⇒ cảnh báo đúng (người, ngày)', () => {
    const warnings = shiftOtWarnings(
      [shift(), shift({ id: 's2', work_type_id: 'wt2' })],
      [wt({ standard_hours: 6 }), wt({ id: 'wt2', standard_hours: 6 })],
      [hourly],
      8,
    )
    expect(warnings).toEqual([{ memberId: 'm1', date: '2026-09-07', plannedHours: 12 }])
  })

  it('đúng bằng ngưỡng thì KHÔNG cảnh báo; khác ngày không cộng dồn', () => {
    const warnings = shiftOtWarnings(
      [shift(), shift({ id: 's2', date: '2026-09-08' })],
      [wt({ standard_hours: 8 })],
      [hourly],
      8,
    )
    expect(warnings).toEqual([])
  })

  it('nhóm khoán xếp 2 ca/ngày là chuyện thường — không cảnh báo', () => {
    const warnings = shiftOtWarnings(
      [shift(), shift({ id: 's2', work_type_id: 'wt2' })],
      [wt({ standard_hours: 8 }), wt({ id: 'wt2', standard_hours: 8 })],
      [{ id: 'm1' }],
      8,
    )
    expect(warnings).toEqual([])
  })

  it('sắp xếp ổn định theo (ngày, người)', () => {
    const warnings = shiftOtWarnings(
      [
        shift({ id: 'a', member_id: 'm2', date: '2026-09-09' }),
        shift({ id: 'b', member_id: 'm2', date: '2026-09-09', work_type_id: 'wt2' }),
        shift({ id: 'c', member_id: 'm1', date: '2026-09-08' }),
        shift({ id: 'd', member_id: 'm1', date: '2026-09-08', work_type_id: 'wt2' }),
      ],
      [wt({ standard_hours: 6 }), wt({ id: 'wt2', standard_hours: 6 })],
      [hourly, { ...hourly, id: 'm2' }],
      8,
    )
    expect(warnings.map((w) => `${w.date}|${w.memberId}`)).toEqual([
      '2026-09-08|m1',
      '2026-09-09|m2',
    ])
  })
})
