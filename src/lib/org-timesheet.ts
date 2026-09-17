/**
 * **Bảng công cấp tổ chức** (`specs/org_entries/`, REQ-9 + REQ-10) — gom bản ghi
 * công của `GET /entries?scope=org` thành **ma trận người × ngày** (nhánh quản lý)
 * và thành **danh sách theo ngày** (nhánh Nhân sự).
 *
 * Thuần TS: không import React, không gọi mạng — theo quy ước `src/lib/`.
 *
 * ## 🔴 Ba luật của file này, cả ba đều là luật SỐ, không phải luật hiển thị
 *
 * 1. **Công thức công quy đổi không có bản thứ hai.** Nó ở `stats.ts`
 *    (`workUnitsFor`) và file này **gọi** nó. `stats.ts` tự ghi ràng buộc *"cùng 1
 *    tài khoản xem trên web và trên app phải ra CÙNG một số"*; một bản copy ở đây
 *    sẽ làm cùng một bản ghi ra hai con số tuỳ chỗ xem.
 * 2. **`undefined` ≠ `0`.** Mọi field số ở đây là **tuỳ chọn**: vắng nghĩa là
 *    *"không có dữ liệu"*, `0` nghĩa là *"đã đo và bằng không"*. `OrgOverview` đã
 *    dựng nguyên tắc này: *"một ô 'Công tháng này: 0' trông như một sự thật đã đo
 *    được, và Chủ sẽ tưởng nhân viên không chấm công."*
 * 3. **Tiền: tuyệt đối không `?? 0`.** Với `MANAGER`, `strip_money` **xoá hẳn key**
 *    `unit_rate` (không trả `null`, không trả `0`) — và `0` là **đơn giá hợp lệ**
 *    (làm không lương / tình nguyện). Nên `income` vắng mặt khi không tính được, và
 *    nơi gọi phải **không render cột**, chứ không render `0`.
 *
 * ⚪ **Không lọc lại theo vai trò ở đây.** Backend đã lọc (REQ-2.1: Nhân sự chỉ nhận
 * bản ghi của mình) và `lib/org.ts` ghi rõ *"Backend mới là nơi chặn"*. `withMoney`
 * chỉ quyết định **có tính** cột tiền hay không, không phải một tầng phân quyền.
 */

import type { OrgMember } from './org'
import type { OrgWorkType } from './org-catalog'
import type { OrgWorkplaceRate } from './org-rates'
import { isWithinSpan, spanDays, workUnitsFor, type DateSpan } from './stats'
import { strongerDayKind, type DayKind } from './org-calendar'
import type { TimeBlockJson } from './org-rate-scheme'

// ─────────────────────────────────────────────────────────────────────────────
// Kiểu dữ liệu — khớp response `GET /entries?scope=org`
// ─────────────────────────────────────────────────────────────────────────────

/** 3 giá trị, khớp `EntryStatus` + CHECK `entries_status_chk` ở DB. Không có giá trị thứ tư. */
export type OrgEntryStatus = 'pending' | 'approved' | 'rejected'

/**
 * Một dòng của `GET /entries?scope=org`.
 *
 * Nguồn sự thật: `so_cham_cong_backend/src/modules/attendance/entry/models/entry.model.ts`.
 * Không có compiler nào bắt được chỗ lệch giữa hai repo — khi file đó đổi, phải đổi
 * ở đây.
 *
 * 🔴 Khác `Entry` ở `./models.ts` (bản ghi **cá nhân**) ở đúng chỗ dễ làm sai nhất:
 * `entry.model.ts` gọi đây là *"thay đổi ngữ nghĩa dễ làm sai nhất"* của migration
 * `20260730000004` — **`user_id` một mình KHÔNG còn nghĩa là bản ghi cá nhân**, bản
 * ghi cá nhân là `organization_id IS NULL`. Vì vậy hai đường có hai kiểu, không
 * dùng chung một kiểu rồi thêm field tuỳ chọn.
 *
 * ⚪ Response còn `user_id`, `organization_id`, `note`, `workplace_id`,
 * `created_at`… — **cố ý không khai** vì bảng công không dùng. Không khai KHÔNG có
 * nghĩa là backend không trả (cùng khuôn ghi chú ở `models.ts`).
 */
export interface OrgEntry {
  id: string
  /** `yyyy-MM-dd`. */
  date: string
  hours: number
  work_type_id: string
  /**
   * `organization_members.id` của người **bị chấm** — trục "người" của ma trận.
   *
   * `null` về mặt kiểu là có thể (cột cho phép NULL cho bản ghi cá nhân), nhưng một
   * bản ghi trả về từ `?scope=org` thì luôn có. Khai `| null` để nơi gọi phải nghĩ
   * tới trường hợp đó thay vì `!` cho qua — bản ghi không biết của ai **không được
   * biến mất khỏi tổng**, xem `UNKNOWN_MEMBER_ROW_ID`.
   */
  member_id: string | null
  /**
   * Công trình / địa điểm (O12 — `specs/org_workplaces/`).
   *
   * `null` = **chưa gán**, và đó là trạng thái của **mọi** bản ghi tạo trước 2026-08-02
   * — chấm công không bắt buộc chọn công trình (REQ-2.2, chốt OQ-3). Bộ lọc phải có một
   * nhóm riêng cho chúng, xem `workplaceFilterOptions`.
   *
   * ⚠️ **Chỉ là ngữ cảnh để lọc/báo cáo.** Phạm vi quyền của Quản lý đi theo **nhân
   * sự**, không theo field này — xem `specs/org_teams/`.
   */
  workplace_id: string | null
  /** O7 vòng 3b — buổi ca của lần quét mã theo ca; vắng/null = không theo ca hoặc backend cũ. */
  shift_id?: string | null
  /** org_work_calendar REQ-3 — dấu loại ngày server đóng lúc ghi; vắng = backend cũ. */
  day_kind?: DayKind
  /** org_time_blocks — Σ khối × hệ số (DECIMAL về string); null = chưa sinh khối. */
  weighted_hours?: number | string | null
  premium_hours?: number | string | null
  blocks?: TimeBlockJson[]
  /**
   * 🔴 **SỬA 2026-09-04 — F-009.** Bản trước của docblock này ghi *"Không lọc theo
   * field này ở web. Cả `pending` và `rejected` đều được cộng vào tổng"*, với lý do
   * *"màn duyệt công là O3 Phase 2, ngoài phạm vi `org_entries`"*. **Lý do đó hết
   * hiệu lực** từ khi duyệt công ship — và hệ quả là bản ghi **đã bị từ chối** vẫn
   * sinh tiền trong ma trận, CSV, phiếu công và bảng ký.
   *
   * Luật hiện tại — xem [countsTowardTotals]:
   * - `rejected` → **không** cộng vào bất kỳ tổng nào
   * - `pending`  → **vẫn** cộng (công đã làm, chưa ai phủ nhận — OQ-3 của O22)
   *
   * ⚠️ Đây **không** phải luật chỉ có ở web: backend loại `rejected` ngay ở tầng
   * query của `member_income.service.ts`, nên hai phía cho cùng một con số.
   *
   * Nhánh Nhân sự **hiện** trạng thái ra để người chấm biết công của mình còn đang
   * chờ duyệt — REQ-8. Bản ghi bị từ chối cũng **vẫn hiện** ở bảng kê chi tiết kèm
   * `status_reason`; nó chỉ không vào **tổng**.
   */
  status: OrgEntryStatus
  /**
   * Lý do của TRẠNG THÁI HIỆN TẠI (`org_entry_approval` REQ-5) — server set khi
   * từ chối, `null` khi duyệt. Nhân sự đọc nó ngay tại dòng bản ghi của mình.
   * `?` vì deploy-tolerance, cùng lý do `approval_mode` bên `org.ts`.
   */
  status_reason?: string | null
  /**
   * Vì sao bản ghi `pending` (REQ-4): `'self'` = tự chấm chờ duyệt ·
   * `'out_of_window'` = vào/ra ngoài khung giờ ca · `null`/vắng = pending cũ
   * trước migration — hiện nhãn "chờ duyệt" chung, không đoán.
   */
  pending_source?: 'self' | 'out_of_window' | 'out_of_branch' | 'suspect_device' | 'suspect_location' | 'missing_clock_out' | 'unverified_out' | null
  /**
   * Ghi chú của bản ghi.
   *
   * Ma trận **không** dùng field này (một ô 40px không chứa được câu ghi chú), nhưng
   * **phiếu công** (O19) thì có — "làm bù ngày 12", "nghỉ nửa ngày" là chỗ duy nhất
   * giải thích được một con số lạ trên tờ giấy hai bên sắp ký.
   *
   * Khai `?` vì nó **không có** trong bản khai trước và ma trận đã chạy mà không cần
   * — chứ không phải vì backend lúc có lúc không: `list_org` trả `e.toJSON()` (cả
   * hàng), `strip_money` chỉ xoá field tiền, nên `note` luôn về.
   */
  note?: string | null
  /**
   * O23 — chấm giờ vào–ra (`specs/clock_in_out/`). Tất cả khai `?` vì bản
   * ghi kiểu tick (toàn bộ dữ liệu cũ) không có, và test cũ dựng `OrgEntry`
   * không cần biết tới chúng.
   *
   * 🔴 `is_open`/`missing_clock_out` do SERVER tính (ngưỡng 16h sống ở một
   * chỗ duy nhất — `shift_window.ts` phía backend). Web chỉ đọc, không tự
   * suy từ `clock_in`/`clock_out`.
   */
  clock_in?: string | null
  clock_out?: string | null
  late_minutes?: number | null
  early_leave_minutes?: number | null
  is_open?: boolean
  missing_clock_out?: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Kết quả
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Một ô của ma trận. **Chỉ tồn tại khi ngày đó có bản ghi** — ngày không có bản ghi
 * là `null` trong `TimesheetRow.cells`, tức **ô trống**, không phải `0` (REQ-9.1).
 */
export interface TimesheetCell {
  entryCount: number
  /** Ô có công vào ngày lễ / nghỉ tuần (lễ thắng, REQ-3.2). Chỉ để tô + title, không đổi số. */
  dayKind?: DayKind
  /**
   * Σ công quy đổi của ngày đó — nhiều bản ghi cùng ngày là **hợp lệ** (O3 cho phép
   * 2 loại công trong một ngày) và ô hiện **tổng**, chi tiết từng loại để cho O5.
   *
   * `undefined` = có bản ghi nhưng **không quy đổi được** (loại công đã bị xoá, hoặc
   * `standard_hours` ≤ 0). Khác `0` — xem luật 2 ở đầu file.
   */
  workUnits?: number
}

/** Tổng của một hàng (hoặc của cả bảng). Mọi field số đều **tuỳ chọn** — xem luật 2. */
export interface TimesheetTotals {
  /** Số bản ghi trong kỳ. `0` ở đây là đếm thật, nên **không** tuỳ chọn. */
  entryCount: number
  /** Σ công quy đổi. `undefined` = không có bản ghi nào quy đổi được. */
  workUnits?: number
  /**
   * Σ thu nhập.
   *
   * `undefined` khi **một trong hai**: người xem không được thấy tiền
   * (`withMoney: false`), hoặc không có bản ghi nào định giá được. Hai tình huống đó
   * cố ý **không** phân biệt ở đây: chỗ quyết định "có render cột tiền hay không" là
   * `canSeeMoney(role)` ở tầng component, và trong cột đó `undefined` chỉ có một
   * nghĩa — *"không có số để hiện"*.
   */
  income?: number
  /** Số bản ghi không quy đổi được ra công (loại công đã xoá / `standard_hours` ≤ 0). */
  unconvertibleCount: number
  /**
   * Số bản ghi quy đổi được công **nhưng thiếu đơn giá** → không cộng được vào
   * `income`. Luôn `0` khi `withMoney: false` (không tính tiền thì không thiếu gì).
   */
  unpricedCount: number
}

/**
 * `id` của hàng gom các bản ghi có `member_id` **không nằm trong danh sách nhân sự**
 * (nhân sự đã bị gỡ khỏi tổ chức, hoặc ngoài phạm vi mà `GET /organizations/members`
 * trả về).
 *
 * 🔴 Vì sao phải có hàng này thay vì bỏ qua: bỏ qua nghĩa là **tổng của bảng nhỏ hơn
 * tổng thật** mà không có dấu hiệu nào — đúng loại lỗi mà `lib/org.ts` ghi lại khi
 * gom `computeHeadcount` về một chỗ (*"đếm ở nhiều chỗ là cách chắc nhất để hai con
 * số lệch nhau mà không ai thấy"*). Hàng này giữ **tổng cột = Σ hàng**.
 */
export const UNKNOWN_MEMBER_ROW_ID = '__unknown__'

export interface TimesheetRow {
  /** `organization_members.id`, hoặc `UNKNOWN_MEMBER_ROW_ID`. */
  id: string
  /** `null` với hàng `UNKNOWN_MEMBER_ROW_ID` — nơi gọi tự lấy chữ từ i18n. */
  memberName: string | null
  /** Song song `TimesheetMatrix.days`; `null` = **không có bản ghi** ngày đó. */
  cells: (TimesheetCell | null)[]
  total: TimesheetTotals
}

export interface TimesheetMatrix {
  /** Mọi ngày của kỳ (`yyyy-MM-dd`), **kể cả ngày không ai chấm** — trục ngang. */
  days: string[]
  /** Một hàng mỗi nhân sự, **kể cả người không có bản ghi nào** (hàng toàn ô trống). */
  rows: TimesheetRow[]
  totals: TimesheetTotals
  /**
   * Những `row.id` **không** được cộng vào `totals` — bản sao của
   * `BuildTimesheetOptions.excludeFromTotalsMemberIds`, do chính `buildTimesheetMatrix`
   * ghi lại.
   *
   * 🔴 **Tồn tại để `dayColumnTotals()` không cần nhận lại danh sách đó.** Nếu nó nhận
   * tham số thứ hai, nơi gọi phải truyền **cùng một danh sách hai lần** — và ngày nào đó
   * hai chỗ sẽ lệch nhau, làm **tổng cột ≠ tổng cuối bảng** trong cùng một file. Đúng
   * kiểu lỗi mà cả spec `org_timesheet_export` sinh ra để chặn, nên không để nó quay lại
   * qua cửa sau.
   *
   * Rỗng khi không loại ai.
   */
  excludedFromTotals: ReadonlySet<string>
}

export interface BuildTimesheetOptions {
  /**
   * `canSeeMoney(role)` — **truyền vào, đừng suy lại ở đây**. `lib/org.ts` giữ danh
   * sách vai trò; file này không được có bản thứ hai của luật đó.
   */
  withMoney: boolean
  /**
   * 🔴 **Đơn giá riêng theo người** (O2, `GET /workplace-rates?scope=org`) — tầng 3
   * của `resolve_rate`, **đè lên** `OrgWorkType.unit_rate` (tầng 4).
   *
   * ⚠️ Mặc định `[]` là một **thoả hiệp có ghi chú, không phải mặc định vô hại**:
   * `design.web.md` chỉ kê **2** lời gọi API (`/entries` + `/work-types`), nên chừng
   * nào nơi gọi chưa truyền mảng này thì cột thu nhập được tính bằng **đơn giá chung**
   * — và với tổ chức đã khai đơn giá riêng theo người thì đó là **số sai**, sai đúng
   * kiểu mà cả spec này cố tránh. Đã báo ra ở lượt implement W1.
   *
   * → Khi nơi gọi thêm lời gọi thứ ba, truyền vào đây; **không** cần sửa gì khác.
   */
  memberRates?: OrgWorkplaceRate[]
  /**
   * 🔴 Nhân sự **không được cộng vào `TimesheetMatrix.totals`** — trên thực tế là nhóm
   * **lương tháng cố định** (O17). Hàng của họ vẫn dựng đầy đủ (`cells` + `total`) để
   * nơi gọi render `—`; chỉ **tổng của cả bảng** là không nhận.
   *
   * ## Vì sao tuỳ chọn này tồn tại
   *
   * Hai mô hình lương chạy **ngược chiều** và không cộng chung được. Thu nhập thật của
   * nhóm lương tháng là `lương cơ bản − ngày vắng`, do `monthlySalaryIncome()` sở hữu và
   * hiện ở `/reconcile` + `/slip`. Bản ghi công cũ của họ **vẫn còn** (người chuyển từ
   * khoán sang lương tháng không bị xoá lịch sử), nên cộng thêm thu nhập suy từ bản ghi
   * là **trả lương hai lần** — và không có gì kêu, vì cả hai con số đều đúng theo công
   * thức của nó.
   *
   * Trước 2026-08-03 việc loại nhóm này **chỉ làm ở tầng render, từng hàng một**, nên
   * `<tfoot>` của `OrgTimesheetMatrix` in một tổng đã gồm họ: **Σ các hàng ≠ dòng tổng**
   * ngay khi tổ chức có một nhân sự lương tháng có bản ghi. Đặt luật ở đây là để màn
   * hình và file CSV không thể lệch nhau (`specs/org_timesheet_export/` W1).
   *
   * ## ⚠️ `entryCount` VẪN được cộng, ba field còn lại thì không
   *
   * `entryCount` là **đếm bản ghi**, không phải cộng tiền — docstring của nó ghi rõ
   * *"`0` ở đây là đếm thật"*. Nó cũng là thứ `OrgTimesheetMatrix` dùng để quyết định
   * hiện bảng hay hiện "kỳ này chưa có bản ghi": trừ nó ra thì một tổ chức **toàn**
   * nhân sự lương tháng sẽ thấy chữ "chưa có bản ghi" trong khi bảng có đủ hàng.
   *
   * `unconvertibleCount`/`unpricedCount` thì **không** cộng: chúng có nghĩa *"số bản ghi
   * đáng lẽ vào tổng nhưng không vào được"* — dùng để cảnh báo tổng nhỏ hơn sự thật. Bản
   * ghi bị loại có chủ đích không thuộc loại đó, đếm vào là báo động giả.
   *
   * Mặc định (không truyền) ⇒ **không loại ai** — mọi chỗ gọi cũ giữ nguyên hành vi.
   */
  excludeFromTotalsMemberIds?: readonly string[]
}

/**
 * `member_id` của những nhân sự **không tính tiền theo khoán** — nhóm lương tháng
 * (O17) + nhóm lương giờ (O22). Đây là danh sách để đưa vào
 * `excludeFromTotalsMemberIds`.
 *
 * 🔴 MỘT hàm cho CẢ BA nơi gọi (`OrgTimesheetMatrix` · CSV export · bản in) — trước
 * O22 mỗi nơi tự lọc `salary_model === 'MONTHLY'`, và thêm giá trị thứ ba nghĩa là
 * sửa ba chỗ mà quên một chỗ sẽ làm màn hình và file CSV lệch nhau đúng kiểu lỗi
 * `specs/org_timesheet_export/` sinh ra để chặn.
 *
 * Tiền của hai nhóm này do `monthlySalaryIncome()` / `hourlyIncome()` sở hữu — cộng
 * thêm thu nhập khoán suy từ bản ghi công của họ là **trả lương hai lần**.
 */
/**
 * Bản ghi này có được cộng vào **tổng** không — F-009, chốt 2026-09-04.
 *
 * 🔴 Một vị ngữ, dùng ở **mọi** bề mặt tổng. Trước hôm nay điều kiện này không tồn
 * tại ở đâu cả, nên bản ghi **đã bị từ chối** vẫn sinh tiền trong ma trận, CSV,
 * phiếu công O19 và bảng ký O14.
 *
 * ⚠️ **Chỉ loại đúng một giá trị.** `pending` là công **đã làm** mà chưa ai phủ
 * nhận — loại nó là trả thiếu tiền cho người thật (OQ-3 của `hourly_pay_model`).
 * Đừng "dọn cho nhất quán" bằng cách loại cả hai.
 *
 * ⚠️ Đây là câu hỏi về **TỔNG**, không phải về **hiển thị**. Bảng kê chi tiết ngày
 * vẫn phải hiện dòng bị từ chối kèm `status_reason` — nhân sự cần đọc được vì sao
 * công của mình không được tính. Xem `buildEntryRows`.
 */
export function countsTowardTotals(entry: Pick<OrgEntry, 'status'>): boolean {
  return entry.status !== 'rejected'
}

/**
 * Ngày này có nằm trong **cửa sổ thuộc tổ chức** của người đó không — F-065,
 * chốt 2026-09-05.
 *
 * 🔴 Cùng một vị ngữ với `countsTowardTotals`, và cùng một lý do: nhóm lương giờ
 * và khoán ăn tiền **từ bản ghi**, nên một bản ghi nằm ngoài `joined_at…left_at`
 * vẫn sinh tiền cho người đã nghỉ việc. Nhóm lương tháng đã được `membershipWindow`
 * lo (F-004) — đây là nửa còn lại.
 *
 * ⚠️ `undefined` ≠ `null`: backend cũ chưa biết khái niệm mốc thì **không kẹp gì**.
 * Xem docblock `joined_at` trong `org.ts`.
 */
export function withinMembership(
  date: string,
  member: Pick<OrgMember, 'joined_at' | 'left_at'>,
): boolean {
  const day = date.slice(0, 10)
  if (member.joined_at != null && day < member.joined_at.slice(0, 10)) return false
  if (member.left_at != null && day > member.left_at.slice(0, 10)) return false
  return true
}

export function nonPieceRateMemberIds(
  members: readonly Pick<OrgMember, 'id' | 'salary_model'>[],
): string[] {
  return members
    .filter((m) => m.salary_model === 'MONTHLY' || m.salary_model === 'HOURLY')
    .map((m) => m.id)
}

/**
 * Tổng GIỜ + thu nhập theo giờ của MỘT nhân sự lương giờ trong kỳ — O22 REQ-4.
 *
 * Trả về dữ liệu cho hai cột tổng của hàng HOURLY trên ma trận, và cho `/reconcile`
 * + `/slip`. Bản ghi ĐANG MỞ không đóng góp (cùng luật `hourlyIncome`).
 *
 * `hours` là **giờ thô** — không phải công quy đổi. Hai đơn vị này khác nhau và cột
 * `salary_model` của người đọc là thứ phân biệt (chốt OQ-1 của O22).
 */
export function hourlyMemberHours(
  entries: readonly OrgEntry[],
  member: string | Pick<OrgMember, 'id' | 'joined_at' | 'left_at'>,
  span: DateSpan,
): { totalHours: number; hoursByDay: Map<string, number>; weightedByDay: Map<string, number> } {
  // Nhận cả `string`: `OrgMyEntriesList` chỉ có id, và backend đã lọc sẵn cho nó.
  const memberId = typeof member === 'string' ? member : member.id
  const window = typeof member === 'string' ? null : member
  const hoursByDay = new Map<string, number>()
  // org_time_blocks — giờ đã nhân hệ số theo ngày (`by_time`); vắng field ⇒ bằng giờ thô.
  const weightedByDay = new Map<string, number>()
  let totalHours = 0
  for (const entry of entries) {
    if (entry.member_id !== memberId) continue
    if (!isWithinSpan(entry.date, span)) continue
    if (entry.is_open) continue
    // F-009 — bản ghi bị từ chối không vào giờ, và giờ ở đây ra thẳng tiền.
    if (!countsTowardTotals(entry)) continue
    // F-065 — giờ ngoài cửa sổ thuộc tổ chức cũng ra thẳng tiền.
    if (window && !withinMembership(entry.date, window)) continue
    hoursByDay.set(entry.date, (hoursByDay.get(entry.date) ?? 0) + entry.hours)
    weightedByDay.set(entry.date, (weightedByDay.get(entry.date) ?? 0) + Number(entry.weighted_hours ?? entry.hours))
    totalHours += entry.hours
  }
  return { totalHours, hoursByDay, weightedByDay }
}

/**
 * org_time_blocks REQ-9 — Σ `premium_hours` của một người trong kỳ (cùng bộ lọc với
 * `hourlyMemberHours`): phần THÊM của lương tháng khi tổ chức ở `by_time`.
 */
export function memberPremiumHours(
  entries: readonly OrgEntry[],
  member: string | Pick<OrgMember, 'id' | 'joined_at' | 'left_at'>,
  span: DateSpan,
): number {
  const memberId = typeof member === 'string' ? member : member.id
  const window = typeof member === 'string' ? null : member
  let total = 0
  for (const entry of entries) {
    if (entry.member_id !== memberId) continue
    if (!isWithinSpan(entry.date, span)) continue
    if (entry.is_open) continue
    if (!countsTowardTotals(entry)) continue
    if (window && !withinMembership(entry.date, window)) continue
    total += Number(entry.premium_hours ?? 0)
  }
  return total
}

// ─────────────────────────────────────────────────────────────────────────────
// Ngày của kỳ
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Số cột tối đa. Kỳ của bản này là **tháng dương lịch** (≤ 31 ngày); giới hạn tồn
 * tại để một `span` sai (do `?anchor=` bịa) không dựng ra bảng 10.000 cột rồi làm
 * treo trình duyệt — hỏng phải thấy được, không phải làm chậm dần.
 */
const MAX_DAYS = 62

function parseIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  // Giờ LOCAL, không `new Date(iso)` — chuỗi `yyyy-MM-dd` bị parse như UTC và lệch
  // một ngày ở múi giờ VN. Cùng lý do đã ghi ở `stats.ts`.
  return new Date(year, month - 1, day)
}

function toIso(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Mọi ngày của kỳ, **tính cả 2 đầu**. Kỳ rỗng/ngược đầu → `[]`. */
export function enumerateSpanDays(span: DateSpan): string[] {
  const count = spanDays(span)
  if (!Number.isFinite(count) || count <= 0) return []
  const start = parseIso(span.start)
  const days: string[] = []
  for (let i = 0; i < Math.min(count, MAX_DAYS); i++) {
    days.push(toIso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)))
  }
  return days
}

/** `yyyy-MM-dd` → số ngày trong tháng, để làm đầu cột. Cắt chuỗi, không dựng `Date`. */
export function dayOfMonth(iso: string): number {
  return Number(iso.slice(8, 10))
}

/** `yyyy-MM-dd` → ngày đọc được theo locale (dùng cho `title` của đầu cột, nhãn dòng). */
export function formatIsoDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(parseIso(iso))
}

// ─────────────────────────────────────────────────────────────────────────────
// Đơn giá
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Bảng tra đơn giá riêng theo cặp (nhân sự, loại công) — O(1) cho từng bản ghi.
 * Cùng khuôn `buildRateLookup` của `stats.ts`, nhưng trục là **người** chứ không
 * phải **nơi làm việc**: đó là tầng 3 của `resolve_rate`, không phải tầng 2.
 */
function buildMemberRateLookup(rates: OrgWorkplaceRate[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const rate of rates) {
    // `workplace_id` phải là `null` mới là tầng 3. Hàng có cả hai trục không tồn
    // tại (CHECK `wr_scope_chk` ở DB chặn), nhưng đọc theo đúng định nghĩa thì
    // không phụ thuộc vào việc nhớ điều đó.
    if (rate.workplace_id != null) continue
    map.set(`${rate.member_id}|${rate.work_type_id}`, Number(rate.unit_rate))
  }
  return map
}

/**
 * Đơn giá áp cho một bản ghi công cấp tổ chức: **tầng 3 (theo người) → tầng 4 (chung)**.
 *
 * `undefined` = **không biết đơn giá**, khác `0`:
 * - người xem là `MANAGER` → `unit_rate` đã bị `strip_money` xoá khỏi object;
 * - hoặc loại công của bản ghi không còn trong danh mục.
 *
 * 🔴 So sánh với `undefined`, **không** dùng `||`/truthiness: đơn giá `0` là khai
 * thật (làm không lương / tình nguyện) và phải **thắng** đơn giá chung. Đúng cái bẫy
 * mà `resolveUnitRate` ở `stats.ts` đã ghi chú để tránh.
 */
function resolveOrgUnitRate(
  workType: OrgWorkType,
  memberId: string | null,
  ratesByPair: Map<string, number>,
): number | undefined {
  if (memberId != null) {
    const override = ratesByPair.get(`${memberId}|${workType.id}`)
    if (override !== undefined && Number.isFinite(override)) return override
  }
  if (workType.unit_rate === undefined) return undefined
  const rate = Number(workType.unit_rate)
  return Number.isFinite(rate) ? rate : undefined
}

// ─────────────────────────────────────────────────────────────────────────────
// Một bản ghi → công + tiền
// ─────────────────────────────────────────────────────────────────────────────

/** Một bản ghi công đã quy đổi — hàng của danh sách Nhân sự (REQ-10.1). */
export interface OrgEntryRow {
  id: string
  date: string
  hours: number
  status: OrgEntryStatus
  /** Lý do từ chối (`org_entry_approval` REQ-5) — chỉ có khi `status = rejected`. */
  statusReason: string | null
  /** `null` = loại công không còn trong danh mục (đã xoá) — nơi gọi tự lấy chữ i18n. */
  workTypeName: string | null
  /** `undefined` = không quy đổi được. Xem `TimesheetCell.workUnits`. */
  workUnits?: number
  /** `undefined` = không được xem tiền, hoặc không biết đơn giá. Xem `TimesheetTotals.income`. */
  income?: number
  /** Ghi chú — chỉ **phiếu công** (O19) hiện; danh sách Nhân sự bỏ qua. */
  note: string | null
}

function priceEntry(
  entry: OrgEntry,
  workType: OrgWorkType | undefined,
  ratesByPair: Map<string, number>,
  withMoney: boolean,
): { workUnits?: number; income?: number } {
  if (!workType) return {}
  const workUnits = workUnitsFor(workType, entry.hours)
  if (workUnits === null) return {}
  if (!withMoney) return { workUnits }
  const rate = resolveOrgUnitRate(workType, entry.member_id, ratesByPair)
  // Thu nhập = công quy đổi × đơn giá (khớp `incomeFor` bên app, xem `stats.ts`).
  return rate === undefined ? { workUnits } : { workUnits, income: workUnits * rate }
}

/**
 * Cộng một bản ghi vào một bộ tổng, giữ đúng ngữ nghĩa `undefined` ≠ `0`.
 *
 * 🔴 `withMoney` phải truyền vào chứ không suy từ `priced.income === undefined`:
 * suy như vậy thì **mọi** bản ghi của người xem không được thấy tiền (`MANAGER`) đều
 * bị đếm là *"thiếu đơn giá"*, và bảng của Quản lý sẽ hiện lời cảnh báo *"một số bản
 * ghi không cộng được vào tổng"* trong khi tổng công của họ hoàn toàn đầy đủ.
 * "Không tính tiền" và "tính tiền nhưng thiếu đơn giá" là hai chuyện khác nhau.
 */
function addToTotals(
  totals: TimesheetTotals,
  priced: { workUnits?: number; income?: number },
  withMoney: boolean,
) {
  totals.entryCount += 1
  if (priced.workUnits === undefined) {
    totals.unconvertibleCount += 1
    return
  }
  totals.workUnits = (totals.workUnits ?? 0) + priced.workUnits
  if (!withMoney) return
  if (priced.income === undefined) {
    totals.unpricedCount += 1
    return
  }
  totals.income = (totals.income ?? 0) + priced.income
}

function emptyTotals(): TimesheetTotals {
  return { entryCount: 0, unconvertibleCount: 0, unpricedCount: 0 }
}

// ─────────────────────────────────────────────────────────────────────────────
// Ma trận người × ngày — REQ-9
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Gom bản ghi công của cả tổ chức thành ma trận **người × ngày**.
 *
 * - Hàng: **mọi** nhân sự trong `members`, theo đúng thứ tự truyền vào (không tự
 *   sắp lại — thứ tự là quyết định của endpoint, và bảng nhân sự ở `/org` dùng cùng
 *   thứ tự đó; sắp khác ở đây là làm hai màn nói hai chuyện). Người không có bản ghi
 *   nào vẫn có hàng, **toàn ô trống** (REQ-9.1: ô trống ≠ `0`).
 * - Cột: mọi ngày của `span`, kể cả ngày không ai chấm.
 * - Bản ghi ngoài `span` bị **bỏ qua** (`isWithinSpan`) — không tin rằng server đã
 *   lọc đúng khoảng ngày, vì `from`/`to` là **tuỳ chọn** ở API.
 */
export function buildTimesheetMatrix(
  entries: OrgEntry[],
  workTypes: OrgWorkType[],
  members: OrgMember[],
  span: DateSpan,
  opts: BuildTimesheetOptions,
): TimesheetMatrix {
  const days = enumerateSpanDays(span)
  const dayIndex = new Map(days.map((day, index) => [day, index]))
  const workTypeById = new Map(workTypes.map((wt) => [wt.id, wt]))
  const ratesByPair = buildMemberRateLookup(opts.memberRates ?? [])
  // `Set` chứ không `.includes()` trong vòng lặp: bảng có thể ~50 người × 31 ngày, và
  // vòng lặp dưới chạy một lần cho MỖI bản ghi.
  const excludedFromTotals = new Set(opts.excludeFromTotalsMemberIds ?? [])

  const memberById = new Map(members.map((m) => [m.id, m]))
  const rowById = new Map<string, TimesheetRow>()
  const newRow = (id: string, memberName: string | null): TimesheetRow => ({
    id,
    memberName,
    cells: days.map(() => null),
    total: emptyTotals(),
  })
  const rows = members.map((member) => {
    const row = newRow(member.id, member.display_name)
    rowById.set(member.id, row)
    return row
  })

  const totals = emptyTotals()
  let unknownRow: TimesheetRow | undefined

  for (const entry of entries) {
    if (!isWithinSpan(entry.date, span)) continue
    // F-009 — không vào ô, cũng không vào tổng: ma trận là bề mặt TỔNG.
    if (!countsTowardTotals(entry)) continue
    // F-065 — cùng lẽ: bản ghi ngoài cửa sổ thuộc tổ chức không vào tổng nào.
    const owner = entry.member_id === null ? undefined : memberById.get(entry.member_id)
    if (owner && !withinMembership(entry.date, owner)) continue
    const index = dayIndex.get(entry.date)
    // Ngày nằm trong `span` nhưng không có cột: chỉ xảy ra khi `span` dài hơn
    // `MAX_DAYS`. Bỏ qua **cả** khỏi tổng, chứ không cộng vào một ô không hiện —
    // tổng phải luôn bằng những gì bảng cho thấy.
    if (index === undefined) continue

    let row = entry.member_id === null ? undefined : rowById.get(entry.member_id)
    if (!row) {
      unknownRow ??= newRow(UNKNOWN_MEMBER_ROW_ID, null)
      row = unknownRow
    }

    /*
     * O23 — bản ghi ĐANG MỞ (vào ca, chưa tan ca) không có số giờ thật
     * (REQ-5): `hours = 0` nên cộng vào tổng không sai SỐ, nhưng nó cộng
     * `entryCount` của tổng ⇒ "số buổi trong kỳ" đếm cả một ca chưa xong.
     * Ô của ngày đó vẫn được đánh dấu (cell.entryCount) để bảng không trông
     * như "chưa chấm" — người ta ĐANG trong ca. Chỉ tổng là không nhận.
     * CSV export dùng chung hàm này nên màn hình và file không thể lệch.
     */
    if (entry.is_open) {
      const openCell = row.cells[index] ?? { entryCount: 0 }
      openCell.entryCount += 1
      openCell.dayKind = strongerDayKind(openCell.dayKind, entry.day_kind)
      row.cells[index] = openCell
      continue
    }

    const priced = priceEntry(
      entry,
      workTypeById.get(entry.work_type_id),
      ratesByPair,
      opts.withMoney,
    )

    const cell = row.cells[index] ?? { entryCount: 0 }
    cell.entryCount += 1
    cell.dayKind = strongerDayKind(cell.dayKind, entry.day_kind)
    if (priced.workUnits !== undefined) cell.workUnits = (cell.workUnits ?? 0) + priced.workUnits
    row.cells[index] = cell

    addToTotals(row.total, priced, opts.withMoney)
    if (excludedFromTotals.has(row.id)) {
      // Chỉ đếm bản ghi, không cộng công/tiền — xem `excludeFromTotalsMemberIds` để
      // biết vì sao `entryCount` là ngoại lệ duy nhất.
      totals.entryCount += 1
    } else {
      addToTotals(totals, priced, opts.withMoney)
    }
  }

  // Hàng "không rõ nhân sự" xuống cuối: nó là ngoại lệ, không phải một người.
  return {
    days,
    rows: unknownRow ? [...rows, unknownRow] : rows,
    totals,
    excludedFromTotals,
  }
}

/**
 * Σ công của **từng ngày** — song song `TimesheetMatrix.days` (REQ-8 của
 * `specs/org_timesheet_export/`).
 *
 * Bảng trên màn hình cố ý để trống hàng này (`<tfoot>` của `OrgTimesheetMatrix` có một
 * ô `colSpan` rỗng, kèm ghi chú *"tổng theo từng ngày là của O5"*). Đây là O5.
 *
 * 🔴 **`undefined` ≠ `0`**, đúng luật 2 của file này:
 * - ngày **không ai chấm** ⇒ `undefined` ⇒ ô CSV **trống** (REQ-3.1)
 * - ngày chỉ có bản ghi **không quy đổi được** ⇒ cũng `undefined` — không có gì cộng
 *   được, và `0` ở đó sẽ đọc thành *"cả đội làm 0 công"* thay vì *"không tính được"*
 * - ngày có `0` công thật (hệ số 0) ⇒ `0`, một sự thật đã đo
 *
 * ⚪ Bỏ qua đúng những hàng `matrix.excludedFromTotals` bỏ qua, nên **Σ tổng cột = tổng
 * cuối bảng** — hai con số cạnh nhau trong cùng một file không được phép lệch.
 */
export function dayColumnTotals(matrix: TimesheetMatrix): (number | undefined)[] {
  return matrix.days.map((_day, index) => {
    let sum: number | undefined
    for (const row of matrix.rows) {
      if (matrix.excludedFromTotals.has(row.id)) continue
      const workUnits = row.cells[index]?.workUnits
      if (workUnits === undefined) continue
      sum = (sum ?? 0) + workUnits
    }
    return sum
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Chia trục ngày thành khối vừa một trang A4 ngang — O14 REQ-3.1
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Số ngày tối đa của một khối bảng in.
 *
 * Con số đến từ khổ giấy, không phải thẩm mỹ (`specs/org_signable_timesheet/design.web.md`):
 * A4 ngang trừ lề còn ~277mm, trừ cột nhân sự + mô hình lương + 2 cột tổng thì còn
 * ~200mm cho trục ngày. Nhồi 31 ngày vào đó là ~6.5mm/cột — **in ra một tờ giấy không
 * đọc được**, vẫn "đủ mọi ngày" theo nghĩa kỹ thuật nhưng vô dụng theo nghĩa chứng từ.
 *
 * Export để `OrgTimesheetDoc` và test dùng **cùng một** con số thay vì mỗi nơi một `16`.
 */
export const PRINT_CHUNK_DAYS = 16

/** Σ `cells` của một dải ngày → tổng phụ. Xem `chunkMatrixDays` để biết vì sao thiếu tiền. */
function subtotalFromCells(cells: (TimesheetCell | null)[]): TimesheetTotals {
  const totals = emptyTotals()
  for (const cell of cells) {
    if (cell === null) continue
    totals.entryCount += cell.entryCount
    // `undefined` ≠ `0` (luật 2 của file này): ngày không quy đổi được **không** kéo
    // tổng phụ về `0`, nó chỉ không góp gì. Tổng phụ chỉ `undefined` khi cả dải không
    // có một ngày nào quy đổi được.
    if (cell.workUnits !== undefined) totals.workUnits = (totals.workUnits ?? 0) + cell.workUnits
  }
  return totals
}

/**
 * Chia ma trận theo **trục ngày** thành các khối ≤ `size` ngày, mỗi khối một bảng in
 * riêng (O14 REQ-3.1). Kỳ 31 ngày ⇒ 2 khối; kỳ ≤ 16 ngày ⇒ 1 khối.
 *
 * Mỗi khối là một `TimesheetMatrix` **tự nhất quán**: `totals` và `row.total` của nó nói
 * về **đúng những ngày trong `days` của nó**, không phải về cả kỳ. Nhờ vậy
 * `dayColumnTotals(chunk)` dùng được nguyên xi, và bất kỳ ai đọc một khối cũng thấy đúng
 * cái bất biến mà kiểu `TimesheetMatrix` vốn hứa.
 *
 * ## 🔴 Ba thứ khối **không** mang theo, và vì sao đó là lựa chọn chứ không phải thiếu sót
 *
 * `income`, `unconvertibleCount`, `unpricedCount` của khối **luôn vắng/`0`** — kể cả khi
 * kỳ chỉ có một khối.
 *
 * Lý do: ma trận **không lưu tiền theo từng ngày**. `TimesheetCell` chỉ có `entryCount`
 * và `workUnits` (xem chính kiểu đó), nên tổng phụ tiền của nửa kỳ là thứ **không thể
 * suy ra** từ dữ liệu có trong tay. Hai đường đi có thể:
 *
 * 1. giữ nguyên tổng **cả kỳ** trên mọi khối → trang 1 in 16 ngày kèm số tiền của 31
 *    ngày. Chứng từ **sai**, và sai theo kiểu không ai soi ra vì con số trông hợp lý;
 * 2. để vắng → ô tiền của tổng phụ **trống**. Không thêm thông tin, nhưng không nói sai.
 *
 * Chọn (2): đây là tờ giấy hai bên sắp ký, hỏng phải hỏng về phía **im lặng**, không về
 * phía **nói sai**. Và `undefined` ở `income` đã có đúng nghĩa *"không có số để hiện"*
 * (luật 2–3 ở đầu file), nên nơi gọi không cần học thêm quy ước mới.
 *
 * ⚠️ **Nhất quán kể cả khi chỉ có 1 khối, có chủ đích.** Trả về `[matrix]` nguyên bản khi
 * kỳ ≤ `size` thì `chunk.totals.income` **có** số — và người viết `OrgTimesheetDoc` sẽ
 * thấy nó chạy đúng với kỳ 16 ngày rồi **im lặng mất số tiền** khi gặp kỳ 31 ngày. Một
 * hàm cư xử khác nhau theo độ dài kỳ là cái bẫy tệ hơn hẳn việc luôn thiếu.
 *
 * → **Cột "Thu nhập"/"Tổng công" của cả kỳ đọc từ `matrix` gốc**, chỉ in ở **khối cuối**
 * (REQ-3.1: *"cột tổng toàn kỳ chỉ xuất hiện ở khối cuối, để không ai đọc tổng phụ thành
 * tổng kỳ"*). Cảnh báo *"một số bản ghi không cộng được vào tổng"* cũng đọc từ `matrix`
 * gốc — nó là cảnh báo về **kỳ**, không phải về một trang giấy.
 *
 * ## 🔴 `excludedFromTotals` được truyền nguyên (cùng `Set`)
 *
 * Thiếu nó thì `dayColumnTotals(chunk)` **cộng lại nhóm lương tháng cố định** — đúng lỗi
 * mà `specs/org_timesheet_export/` W1 vừa sửa ở `<tfoot>` của `OrgTimesheetMatrix`, chỉ
 * chui vào bằng cửa khác. Tổng phụ của khối cũng loại đúng những hàng đó, nên **Σ tổng
 * phụ mọi khối = tổng kỳ** (với `workUnits`).
 *
 * ## Kỳ rỗng ⇒ `[]`
 *
 * Chốt theo hướng "không có ngày thì không có bảng", thay vì một khối 0 ngày — một bảng
 * chỉ có cột "Nhân sự" là hiện vật vô nghĩa trên giấy.
 *
 * ⚠️ Vì vậy `chunks.map(...)` một mình sẽ ra **trang trắng** với kỳ rỗng.
 * `OrgTimesheetDoc` phải tự render khối trạng thái rỗng + **chỗ ký** (REQ Empty): kỳ chưa
 * ai chấm vẫn là một tờ bảng công hợp lệ để ký, không phải một lỗi.
 *
 * ⚪ `cells` và `memberName` **dùng chung tham chiếu** với ma trận gốc, không deep-clone:
 * cả file này coi kết quả `buildTimesheetMatrix` là bất biến sau khi dựng. Sửa một ô của
 * khối là sửa cả ma trận gốc — đừng sửa.
 *
 * @param size số ngày tối đa mỗi khối. Giá trị không phải số nguyên ≥ 1 (0, âm, `NaN`)
 *   quay về `PRINT_CHUNK_DAYS` — `0` mà đi thẳng vào vòng lặp là **treo trình duyệt**,
 *   và một tham số sai không đáng đổi lấy một trang không mở được.
 */
export function chunkMatrixDays(
  matrix: TimesheetMatrix,
  size = PRINT_CHUNK_DAYS,
): TimesheetMatrix[] {
  const step = Number.isFinite(size) && size >= 1 ? Math.floor(size) : PRINT_CHUNK_DAYS

  const chunks: TimesheetMatrix[] = []
  for (let from = 0; from < matrix.days.length; from += step) {
    const to = from + step
    // Thứ tự `rows` giữ **đúng như ma trận gốc**, kể cả hàng `UNKNOWN_MEMBER_ROW_ID` ở
    // cuối: hai bảng cạnh nhau trên cùng tờ giấy mà xếp người khác thứ tự là bắt người
    // đọc dò lại tên ở mỗi trang.
    const rows = matrix.rows.map((row) => {
      const cells = row.cells.slice(from, to)
      return { id: row.id, memberName: row.memberName, cells, total: subtotalFromCells(cells) }
    })

    const totals = emptyTotals()
    for (const row of rows) {
      // Hàng bị loại chỉ góp `entryCount`, y như `buildTimesheetMatrix` — xem
      // `excludeFromTotalsMemberIds` để biết vì sao `entryCount` là ngoại lệ duy nhất.
      totals.entryCount += row.total.entryCount
      if (matrix.excludedFromTotals.has(row.id)) continue
      if (row.total.workUnits !== undefined) {
        totals.workUnits = (totals.workUnits ?? 0) + row.total.workUnits
      }
    }

    chunks.push({
      days: matrix.days.slice(from, to),
      rows,
      totals,
      excludedFromTotals: matrix.excludedFromTotals,
    })
  }

  return chunks
}

// ─────────────────────────────────────────────────────────────────────────────
// Danh sách theo ngày của MỘT người — REQ-10
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Bản ghi công của **một** người trong kỳ, dạng danh sách theo ngày (REQ-10.1).
 *
 * Vì sao không dùng lại ma trận: ma trận cho một người là **một hàng** — 31 cột cho
 * một hàng là cách khó nhất để đọc dữ liệu của chính mình. Cùng dữ liệu, **hai mức
 * chi tiết**: ma trận gộp cả ngày thành một ô, danh sách này hiện **từng bản ghi**
 * kèm tên loại công — vì hai chỗ có lượng chỗ trống khác nhau, không phải vì hai
 * luật khác nhau.
 *
 * ⚪ **Không lọc theo `member_id`.** Backend đã lọc (REQ-2.1, REQ-10.3); lọc lại ở
 * đây là dựng tầng phân quyền thứ hai ở nơi người dùng sửa được.
 */
export function buildEntryRows(
  entries: OrgEntry[],
  workTypes: OrgWorkType[],
  span: DateSpan,
  opts: BuildTimesheetOptions,
): { rows: OrgEntryRow[]; totals: TimesheetTotals } {
  const workTypeById = new Map(workTypes.map((wt) => [wt.id, wt]))
  const ratesByPair = buildMemberRateLookup(opts.memberRates ?? [])
  const totals = emptyTotals()

  const rows = entries
    .filter((entry) => isWithinSpan(entry.date, span))
    // Tăng dần theo ngày, rồi theo `id` cho ổn định: đây là **bảng kê một kỳ**, đọc
    // xuôi từ đầu kỳ. (Khác `/entries` Cá nhân — màn đó là chỗ *chấm công hôm nay*
    // nên mới nhất lên đầu.)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((entry) => {
      const workType = workTypeById.get(entry.work_type_id)
      const priced = priceEntry(entry, workType, ratesByPair, opts.withMoney)
      /*
       * 🔴 F-009 — dòng bị từ chối **VẪN HIỆN** ở đây, chỉ không vào `totals`.
       *
       * Khác hai bề mặt kia có chủ đích: đây là bảng kê chi tiết, và nhân sự cần
       * đọc được **vì sao** công của mình không được tính (`status_reason` ngay
       * trên dòng). Lọc nó đi là làm công của họ biến mất không lời giải thích —
       * đúng thứ khiến người ta đi hỏi quản lý.
       */
      if (countsTowardTotals(entry)) addToTotals(totals, priced, opts.withMoney)
      return {
        id: entry.id,
        date: entry.date,
        hours: entry.hours,
        status: entry.status,
        statusReason: entry.status_reason ?? null,
        workTypeName: workType?.name ?? null,
        note: entry.note ?? null,
        ...priced,
      }
    })

  return { rows, totals }
}

/**
 * Nhãn đầu cột của bảng công — O13 REQ-3.2.
 *
 * `dd` khi kỳ nằm gọn trong **một** tháng dương lịch, `dd/MM` khi kỳ **vắt qua hai**
 * tháng (ngày chốt công ≠ tháng dương lịch, ví dụ 26/06–25/07).
 *
 * ## Vì sao không luôn hiện `dd/MM`
 *
 * 31 cột `dd/MM` làm bảng rộng gần gấp đôi mà **không thêm thông tin nào** khi mọi cột
 * cùng một tháng — và bảng công đã là thứ dễ tràn ngang nhất trên màn hình điện thoại.
 *
 * ## Vì sao không để nguyên tooltip như trước
 *
 * Tháng vốn nằm trong `title` của `<th>`. Nhưng tooltip **không tồn tại khi in ra giấy**
 * — mà in ra giấy chính là cách tờ bảng công này được dùng — và trên điện thoại thì
 * không có con trỏ để rê. Với kỳ 26/06–25/07 các cột chạy 26…31 rồi 1…25, và người đọc
 * phải tự suy ra chỗ nào là tháng nào.
 */
export function dayHeadLabel(iso: string, span: DateSpan): string {
  // Kỳ vắt hai tháng ⇔ `yyyy-MM` của ngày đầu khác ngày cuối. Chỉ cần so hai đầu kỳ,
  // không cần xét từng ngày: kỳ luôn là một khoảng liên tục.
  const crossesMonths = span.start.slice(0, 7) !== span.end.slice(0, 7)
  return crossesMonths ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : String(dayOfMonth(iso))
}
