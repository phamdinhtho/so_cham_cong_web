import { describe, expect, it } from 'vitest'

import type { AdvanceDeduction, Allowance, Entry, WorkType } from './models'
import {
  advanceDeductionOverlapsSpan,
  computePeriodStats,
  deductionAmountsInSpan,
  deductionRuleLabel,
} from './stats'

/**
 * Khoản trừ theo % và theo ngày — `specs/advance_deduction/` REQ-10.
 *
 * 🔴 CÙNG BẢNG CA với `so_cham_cong_app/test/features/stats/deduction_amounts_test.dart`
 * (đó là bản gốc). Sửa một ca ở đây thì sửa cả bên kia, nếu không app và web cho Thực nhận
 * khác nhau cho cùng một tài khoản.
 *
 * Dữ liệu: tháng 10/2026 (31 ngày), 400.000/công. Có công ngày 1, 2, 3 (8 giờ) và ngày 5
 * (4 giờ = 200.000). Phụ cấp 30.000/ngày.
 *   thu nhập từ công = 1.400.000 · phụ cấp cả kỳ = 930.000 · thu nhập gộp = 2.330.000
 *   thu nhập ngày 1,2,3 = 430.000 mỗi ngày · ngày 5 = 230.000
 */

const OCT = { start: '2026-10-01', end: '2026-10-31' }

const wt: WorkType = {
  id: 'wt-1',
  name: 'Công nhật',
  color_value: 0xff0000ff,
  coefficient: 1,
  icon_code_point: 0xe000,
  sort_order: 0,
  unit_rate: 400_000,
  standard_hours: 8,
}

const lunch: Allowance = {
  id: 'al-1',
  name: 'Ăn trưa',
  amount: 30_000,
  frequency: 'day',
  sort_order: 0,
}

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'e-1',
  work_type_id: 'wt-1',
  date: '2026-10-01',
  note: null,
  hours: 8,
  workplace_id: null,
  ...over,
})

const entries: Entry[] = [
  entry({ id: 'e1', date: '2026-10-01' }),
  entry({ id: 'e2', date: '2026-10-02' }),
  entry({ id: 'e3', date: '2026-10-03' }),
  entry({ id: 'e5', date: '2026-10-05', hours: 4 }),
]

const ad = (over: Partial<AdvanceDeduction> = {}): AdvanceDeduction => ({
  id: 'ad-1',
  date: '2026-10-10',
  amount: 0,
  type: 'deduction',
  note: null,
  ...over,
})

const amountOf = (
  item: AdvanceDeduction,
  over: { entries?: Entry[]; allowances?: Allowance[] } = {},
): number =>
  deductionAmountsInSpan({
    items: [item],
    span: OCT,
    entries: over.entries ?? entries,
    workTypes: [wt],
    workplaceRates: [],
    allowances: over.allowances ?? [lunch],
  })[item.id]

describe('deductionAmountsInSpan — tiền × theo kỳ (hành vi cũ)', () => {
  it('ngày trong kỳ → đúng amount', () => {
    expect(amountOf(ad({ amount: 50_000 }))).toBe(50_000)
  })
  it('ngày ngoài kỳ → 0', () => {
    expect(amountOf(ad({ date: '2026-09-30', amount: 50_000 }))).toBe(0)
    expect(amountOf(ad({ date: '2026-11-01', amount: 50_000 }))).toBe(0)
  })
  it('Tạm ứng giữ tiền × theo kỳ', () => {
    expect(amountOf(ad({ type: 'advance', amount: 70_000 }))).toBe(70_000)
  })
})

describe('deductionAmountsInSpan — % × theo kỳ', () => {
  it('2% thu nhập gộp kỳ = 46.600', () => {
    expect(amountOf(ad({ value_mode: 'percent', percent: 2 }))).toBeCloseTo(46_600, 3)
  })
  it('ngày của mục ngoài kỳ → 0', () => {
    expect(amountOf(ad({ date: '2026-09-10', value_mode: 'percent', percent: 2 }))).toBe(0)
  })
  it('kỳ chưa có thu nhập → 0 (EC-03)', () => {
    expect(
      amountOf(ad({ value_mode: 'percent', percent: 2 }), { entries: [], allowances: [] }),
    ).toBe(0)
  })
  it('chấm thêm công thì số tiền tăng theo, mục không cần sửa (AC-P8-09)', () => {
    const more = [...entries, entry({ id: 'e9', date: '2026-10-06' })]
    expect(amountOf(ad({ value_mode: 'percent', percent: 2 }), { entries: more })).toBeCloseTo(
      0.02 * (2_330_000 + 400_000),
      3,
    )
  })
})

describe('deductionAmountsInSpan — tiền × theo ngày', () => {
  it('không end_date: mỗi ngày có công từ ngày bắt đầu (2, 3, 5) → 60.000', () => {
    expect(amountOf(ad({ date: '2026-10-02', amount: 20_000, scope: 'daily' }))).toBe(60_000)
  })
  it('end_date cắt đúng: 2..3 → 40.000', () => {
    expect(
      amountOf(ad({ date: '2026-10-02', amount: 20_000, scope: 'daily', end_date: '2026-10-03' })),
    ).toBe(40_000)
  })
  it('bắt đầu ở kỳ trước vẫn trừ ở kỳ này (4 ngày có công)', () => {
    expect(amountOf(ad({ date: '2026-09-20', amount: 20_000, scope: 'daily' }))).toBe(80_000)
  })
  it('ngày không có công không bị trừ', () => {
    expect(
      amountOf(ad({ date: '2026-10-04', amount: 20_000, scope: 'daily', end_date: '2026-10-04' })),
    ).toBe(0)
  })
  it('end_date trước kỳ hoặc bắt đầu sau kỳ → 0', () => {
    expect(
      amountOf(ad({ date: '2026-09-01', amount: 20_000, scope: 'daily', end_date: '2026-09-30' })),
    ).toBe(0)
    expect(amountOf(ad({ date: '2026-11-02', amount: 20_000, scope: 'daily' }))).toBe(0)
  })
})

describe('deductionAmountsInSpan — % × theo ngày', () => {
  it('10% từ 1/10: (430k × 3 + 230k) × 10% = 152.000', () => {
    expect(
      amountOf(ad({ date: '2026-10-01', value_mode: 'percent', percent: 10, scope: 'daily' })),
    ).toBeCloseTo(152_000, 3)
  })
  it('khoảng không có công → 0', () => {
    expect(
      amountOf(
        ad({
          date: '2026-10-06',
          value_mode: 'percent',
          percent: 10,
          scope: 'daily',
          end_date: '2026-10-31',
        }),
      ),
    ).toBe(0)
  })
  it('phụ cấp vào cơ sở của TỪNG NGÀY: không phụ cấp → 140.000', () => {
    expect(
      amountOf(ad({ date: '2026-10-01', value_mode: 'percent', percent: 10, scope: 'daily' }), {
        allowances: [],
      }),
    ).toBeCloseTo(140_000, 3)
  })
})

describe('deductionAmountsInSpan — gắn nơi làm việc', () => {
  const mixed = [
    entry({ id: 'm1', date: '2026-10-01', workplace_id: 'wp-7' }),
    entry({ id: 'm2', date: '2026-10-02', workplace_id: 'wp-9' }),
  ]
  it('mục gắn nơi chỉ lấy cơ sở từ bản ghi của nơi đó (phụ cấp không gắn nơi bị loại)', () => {
    expect(
      amountOf(ad({ value_mode: 'percent', percent: 10, workplace_id: 'wp-7' }), {
        entries: mixed,
      }),
    ).toBeCloseTo(40_000, 3)
  })
})

describe('khớp màn Thống kê (parity)', () => {
  it('100% × theo kỳ == totalIncome', () => {
    const all = ad({ value_mode: 'percent', percent: 100 })
    const stats = computePeriodStats(entries, [wt], OCT, [], [lunch])
    expect(stats.totalIncome).toBe(2_330_000)
    expect(amountOf(all)).toBeCloseTo(stats.totalIncome, 3)
  })

  it('totalDeductions khớp tổng deductionById; Thực nhận trừ đúng', () => {
    const items = [
      ad({ id: '1', amount: 50_000 }),
      ad({ id: '2', value_mode: 'percent', percent: 2 }),
      ad({ id: '3', date: '2026-10-02', amount: 20_000, scope: 'daily' }),
      ad({ id: '4', date: '2026-10-01', value_mode: 'percent', percent: 10, scope: 'daily' }),
      ad({ id: '5', type: 'advance', amount: 100_000 }),
    ]
    const stats = computePeriodStats(entries, [wt], OCT, items, [lunch])
    // 50.000 + 46.600 + 60.000 + 152.000
    expect(stats.totalDeductions).toBeCloseTo(308_600, 3)
    expect(stats.totalAdvances).toBe(100_000)
    expect(stats.netIncome).toBeCloseTo(2_330_000 - 308_600 - 100_000, 3)
    const sum = ['1', '2', '3', '4'].reduce((s, id) => s + stats.deductionById[id], 0)
    expect(stats.totalDeductions).toBeCloseTo(sum, 3)
  })

  it('mục theo ngày bắt đầu tháng trước vẫn vào Thực nhận tháng này', () => {
    const items = [ad({ date: '2026-09-20', amount: 20_000, scope: 'daily' })]
    expect(computePeriodStats(entries, [wt], OCT, items, [lunch]).totalDeductions).toBe(80_000)
  })

  it('amount dạng chuỗi (backend trả FLOAT dạng chuỗi) vẫn cộng đúng', () => {
    const item = ad({ amount: '50000' as unknown as number })
    expect(amountOf(item)).toBe(50_000)
  })
})

describe('advanceDeductionOverlapsSpan', () => {
  it('theo kỳ: chỉ khi ngày nằm trong kỳ', () => {
    expect(advanceDeductionOverlapsSpan(ad({ date: '2026-10-01' }), OCT)).toBe(true)
    expect(advanceDeductionOverlapsSpan(ad({ date: '2026-10-31' }), OCT)).toBe(true)
    expect(advanceDeductionOverlapsSpan(ad({ date: '2026-09-30' }), OCT)).toBe(false)
    expect(advanceDeductionOverlapsSpan(ad({ date: '2026-11-01' }), OCT)).toBe(false)
  })
  it('theo ngày: giao khoảng', () => {
    expect(advanceDeductionOverlapsSpan(ad({ date: '2026-09-01', scope: 'daily' }), OCT)).toBe(true)
    expect(
      advanceDeductionOverlapsSpan(
        ad({ date: '2026-09-01', scope: 'daily', end_date: '2026-10-01' }),
        OCT,
      ),
    ).toBe(true)
    expect(
      advanceDeductionOverlapsSpan(
        ad({ date: '2026-09-01', scope: 'daily', end_date: '2026-09-30' }),
        OCT,
      ),
    ).toBe(false)
    expect(advanceDeductionOverlapsSpan(ad({ date: '2026-11-01', scope: 'daily' }), OCT)).toBe(
      false,
    )
  })
})

describe('deductionRuleLabel', () => {
  const fmt = {
    percent: (v: string) => `${v}%`,
    dailyPercent: (v: string) => `${v}%/ngày`,
    dailyAmount: (v: string) => `${v}/ngày`,
    rangeFromTo: (a: string, b: string) => `${a} → ${b}`,
    rangeFrom: (a: string) => `từ ${a}`,
    percentText: (n: number) => String(n),
    moneyText: (n: number) => `${n}đ`,
    date: (iso: string) => iso,
  }
  const base = ad({ date: '2026-10-01' })

  it('tiền × theo kỳ → null (hành vi cũ, không cần nhãn)', () => {
    expect(deductionRuleLabel({ ...base, amount: 5 }, fmt)).toBeNull()
  })
  it('% × theo kỳ', () => {
    expect(deductionRuleLabel({ ...base, value_mode: 'percent', percent: 2 }, fmt)).toBe('2%')
  })
  it('% × theo ngày, có và không end_date', () => {
    const d = { ...base, value_mode: 'percent' as const, percent: 10, scope: 'daily' as const }
    expect(deductionRuleLabel(d, fmt)).toBe('10%/ngày · từ 2026-10-01')
    expect(deductionRuleLabel({ ...d, end_date: '2026-10-31' }, fmt)).toBe(
      '10%/ngày · 2026-10-01 → 2026-10-31',
    )
  })
  it('tiền × theo ngày', () => {
    expect(deductionRuleLabel({ ...base, amount: 20000, scope: 'daily' }, fmt)).toBe(
      '20000đ/ngày · từ 2026-10-01',
    )
  })
})
