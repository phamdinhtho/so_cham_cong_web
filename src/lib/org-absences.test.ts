import { describe, expect, it } from 'vitest'

import type { OrgAbsence } from './org-absences'
import { deductedDayCount, groupAbsencesByMember, isDeductible } from './org-absences'
import { monthlySalaryIncome } from './stats'

/**
 * Test cho `org-absences.ts` — **đếm ngày vắng bị trừ lương** (O17 REQ-3).
 *
 * 🔴 Đây là **đầu vào** của `monthlySalaryIncome()`, nên đếm sai ở đây là **sai
 * tiền**, không phải sai hiển thị: mỗi ngày lệch bằng `lương cơ bản ÷ số ngày chuẩn`.
 * `stats.test.ts` đã khoá phép tính; file này khoá thứ nuôi nó.
 */

const absence = (over: Partial<OrgAbsence> = {}): OrgAbsence => ({
  id: 'a-1',
  member_id: 'm-1',
  date: '2026-07-10',
  reason: 'nghỉ không phép',
  ...over,
})

describe('groupAbsencesByMember', () => {
  it('gom theo người', () => {
    const byMember = groupAbsencesByMember([
      absence({ id: '1', member_id: 'm-1' }),
      absence({ id: '2', member_id: 'm-2' }),
      absence({ id: '3', member_id: 'm-1', date: '2026-07-11' }),
    ])
    expect(byMember.size).toBe(2)
    expect(byMember.get('m-1')).toHaveLength(2)
    expect(byMember.get('m-2')).toHaveLength(1)
  })

  it('sắp theo ngày TRONG hàm — danh sách này lên phiếu công, thứ tự phải ổn định', () => {
    const byMember = groupAbsencesByMember([
      absence({ id: '1', date: '2026-07-20' }),
      absence({ id: '2', date: '2026-07-05' }),
      absence({ id: '3', date: '2026-07-12' }),
    ])
    // Phiếu công là chứng từ hai bên ký — không để chỗ gọi tự lo thứ tự.
    expect(byMember.get('m-1')?.map((a) => a.date)).toEqual([
      '2026-07-05',
      '2026-07-12',
      '2026-07-20',
    ])
  })

  it('mảng rỗng → Map rỗng', () => {
    expect(groupAbsencesByMember([]).size).toBe(0)
  })
})

describe('deductedDayCount', () => {
  it('🔴 KHÔNG có hàng ⇒ ĐI LÀM ĐỦ — trả 0, không phải undefined', () => {
    /*
     * Điểm đảo chiều so với nhóm khoán. Với khoán, "không có bản ghi" = không làm =
     * không tiền. Với lương tháng, "không có hàng vắng" = đi làm đủ = ĐỦ LƯƠNG.
     * Nếu hàm này trả `undefined` thì `monthlySalaryIncome` nhận `NaN` và con số
     * lương biến mất — im lặng, đúng lớp lỗi mà O17 tồn tại để chặn.
     */
    const byMember = groupAbsencesByMember([absence({ member_id: 'm-1' })])
    expect(deductedDayCount(byMember, 'nguoi-khong-co-hang')).toBe(0)
    expect(deductedDayCount(new Map(), 'm-1')).toBe(0)
  })

  it('đếm đúng số hàng của người đó', () => {
    const byMember = groupAbsencesByMember([
      absence({ id: '1', member_id: 'm-1' }),
      absence({ id: '2', member_id: 'm-1', date: '2026-07-11' }),
      absence({ id: '3', member_id: 'm-2' }),
    ])
    expect(deductedDayCount(byMember, 'm-1')).toBe(2)
    expect(deductedDayCount(byMember, 'm-2')).toBe(1)
  })
})

describe('nối với monthlySalaryIncome — chứng minh sợi dây chạy được', () => {
  const BASE = 13_000_000
  const STANDARD = 26

  const incomeFor = (absences: OrgAbsence[], memberId: string) =>
    monthlySalaryIncome({
      baseSalary: BASE,
      deductedDays: deductedDayCount(groupAbsencesByMember(absences), memberId),
      standardWorkDays: STANDARD,
      // F-004 — bo ca nay khong quan ly moc: phu tron ky.
      memberDays: 31,
      periodDays: 31,
    })

  it('không hàng nào ⇒ ĐỦ lương', () => {
    expect(incomeFor([], 'm-1')).toBe(BASE)
  })

  it('2 hàng ⇒ trừ đúng 2 ngày', () => {
    const absences = [
      absence({ id: '1', member_id: 'm-1' }),
      absence({ id: '2', member_id: 'm-1', date: '2026-07-11' }),
    ]
    expect(incomeFor(absences, 'm-1')).toBe(12_000_000)
  })

  it('hàng của NGƯỜI KHÁC không trừ nhầm sang mình', () => {
    const absences = [absence({ id: '1', member_id: 'm-2' })]
    expect(incomeFor(absences, 'm-1')).toBe(BASE)
    expect(incomeFor(absences, 'm-2')).toBe(BASE - BASE / STANDARD)
  })
})

/*
 * 0.6 / `org_absence_precedence` REQ-2 — hàng vắng bị bản ghi công thay thế không trừ.
 * Cùng ba ca với backend `member_income` và app `deductedDaysIn` (BR-5). Web KHÔNG tự
 * suy luận: nó chỉ đọc `superseded_by_entry_id` do server tính.
 */
describe('isDeductible + deductedDayCount — bị thay thế (0.6)', () => {
  it('có superseded_by_entry_id ⇒ không trừ', () => {
    expect(isDeductible(absence({ superseded_by_entry_id: 'e-1' }))).toBe(false)
  })
  it('null / undefined (backend cũ) ⇒ vẫn trừ', () => {
    expect(isDeductible(absence({ superseded_by_entry_id: null }))).toBe(true)
    expect(isDeductible(absence())).toBe(true)
  })
  it('deductedDayCount bỏ hàng bị thay thế, giữ hàng còn lại', () => {
    const byMember = groupAbsencesByMember([
      absence({ id: 'a-1', date: '2026-07-10', superseded_by_entry_id: 'e-1' }),
      absence({ id: 'a-2', date: '2026-07-11' }),
    ])
    expect(deductedDayCount(byMember, 'm-1')).toBe(1)
  })
})
