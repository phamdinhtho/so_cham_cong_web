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

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * F-096 — ĐỘ DÀI CA đọc từ khung giờ, không từ `standard_hours`
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Một loại công mang **hai** con số độ dài mà không chỗ nào bắt chúng khớp:
 * `standard_hours` (đơn vị quy đổi ra công) và cặp `shift_start`/`shift_end`
 * (khung giờ thật). `work_type.service.ts` chỉ kiểm hai mốc có đi thành cặp
 * không, không kiểm chúng có khớp `standard_hours` không.
 *
 * 🔴 Hậu quả trước 05/09: ca `06:00→18:00` khai `standard_hours: 8` cho ra ước
 * tính tiền thiếu **4 giờ/ca**, và cảnh báo làm thêm thì im lặng — đúng ca dài
 * nhất là ca ít được cảnh báo nhất. Bảng lương thật thì tính theo giờ chấm
 * thật, nên hai màn hình nói hai con số khác nhau mà không ai báo lệch.
 */
describe('F-096 — độ dài ca lấy từ khung giờ', () => {
  const hourly = { id: 'm1', salary_model: 'HOURLY' as const, hourly_rate: 40_000 }
  const long = wt({ shift_start: '06:00', shift_end: '18:00', standard_hours: 8 })

  it('ước tính tiền dùng 12 giờ thật, không phải 8 giờ khai', () => {
    const r = projectedShiftCost({
      assignments: [shift()],
      workTypes: [long],
      members: [hourly],
      memberRates: [],
    })
    expect(r.total).toBe(12 * 40_000)
  })

  it('cảnh báo làm thêm nhìn thấy ca dài mà `standard_hours` giấu đi', () => {
    const warnings = shiftOtWarnings([shift()], [long], [hourly], 8)
    expect(warnings).toEqual([{ memberId: 'm1', date: '2026-09-07', plannedHours: 12 }])
  })

  it('ca QUA ĐÊM `22:00→06:00` là 8 giờ, không phải −16', () => {
    const r = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt({ shift_start: '22:00', shift_end: '06:00', standard_hours: 8 })],
      members: [hourly],
      memberRates: [],
    })
    expect(r.total).toBe(8 * 40_000)
  })

  /* Không khai khung giờ thì lùi về `standard_hours` — không bịa ra số nào. */
  it('không có khung giờ ⇒ vẫn dùng `standard_hours`', () => {
    const r = projectedShiftCost({
      assignments: [shift()],
      workTypes: [wt({ standard_hours: 8 })],
      members: [hourly],
      memberRates: [],
    })
    expect(r.total).toBe(8 * 40_000)
  })

  /*
   * ⚠️ Nhóm KHOÁN cố ý KHÔNG đổi: ở đó `standard_hours` là **đơn vị quy đổi**,
   * không phải thời lượng. Preset "Làm theo giờ" ship với `standard_hours: 1`,
   * nên đọc nó như số giờ là định giá lại tiền thật.
   */
  it('nhóm khoán KHÔNG bị ảnh hưởng bởi khung giờ', () => {
    const r = projectedShiftCost({
      assignments: [shift()],
      workTypes: [long],
      members: [{ id: 'm1' }],
      memberRates: [],
    })
    expect(r.total).toBe(300_000)
  })
})
