import { describe, expect, it } from 'vitest'

import type { OrgMember } from './org'
import type { OrgWorkType } from './org-catalog'
import type { OrgEntry } from './org-timesheet'
import {
  PRINT_CHUNK_DAYS,
  UNKNOWN_MEMBER_ROW_ID,
  buildTimesheetMatrix,
  chunkMatrixDays,
  dayColumnTotals,
  hourlyMemberHours,
} from './org-timesheet'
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

describe('O23 — bản ghi ĐANG MỞ (is_open) không vào tổng, nhưng ô vẫn được đánh dấu', () => {
  it('không cộng entryCount/công/tiền của bản ghi mở vào tổng hàng lẫn tổng bảng', () => {
    const matrix = buildTimesheetMatrix(
      [
        entry({ id: 'e-done', hours: 8 }),
        // Đang trong ca: hours=0 (server đặt), is_open=true.
        entry({ id: 'e-open', hours: 0, is_open: true }),
      ],
      [workType()],
      [member()],
      SPAN,
      { withMoney: true },
    )

    // Chỉ bản ghi ĐÃ ĐÓNG được đếm — "số buổi trong kỳ" không tính ca chưa xong.
    expect(matrix.totals.entryCount).toBe(1)
    expect(matrix.rows[0].total.entryCount).toBe(1)
    expect(matrix.totals.workUnits).toBe(1)
    // Nhưng Ô của ngày đó vẫn đánh dấu CÓ bản ghi — người ta đang trong ca,
    // ô trống sẽ đọc thành "chưa chấm" và mời chấm lần hai.
    const dayIdx = matrix.days.indexOf('2026-07-01')
    expect(matrix.rows[0].cells[dayIdx]?.entryCount).toBe(2)
  })

  it('bản ghi kiểu tick (không có is_open) giữ nguyên hành vi cũ', () => {
    const matrix = buildTimesheetMatrix([entry()], [workType()], [member()], SPAN, {
      withMoney: true,
    })
    expect(matrix.totals.entryCount).toBe(1)
    expect(matrix.totals.workUnits).toBe(1)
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
      [entry({ id: 'e-1', member_id: 'm-piece' }), entry({ id: 'e-2', member_id: 'm-monthly' })],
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

/**
 * `chunkMatrixDays` — `specs/org_signable_timesheet/` **W1**.
 *
 * Hàm này viết **trước** `OrgTimesheetDoc` có chủ đích (thứ tự task của O14): nó là phần
 * duy nhất của tài liệu in mà Vitest phủ được, nên khoá nó bằng test trước khi có ai gọi.
 *
 * Ca đáng giá nhất **không** phải "chia đúng số khối" — đó là thứ sai thì thấy ngay. Đó
 * là hai ca dưới đây, cả hai đều là lỗi **im lặng** trên một tờ giấy hai bên sắp ký:
 *
 * 1. khối **mất `excludedFromTotals`** ⇒ tổng cột của khối cộng lại nhóm lương tháng cố
 *    định — đúng lỗi `org_timesheet_export` W1 vừa sửa ở `<tfoot>`, chui vào bằng cửa khác;
 * 2. khối mang **tổng tiền của cả kỳ** ⇒ trang in 16 ngày kèm số tiền của 31 ngày.
 */
describe('chunkMatrixDays — chia trục ngày cho vừa trang A4 ngang (O14 W1)', () => {
  const SPAN_31: DateSpan = { start: '2026-07-01', end: '2026-07-31' }

  /** Ma trận 31 ngày, 2 người: một khoán, một lương tháng (bị loại khỏi tổng). */
  const build31 = () =>
    buildTimesheetMatrix(
      [
        entry({ id: 'e-1', member_id: 'm-piece', date: '2026-07-01' }),
        // Ngày 20 nằm ở khối THỨ HAI (16 ngày đầu là 01–16) — cố ý, để ca "Σ tổng phụ =
        // tổng kỳ" thực sự phải cộng qua hai khối chứ không chỉ đọc khối đầu.
        entry({ id: 'e-2', member_id: 'm-piece', date: '2026-07-20', hours: 4 }),
        entry({ id: 'e-3', member_id: 'm-monthly', date: '2026-07-02' }),
      ],
      [workType()],
      [member({ id: 'm-piece' }), member({ id: 'm-monthly', salary_model: 'MONTHLY' })],
      SPAN_31,
      { withMoney: true, excludeFromTotalsMemberIds: ['m-monthly'] },
    )

  it('kỳ 31 ngày ⇒ 2 khối (16 + 15)', () => {
    const chunks = chunkMatrixDays(build31())

    expect(chunks).toHaveLength(2)
    expect(chunks[0].days).toHaveLength(PRINT_CHUNK_DAYS)
    expect(chunks[1].days).toHaveLength(31 - PRINT_CHUNK_DAYS)
  })

  it('kỳ ≤ 16 ngày ⇒ 1 khối', () => {
    const chunks = chunkMatrixDays(
      buildTimesheetMatrix([entry()], [workType()], [member()], SPAN, { withMoney: true }),
    )

    expect(chunks).toHaveLength(1)
    expect(chunks[0].days).toEqual(['2026-07-01', '2026-07-02', '2026-07-03'])
  })

  it('kỳ rỗng ⇒ `[]` (chốt: không có ngày thì không có bảng)', () => {
    const matrix = buildTimesheetMatrix(
      [],
      [workType()],
      [member()],
      // Kỳ ngược đầu ⇒ `enumerateSpanDays` trả `[]`.
      { start: '2026-07-10', end: '2026-07-01' },
      { withMoney: true },
    )

    expect(matrix.days).toEqual([])
    // ⚠️ `OrgTimesheetDoc` (W4) phải tự render khối trạng thái rỗng + chỗ ký: `.map()`
    // một mình sẽ ra trang trắng, mà kỳ chưa ai chấm vẫn là tờ bảng công hợp lệ để ký.
    expect(chunkMatrixDays(matrix)).toEqual([])
  })

  it('ghép `days` mọi khối lại = `days` gốc — không trùng, không thiếu ngày nào', () => {
    const matrix = build31()
    const chunks = chunkMatrixDays(matrix)

    expect(chunks.flatMap((chunk) => chunk.days)).toEqual(matrix.days)
  })

  it('`cells` của mỗi hàng song song `days` của CHÍNH khối đó', () => {
    const chunks = chunkMatrixDays(build31())

    for (const chunk of chunks) {
      for (const row of chunk.rows) {
        expect(row.cells).toHaveLength(chunk.days.length)
      }
    }
    // Ô ngày 01 nằm ở khối đầu, ô ngày 20 ở khối sau — cắt đúng chỗ, không lệch chỉ số.
    const piece0 = chunks[0].rows.find((r) => r.id === 'm-piece')
    const piece1 = chunks[1].rows.find((r) => r.id === 'm-piece')
    expect(piece0?.cells[0]?.entryCount).toBe(1)
    expect(piece1?.cells[3]?.entryCount).toBe(1) // 2026-07-20 = phần tử thứ 4 của khối 2
  })

  it('`rows` của MỌI khối giữ đúng thứ tự nhân sự của ma trận gốc', () => {
    const matrix = build31()
    const ids = matrix.rows.map((row) => row.id)

    for (const chunk of chunkMatrixDays(matrix)) {
      expect(chunk.rows.map((row) => row.id)).toEqual(ids)
    }
  })

  it('hàng gom "không rõ nhân sự" vẫn ở CUỐI mọi khối', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ member_id: 'm-da-bi-go', date: '2026-07-20' })],
      [workType()],
      [member({ id: 'm-piece' })],
      SPAN_31,
      { withMoney: true },
    )

    for (const chunk of chunkMatrixDays(matrix)) {
      expect(chunk.rows.at(-1)?.id).toBe(UNKNOWN_MEMBER_ROW_ID)
    }
  })

  it('🔴 khối giữ nguyên `excludedFromTotals` — thiếu nó là tổng cột cộng lại nhóm lương tháng', () => {
    const matrix = build31()
    const chunks = chunkMatrixDays(matrix)

    expect(chunks[0].excludedFromTotals).toBe(matrix.excludedFromTotals)
    // Ngày 02 chỉ có bản ghi của người lương tháng ⇒ cột đó phải `undefined`, KHÔNG `1`.
    // Nếu khối đánh rơi `excludedFromTotals`, đây là chỗ nó lộ ra.
    expect(dayColumnTotals(chunks[0])[1]).toBeUndefined()
    expect(dayColumnTotals(chunks[0])[0]).toBe(1)
  })

  it('🔴 tổng phụ của khối loại đúng nhóm lương tháng, và Σ tổng phụ mọi khối = tổng kỳ', () => {
    const matrix = build31()
    const chunks = chunkMatrixDays(matrix)

    // Khối 1: chỉ ngày 01 của người khoán được cộng (ngày 02 là của người lương tháng).
    expect(chunks[0].totals.workUnits).toBe(1)
    // Khối 2: ngày 20, 4h ⇒ 0,5 công.
    expect(chunks[1].totals.workUnits).toBe(0.5)

    const sum = chunks.reduce((acc, chunk) => acc + (chunk.totals.workUnits ?? 0), 0)
    expect(sum).toBe(matrix.totals.workUnits)
  })

  it('`entryCount` của khối VẪN đếm hàng bị loại — cùng luật với `buildTimesheetMatrix`', () => {
    const chunks = chunkMatrixDays(build31())

    // Khối 1 có 2 bản ghi: ngày 01 (khoán) + ngày 02 (lương tháng). Cả hai được đếm.
    expect(chunks[0].totals.entryCount).toBe(2)
    expect(chunks[0].rows.find((r) => r.id === 'm-monthly')?.total.entryCount).toBe(1)
  })

  it('🔴 tổng phụ KHÔNG mang tiền — kể cả khi kỳ chỉ có MỘT khối', () => {
    const short = buildTimesheetMatrix([entry()], [workType()], [member()], SPAN, {
      withMoney: true,
    })
    // Ma trận gốc có tiền…
    expect(short.totals.income).toBe(300_000)

    // …nhưng khối thì không, vì `TimesheetCell` không lưu tiền theo ngày nên tổng phụ
    // tiền của nửa kỳ là số KHÔNG suy ra được. Thà trống hơn in số của 31 ngày lên
    // trang chỉ có 16 ngày.
    const [only] = chunkMatrixDays(short)
    expect(only.totals.income).toBeUndefined()
    expect(only.rows[0].total.income).toBeUndefined()

    // ⚠️ Ca này khoá tính NHẤT QUÁN, không phải một giới hạn tình cờ: nếu kỳ ngắn trả
    // `[matrix]` nguyên bản thì `OrgTimesheetDoc` sẽ chạy đúng với kỳ 16 ngày rồi im
    // lặng mất số tiền ở kỳ 31 ngày. Cột tiền cả kỳ đọc từ `matrix` gốc, khối cuối.
    expect(chunkMatrixDays(build31())[1].totals.income).toBeUndefined()
  })

  it('khối toàn ngày rỗng ⇒ `workUnits` là `undefined`, KHÔNG `0`', () => {
    // Chỉ chấm ngày 01 ⇒ khối 2 (ngày 17–31) không có gì.
    const matrix = buildTimesheetMatrix(
      [entry({ date: '2026-07-01' })],
      [workType()],
      [member()],
      SPAN_31,
      { withMoney: true },
    )
    const chunks = chunkMatrixDays(matrix)

    // `0` ở đây sẽ đọc thành "nửa cuối kỳ cả đội làm 0 công".
    expect(chunks[1].totals.workUnits).toBeUndefined()
    expect(chunks[1].totals.entryCount).toBe(0)
  })

  it('`0` công THẬT (hệ số 0) trong khối vẫn là `0`', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ date: '2026-07-01' })],
      [workType({ coefficient: 0 })],
      [member()],
      SPAN_31,
      { withMoney: true },
    )

    expect(chunkMatrixDays(matrix)[0].totals.workUnits).toBe(0)
  })

  it('`size` tuỳ ý: 31 ngày với `size = 10` ⇒ 4 khối (10+10+10+1)', () => {
    const chunks = chunkMatrixDays(build31(), 10)

    expect(chunks.map((chunk) => chunk.days.length)).toEqual([10, 10, 10, 1])
  })

  it('`size` không hợp lệ (0 / âm / NaN) quay về mặc định, KHÔNG treo vòng lặp', () => {
    const matrix = build31()

    // Nếu `0` đi thẳng vào `from += size` thì test này không bao giờ kết thúc — đó chính
    // là lý do hàm phải chặn, chứ không phải để "cho chắc".
    expect(chunkMatrixDays(matrix, 0)).toHaveLength(2)
    expect(chunkMatrixDays(matrix, -5)).toHaveLength(2)
    expect(chunkMatrixDays(matrix, Number.NaN)).toHaveLength(2)
    expect(chunkMatrixDays(matrix, 1)).toHaveLength(31)
  })

  it('không sửa ma trận gốc', () => {
    const matrix = build31()
    const before = JSON.stringify({ days: matrix.days, rows: matrix.rows, totals: matrix.totals })

    chunkMatrixDays(matrix)

    expect(JSON.stringify({ days: matrix.days, rows: matrix.rows, totals: matrix.totals })).toBe(
      before,
    )
  })
})

// ═════════════════════════════════════════════════════════════════════════════
// F-009 — bản ghi ĐÃ BỊ TỪ CHỐI không cộng vào bất kỳ tổng nào
//
// 🔴 Trước 2026-09-04 điều kiện này không tồn tại ở đâu cả: bản ghi bị từ chối
// vẫn sinh tiền trong ma trận, CSV, phiếu công O19 và bảng ký O14 — và đi thẳng
// vào ảnh chụp khoá sổ, tức thành chứng từ. Từ chối là thao tác BÌNH THƯỜNG khi
// bật duyệt công, nên đây là tình huống thường gặp, không phải ca biên.
// ═════════════════════════════════════════════════════════════════════════════

describe('buildTimesheetMatrix — loại bản ghi bị từ chối (F-009)', () => {
  it('`rejected` không vào tổng, `approved` cùng người thì vào', () => {
    const matrix = buildTimesheetMatrix(
      [
        entry({ id: 'e-ok', member_id: 'm-1' }),
        entry({ id: 'e-no', member_id: 'm-1', status: 'rejected' }),
      ],
      [workType()],
      [member({ id: 'm-1' })],
      SPAN,
      { withMoney: true },
    )

    expect(matrix.totals.entryCount).toBe(1)
    expect(matrix.totals.workUnits).toBe(1)
    expect(matrix.totals.income).toBe(300_000)
  })

  /*
   * ⚠️ Ca giữ ranh giới: chỉ loại ĐÚNG MỘT giá trị. `pending` là công đã làm mà
   * chưa ai phủ nhận — loại nó là trả thiếu tiền cho người thật (OQ-3 của O22).
   * Không có ca này thì lần "dọn cho nhất quán" tiếp theo sẽ loại cả hai và
   * không gì kêu.
   */
  it('`pending` VẪN vào tổng', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ id: 'e-p', member_id: 'm-1', status: 'pending' })],
      [workType()],
      [member({ id: 'm-1' })],
      SPAN,
      { withMoney: true },
    )

    expect(matrix.totals.entryCount).toBe(1)
    expect(matrix.totals.income).toBe(300_000)
  })

  /*
   * Ca của chính finding gốc: 3 approved + 1 rejected của cùng một người, đơn giá
   * 300.000đ ⇒ cả bảng công lẫn lúc chốt sổ đều phải ra 3 công / 900.000đ.
   */
  it('3 approved + 1 rejected ⇒ 3 công / 900.000đ (ca của F-009)', () => {
    const entries = [
      entry({ id: 'a1', date: '2026-07-01' }),
      entry({ id: 'a2', date: '2026-07-02' }),
      entry({ id: 'a3', date: '2026-07-03' }),
      entry({ id: 'r1', date: '2026-07-04', status: 'rejected' }),
    ]
    const matrix = buildTimesheetMatrix(entries, [workType()], [member({ id: 'm-1' })], SPAN, {
      withMoney: true,
    })

    expect(matrix.totals.workUnits).toBe(3)
    expect(matrix.totals.income).toBe(900_000)
    // Dòng tổng phải bằng Σ hàng — nếu không thì hai chỗ lọc khác nhau.
    expect(sumRows(matrix.rows, 'income')).toBe(900_000)
  })
})

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * F-065 — bản ghi NGOÀI cửa sổ thuộc tổ chức không vào tổng nào
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * F-004 đã kẹp nhóm **lương tháng** bằng `membershipWindow` (lương chia theo tỷ
 * lệ ngày thuộc tổ chức). Đây là nửa còn lại: nhóm **lương giờ** và **khoán** ăn
 * tiền thẳng từ bản ghi, nên một bản ghi ghi sau `left_at` vẫn sinh tiền cho
 * người đã nghỉ việc — trên ma trận, CSV, phiếu công O19 và bảng ký O14.
 *
 * ⚠️ `undefined` ≠ `null`: backend cũ chưa biết khái niệm mốc thì **không kẹp
 * gì** (xem docblock `joined_at` trong `org.ts`). Ca cuối khoá điều đó lại.
 */
describe('F-065 — kẹp theo ngày vào làm / nghỉ việc', () => {
  const LEFT = { left_at: '2026-07-02' }

  it('hourlyMemberHours bỏ giờ ghi SAU ngày nghỉ việc', () => {
    const { totalHours } = hourlyMemberHours(
      [entry({ date: '2026-07-01' }), entry({ id: 'e-2', date: '2026-07-03' })],
      member(LEFT),
      SPAN,
    )
    expect(totalHours).toBe(8)
  })

  it('hourlyMemberHours bỏ giờ ghi TRƯỚC ngày vào làm', () => {
    const { totalHours } = hourlyMemberHours(
      [entry({ date: '2026-07-01' }), entry({ id: 'e-2', date: '2026-07-03' })],
      member({ joined_at: '2026-07-03' }),
      SPAN,
    )
    expect(totalHours).toBe(8)
  })

  it('ma trận không cộng bản ghi ngoài cửa sổ vào tổng', () => {
    const matrix = buildTimesheetMatrix(
      [entry({ date: '2026-07-01' }), entry({ id: 'e-2', date: '2026-07-03' })],
      [workType()],
      [member(LEFT)],
      SPAN,
      { withMoney: true },
    )
    expect(matrix.totals.workUnits).toBe(1)
    expect(matrix.rows[0].total.workUnits).toBe(1)
  })

  /* Không khai mốc ⇒ giữ nguyên hành vi cũ, không kẹp gì. */
  it('backend chưa trả mốc (`undefined`) ⇒ cộng đủ như trước', () => {
    const { totalHours } = hourlyMemberHours(
      [entry({ date: '2026-07-01' }), entry({ id: 'e-2', date: '2026-07-03' })],
      member(),
      SPAN,
    )
    expect(totalHours).toBe(16)
  })

  /* Gọi bằng id trần (`OrgMyEntriesList` — backend đã lọc sẵn) không kẹp gì. */
  it('gọi bằng id trần ⇒ không kẹp', () => {
    const { totalHours } = hourlyMemberHours(
      [entry({ date: '2026-07-01' }), entry({ id: 'e-2', date: '2026-07-03' })],
      'm-1',
      SPAN,
    )
    expect(totalHours).toBe(16)
  })
})
