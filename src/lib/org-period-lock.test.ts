import { describe, expect, it } from 'vitest'
import {
  emptyTeamDays,
  isDateLocked,
  isPeriodLocked,
  snapshotDrift,
  type PeriodLock,
  type PeriodLockSnapshotRow,
} from './org-period-lock'
import type { TimesheetMatrix, TimesheetRow } from './org-timesheet'

/**
 * Khoá sổ (O5b) — `../../../specs/org_period_lock/design.web.md`.
 *
 * ⚠️ **Không** kiểm được ở đây: backend có thật sự chặn ghi hay không (đó là
 * `assert_period_not_locked` + smoke của `[api]`), và badge có render đúng vai hay không
 * (component là RSC, RTL không render được).
 *
 * File này khoá lại **luật thuần**, và chủ yếu là **một** luật: `snapshotDrift` so cả
 * `null`. Nuốt `null` thành `0` là bỏ đúng trường hợp cần cảnh báo nhất, và nó im lặng.
 */

const snap = (over: Partial<PeriodLockSnapshotRow> = {}): PeriodLockSnapshotRow => ({
  member_id: 'mem-1',
  member_display_name: 'Anh Ba',
  salary_model: 'PIECE_RATE',
  total_work_units: 26,
  total_income: 12_000_000,
  ...over,
})

const lock = (over: Partial<PeriodLock> = {}): PeriodLock => ({
  id: 'lock-1',
  period_start: '2026-06-26',
  period_end: '2026-07-25',
  locked_at: '2026-07-26T02:00:00.000Z',
  locked_by_display_name: 'Chủ',
  snapshots: [snap()],
  ...over,
})

/** Ma trận tối thiểu — chỉ `rows[].id` + `rows[].total.income` được `snapshotDrift` đọc. */
const matrix = (rows: { id: string; income?: number }[]): TimesheetMatrix => ({
  days: [],
  rows: rows.map(
    (r): TimesheetRow => ({
      id: r.id,
      memberName: 'ten trong bang cong',
      cells: [],
      total: {
        entryCount: 1,
        workUnits: 26,
        ...(r.income !== undefined ? { income: r.income } : {}),
        unconvertibleCount: 0,
        unpricedCount: 0,
      },
    }),
  ),
  totals: { entryCount: 0, unconvertibleCount: 0, unpricedCount: 0 },
  excludedFromTotals: new Set<string>(),
})

describe('isPeriodLocked', () => {
  it('`null` (chưa khoá, hoặc cờ orgV2Enabled tắt) → false', () => {
    expect(isPeriodLocked(null)).toBe(false)
  })

  it('có bản ghi khoá → true', () => {
    expect(isPeriodLocked(lock())).toBe(true)
  })
})

describe('isDateLocked', () => {
  it('trong kỳ (kể cả hai đầu mút) → true', () => {
    expect(isDateLocked(lock(), '2026-07-10')).toBe(true)
    expect(isDateLocked(lock(), '2026-06-26')).toBe(true)
    expect(isDateLocked(lock(), '2026-07-25')).toBe(true)
  })

  it('ngoài kỳ → false', () => {
    expect(isDateLocked(lock(), '2026-06-25')).toBe(false)
    expect(isDateLocked(lock(), '2026-07-26')).toBe(false)
  })

  it('`null` → false, không được ẩn nút khi chưa biết trạng thái khoá', () => {
    expect(isDateLocked(null, '2026-07-10')).toBe(false)
  })

  it('so sánh CHUỖI, không dựng Date — qua biên tháng/năm vẫn đúng', () => {
    // `new Date('2026-01-01')` bị parse như UTC ⇒ lệch một ngày ở múi giờ VN. Ca này
    // tồn tại để chặn việc "sửa cho tường minh" bằng cách bọc hai đầu vào `new Date()`.
    const l = lock({ period_start: '2025-12-26', period_end: '2026-01-25' })
    expect(isDateLocked(l, '2026-01-01')).toBe(true)
    expect(isDateLocked(l, '2025-12-31')).toBe(true)
    expect(isDateLocked(l, '2025-12-25')).toBe(false)
  })
})

describe('snapshotDrift', () => {
  it('khớp → rỗng', () => {
    const out = snapshotDrift(lock().snapshots, matrix([{ id: 'mem-1', income: 12_000_000 }]))
    expect(out).toEqual([])
  })

  it('lệch số → một dòng, kèm CẢ HAI con số', () => {
    const out = snapshotDrift(lock().snapshots, matrix([{ id: 'mem-1', income: 13_000_000 }]))
    expect(out).toEqual([{ memberName: 'Anh Ba', snapshot: 12_000_000, live: 13_000_000 }])
  })

  it('🔴 ảnh chụp `null` ↔ sống `0` LÀ MỘT SỰ LỆCH — không được nuốt', () => {
    /*
     * Ca quan trọng nhất của file. `null` = *"lúc chốt không tính được"*, `0` = *"thu nhập
     * 0 đồng"* — hai câu khác nhau, và cặp này đúng là trường hợp cần cảnh báo nhất.
     *
     * Viết `(a ?? 0) !== (b ?? 0)` sẽ làm ca này xanh mà không có dải cảnh báo nào, tức
     * người đối soát thấy một con số trông như đã tính đúng.
     */
    const out = snapshotDrift(
      [snap({ total_income: null })],
      matrix([{ id: 'mem-1', income: 0 }]),
    )
    expect(out).toEqual([{ memberName: 'Anh Ba', snapshot: null, live: 0 }])
  })

  it('🔴 chiều ngược lại cũng lệch: ảnh chụp `0` ↔ sống `null`', () => {
    const out = snapshotDrift(
      [snap({ total_income: 0 })],
      matrix([{ id: 'mem-1' }]), // `income` vắng ⇒ undefined ⇒ null
    )
    expect(out).toEqual([{ memberName: 'Anh Ba', snapshot: 0, live: null }])
  })

  it('`null` cả hai bên → KHÔNG lệch', () => {
    const out = snapshotDrift([snap({ total_income: null })], matrix([{ id: 'mem-1' }]))
    expect(out).toEqual([])
  })

  it('sai số dấu phẩy động KHÔNG tính là lệch (làm tròn về đồng)', () => {
    /*
     * Server trả `DECIMAL(14,2)`, web tính bằng phép nhân dấu phẩy động. Không làm tròn thì
     * dải cảnh báo nổi lên cho **mọi** kỳ đã khoá — và một cảnh báo luôn bật thì không ai
     * đọc nữa, tức REQ-6.3 mất tác dụng đúng bằng cách "luôn hoạt động".
     */
    const out = snapshotDrift(lock().snapshots, matrix([{ id: 'mem-1', income: 11_999_999.999999998 }]))
    expect(out).toEqual([])
  })

  it('lệch từ 1 đồng trở lên thì VẪN báo — làm tròn không phải nới ngưỡng', () => {
    const out = snapshotDrift(lock().snapshots, matrix([{ id: 'mem-1', income: 12_000_001 }]))
    expect(out).toHaveLength(1)
  })

  it('nhân sự không còn trong bảng công đang xem → bỏ qua, không báo lệch giả', () => {
    const out = snapshotDrift(lock().snapshots, matrix([{ id: 'mem-khac', income: 999 }]))
    expect(out).toEqual([])
  })

  it('ảnh chụp có `member_id = null` (nhân sự đã bị xoá cứng) → bỏ qua', () => {
    const out = snapshotDrift(
      [snap({ member_id: null })],
      matrix([{ id: 'mem-1', income: 999 }]),
    )
    expect(out).toEqual([])
  })

  it('tên lấy từ ẢNH CHỤP, không từ bảng công (tên lúc chốt mới khớp giấy đã in)', () => {
    const out = snapshotDrift(
      [snap({ member_display_name: 'Tên lúc chốt' })],
      matrix([{ id: 'mem-1', income: 1 }]),
    )
    expect(out[0].memberName).toBe('Tên lúc chốt')
  })

  it('nhiều người: chỉ trả người lệch', () => {
    const out = snapshotDrift(
      [
          snap({ member_id: 'mem-1', member_display_name: 'A', total_income: 100 }),
          snap({ member_id: 'mem-2', member_display_name: 'B', total_income: 200 }),
          snap({ member_id: 'mem-3', member_display_name: 'C', total_income: 300 }),
        ],
      matrix([
        { id: 'mem-1', income: 100 },
        { id: 'mem-2', income: 250 },
        { id: 'mem-3', income: 300 },
      ]),
    )
    expect(out.map((d) => d.memberName)).toEqual(['B'])
  })
})

describe('emptyTeamDays — O25 REQ-3', () => {
  const span = { start: '2026-08-03', end: '2026-08-09' } // T2..CN

  it('ngay da qua khong co ban ghi nao -> bao; tuong lai + CN bo qua', () => {
    expect(
      emptyTeamDays([{ date: '2026-08-03' }], span, '2026-08-06'),
    ).toEqual(['2026-08-04', '2026-08-05', '2026-08-06'])
  })

  it('rejected khong lap lo', () => {
    expect(
      emptyTeamDays(
        [{ date: '2026-08-03' }, { date: '2026-08-04', status: 'rejected' }],
        span,
        '2026-08-04',
      ),
    ).toEqual(['2026-08-04'])
  })

  it('CN (2026-08-09) khong bao gio bi dem', () => {
    expect(emptyTeamDays([], span, '2026-08-31')).toEqual([
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
      '2026-08-06',
      '2026-08-07',
      '2026-08-08',
    ])
  })

  it('ky phu day du -> rong', () => {
    const all = ['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06'].map((d) => ({ date: d }))
    expect(emptyTeamDays(all, span, '2026-08-06')).toEqual([])
  })
})

/*
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 VẮNG `total_income` = KHÔNG ĐƯỢC XEM, không phải "đã lệch"
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Thêm 2026-08-09 cùng bản vá lộ tiền ở backend. `GET /period-locks` nay **bỏ hẳn key**
 * `total_income` với vai không được xem tiền (Quản lý ở mọi hàng; Nhân sự ở hàng của
 * người khác) — trước đó nó trả tiền của **cả đội** cho **mọi vai**.
 *
 * ⚠️ Vá backend một mình là **chưa đủ**, và đó là lý do nhóm test này tồn tại:
 * `sameMoney` trả `a === b` khi một bên `null`, mà `undefined === null` là `false`.
 * Nên nếu `snapshotDrift` không bỏ qua hàng vắng key, Quản lý sẽ thấy dải cảnh báo lệch
 * nổi lên cho **mọi nhân sự, ở mọi kỳ đã chốt**, với ô số trống — tức lỗ rò được thay
 * bằng một báo động giả **vĩnh viễn**.
 */
describe('snapshotDrift — vai không được xem tiền', () => {
  it('vắng key ⇒ KHÔNG báo lệch (dù bảng công không có thu nhập)', () => {
    const s = snap()
    delete (s as { total_income?: number | null }).total_income

    // Quản lý: bảng công cũng không có `income` ⇒ live = null.
    expect(snapshotDrift([s], matrix([{ id: 'mem-1' }]))).toEqual([])
  })

  it('vắng key ⇒ không báo lệch kể cả khi bảng công CÓ số', () => {
    const s = snap()
    delete (s as { total_income?: number | null }).total_income

    expect(snapshotDrift([s], matrix([{ id: 'mem-1', income: 9_000_000 }]))).toEqual([])
  })

  /*
   * Ranh giới quan trọng nhất: `null` và **vắng** phải xử lý NGƯỢC nhau.
   * `null` = *"được xem nhưng lúc chốt không tính được"* → vẫn phải báo lệch, vì đó
   * đúng là trường hợp cần nói nhất.
   */
  it('`null` VẪN báo lệch — khác hẳn vắng key', () => {
    const drift = snapshotDrift([snap({ total_income: null })], matrix([{ id: 'mem-1', income: 12_000_000 }]))
    expect(drift).toHaveLength(1)
    expect(drift[0]!.snapshot).toBeNull()
  })

  it('Nhân sự: hàng của mình có key vẫn so bình thường, hàng người khác vắng key thì bỏ qua', () => {
    const mine = snap({ member_id: 'mem-1', total_income: 12_000_000 })
    const theirs = snap({ member_id: 'mem-2', member_display_name: 'Người Khác' })
    delete (theirs as { total_income?: number | null }).total_income

    const drift = snapshotDrift(
      [mine, theirs],
      matrix([
        { id: 'mem-1', income: 11_000_000 },
        { id: 'mem-2', income: 7_000_000 },
      ]),
    )
    expect(drift.map((d) => d.memberName)).toEqual(['Anh Ba'])
  })
})
