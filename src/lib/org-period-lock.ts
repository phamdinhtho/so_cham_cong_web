import type { TimesheetMatrix } from './org-timesheet'

/**
 * **Khoá sổ** kỳ lương (O5b) — helper thuần.
 * Spec: `../../../specs/org_period_lock/design.web.md`.
 *
 * Ở `lib/` vì đó là **vùng Vitest phủ được**: phần lớn component của repo này là React
 * Server Component và RTL không render được async RSC. Cùng lý do `dayColumnTotals()` của
 * O5a sống ở đây.
 *
 * ⚠️ Cờ `orgV2Enabled()` đã bị xoá 2026-08-03 — lời gọi API khoá sổ chạy thẳng, không
 * còn cửa chặn nào. Nếu **backend đang chạy** chưa deploy 4 endpoint `/period-locks`,
 * `lock` là `null` và mọi hàm dưới đây nhận `null` một cách bình thường — nhìn y hệt
 * *"kỳ chưa khoá"*, tức lỗi bị nuốt **im lặng** (đúng ca thay thế của W10 trong spec).
 */

/** Một hàng **ảnh chụp** — số đã chốt của một nhân sự tại thời điểm khoá. */
export interface PeriodLockSnapshotRow {
  member_id: string | null
  member_display_name: string
  salary_model: 'PIECE_RATE' | 'MONTHLY' | 'HOURLY'
  /**
   * `null` với nhóm lương tháng — họ không có bản ghi công, nên "tổng công" không áp dụng.
   *
   * ⚠️ O22: với `salary_model = 'HOURLY'` số này là **GIỜ**, với khoán là **công quy
   * đổi** — hai đơn vị trong cùng một cột (chốt OQ-1), phân biệt bằng `salary_model`
   * của chính hàng ảnh chụp. Nơi render phải thêm hậu tố "giờ" theo nó.
   */
  total_work_units: number | null
  /**
   * 🔴 **BA trạng thái, không phải hai** (sửa 2026-08-09 cùng bản vá lộ tiền ở backend):
   *
   * | | |
   * |---|---|
   * | số | thu nhập lúc chốt. `0` là mức **hợp lệ** (làm không lương) |
   * | `null` | được xem, nhưng *"lúc chốt không tính được"* |
   * | **vắng** | người xem **không được thấy** tiền của hàng này |
   *
   * Hàng thứ ba là mới: `GET /period-locks` nay **bỏ hẳn key** với vai không được xem
   * tiền (Quản lý ở mọi hàng; Nhân sự ở hàng của người khác). Trước đó nó trả tiền của
   * cả đội cho mọi vai — một lỗ rò thật, xem `specs/org_period_lock/` Session Log.
   */
  total_income?: number | null
}

export interface PeriodLock {
  id: string
  period_start: string
  period_end: string
  locked_at: string
  locked_by_display_name: string
  snapshots: PeriodLockSnapshotRow[]
}

/** Một dòng lệch giữa ảnh chụp và số tính lại. */
export interface SnapshotDriftRow {
  memberName: string
  snapshot: number | null
  live: number | null
}

/** Kỳ đang xem có bị khoá không — `null` = không khoá (hoặc cờ tắt). */
export function isPeriodLocked(lock: PeriodLock | null): boolean {
  return lock !== null
}

/**
 * Một ngày cụ thể có nằm trong kỳ khoá không — dùng để ẩn nút ở `/entries`.
 *
 * ⚠️ `/entries` xem **theo ngày**, không theo kỳ, nên nó phải dùng hàm này chứ không
 * `isPeriodLocked`. So sánh chuỗi `yyyy-MM-dd` (đúng thứ backend trả về từ `DATEONLY`) —
 * không dựng `Date`, vì `new Date('2026-07-10')` bị parse như UTC và lệch một ngày ở múi
 * giờ VN.
 */
export function isDateLocked(lock: PeriodLock | null, date: string): boolean {
  if (!lock) return false
  return lock.period_start <= date && date <= lock.period_end
}

/**
 * REQ-6.3 — so **ảnh chụp** với **số tính lại**, trả danh sách nhân sự lệch.
 *
 * Rỗng = khớp. Không rỗng = có thứ gì đó **ngoài bản ghi công** đã đổi sau khi chốt — gần
 * như chắc chắn là **đơn giá** (`work_types.unit_rate` / `workplace_rates` đều không có
 * chiều thời gian). Đó đúng là thông tin người đối soát cần, và giấu nó đi là tái tạo lại
 * chính vấn đề mà ảnh chụp sinh ra để giải quyết.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 SO CẢ `null` — KHÔNG coi `null` là `0`
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * `null` một bên và `0` bên kia là **một sự lệch thật**: *"lúc chốt không tính được, giờ
 * ra 0"*. Nuốt nó đi (`(x ?? 0) !== (y ?? 0)`) là bỏ đúng trường hợp cần cảnh báo nhất —
 * và nó im lặng, vì cả hai ô đều hiện một con số trông như đã tính đúng.
 *
 * 📌 Chỉ so **thu nhập**, không so tổng công: đơn giá đổi thì công không đổi, nên tổng
 * công lệch là một tình huống khác (bản ghi bị sửa) và nó đã bị `assert_period_not_locked`
 * chặn ở server. Thêm nó vào đây sẽ sinh cảnh báo trùng cho cùng một nguyên nhân.
 *
 * ⚠️ **Nhận `snapshots` chứ không nhận cả `PeriodLock`** — lệch có ý thức so với
 * `design.web.md`, ghi ở Changelog của file đó. Lý do: cùng tài liệu đó khai prop của
 * `OrgTimesheetMatrix` là `lockedSnapshots?: PeriodLockSnapshotRow[]`, nên hai chữ ký
 * **không khớp nhau được**. Hàm này chỉ đọc `lock.snapshots`; nhận cả `lock` sẽ buộc nơi
 * gọi phải bịa một object `PeriodLock` giả chỉ để gọi được nó.
 */
export function snapshotDrift(
  snapshots: PeriodLockSnapshotRow[],
  live: TimesheetMatrix,
): SnapshotDriftRow[] {
  const liveByMember = new Map<string, number | null>()
  for (const row of live.rows) {
    // `income` là `undefined` khi *"không có số để hiện"* (không được xem tiền, hoặc
    // không định giá được). Quy về `null` để so cùng một miền giá trị với ảnh chụp.
    liveByMember.set(row.id, row.total.income ?? null)
  }

  const drift: SnapshotDriftRow[] = []
  for (const snap of snapshots) {
    // Ảnh chụp giữ `member_id = null` khi nhân sự đã bị xoá cứng (FK `SET NULL`). Không
    // có gì để đối chiếu trong bảng công đang xem, nên bỏ qua thay vì báo lệch giả.
    if (!snap.member_id) continue
    if (!liveByMember.has(snap.member_id)) continue

    /*
     * 🔴 **Vắng key = không được xem tiền hàng này** → không có gì để so, nên **bỏ qua**.
     *
     * ⚠️ Đây không phải tối ưu, nó chặn một báo động giả **vĩnh viễn**: `sameMoney` trả
     * `a === b` khi một bên `null`, mà `undefined === null` là `false` — nên nếu không
     * chặn ở đây, Quản lý sẽ thấy dải cảnh báo lệch nổi lên cho **mọi nhân sự, ở mọi kỳ
     * đã chốt**, với ô số trống.
     *
     * Và một cảnh báo luôn bật thì không ai đọc nữa — đúng lý do `sameMoney` phải làm
     * tròn về đồng (xem docblock của nó). Cùng một bài học, khác nguyên nhân.
     *
     * 📌 "Không được xem" ≠ "đã lệch". Bỏ qua ở đây là **nói đúng sự thật**: người này
     * không có căn cứ để kết luận điều gì về con số đó.
     */
    if (snap.total_income === undefined) continue

    const liveIncome = liveByMember.get(snap.member_id) ?? null
    if (!sameMoney(snap.total_income, liveIncome)) {
      drift.push({
        // Tên từ **ảnh chụp**, không từ bảng công: đó là tên tại thời điểm chốt, và nó là
        // thứ khớp với bảng công đã in ra giấy.
        memberName: snap.member_display_name,
        snapshot: snap.total_income,
        live: liveIncome,
      })
    }
  }
  return drift
}

/**
 * Hai số tiền có bằng nhau không, `null` là một giá trị **riêng** (không phải `0`).
 *
 * ⚠️ Làm tròn về đơn vị đồng trước khi so: phía server `total_income` là `DECIMAL(14,2)`
 * còn phía web là `number` từ phép nhân dấu phẩy động, nên `12_000_000` và
 * `11_999_999.999999998` là **cùng một số tiền**. Không làm tròn thì dải cảnh báo sẽ nổi
 * lên cho **mọi** kỳ đã khoá — và một cảnh báo luôn bật thì không ai đọc nữa.
 */
function sameMoney(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b
  return Math.round(a) === Math.round(b)
}

/**
 * O25 REQ-3 (`../specs/org_missing_attendance/`) — những ngày LÀM VIỆC đã
 * qua trong kỳ mà **cả đội không có một bản ghi nào**: gần như chắc chắn là
 * quên chấm, và chốt sổ trên dữ liệu thủng là thứ không sửa lại được rẻ.
 *
 * - Chỉ đếm ngày `<= todayIso` — ngày tương lai trống là bình thường.
 * - Bỏ Chủ nhật (📌 đã chốt): ngày nghỉ phổ biến nhất VN; đếm cả CN là 4–5
 *   cảnh báo oan mỗi kỳ và người ta sẽ học cách bỏ qua cảnh báo.
 * - `rejected` không tính là "có bản ghi" — công bị từ chối không lấp lỗ.
 *
 * Trả mảng `yyyy-MM-dd` tăng dần; RỖNG = không có gì đáng ngại.
 */
export function emptyTeamDays(
  entries: readonly { date: string; status?: string }[],
  span: { start: string; end: string },
  todayIso: string,
): string[] {
  const covered = new Set(
    entries.filter((e) => e.status !== 'rejected').map((e) => e.date),
  )
  const result: string[] = []
  const cursor = new Date(`${span.start}T00:00:00Z`)
  for (;;) {
    const iso = cursor.toISOString().slice(0, 10)
    if (iso > span.end || iso > todayIso) break
    if (cursor.getUTCDay() !== 0 && !covered.has(iso)) result.push(iso)
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return result
}
