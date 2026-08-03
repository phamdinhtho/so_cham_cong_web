import { describe, expect, it } from 'vitest'

import type { OrgMember } from './org'
import type { OrgWorkType } from './org-catalog'
import type { OrgEntry } from './org-timesheet'
import { UNKNOWN_MEMBER_ROW_ID, buildTimesheetMatrix, dayColumnTotals } from './org-timesheet'
import type { DateSpan } from './stats'

/**
 * Test cho `org-timesheet.ts` — phần **tổng của ma trận** (`specs/org_timesheet_export/`
 * W1).
 *
 * Theo ADR 005: mỗi chỗ docstring viết 🔴 *"đừng làm X"* phải có một ca **chứng minh X
 * sai**. Ca đáng giá nhất ở đây là `excludeFromTotalsMemberIds` — nó tồn tại vì một lỗi
 * **đang chạy trên `/overview`** trước 2026-08-03: `<tfoot>` in `matrix.totals` đã gồm
 * cả nhóm lương tháng, trong khi từng hàng của họ hiện `—`. Hai hệ quả được khoá lại
 * bằng test ở đây: **Σ hàng = dòng tổng**, và **không cộng trùng thu nhập**.
 */

const SPAN: DateSpan = { start: '2026-07-01', end: '2026-07-03' }

const workType = (over: Partial<OrgWorkType> = {}): OrgWorkType => ({
  id: 'wt-1',
  organization_id: 'org-1',
  name: 'Công thường',
  color_value: 0xff0000ff,
  coefficient: 1,
  icon_code_point: 0xe5ca,
  sort_order: 0,
  unit_rate: 300_000,
  standard_hours: 8,
  is_archived: false,
  hidden_field_count: 0,
  ...over,
})

const member = (over: Partial<OrgMember> = {}): OrgMember => ({
  id: 'm-1',
  display_name: 'Thợ A',
  phone_number: null,
  note: null,
  role: 'MEMBER',
  status: 'ACTIVE',
  is_managed: false,
  has_account: true,
  salary_model: 'PIECE_RATE',
  pending_invite: null,
  ...over,
})

const entry = (over: Partial<OrgEntry> = {}): OrgEntry => ({
  id: 'e-1',
  date: '2026-07-01',
  hours: 8,
  work_type_id: 'wt-1',
  member_id: 'm-1',
  workplace_id: null,
  status: 'approved',
  ...over,
})

/** Σ một field số của mọi hàng, bỏ qua `undefined` — dùng để đối chiếu với dòng tổng. */
const sumRows = (
  rows: { total: { workUnits?: number; income?: number } }[],
  field: 'workUnits' | 'income',
) => rows.reduce((acc, row) => acc + (row.total[field] ?? 0), 0)

describe('buildTimesheetMatrix — tổng khi KHÔNG loại ai (hành vi cũ)', () => {
  it('cộng mọi hàng vào tổng', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ id: 'e-1', member_id: 'm-1' }), entry({ id: 'e-2', member_id: 'm-2' })],
      [workType()],
      [member({ id: 'm-1' }), member({ id: 'm-2', display_name: 'Thợ B' })],
      SPAN,
      { withMoney: true },
    )

    expect(matrix.totals.entryCount).toBe(2)
    expect(matrix.totals.workUnits).toBe(2)
    expect(matrix.totals.income).toBe(600_000)
  })

  it('không truyền `excludeFromTotalsMemberIds` ⇒ giống hệt truyền mảng rỗng', () => {
    const entries = [entry()]
    const workTypes = [workType()]
    const members = [member()]

    const withoutOpt = buildTimesheetMatrix(entries, workTypes, members, SPAN, {
      withMoney: true,
    })
    const withEmpty = buildTimesheetMatrix(entries, workTypes, members, SPAN, {
      withMoney: true,
      excludeFromTotalsMemberIds: [],
    })

    expect(withEmpty.totals).toEqual(withoutOpt.totals)
  })
})

describe('🔴 excludeFromTotalsMemberIds — nhóm lương tháng không được cộng vào tổng', () => {
  const MEMBERS = [
    member({ id: 'm-piece', display_name: 'Thợ khoán' }),
    member({ id: 'm-monthly', display_name: 'Kế toán', salary_model: 'MONTHLY' }),
  ]
  const ENTRIES = [
    entry({ id: 'e-1', member_id: 'm-piece' }),
    entry({ id: 'e-2', member_id: 'm-monthly' }),
  ]

  it('loại công + tiền của người bị loại khỏi dòng tổng', () => {
    const matrix = buildTimesheetMatrix(ENTRIES, [workType()], MEMBERS, SPAN, {
      withMoney: true,
      excludeFromTotalsMemberIds: ['m-monthly'],
    })

    // Chỉ còn phần của người khoán.
    expect(matrix.totals.workUnits).toBe(1)
    expect(matrix.totals.income).toBe(300_000)
  })

  it('hàng của người bị loại VẪN đầy đủ — nơi gọi cần nó để render `—`', () => {
    const matrix = buildTimesheetMatrix(ENTRIES, [workType()], MEMBERS, SPAN, {
      withMoney: true,
      excludeFromTotalsMemberIds: ['m-monthly'],
    })

    const row = matrix.rows.find((r) => r.id === 'm-monthly')
    expect(row?.total.workUnits).toBe(1)
    expect(row?.total.income).toBe(300_000)
    // Ô ngày vẫn có dữ liệu: loại khỏi TỔNG, không phải xoá khỏi bảng.
    expect(row?.cells[0]?.entryCount).toBe(1)
  })

  it('🔴 `entryCount` VẪN đếm người bị loại — nếu không, tổ chức toàn lương tháng sẽ hiện "chưa có bản ghi"', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ id: 'e-2', member_id: 'm-monthly' })],
      [workType()],
      MEMBERS,
      SPAN,
      { withMoney: true, excludeFromTotalsMemberIds: ['m-monthly'] },
    )

    // Đây chính là cờ `OrgTimesheetMatrix` dùng để chọn giữa bảng và chữ "kỳ này rỗng".
    expect(matrix.totals.entryCount).toBe(1)
    // …nhưng không có công/tiền nào được cộng.
    expect(matrix.totals.workUnits).toBeUndefined()
    expect(matrix.totals.income).toBeUndefined()
  })

  it('loại HẾT mọi hàng ⇒ tổng là `undefined`, KHÔNG phải `0`', () => {
    const matrix = buildTimesheetMatrix(ENTRIES, [workType()], MEMBERS, SPAN, {
      withMoney: true,
      excludeFromTotalsMemberIds: ['m-piece', 'm-monthly'],
    })

    // `0` nghĩa là "đã đo và bằng không"; ở đây là "không có gì được cộng". Luật 2 của
    // file: `undefined` ≠ `0`.
    expect(matrix.totals.workUnits).toBeUndefined()
    expect(matrix.totals.income).toBeUndefined()
  })

  it('🔴 Σ các hàng ĐƯỢC TÍNH = dòng tổng — chính lỗi mà tuỳ chọn này sinh ra để sửa', () => {
    const matrix = buildTimesheetMatrix(ENTRIES, [workType()], MEMBERS, SPAN, {
      withMoney: true,
      excludeFromTotalsMemberIds: ['m-monthly'],
    })

    const counted = matrix.rows.filter((r) => r.id !== 'm-monthly')
    expect(sumRows(counted, 'workUnits')).toBe(matrix.totals.workUnits)
    expect(sumRows(counted, 'income')).toBe(matrix.totals.income)
  })

  it('không đếm bản ghi bị loại vào `unconvertibleCount` — báo động giả', () => {
    // Loại công đã bị xoá ⇒ không quy đổi được. Nhưng người này bị loại khỏi tổng, nên
    // "tổng nhỏ hơn sự thật" không áp dụng cho họ.
    const matrix = buildTimesheetMatrix(
      [entry({ id: 'e-2', member_id: 'm-monthly', work_type_id: 'wt-da-xoa' })],
      [workType()],
      MEMBERS,
      SPAN,
      { withMoney: true, excludeFromTotalsMemberIds: ['m-monthly'] },
    )

    expect(matrix.totals.unconvertibleCount).toBe(0)
    expect(matrix.totals.unpricedCount).toBe(0)
  })

  it('id không tồn tại trong danh sách nhân sự ⇒ không ảnh hưởng gì', () => {
    const matrix = buildTimesheetMatrix(ENTRIES, [workType()], MEMBERS, SPAN, {
      withMoney: true,
      excludeFromTotalsMemberIds: ['m-khong-co-that'],
    })

    expect(matrix.totals.workUnits).toBe(2)
    expect(matrix.totals.income).toBe(600_000)
  })

  it('hàng gom "không rõ nhân sự" không bị loại — nó phải giữ tổng bảng bằng tổng thật', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ id: 'e-3', member_id: 'm-da-bi-go' })],
      [workType()],
      MEMBERS,
      SPAN,
      { withMoney: true, excludeFromTotalsMemberIds: ['m-monthly'] },
    )

    expect(matrix.rows.at(-1)?.id).toBe(UNKNOWN_MEMBER_ROW_ID)
    expect(matrix.totals.workUnits).toBe(1)
  })

  it('`withMoney: false` — loại vẫn hoạt động, và không sinh `unpricedCount` giả', () => {
    const matrix = buildTimesheetMatrix(ENTRIES, [workType()], MEMBERS, SPAN, {
      withMoney: false,
      excludeFromTotalsMemberIds: ['m-monthly'],
    })

    expect(matrix.totals.workUnits).toBe(1)
    expect(matrix.totals.income).toBeUndefined()
    expect(matrix.totals.unpricedCount).toBe(0)
  })
})

describe('dayColumnTotals — tổng theo từng ngày (REQ-8)', () => {
  it('song song `days`, cộng đúng từng cột', () => {
    const matrix = buildTimesheetMatrix(
      [
        entry({ id: 'e-1', member_id: 'm-1', date: '2026-07-01' }),
        entry({ id: 'e-2', member_id: 'm-2', date: '2026-07-01' }),
        entry({ id: 'e-3', member_id: 'm-1', date: '2026-07-03', hours: 4 }),
      ],
      [workType()],
      [member({ id: 'm-1' }), member({ id: 'm-2', display_name: 'Thợ B' })],
      SPAN,
      { withMoney: true },
    )

    expect(dayColumnTotals(matrix)).toEqual([2, undefined, 0.5])
  })

  it('🔴 ngày không ai chấm ⇒ `undefined`, KHÔNG `0`', () => {
    const matrix = buildTimesheetMatrix([], [workType()], [member()], SPAN, {
      withMoney: true,
    })

    // Cả ba ngày đều rỗng. `0` ở đây sẽ đọc thành "cả đội làm 0 công".
    expect(dayColumnTotals(matrix)).toEqual([undefined, undefined, undefined])
  })

  it('🔴 ngày chỉ có bản ghi KHÔNG quy đổi được ⇒ `undefined`, KHÔNG `0`', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ work_type_id: 'wt-da-xoa' })],
      [workType()],
      [member()],
      SPAN,
      { withMoney: true },
    )

    expect(dayColumnTotals(matrix)[0]).toBeUndefined()
  })

  it('`0` công THẬT (hệ số 0) vẫn là `0` — đã đo, khác "không có gì"', () => {
    const matrix = buildTimesheetMatrix(
      [entry()],
      [workType({ coefficient: 0 })],
      [member()],
      SPAN,
      { withMoney: true },
    )

    expect(dayColumnTotals(matrix)[0]).toBe(0)
  })

  it('🔴 bỏ qua đúng những hàng bị loại khỏi tổng', () => {
    const matrix = buildTimesheetMatrix(
      [
        entry({ id: 'e-1', member_id: 'm-piece' }),
        entry({ id: 'e-2', member_id: 'm-monthly' }),
      ],
      [workType()],
      [member({ id: 'm-piece' }), member({ id: 'm-monthly', salary_model: 'MONTHLY' })],
      SPAN,
      { withMoney: true, excludeFromTotalsMemberIds: ['m-monthly'] },
    )

    expect(dayColumnTotals(matrix)[0]).toBe(1)
  })

  it('🔴 BẤT BIẾN: Σ tổng cột = `totals.workUnits` — hai số cạnh nhau trong file không được lệch', () => {
    const matrix = buildTimesheetMatrix(
      [
        entry({ id: 'e-1', member_id: 'm-piece', date: '2026-07-01' }),
        entry({ id: 'e-2', member_id: 'm-monthly', date: '2026-07-02' }),
        entry({ id: 'e-3', member_id: 'm-piece', date: '2026-07-03', hours: 4 }),
        entry({ id: 'e-4', member_id: 'm-da-bi-go', date: '2026-07-03' }),
      ],
      [workType()],
      [member({ id: 'm-piece' }), member({ id: 'm-monthly', salary_model: 'MONTHLY' })],
      SPAN,
      { withMoney: true, excludeFromTotalsMemberIds: ['m-monthly'] },
    )

    const columnSum = dayColumnTotals(matrix).reduce<number>((acc, day) => acc + (day ?? 0), 0)
    expect(columnSum).toBe(matrix.totals.workUnits)
  })

  it('hàng gom "không rõ nhân sự" ĐƯỢC tính vào tổng cột', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ member_id: 'm-da-bi-go' })],
      [workType()],
      [member()],
      SPAN,
      { withMoney: true },
    )

    expect(matrix.rows.at(-1)?.id).toBe(UNKNOWN_MEMBER_ROW_ID)
    expect(dayColumnTotals(matrix)[0]).toBe(1)
  })
})
