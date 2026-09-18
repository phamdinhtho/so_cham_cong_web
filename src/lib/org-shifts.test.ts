import { describe, expect, it } from 'vitest'
import {
  addDays,
  expandLeaveDays,
  isoWeekday,
  isRepeating,
  mondayOf,
  needsScopeChoice,
  shiftHours,
  shiftHoursCreatePayload,
  shiftReconcile,
  shiftStaffing,
  weekDates,
} from './org-shifts'

/**
 * O7 REQ-4 — đối chiếu theo NGÀY-NGƯỜI (REQ-4.1).
 *
 * 🔴 BỘ CA `shiftReconcile` LÀ BỘ CHUNG với
 * `so_cham_cong_app/test/core/utils/shift_reconcile_test.dart` — hai bản cài
 * đặt (TS + Dart) của CÙNG một công thức, không compiler nào bắt được chỗ
 * lệch. Thêm/sửa một ca ở đây thì phải thêm/sửa cả bên kia trong cùng một
 * lượt (tiền lệ `monthlySalaryIncome`). Tên ca giữ song song để đối chiếu mắt.
 */
describe('shiftHours — O7 vòng 4 REQ-25', () => {
  const wt = { shift_start: '07:00', shift_end: '11:30' }

  it('giờ riêng của buổi thắng khung giờ mẫu ca', () => {
    expect(shiftHours({ start_time: '06:00', end_time: '10:00' }, wt)).toBe('06:00–10:00')
  })

  it('buổi không có giờ riêng thì lấy khung giờ mẫu ca', () => {
    expect(shiftHours({ start_time: null, end_time: null }, wt)).toBe('07:00–11:30')
  })

  it('không bên nào có giờ -> null, không in dấu gạch trống', () => {
    expect(shiftHours({ start_time: null, end_time: null }, { shift_start: null, shift_end: null })).toBeNull()
    expect(shiftHours({ start_time: null, end_time: null })).toBeNull()
  })
})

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

/*
 * O7 vòng 3 REQ-14/17 + vòng 3b REQ-21 — buổi ca không gán ai.
 * 🔴 BỘ CA CHUNG với `shift_reconcile_test.dart` (nhóm "buoi ca khong gan ai") — cùng tên, cùng dữ liệu.
 */
describe('shiftReconcile — buoi ca khong gan ai (vong 3)', () => {
  const slot = (id: string, workplaceId: string | null = null) => ({
    id,
    date: '2026-09-21',
    workTypeId: 'wt-a',
    workplaceId,
  })
  const entry = (memberId: string, extra: Record<string, unknown> = {}) => ({
    memberId,
    date: '2026-09-21',
    workTypeId: 'wt-a',
    workplaceId: 'wp-1',
    ...extra,
  })

  it('vao buoi khong gan ai -> dung ke hoach, khong phat sinh', () => {
    expect(shiftReconcile([], [entry('m1')], [], [slot('s1')])).toEqual({
      scheduled: 0, worked: 0, absent: 0, unplanned: 0, onLeave: 0,
    })
  })

  it('buoi gan chi nhanh khac -> van phat sinh', () => {
    expect(shiftReconcile([], [entry('m1')], [], [slot('s1', 'wp-2')]).unplanned).toBe(1)
  })

  it('buoi khong gan chi nhanh khop moi chi nhanh', () => {
    expect(shiftReconcile([], [entry('m1', { workplaceId: 'wp-9' })], [], [slot('s1', null)]).unplanned).toBe(0)
  })

  it('nguoi co ca xep giu luat cu (worked, khong nhan doi)', () => {
    expect(
      shiftReconcile([{ memberId: 'm1', date: '2026-09-21' }], [entry('m1')], [], [slot('s1')]),
    ).toEqual({ scheduled: 1, worked: 1, absent: 0, unplanned: 0, onLeave: 0 })
  })

  it('shift_id cua buoi khong gan ai -> dung ke hoach du khac mau ca', () => {
    expect(
      shiftReconcile([], [entry('m1', { workTypeId: 'wt-z', shiftId: 's1' })], [], [slot('s1')]).unplanned,
    ).toBe(0)
  })

  it('shift_id cua buoi CO nguoi gan (khong nam trong openShifts) -> phat sinh', () => {
    expect(shiftReconcile([], [entry('m1', { shiftId: 's-assigned' })], [], [slot('s1')]).unplanned).toBe(1)
  })
})

describe('isoWeekday / needsScopeChoice / shiftStaffing', () => {
  it('Chu nhat = 7, thu Hai = 1', () => {
    expect(isoWeekday('2026-09-20')).toBe(7)
    expect(isoWeekday('2026-09-21')).toBe(1)
  })

  it('chi buoi thuoc chuoi moi hoi pham vi', () => {
    expect(needsScopeChoice({ series_id: 'se-1' })).toBe(true)
    expect(needsScopeChoice({ series_id: null })).toBe(false)
  })

  it('dem nguoi KHAC NHAU vao buoi, shift_id thang khop suy doan', () => {
    const s1 = { id: 's1', date: '2026-09-21', workTypeId: 'wt-a', workplaceId: null }
    expect(
      shiftStaffing(s1, [
        { memberId: 'm1', date: '2026-09-21', workTypeId: 'wt-a' },
        { memberId: 'm1', date: '2026-09-21', workTypeId: 'wt-a' },
        { memberId: 'm2', date: '2026-09-21', workTypeId: 'wt-x', shiftId: 's1' },
        { memberId: 'm3', date: '2026-09-21', workTypeId: 'wt-a', shiftId: 's-other' },
      ]),
    ).toBe(2)
  })
})

describe('isRepeating', () => {
  const base = { series_id: 'se-1', date: '2026-10-12' }
  it('buoi cuoi cua chuoi da tat lap -> khong con lap', () => {
    expect(isRepeating({ ...base, repeat: { weekdays: [1], end_date: '2026-10-12' } })).toBe(false)
  })
  it('chuoi khong ngay ket thuc hoac ket thuc sau buoi -> con lap', () => {
    expect(isRepeating({ ...base, repeat: { weekdays: [1], end_date: null } })).toBe(true)
    expect(isRepeating({ ...base, repeat: { weekdays: [1], end_date: '2026-10-19' } })).toBe(true)
  })
  it('buoi khong thuoc chuoi -> khong lap', () => {
    expect(isRepeating({ series_id: null, date: '2026-10-12', repeat: null })).toBe(false)
  })
})

/**
 * O7 vòng 4 — payload giờ ca của đường TẠO.
 *
 * 🔴 Guard server bắt theo `payload[f] !== undefined`, mà `null` lọt qua phép đó.
 * Chỉ cần có mặt khoá `start_time` là Quản lý ăn 403 ORG_068 dù không hề đặt giờ
 * — tạo ca hỏng hoàn toàn. Bắt trên app 18/09, web cùng lỗi.
 */
describe('shiftHoursCreatePayload', () => {
  it('khong dat gio -> payload RONG, khong co khoa nao', () => {
    expect(shiftHoursCreatePayload('', '')).toEqual({})
    expect(Object.keys(shiftHoursCreatePayload('', ''))).toHaveLength(0)
  })
  it('co dat gio -> co du CA HAI khoa', () => {
    expect(shiftHoursCreatePayload('06:00', '10:00')).toEqual({
      start_time: '06:00',
      end_time: '10:00',
    })
  })
  it('nua voi -> van RONG, khong gui mot khoa le', () => {
    expect(shiftHoursCreatePayload('06:00', '')).toEqual({})
    expect(shiftHoursCreatePayload('', '10:00')).toEqual({})
  })
})
