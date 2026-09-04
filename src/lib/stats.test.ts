import { describe, expect, it } from 'vitest'

import type { AdvanceDeduction, Allowance, DayOff, Entry, WorkType, WorkplaceRate } from './models'
import {
  allowanceDailyRate,
  allowancesForMember,
  buildRateLookup,
  computePeriodStats,
  hasCustomPayPeriod,
  isWithinSpan,
  monthSpanLabelParts,
  hourlyIncome,
  membershipWindow,
  monthlySalaryIncome,
  netIncomeFrom,
  parseAnchor,
  readMonthlyGoal,
  readPayPeriodEndDay,
  resolveMonthSpan,
  resolveUnitRate,
  shiftMonthSpan,
  spanDays,
  todayLocalIso,
  workUnitsFor,
} from './stats'

/**
 * Test cho `stats.ts` — **phép tính tiền** của cả chế độ Cá nhân lẫn Doanh nghiệp.
 *
 * Quy tắc khi thêm ca mới: mỗi chỗ docstring của `stats.ts` viết 🔴 *"đừng làm X"*
 * phải có một ca ở đây **chứng minh X sai**. Test khoá lại **ý định** — nếu không,
 * lần refactor sau sẽ "sửa cho gọn" đúng những nhánh cố ý bất đối xứng (xem cặp
 * `netIncomeFrom` cho số âm ↔ `monthlySalaryIncome` kẹp về 0).
 *
 * ⚠️ Không kiểm được ở đây: công thức bên `so_cham_cong_app` có còn khớp không.
 * `stats.ts` khai *"COPY 1:1 từ `stats_calculations.dart`"* nhưng không có gì so
 * hai bên — Dart đổi mà TS không đổi thì file này vẫn **xanh**.
 */

const workType = (over: Partial<WorkType> = {}): WorkType => ({
  id: 'wt-1',
  name: 'Công nhật',
  color_value: 0xff0000ff,
  coefficient: 1,
  icon_code_point: 0xe000,
  sort_order: 0,
  unit_rate: 300_000,
  standard_hours: 8,
  ...over,
})

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'e-1',
  work_type_id: 'wt-1',
  date: '2026-07-10',
  note: null,
  hours: 8,
  workplace_id: null,
  ...over,
})

const JULY: { start: string; end: string } = { start: '2026-07-01', end: '2026-07-31' }

describe('readPayPeriodEndDay', () => {
  it('vắng key → 0 (tháng dương lịch, đúng hành vi app khi chưa bật kỳ tuỳ chỉnh)', () => {
    expect(readPayPeriodEndDay([])).toBe(0)
    expect(readPayPeriodEndDay([{ key: 'monthly_goal', value: '26' }])).toBe(0)
  })

  it('đọc được số, và giá trị không parse được cũng về 0', () => {
    expect(readPayPeriodEndDay([{ key: 'pay_period_end_day', value: '25' }])).toBe(25)
    expect(readPayPeriodEndDay([{ key: 'pay_period_end_day', value: 'abc' }])).toBe(0)
  })
})

describe('readMonthlyGoal', () => {
  it('vắng / không hợp lệ / ≤ 0 → 26 (khớp `AppSettings.monthlyGoal` bên app)', () => {
    expect(readMonthlyGoal([])).toBe(26)
    expect(readMonthlyGoal([{ key: 'monthly_goal', value: 'abc' }])).toBe(26)
    expect(readMonthlyGoal([{ key: 'monthly_goal', value: '0' }])).toBe(26)
    expect(readMonthlyGoal([{ key: 'monthly_goal', value: '-5' }])).toBe(26)
  })

  it('đọc được số thật', () => {
    expect(readMonthlyGoal([{ key: 'monthly_goal', value: '22' }])).toBe(22)
    expect(readMonthlyGoal([{ key: 'monthly_goal', value: '24.5' }])).toBe(24.5)
  })
})

describe('hasCustomPayPeriod', () => {
  it('chỉ số nguyên 1..28 mới là kỳ tuỳ chỉnh (REQ-1.2 của `pay_period`)', () => {
    expect(hasCustomPayPeriod(0)).toBe(false)
    expect(hasCustomPayPeriod(1)).toBe(true)
    expect(hasCustomPayPeriod(28)).toBe(true)
    // 29..31 bị loại có chủ đích: tháng 2 không có ngày 29 mọi năm.
    expect(hasCustomPayPeriod(29)).toBe(false)
    expect(hasCustomPayPeriod(31)).toBe(false)
    expect(hasCustomPayPeriod(15.5)).toBe(false)
    expect(hasCustomPayPeriod(-1)).toBe(false)
  })
})

describe('resolveMonthSpan', () => {
  it('không có ngày chốt → tháng dương lịch, và ngày cuối tháng tự đúng', () => {
    expect(resolveMonthSpan(new Date(2026, 6, 15), 0)).toEqual(JULY)
    // Tháng 2 năm nhuận — `new Date(y, m + 1, 0)` phải ra 29, không phải 28.
    expect(resolveMonthSpan(new Date(2024, 1, 10), 0)).toEqual({
      start: '2024-02-01',
      end: '2024-02-29',
    })
  })

  it('ngày chốt 25: anchor TRƯỚC mốc thuộc kỳ đang chạy', () => {
    expect(resolveMonthSpan(new Date(2026, 6, 10), 25)).toEqual({
      start: '2026-06-26',
      end: '2026-07-25',
    })
  })

  it('ngày chốt 25: anchor ĐÚNG mốc vẫn thuộc kỳ đó (bao gồm cả 2 đầu)', () => {
    expect(resolveMonthSpan(new Date(2026, 6, 25), 25)).toEqual({
      start: '2026-06-26',
      end: '2026-07-25',
    })
  })

  it('ngày chốt 25: anchor SAU mốc nhảy sang kỳ kế', () => {
    expect(resolveMonthSpan(new Date(2026, 6, 26), 25)).toEqual({
      start: '2026-07-26',
      end: '2026-08-25',
    })
  })

  it('tràn năm: kỳ chốt ngày 25 tháng 12 vắt sang tháng 1', () => {
    expect(resolveMonthSpan(new Date(2026, 11, 30), 25)).toEqual({
      start: '2026-12-26',
      end: '2027-01-25',
    })
  })
})

describe('shiftMonthSpan', () => {
  it('lùi/tiến 1 kỳ với tháng dương lịch', () => {
    expect(shiftMonthSpan(JULY, 0, -1)).toEqual({ start: '2026-06-01', end: '2026-06-30' })
    expect(shiftMonthSpan(JULY, 0, 1)).toEqual({ start: '2026-08-01', end: '2026-08-31' })
  })

  it('lùi/tiến 1 kỳ với ngày chốt 25 — kỳ liền kề, không hở không chồng', () => {
    const span = resolveMonthSpan(new Date(2026, 6, 10), 25) // 26/06 → 25/07
    const prev = shiftMonthSpan(span, 25, -1)
    const next = shiftMonthSpan(span, 25, 1)
    expect(prev).toEqual({ start: '2026-05-26', end: '2026-06-25' })
    expect(next).toEqual({ start: '2026-07-26', end: '2026-08-25' })
    // Ràng buộc thật sự quan trọng: đi 1 kỳ rồi quay lại phải về đúng chỗ cũ.
    expect(shiftMonthSpan(next, 25, -1)).toEqual(span)
    expect(shiftMonthSpan(prev, 25, 1)).toEqual(span)
  })
})

describe('monthSpanLabelParts', () => {
  it('gọi tên kỳ theo tháng của ngày KẾT THÚC (REQ-2.1 của `pay_period`)', () => {
    // Kỳ 26/06 → 25/07 là "tháng 7", không phải "tháng 6".
    expect(monthSpanLabelParts({ start: '2026-06-26', end: '2026-07-25' })).toEqual({
      month: 7,
      year: 2026,
      startShort: '26/06',
      endShort: '25/07',
    })
  })

  it('kỳ vắt năm lấy năm của ngày kết thúc', () => {
    expect(monthSpanLabelParts({ start: '2026-12-26', end: '2027-01-25' })).toMatchObject({
      month: 1,
      year: 2027,
    })
  })
})

describe('parseAnchor', () => {
  it('parse `yyyy-MM-dd` theo giờ LOCAL — không lệch 1 ngày như `new Date(iso)`', () => {
    const d = parseAnchor('2026-07-10')
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 6, 10])
  })

  it.each([undefined, '', '10/07/2026', '2026-7-1'])(
    'thiếu / sai ĐỊNH DẠNG (%o) → hôm nay',
    (raw) => {
      const d = parseAnchor(raw)
      const [y, m, day] = todayLocalIso().split('-').map(Number)
      expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([y, m, day])
    },
  )

  /*
   * ⚠️ Đúng định dạng nhưng SAI NGÀY thì KHÔNG rơi về hôm nay — nó tràn.
   *
   * Regex `^\d{4}-\d{2}-\d{2}$` chỉ kiểm **hình dạng**; `new Date(y, m, d)` nhận
   * số ngoài biên rồi cộng dồn sang tháng/năm sau, và `getTime()` không `NaN` nên
   * nhánh fallback không chạy. `?anchor=2026-13-99` cho ra kỳ **tháng 4/2027**.
   *
   * Hai ca dưới đây ghi lại hành vi **đang chạy**, không phải hành vi mong muốn —
   * chúng ở đây để lần sửa sau là một thay đổi CÓ CHỦ ĐÍCH, không phải tình cờ.
   * Ảnh hưởng thật hạn chế: `anchor` tới từ URL người dùng tự gõ, hậu quả là xem
   * nhầm kỳ chứ không sai tiền của kỳ đang xem.
   */
  it('⚠️ đúng định dạng nhưng ngày KHÔNG TỒN TẠI → tràn, không rơi về hôm nay', () => {
    const d = parseAnchor('2026-13-99')
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2027, 4, 9])
  })

  it('⚠️ 31/02 tràn sang tháng 3', () => {
    const d = parseAnchor('2026-02-31')
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2026, 3, 3])
  })
})

describe('isWithinSpan', () => {
  it('bao gồm CẢ HAI đầu', () => {
    expect(isWithinSpan('2026-07-01', JULY)).toBe(true)
    expect(isWithinSpan('2026-07-31', JULY)).toBe(true)
    expect(isWithinSpan('2026-06-30', JULY)).toBe(false)
    expect(isWithinSpan('2026-08-01', JULY)).toBe(false)
  })
})

describe('spanDays', () => {
  it('tính cả 2 đầu', () => {
    expect(spanDays(JULY)).toBe(31)
    expect(spanDays({ start: '2026-07-10', end: '2026-07-10' })).toBe(1)
    expect(spanDays({ start: '2026-06-26', end: '2026-07-25' })).toBe(30)
  })

  it('tháng 2 năm nhuận', () => {
    expect(spanDays({ start: '2024-02-01', end: '2024-02-29' })).toBe(29)
  })
})

describe('buildRateLookup', () => {
  const rate = (over: Partial<WorkplaceRate>): WorkplaceRate => ({
    id: 'r-1',
    workplace_id: 'wp-1',
    work_type_id: 'wt-1',
    member_id: null,
    unit_rate: 420_000,
    ...over,
  })

  it('🔴 BỎ QUA dòng có `member_id` — đó là tầng đơn giá theo NGƯỜI của chế độ Tổ chức', () => {
    const map = buildRateLookup([rate({ member_id: 'm-1', unit_rate: 999_000 })])
    // Nếu lọt vào, đơn giá của một thành viên sẽ đè lên đơn giá Cá nhân của
    // chính người đang xem — sai tiền, không có gì kêu.
    expect(map.size).toBe(0)
  })

  it('giữ dòng cấp cá nhân, khoá theo cặp (nơi, loại công)', () => {
    const map = buildRateLookup([rate({}), rate({ id: 'r-2', work_type_id: 'wt-2', unit_rate: 0 })])
    expect(map.get('wp-1|wt-1')).toBe(420_000)
    expect(map.get('wp-1|wt-2')).toBe(0)
  })
})

describe('resolveUnitRate', () => {
  const wt = workType({ unit_rate: 300_000 })

  it('không gán nơi làm việc → đơn giá mặc định của loại công', () => {
    expect(resolveUnitRate(wt, null, new Map())).toBe(300_000)
  })

  it('có đơn giá riêng của cặp (nơi, loại công) → đơn giá riêng THẮNG', () => {
    expect(resolveUnitRate(wt, 'wp-1', new Map([['wp-1|wt-1', 420_000]]))).toBe(420_000)
  })

  it('gán nơi nhưng cặp đó không có đơn giá riêng → rơi về mặc định', () => {
    expect(resolveUnitRate(wt, 'wp-2', new Map([['wp-1|wt-1', 420_000]]))).toBe(300_000)
  })

  it('🔴 đơn giá riêng = 0 phải THẮNG mặc định (bẫy `override || unit_rate`)', () => {
    // 0 là khai thật: làm không lương / tình nguyện. Dùng truthiness ở đây sẽ âm
    // thầm trả 300.000 cho một buổi người dùng đã khai là không công.
    expect(resolveUnitRate(wt, 'wp-1', new Map([['wp-1|wt-1', 0]]))).toBe(0)
  })
})

describe('workUnitsFor', () => {
  it('công quy đổi = hệ số × (giờ / giờ chuẩn)', () => {
    expect(workUnitsFor({ coefficient: 1, standard_hours: 8 }, 8)).toBe(1)
    expect(workUnitsFor({ coefficient: 1, standard_hours: 8 }, 4)).toBe(0.5)
    expect(workUnitsFor({ coefficient: 1.5, standard_hours: 8 }, 8)).toBe(1.5)
  })

  it('🔴 `standard_hours ≤ 0` → `null`, KHÔNG phải 0', () => {
    // `null` = "không quy đổi được" nên nơi gọi bỏ qua bản ghi. Trả 0 sẽ khiến
    // bản ghi được tính là "đã quy đổi và bằng không" — hai chuyện khác nhau.
    // Backend cho phép `standard_hours ≥ 0` nên ca này xảy ra thật.
    expect(workUnitsFor({ coefficient: 1, standard_hours: 0 }, 8)).toBeNull()
    expect(workUnitsFor({ coefficient: 1, standard_hours: -1 }, 8)).toBeNull()
  })

  it('hệ số 0 vẫn quy đổi được và ra 0 — khác hẳn `null`', () => {
    expect(workUnitsFor({ coefficient: 0, standard_hours: 8 }, 8)).toBe(0)
  })
})

describe('netIncomeFrom', () => {
  it('cộng CẢ phụ cấp rồi mới trừ', () => {
    expect(
      netIncomeFrom({
        entriesIncome: 10_000_000,
        allowanceIncome: 1_500_000,
        totalAdvances: 3_000_000,
        totalDeductions: 500_000,
      }),
    ).toBe(8_000_000)
  })

  it('🔴 KHÔNG kẹp về 0 — ứng quá tay ra số ÂM và đó là giá trị hợp lệ', () => {
    // Số âm nghĩa là "thợ đang nợ lại chủ" — thông tin quan trọng nhất của kỳ đó
    // (REQ-3.1). `Math.max(0, …)` ở đây là giấu mất nó.
    expect(
      netIncomeFrom({
        entriesIncome: 1_000_000,
        allowanceIncome: 0,
        totalAdvances: 3_000_000,
        totalDeductions: 0,
      }),
    ).toBe(-2_000_000)
  })
})

describe('monthlySalaryIncome', () => {
  // Bảng ca lấy nguyên từ docstring của hàm — sửa hàm mà không sửa bảng ở cả
  // hai nơi thì một trong hai sẽ nói dối.
  it.each([
    { baseSalary: 13_000_000, standardWorkDays: 26, deductedDays: 2, expected: 12_000_000 },
    { baseSalary: 13_000_000, standardWorkDays: 26, deductedDays: 0, expected: 13_000_000 },
    { baseSalary: 13_000_000, standardWorkDays: 26, deductedDays: 26, expected: 0 },
    { baseSalary: 13_000_000, standardWorkDays: 26, deductedDays: 40, expected: 0 },
    { baseSalary: 13_000_000, standardWorkDays: 0, deductedDays: 2, expected: 13_000_000 },
    { baseSalary: 0, standardWorkDays: 26, deductedDays: 2, expected: 0 },
  ])(
    'lương $baseSalary / $standardWorkDays ngày chuẩn, vắng $deductedDays → $expected',
    ({ expected, ...input }) => {
      // F-004 — bang ca cu deu la PHU TRON KY; prorate co bang rieng o duoi.
      expect(monthlySalaryIncome({ ...input, memberDays: 31, periodDays: 31 })).toBe(expected)
    },
  )

  it('không hưởng lương tháng (`null`/`undefined`) → 0', () => {
    expect(monthlySalaryIncome({ baseSalary: null, deductedDays: 0, standardWorkDays: 26, memberDays: 31, periodDays: 31 })).toBe(0)
    expect(
      monthlySalaryIncome({ baseSalary: undefined, deductedDays: 0, standardWorkDays: 26, memberDays: 31, periodDays: 31 }),
    ).toBe(0)
  })

  it('🔴 `standardWorkDays = 0` KHÔNG được chia — `Infinity` sẽ chảy ra tận màn hình', () => {
    const out = monthlySalaryIncome({
      baseSalary: 13_000_000,
      deductedDays: 5,
      standardWorkDays: 0,
      // F-004 — ca cu = phu TRON ky (khong prorate), giu nguyen y nghia.
      memberDays: 31,
      periodDays: 31,
    })
    expect(Number.isFinite(out)).toBe(true)
    expect(out).toBe(13_000_000)
  })

  it('🔴 KẸP về 0 — ngược luật với `netIncomeFrom`, và đó là CỐ Ý', () => {
    // Vắng nhiều hơn số ngày chuẩn là chuyện có thật (nghỉ dài, vào làm giữa kỳ),
    // nhưng "người này nợ công ty tiền lương" là kết luận sản phẩm không được rút.
    // Ca này tồn tại để chặn việc "sửa cho đối xứng" với `netIncomeFrom`.
    expect(
      monthlySalaryIncome({ baseSalary: 13_000_000, deductedDays: 100, standardWorkDays: 26, memberDays: 31, periodDays: 31 }),
    ).toBe(0)
  })
})

/**
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 BỘ CA NÀY LÀ BẢN CHÉP CỦA `period_lock_salary.test.ts` BÊN BACKEND (O22)
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * `hourlyIncome()` có bản thứ hai — `hourly_income_for_span()` (khoá sổ chụp số ở
 * server). Hai repo, hai lần build độc lập, không compiler nào bắt được chỗ lệch.
 * Sửa hàm ở một bên ⇒ sửa hàm + bảng ca ở CẢ HAI bên trong cùng một lượt.
 */
describe('hourlyIncome', () => {
  const entry = (date: string, hours: number) => ({ date, hours })
  const config = { otThresholdHours: 8, otMultiplier: 1.5 }

  // Bảng ca lấy nguyên từ docstring của hàm (cả hai bên).
  it.each([
    {
      name: '[8] đủ giờ chuẩn',
      entries: [entry('2026-08-03', 8)],
      hourlyRate: 25_000,
      otThresholdHours: 8,
      otMultiplier: 1.5,
      expected: 200_000,
    },
    {
      name: '[5, 4] CÙNG ngày → 9h ⇒ 1h vượt (làm-thêm theo NGÀY, không theo bản ghi)',
      entries: [entry('2026-08-03', 5), entry('2026-08-03', 4)],
      hourlyRate: 25_000,
      otThresholdHours: 8,
      otMultiplier: 1.5,
      expected: 237_500,
    },
    {
      name: '[4] dưới ngưỡng',
      entries: [entry('2026-08-03', 4)],
      hourlyRate: 25_000,
      otThresholdHours: 8,
      otMultiplier: 1.5,
      expected: 100_000,
    },
    {
      name: '[10] hệ số 2',
      entries: [entry('2026-08-03', 10)],
      hourlyRate: 20_000,
      otThresholdHours: 8,
      otMultiplier: 2,
      expected: 240_000,
    },
    {
      name: 'ngưỡng 0 → MỌI giờ là làm-thêm',
      entries: [entry('2026-08-03', 3)],
      hourlyRate: 25_000,
      otThresholdHours: 0,
      otMultiplier: 1.5,
      expected: 112_500,
    },
  ])('$name → $expected', ({ entries, hourlyRate, otThresholdHours, otMultiplier, expected }) => {
    expect(hourlyIncome({ entries, hourlyRate, otThresholdHours, otMultiplier })).toBe(expected)
  })

  it('hai ngày KHÁC nhau không gộp giờ — 5h + 4h hai ngày đều dưới ngưỡng', () => {
    expect(
      hourlyIncome({
        entries: [entry('2026-08-03', 5), entry('2026-08-04', 4)],
        hourlyRate: 25_000,
        ...config,
      }),
    ).toBe(225_000)
  })

  it('không có đơn giá (`null`/`undefined`/`0` — gồm cả "không được xem") → 0', () => {
    const entries = [entry('2026-08-03', 8)]
    expect(hourlyIncome({ entries, hourlyRate: null, ...config })).toBe(0)
    expect(hourlyIncome({ entries, hourlyRate: undefined, ...config })).toBe(0)
    expect(hourlyIncome({ entries, hourlyRate: 0, ...config })).toBe(0)
  })

  it('🔴 bản ghi ĐANG MỞ (`is_open`) không đóng góp — chưa tan ca thì chưa có số', () => {
    expect(
      hourlyIncome({
        entries: [entry('2026-08-03', 8), { date: '2026-08-03', hours: 0, is_open: true }],
        hourlyRate: 25_000,
        ...config,
      }),
    ).toBe(200_000)
  })

  it('kỳ rỗng → 0', () => {
    expect(hourlyIncome({ entries: [], hourlyRate: 25_000, ...config })).toBe(0)
  })
})

describe('allowanceDailyRate', () => {
  it.each([
    { frequency: 'hour' as const, amount: 50_000, expected: 400_000 }, // × 8 giờ/ngày công chuẩn
    { frequency: 'day' as const, amount: 50_000, expected: 50_000 },
    { frequency: 'week' as const, amount: 700_000, expected: 100_000 }, // ÷ 7
    { frequency: 'month' as const, amount: 3_000_000, expected: 100_000 }, // ÷ 30
  ])('$frequency: $amount → $expected/ngày', ({ expected, ...allowance }) => {
    expect(allowanceDailyRate(allowance)).toBe(expected)
  })

  it('số tiền không hợp lệ → 0, không lan `NaN` ra tổng thu nhập', () => {
    expect(allowanceDailyRate({ amount: Number.NaN, frequency: 'day' })).toBe(0)
  })
})

describe('computePeriodStats', () => {
  const wt = workType({ unit_rate: 300_000 })

  it('lọc theo kỳ, đếm NGÀY KHÁC NHAU chứ không đếm số bản ghi', () => {
    const stats = computePeriodStats(
      [
        entry({ id: 'a', date: '2026-07-10', hours: 4 }),
        entry({ id: 'b', date: '2026-07-10', hours: 4 }), // cùng ngày
        entry({ id: 'c', date: '2026-06-30' }), // ngoài kỳ
      ],
      [wt],
      JULY,
    )
    expect(stats.entryCount).toBe(2)
    expect(stats.dayCount).toBe(1)
    expect(stats.totalHours).toBe(8)
    expect(stats.totalWorkUnits).toBe(1)
    expect(stats.entriesIncome).toBe(300_000)
  })

  it('loại công đã xoá mềm: vẫn tính GIỜ và NGÀY, không tính công và tiền', () => {
    const stats = computePeriodStats([entry({ work_type_id: 'đã-xoá' })], [wt], JULY)
    expect(stats.entryCount).toBe(1)
    expect(stats.dayCount).toBe(1)
    expect(stats.totalHours).toBe(8)
    expect(stats.totalWorkUnits).toBe(0)
    expect(stats.entriesIncome).toBe(0)
    expect(stats.breakdown).toEqual([])
  })

  it('`standard_hours = 0` bị bỏ qua thay vì làm tổng thành `NaN`/`Infinity`', () => {
    const stats = computePeriodStats([entry()], [workType({ standard_hours: 0 })], JULY)
    expect(stats.totalWorkUnits).toBe(0)
    expect(Number.isFinite(stats.entriesIncome)).toBe(true)
    expect(stats.entriesIncome).toBe(0)
  })

  it('🔴 phụ cấp phân bổ theo SỐ NGÀY CỦA KỲ, không theo số ngày có chấm công', () => {
    const allowances: Allowance[] = [
      { id: 'al-1', name: 'Ăn trưa', amount: 30_000, frequency: 'day', sort_order: 0 },
    ]
    const stats = computePeriodStats([entry()], [wt], JULY, [], allowances)
    // 1 ngày công, nhưng phụ cấp tính đủ 31 ngày — khoản định kỳ không gắn với
    // buổi làm nào. Bỏ tham số này = web hiện thu nhập THẤP HƠN app.
    expect(stats.allowanceIncome).toBe(30_000 * 31)
    expect(stats.entriesIncome).toBe(300_000)
    expect(stats.totalIncome).toBe(300_000 + 930_000)
  })

  it('🔴 `netIncome` phải gồm phụ cấp — đây là chỗ từng truyền nhầm biến cục bộ', () => {
    const allowances: Allowance[] = [
      { id: 'al-1', name: 'Xăng xe', amount: 3_000_000, frequency: 'month', sort_order: 0 },
    ]
    const advances: AdvanceDeduction[] = [
      { id: 'ad-1', date: '2026-07-05', amount: 1_000_000, type: 'advance', note: null },
    ]
    const stats = computePeriodStats([entry()], [wt], JULY, advances, allowances)
    expect(stats.allowanceIncome).toBe(100_000 * 31)
    expect(stats.netIncome).toBe(stats.entriesIncome + stats.allowanceIncome - 1_000_000)
    // Nếu truyền nhầm `totalIncome` cục bộ (chỉ phần bản ghi công) thì con số này
    // thiếu đúng 3.100.000 và không có gì báo lỗi.
    expect(stats.netIncome).not.toBe(stats.entriesIncome - 1_000_000)
  })

  it('tạm ứng / khoản trừ: chỉ trong kỳ, ép kiểu số, và `netIncome` âm được', () => {
    const items: AdvanceDeduction[] = [
      { id: '1', date: '2026-07-05', amount: 1_000_000, type: 'advance', note: null },
      // Backend đã từng trả FLOAT dạng chuỗi ở API khác — cộng chuỗi ra "1000500".
      {
        id: '2',
        date: '2026-07-06',
        amount: '500' as unknown as number,
        type: 'advance',
        note: null,
      },
      { id: '3', date: '2026-07-07', amount: 200_000, type: 'deduction', note: null },
      { id: '4', date: '2026-08-01', amount: 9_000_000, type: 'advance', note: null }, // ngoài kỳ
    ]
    const stats = computePeriodStats([entry()], [wt], JULY, items)
    expect(stats.totalAdvances).toBe(1_000_500)
    expect(stats.totalDeductions).toBe(200_000)
    expect(stats.netIncome).toBe(300_000 - 1_000_500 - 200_000)
    expect(stats.netIncome).toBeLessThan(0)
  })

  it('🔴 ngày nghỉ chỉ ĐẾM — không sinh công, không sinh thu nhập, không vào breakdown', () => {
    const dayOffs: DayOff[] = [
      { id: 'd-1', date: '2026-07-02', reason: 'sick', note: null },
      { id: 'd-2', date: '2026-07-03', reason: 'sick', note: null },
      { id: 'd-3', date: '2026-07-04', reason: 'holiday', note: null },
      { id: 'd-4', date: '2026-06-01', reason: 'leave', note: null }, // ngoài kỳ
    ]
    const stats = computePeriodStats([entry()], [wt], JULY, [], [], dayOffs)
    expect(stats.dayOffCount).toBe(3)
    expect(stats.dayOffByReason).toEqual({ sick: 2, holiday: 1 })
    // Chỉ lý do THỰC SỰ có trong kỳ — UI không phải hiện 5 dòng trong đó 4 dòng = 0.
    expect(stats.dayOffByReason.leave).toBeUndefined()
    expect(stats.totalWorkUnits).toBe(1)
    expect(stats.entriesIncome).toBe(300_000)
  })

  it('ngày vừa nghỉ vừa có chấm công: bản ghi công vẫn tính bình thường (REQ-5)', () => {
    const stats = computePeriodStats(
      [entry({ date: '2026-07-02', hours: 4 })],
      [wt],
      JULY,
      [],
      [],
      [{ id: 'd-1', date: '2026-07-02', reason: 'sick', note: null }],
    )
    expect(stats.dayOffCount).toBe(1)
    expect(stats.totalWorkUnits).toBe(0.5)
    expect(stats.entriesIncome).toBe(150_000)
  })

  it('🔴 đơn giá riêng của cặp (nơi, loại công) ĐÈ đơn giá mặc định', () => {
    const rates: WorkplaceRate[] = [
      {
        id: 'r-1',
        workplace_id: 'wp-1',
        work_type_id: 'wt-1',
        member_id: null,
        unit_rate: 420_000,
      },
    ]
    const stats = computePeriodStats(
      [entry({ workplace_id: 'wp-1' })],
      [wt],
      JULY,
      [],
      [],
      [],
      rates,
    )
    // Bỏ tham số `workplaceRates` là tính sai tiền MỌI buổi có gán nơi làm việc.
    expect(stats.entriesIncome).toBe(420_000)
  })

  it('bảng theo nơi làm việc RỖNG khi không buổi nào gán nơi', () => {
    const stats = computePeriodStats([entry({ workplace_id: null })], [wt], JULY)
    // Một bảng một dòng "không gán: 100%" là nhiễu, không phải thông tin.
    expect(stats.workplaceBreakdown).toEqual([])
  })

  it('có ≥1 buổi gán nơi thì nhóm "không gán" (`null`) vẫn phải hiện, không bị bỏ im', () => {
    const stats = computePeriodStats(
      [
        entry({ id: 'a', workplace_id: 'wp-1' }),
        entry({ id: 'b', date: '2026-07-11', workplace_id: null, hours: 4 }),
      ],
      [wt],
      JULY,
    )
    expect(stats.workplaceBreakdown.map((w) => w.workplaceId)).toEqual(['wp-1', null])
    expect(stats.workplaceBreakdown[1]).toMatchObject({ entryCount: 1, income: 150_000 })
  })

  it('breakdown theo loại công sắp giảm dần theo số công', () => {
    const wt2 = workType({ id: 'wt-2', name: 'Tăng ca', coefficient: 1.5, unit_rate: 400_000 })
    const stats = computePeriodStats(
      [
        entry({ id: 'a', work_type_id: 'wt-1', hours: 4 }), // 0.5 công
        entry({ id: 'b', work_type_id: 'wt-2', date: '2026-07-11' }), // 1.5 công
      ],
      [wt, wt2],
      JULY,
    )
    expect(stats.breakdown.map((b) => b.workType.id)).toEqual(['wt-2', 'wt-1'])
    expect(stats.breakdown[0]).toMatchObject({ workUnits: 1.5, income: 600_000 })
  })

  it('kỳ rỗng: mọi con số về 0, không `NaN`', () => {
    const stats = computePeriodStats([], [wt], JULY)
    expect(stats).toMatchObject({
      entryCount: 0,
      dayCount: 0,
      totalHours: 0,
      totalWorkUnits: 0,
      entriesIncome: 0,
      allowanceIncome: 0,
      totalIncome: 0,
      totalAdvances: 0,
      totalDeductions: 0,
      netIncome: 0,
      dayOffCount: 0,
    })
    expect(stats.breakdown).toEqual([])
    expect(stats.workplaceBreakdown).toEqual([])
  })
})

/*
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 `allowancesForMember` — LỌC PHỤ CẤP THEO NGƯỜI
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Thêm 2026-08-09 cùng bản vá một **lỗi sai số tiền có thật trong code đã ship**:
 * cả ba màn tính tiền (`/slip`, hồ sơ nhân sự, `/reconcile`) cộng **toàn bộ** phụ cấp
 * của tổ chức mà không lọc gì, nên một phụ cấp gắn `member_id` của **đúng một** nhân sự
 * vẫn được in lên phiếu công của **mọi** người.
 *
 * Đo trên UAT: khoản dư giống hệt nhau ở mọi nhân sự,
 * `(35.000 + 300.000/30 + 500.000/30) × 31 = 1.911.667` — trong đó 500.000 là phụ cấp
 * riêng của đúng một người. Triệu chứng: **`Thực nhận` > `Thu nhập gộp`** trên phiếu
 * công với *đã ứng = 0* và *khoản trừ = 0*.
 *
 * Hai giá trị của `member_id` là **hai ý khác nhau**, và test này khoá cả hai lại:
 * `null` = áp cho mọi người · có id = chỉ người đó.
 */
describe('allowancesForMember', () => {
  const shared = { id: 'a-shared', member_id: null, amount: 35_000, frequency: 'day' as const }
  const mine = { id: 'a-mine', member_id: 'me', amount: 500_000, frequency: 'month' as const }
  const theirs = { id: 'a-theirs', member_id: 'other', amount: 700_000, frequency: 'month' as const }

  it('`member_id = null` áp cho mọi người', () => {
    expect(allowancesForMember([shared], 'me').map((a) => a.id)).toEqual(['a-shared'])
    expect(allowancesForMember([shared], 'other').map((a) => a.id)).toEqual(['a-shared'])
  })

  it('phụ cấp của CHÍNH mình thì giữ', () => {
    expect(allowancesForMember([mine], 'me').map((a) => a.id)).toEqual(['a-mine'])
  })

  /*
   * 🔴 Ca đúng với lỗi đã xảy ra. Bỏ dòng lọc đi thì ca này đỏ — và nếu nó không đỏ,
   * nghĩa là bản vá không có tác dụng.
   */
  it('phụ cấp của NGƯỜI KHÁC thì BỎ', () => {
    expect(allowancesForMember([theirs], 'me')).toEqual([])
  })

  it('hỗn hợp: giữ dùng-chung + của mình, bỏ của người khác', () => {
    expect(allowancesForMember([shared, mine, theirs], 'me').map((a) => a.id)).toEqual([
      'a-shared',
      'a-mine',
    ])
  })

  /*
   * `undefined` = phụ cấp **cá nhân** (chế độ Cá nhân không có cột `member_id`) — chúng
   * vốn đã thuộc đúng một người, nên phải đi qua như dùng-chung, không bị lọc mất.
   */
  it('`member_id` vắng key (phụ cấp cá nhân) thì GIỮ', () => {
    const personal = { id: 'p1', amount: 100_000, frequency: 'month' as const }
    expect(allowancesForMember([personal], 'me').map((a) => a.id)).toEqual(['p1'])
  })

  it('danh sách rỗng -> rỗng', () => {
    expect(allowancesForMember([], 'me')).toEqual([])
  })
})

// ═════════════════════════════════════════════════════════════════════════════
// F-012 — bản ghi không quy đổi được phải được ĐẾM, không bỏ qua im lặng
//
// 🔴 Trước 2026-09-04 hai nhánh `continue` bỏ qua chúng mà không nói gì:
// `entryCount` + `totalHours` có đếm, `totalWorkUnits`/`entriesIncome` thì
// không. Người dùng nhìn "8 giờ / 0 đ" trên đúng trang mang đi đối soát.
// ═════════════════════════════════════════════════════════════════════════════

describe('computePeriodStats — unconvertibleCount (F-012)', () => {
  const span = { start: '2026-07-01', end: '2026-07-31' }
  const wt = (over: Partial<WorkType> = {}): WorkType =>
    ({
      id: 'wt-1',
      name: 'Công thường',
      coefficient: 1,
      standard_hours: 8,
      unit_rate: 300_000,
      is_delete: false,
      ...over,
    }) as WorkType
  const en = (over: Partial<Entry> = {}): Entry =>
    ({ id: 'e', date: '2026-07-01', hours: 8, work_type_id: 'wt-1', ...over }) as Entry

  const run = (entries: Entry[], workTypes: WorkType[]) =>
    computePeriodStats(entries, workTypes, span)

  it('loại công đã xoá (không có trong danh sách) -> đếm 1, KHÔNG vào tiền', () => {
    const s = run([en({ work_type_id: 'wt-da-xoa' })], [wt()])

    expect(s.unconvertibleCount).toBe(1)
    expect(s.totalHours).toBe(8) // giờ vẫn thật
    expect(s.totalWorkUnits).toBe(0)
    expect(s.entriesIncome).toBe(0)
  })

  it('standard_hours <= 0 -> cùng đếm vào đó', () => {
    const s = run([en()], [wt({ standard_hours: 0 })])

    expect(s.unconvertibleCount).toBe(1)
    expect(s.totalWorkUnits).toBe(0)
  })

  it('bản ghi bình thường -> 0, và tiền vẫn đúng', () => {
    const s = run([en()], [wt()])

    expect(s.unconvertibleCount).toBe(0)
    expect(s.entriesIncome).toBe(300_000)
  })

  it('trộn lẫn: chỉ đếm cái hỏng, cái lành vẫn ra tiền', () => {
    const s = run([en({ id: 'a' }), en({ id: 'b', work_type_id: 'mat-tieu' })], [wt()])

    expect(s.unconvertibleCount).toBe(1)
    expect(s.entryCount).toBe(2)
    expect(s.entriesIncome).toBe(300_000)
  })
})

// ═════════════════════════════════════════════════════════════════════════════
// F-004 — chia theo tỷ lệ khi vào làm / nghỉ việc GIỮA KỲ
//
// ⚠️ **BẢNG NÀY LÀ HỢP ĐỒNG BA REPO.** Cùng bộ ca tồn tại ở
// `so_cham_cong_backend/src/modules/attendance/period_lock/__tests__/period_lock_salary.test.ts`
// và `so_cham_cong_app/test/features/stats/org_salary_test.dart`.
// Không compiler nào bắt được chỗ lệch — sửa một bên thì sửa cả ba.
// ═════════════════════════════════════════════════════════════════════════════

describe('membershipWindow (F-004)', () => {
  const P = ['2026-08-01', '2026-08-31'] as const

  it.each([
    { name: 'không mốc nào', joined: null, left: null, days: 31 },
    { name: 'vào làm 20/08', joined: '2026-08-20', left: null, days: 12 },
    { name: 'nghỉ việc 10/08', joined: null, left: '2026-08-10', days: 10 },
    { name: 'vào 05 nghỉ 15', joined: '2026-08-05', left: '2026-08-15', days: 11 },
    { name: 'vào làm TRƯỚC kỳ', joined: '2026-07-01', left: null, days: 31 },
    { name: 'nghỉ việc SAU kỳ', joined: null, left: '2026-09-30', days: 31 },
    { name: '`undefined` hiểu như `null`', joined: undefined, left: undefined, days: 31 },
  ])('$name -> $days ngày', ({ joined, left, days }) => {
    const w = membershipWindow(P[0], P[1], joined, left)
    expect(w.memberDays).toBe(days)
    expect(w.periodDays).toBe(31)
  })

  /* 🔴 Chặn LƯƠNG ÂM in trên phiếu — kẹp ở cuối `monthlySalaryIncome` không cứu
     được, vì dòng "lương cơ bản kỳ này" được in riêng. */
  it.each([
    { name: 'nghỉ việc TRƯỚC kỳ', joined: null, left: '2026-07-20' },
    { name: 'vào làm SAU kỳ', joined: '2026-09-10', left: null },
  ])('$name -> kẹp về 0', ({ joined, left }) => {
    expect(membershipWindow(P[0], P[1], joined, left).memberDays).toBe(0)
  })

  it('chuỗi có phần giờ không làm ra NaN', () => {
    expect(membershipWindow(P[0], P[1], '2026-08-20T00:00:00.000Z', null).memberDays).toBe(12)
  })
})

describe('monthlySalaryIncome — prorate (F-004)', () => {
  const base = { baseSalary: 13_000_000, standardWorkDays: 26, periodDays: 31 }

  it.each([
    { name: '(a) vào làm 20/08', memberDays: 12, deductedDays: 0, expected: 5_032_258.064516129 },
    { name: '(b) nghỉ việc 10/08', memberDays: 10, deductedDays: 0, expected: 4_193_548.387096774 },
    { name: '(c) trọn kỳ', memberDays: 31, deductedDays: 0, expected: 13_000_000 },
    { name: '(d) vào 20/08 + 2 vắng', memberDays: 12, deductedDays: 2, expected: 4_032_258.064516129 },
    { name: 'kẹp: 12 ngày + 11 vắng', memberDays: 12, deductedDays: 11, expected: 0 },
  ])('$name -> $expected', ({ memberDays, deductedDays, expected }) => {
    expect(monthlySalaryIncome({ ...base, memberDays, deductedDays })).toBeCloseTo(expected, 6)
  })

  /* 🔴 Đơn giá ngày vắng tính trên lương GỐC, không trên lương đã prorate —
     chia lại lần hai là trừ thiếu tiền. */
  it('đơn giá ngày vắng tính trên lương GỐC', () => {
    expect(monthlySalaryIncome({ ...base, memberDays: 12, deductedDays: 1 })).toBeCloseTo(
      5_032_258.064516129 - 500_000,
      6,
    )
  })

  it('phủ trọn kỳ ra số BIT-IDENTICAL với không prorate', () => {
    expect(monthlySalaryIncome({ ...base, memberDays: 31, deductedDays: 3 })).toBe(
      13_000_000 - 3 * (13_000_000 / 26),
    )
  })
})
