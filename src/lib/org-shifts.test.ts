import { describe, expect, it } from 'vitest'
import { addDays, expandLeaveDays, mondayOf, shiftReconcile, weekDates } from './org-shifts'

/**
 * O7 REQ-4 — đối chiếu theo NGÀY-NGƯỜI (REQ-4.1).
 *
 * 🔴 BỘ CA `shiftReconcile` LÀ BỘ CHUNG với
 * `so_cham_cong_app/test/core/utils/shift_reconcile_test.dart` — hai bản cài
 * đặt (TS + Dart) của CÙNG một công thức, không compiler nào bắt được chỗ
 * lệch. Thêm/sửa một ca ở đây thì phải thêm/sửa cả bên kia trong cùng một
 * lượt (tiền lệ `monthlySalaryIncome`). Tên ca giữ song song để đối chiếu mắt.
 */
describe('shiftReconcile', () => {
  const pair = (memberId: string, date: string) => ({ memberId, date })

  it('rong ca hai phia -> bon so 0', () => {
    expect(shiftReconcile([], [])).toEqual({
      scheduled: 0,
      worked: 0,
      absent: 0,
      unplanned: 0,
      onLeave: 0,
    })
  })

  it('xep va cham khop nhau -> worked, khong vang khong phat sinh', () => {
    expect(
      shiftReconcile(
        [pair('m1', '2026-08-03'), pair('m2', '2026-08-03')],
        [pair('m1', '2026-08-03'), pair('m2', '2026-08-03')],
      ),
    ).toEqual({ scheduled: 2, worked: 2, absent: 0, unplanned: 0, onLeave: 0 })
  })

  it('xep ma khong cham -> absent', () => {
    expect(
      shiftReconcile(
        [pair('m1', '2026-08-03'), pair('m1', '2026-08-04')],
        [pair('m1', '2026-08-03')],
      ),
    ).toEqual({ scheduled: 2, worked: 1, absent: 1, unplanned: 0, onLeave: 0 })
  })

  it('cham ma khong xep -> unplanned', () => {
    expect(
      shiftReconcile(
        [pair('m1', '2026-08-03')],
        [pair('m1', '2026-08-03'), pair('m2', '2026-08-03')],
      ),
    ).toEqual({ scheduled: 1, worked: 1, absent: 0, unplanned: 1, onLeave: 0 })
  })

  it('REQ-4.1: xep ca sang nhung cham ca toi van la CO DEN LAM — khong vua vang vua phat sinh', () => {
    // Hai ca xếp cùng ngày cùng người = MỘT ngày-người; một bản ghi bất kỳ
    // trong ngày đó làm ngày-người thành "worked".
    expect(
      shiftReconcile(
        [pair('m1', '2026-08-03'), pair('m1', '2026-08-03')],
        [pair('m1', '2026-08-03')],
      ),
    ).toEqual({ scheduled: 1, worked: 1, absent: 0, unplanned: 0, onLeave: 0 })
  })

  it('nhieu ban ghi cung ngay cung nguoi -> van mot ngay-nguoi', () => {
    expect(
      shiftReconcile([], [pair('m1', '2026-08-03'), pair('m1', '2026-08-03')]),
    ).toEqual({ scheduled: 0, worked: 0, absent: 0, unplanned: 1, onLeave: 0 })
  })

  it('cung ngay khac nguoi la hai ngay-nguoi doc lap', () => {
    expect(
      shiftReconcile(
        [pair('m1', '2026-08-03'), pair('m2', '2026-08-03')],
        [pair('m2', '2026-08-03'), pair('m3', '2026-08-03')],
      ),
    ).toEqual({ scheduled: 2, worked: 1, absent: 1, unplanned: 1, onLeave: 0 })
  })
})

describe('tuan helpers', () => {
  it('mondayOf: giua tuan, chinh thu Hai, va Chu nhat deu ve thu Hai do', () => {
    expect(mondayOf('2026-08-06')).toBe('2026-08-03') // thu Nam
    expect(mondayOf('2026-08-03')).toBe('2026-08-03') // thu Hai
    expect(mondayOf('2026-08-09')).toBe('2026-08-03') // Chu nhat thuoc tuan truoc do
  })

  it('addDays qua ranh thang va nam', () => {
    expect(addDays('2026-08-31', 1)).toBe('2026-09-01')
    expect(addDays('2026-12-29', 7)).toBe('2027-01-05')
    expect(addDays('2026-08-10', -7)).toBe('2026-08-03')
  })

  it('weekDates ra dung 7 ngay lien tiep', () => {
    expect(weekDates('2026-08-03')).toEqual([
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
      '2026-08-06',
      '2026-08-07',
      '2026-08-08',
      '2026-08-09',
    ])
  })
})

/*
 * 0.6 / `org_absence_precedence` REQ-1 — ca xếp là kế hoạch: người có đơn nghỉ đã duyệt
 * KHÔNG là "vắng"; ngày vừa có phép vừa có công là "đã làm" (thực tế thắng).
 */
describe('shiftReconcile — nghỉ có phép (0.6)', () => {
  const pair = (memberId: string, date: string) => ({ memberId, date })

  it('xếp + nghỉ đã duyệt, không công ⇒ onLeave, không vắng', () => {
    expect(
      shiftReconcile([pair('m1', '2026-08-03'), pair('m1', '2026-08-04')], [], [pair('m1', '2026-08-03')]),
    ).toEqual({ scheduled: 2, worked: 0, absent: 1, unplanned: 0, onLeave: 1 })
  })

  it('vừa nghỉ vừa có công ⇒ đã làm, không phải nghỉ có phép', () => {
    expect(
      shiftReconcile([pair('m1', '2026-08-03')], [pair('m1', '2026-08-03')], [pair('m1', '2026-08-03')]),
    ).toEqual({ scheduled: 1, worked: 1, absent: 0, unplanned: 0, onLeave: 0 })
  })

  it('không truyền leaveDays ⇒ hành vi cũ, onLeave 0', () => {
    expect(shiftReconcile([pair('m1', '2026-08-03')], [])).toEqual({
      scheduled: 1,
      worked: 0,
      absent: 1,
      unplanned: 0,
      onLeave: 0,
    })
  })
})

describe('expandLeaveDays', () => {
  it('chỉ đơn approved, cắt theo span, nở từng ngày', () => {
    const days = expandLeaveDays(
      [
        { status: 'approved', start_date: '2026-08-30', end_date: '2026-09-02', member: { id: 'm1' } },
        { status: 'pending', start_date: '2026-09-01', end_date: '2026-09-01', member: { id: 'm2' } },
      ],
      { start: '2026-09-01', end: '2026-09-30' },
    )
    expect(days).toEqual([
      { memberId: 'm1', date: '2026-09-01' },
      { memberId: 'm1', date: '2026-09-02' },
    ])
  })
})
