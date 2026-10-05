import type {
  AdvanceDeduction,
  Allowance,
  DayOff,
  DayOffReason,
  Entry,
  UserSetting,
  WorkType,
  WorkplaceRate,
} from './models'

/**
 * Tính kỳ "Tháng" và các con số thống kê (REQ-6, REQ-6.1).
 *
 * ⚠️ Công thức + thuật toán kỳ COPY 1:1 từ app di động
 * (`so_cham_cong_app/lib/features/stats/stats_calculations.dart`) — cùng 1 tài
 * khoản xem trên web và trên app phải ra CÙNG một số. Sửa bên nào thì phải sửa
 * cả bên kia.
 *
 * Hàm thuần, không phụ thuộc React/Next — dễ kiểm bằng tay khi cần.
 */

export interface DateSpan {
  /** `yyyy-MM-dd`, bao gồm cả ngày này. */
  start: string
  /** `yyyy-MM-dd`, bao gồm cả ngày này. */
  end: string
}

/** Key trong `/user-settings` do app di động ghi (feature `pay_period`). */
export const PAY_PERIOD_SETTING_KEY = 'pay_period_end_day'

/**
 * Đọc ngày chốt công từ `/user-settings`.
 *
 * 🆕 Chuyển vào đây 2026-07-30 (trước đó là helper cục bộ trong
 * `(app)/stats/page.tsx`): trang `/advance-deductions` phải chia kỳ **giống hệt**
 * `/stats`, nếu không thì tổng tạm ứng của "kỳ tháng 7" ở 2 trang ra 2 con số
 * khác nhau. Nhân bản helper là cách chắc chắn nhất để chúng lệch nhau về sau.
 */
export function readPayPeriodEndDay(settings: UserSetting[]): number {
  const row = settings.find((s) => s.key === PAY_PERIOD_SETTING_KEY)
  const parsed = Number.parseInt(row?.value ?? '', 10)
  // Không set / không parse được → 0 = tháng dương lịch (mặc định, giữ đúng
  // hành vi app khi người dùng chưa bật kỳ tuỳ chỉnh).
  return Number.isNaN(parsed) ? 0 : parsed
}

/** Key trong `/user-settings` do app ghi (mục tiêu công hàng tháng, P6). */
export const MONTHLY_GOAL_SETTING_KEY = 'monthly_goal'

/**
 * Mục tiêu công của **một kỳ**. Mặc định **26** — đúng `AppSettings.monthlyGoal`
 * bên app (`app_settings.dart:4`).
 *
 * ⚠️ Hai điều dễ làm sai:
 *
 * 1. **KHÔNG chia theo tỷ lệ số ngày của kỳ.** App dùng
 *    `StatsRange.month => monthlyGoal` — **phẳng**
 *    (`stats_calculations.dart:265`). Nhánh `* span.days / 30` là của
 *    `StatsRange.custom`, không phải kỳ Tháng. "Cải tiến" bằng cách chia tỷ lệ ở
 *    web là làm web lệch app mọi khi kỳ công ≠ 30 ngày.
 * 2. **Giá trị có thể VẮNG hoặc CŨ.** App chỉ đẩy key này lên trong `pushNow()`
 *    — tức khi người dùng bấm "Sao lưu lên máy chủ" thủ công, **không** auto-push
 *    theo từng thay đổi. Vắng → dùng 26; và web không có cách nào biết giá trị
 *    trên server có còn khớp máy hay không.
 *
 * Vì (2), web hiện **chỉ đọc** key này. Cho sửa từ web sẽ là last-writer-wins với
 * `pushNow`/`pullNow` của app (không merge) — việc đó thuộc một spec riêng của
 * `personal_sync`, không làm ké ở đây.
 */
export function readMonthlyGoal(settings: UserSetting[]): number {
  const row = settings.find((s) => s.key === MONTHLY_GOAL_SETTING_KEY)
  const parsed = Number.parseFloat(row?.value ?? '')
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 26
}

/** `yyyy-MM-dd` (local) — dùng cho query `?anchor=`. */
export function todayLocalIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`
}

/** `?anchor=yyyy-MM-dd` → `Date`; giá trị thiếu/sai định dạng → hôm nay. */
export function parseAnchor(raw: string | undefined): Date {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    if (!Number.isNaN(date.getTime())) return date
  }
  const [year, month, day] = todayLocalIso().split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** `pay_period_end_day` hợp lệ (1..28) mới coi là kỳ tuỳ chỉnh — xem REQ-1.2 của `pay_period`. */
export function hasCustomPayPeriod(payPeriodEndDay: number): boolean {
  return Number.isInteger(payPeriodEndDay) && payPeriodEndDay >= 1 && payPeriodEndDay <= 28
}

function toIso(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Kỳ "Tháng" chứa `anchor`.
 *
 * Mặc định = tháng dương lịch. Nếu có ngày chốt công N thì kỳ = (N+1) tháng
 * trước → N tháng này. `new Date(y, m, d)` tự xử lý tràn tháng (m = 12 → tháng
 * 1 năm sau; d = 0 → ngày cuối tháng trước), giống `DateTime` của Dart.
 */
export function resolveMonthSpan(anchor: Date, payPeriodEndDay: number): DateSpan {
  if (!hasCustomPayPeriod(payPeriodEndDay)) {
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)
    return { start: toIso(start), end: toIso(end) }
  }

  const endMonthOffset = anchor.getDate() <= payPeriodEndDay ? 0 : 1
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + endMonthOffset, payPeriodEndDay)
  const start = new Date(end.getFullYear(), end.getMonth() - 1, payPeriodEndDay + 1)
  return { start: toIso(start), end: toIso(end) }
}

/**
 * Kỳ liền trước/liền sau.
 *
 * Cố tình KHÔNG tự cộng/trừ 1 tháng: lấy 1 ngày chắc chắn nằm trong kỳ cần tìm
 * rồi để `resolveMonthSpan` phân giải lại. Nhờ vậy logic kỳ tuỳ chỉnh chỉ tồn
 * tại ở MỘT chỗ — nếu nhân đôi thì chính bản sao thứ hai sẽ lệch khi ngày chốt
 * công khác mặc định (bên app cũng ghi đúng lý do này).
 */
export function shiftMonthSpan(
  span: DateSpan,
  payPeriodEndDay: number,
  direction: -1 | 1,
): DateSpan {
  const anchor =
    direction === -1
      ? addDays(parseIso(span.start), -1) // ngày trước ngày đầu kỳ → luôn thuộc kỳ trước
      : addDays(parseIso(span.end), 1) // ngày sau ngày cuối kỳ → luôn thuộc kỳ sau
  return resolveMonthSpan(anchor, payPeriodEndDay)
}

function parseIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  // Dựng theo giờ LOCAL (không `new Date(iso)` — chuỗi `yyyy-MM-dd` bị parse
  // như UTC, lệch 1 ngày ở múi giờ VN).
  return new Date(year, month - 1, day)
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/** Nhãn kỳ: tên theo tháng của ngày KẾT THÚC (REQ-2.1 của `pay_period`). */
export function monthSpanLabelParts(span: DateSpan): {
  /** 1..12 — tháng dùng để gọi tên kỳ. */
  month: number
  year: number
  /** `dd/MM` của ngày đầu và ngày cuối kỳ, để hiện kèm khi kỳ khác mặc định. */
  startShort: string
  endShort: string
} {
  const start = parseIso(span.start)
  const end = parseIso(span.end)
  const short = (d: Date) =>
    `${`${d.getDate()}`.padStart(2, '0')}/${`${d.getMonth() + 1}`.padStart(2, '0')}`
  return {
    month: end.getMonth() + 1,
    year: end.getFullYear(),
    startShort: short(start),
    endShort: short(end),
  }
}

export interface WorkplaceBreakdown {
  /** `null` = nhóm "không gán nơi" — vẫn phải hiện, không được lặng lẽ bỏ. */
  workplaceId: string | null
  entryCount: number
  workUnits: number
  income: number
}

export interface WorkTypeBreakdown {
  workType: WorkType
  /** Số lần chấm công thuộc loại này trong kỳ. */
  entryCount: number
  /** Số công quy đổi. */
  workUnits: number
  income: number
}

export interface PeriodStats {
  span: DateSpan
  entryCount: number
  /** Số ngày KHÁC NHAU có chấm công (không phải số entry). */
  dayCount: number
  totalHours: number
  /** Tổng công quy đổi = Σ coefficient × (hours / standard_hours). */
  totalWorkUnits: number
  /**
   * Thu nhập từ **các buổi chấm công** = Σ công quy đổi × unit_rate.
   *
   * 🔴 Đây KHÔNG phải tổng thu nhập — xem `totalIncome`. Trước 2026-07-30 field
   * `totalIncome` mang đúng con số này và đó là **lỗi lệch số với app**.
   */
  entriesIncome: number
  /**
   * Số bản ghi **có giờ nhưng KHÔNG quy đổi được ra công/tiền** — F-012, thêm
   * 2026-09-04.
   *
   * 🔴 Trước hôm nay hai nhánh `continue` ở dưới bỏ qua chúng **im lặng**:
   * `entryCount` và `totalHours` có đếm, còn `totalWorkUnits`/`entriesIncome`/
   * `totalIncome` thì không. Người dùng thấy *"8 giờ"* cạnh *"0 đ"* trên đúng
   * trang họ mang đi đối soát, và không có gì giải thích.
   *
   * Hai nguyên nhân, gộp một con số vì cách xử giống hệt nhau:
   *   1. loại công **đã xoá mềm** — `GET /work-types` lọc `is_delete: false`
   *      nên client không còn hệ số/đơn giá;
   *   2. `standard_hours <= 0` — không có mẫu số để quy đổi.
   *
   * ⚠️ Đây là **đếm và nói ra**, KHÔNG phải định giá. Cùng luật đã áp cho đường
   * Doanh nghiệp (`org-timesheet.ts` → `unconvertibleCount`, ô hiện `?`).
   * Định giá chúng cần backend trả cả loại công đã xoá — quyết định khác, lớn hơn.
   */
  unconvertibleCount: number
  /** Phụ cấp phân bổ cho kỳ = Σ `allowanceDailyRate` × số ngày của kỳ. */
  allowanceIncome: number
  /** Tổng thu nhập = `entriesIncome + allowanceIncome` — khớp công thức app. */
  totalIncome: number
  /** Bóc tách theo loại công, giảm dần theo số công. */
  breakdown: WorkTypeBreakdown[]
  /**
   * Bóc tách theo **nơi làm việc** (P9 REQ-6), giảm dần theo thu nhập.
   *
   * Trả lời câu hỏi khác với `breakdown`: *"chủ nào trả tôi bao nhiêu"* thay vì
   * *"loại công nào chiếm bao nhiêu"*. Rỗng khi người dùng không dùng nơi làm
   * việc — UI dựa vào đó để không hiện bảng trống.
   */
  workplaceBreakdown: WorkplaceBreakdown[]

  /** Tổng các khoản `type = 'advance'` có ngày trong kỳ (số dương). */
  totalAdvances: number
  /** Tổng các khoản `type = 'deduction'` đã quy đổi ra tiền trong kỳ (số dương). */
  totalDeductions: number
  /**
   * `id → số tiền đã quy đổi trong kỳ` của TỪNG khoản tạm ứng/khoản trừ. Mọi bề mặt hiển thị
   * số tiền của một mục (danh sách, CSV) đọc map này — đừng dùng `item.amount`.
   */
  deductionById: Record<string, number>
  /**
   * `totalIncome − totalAdvances − totalDeductions`.
   *
   * **Có thể âm** (ứng quá tay) và đó là giá trị hợp lệ — REQ-3.1 nói rõ phải
   * hiển thị số âm, không kẹp về 0. Đừng `Math.max(0, ...)` ở đây.
   */
  netIncome: number

  /** Số ngày được đánh dấu nghỉ trong kỳ (REQ-4). */
  dayOffCount: number
  /**
   * Số ngày nghỉ tách theo lý do — chỉ chứa lý do THỰC SỰ có trong kỳ, để UI
   * không phải hiện 5 dòng trong đó 4 dòng bằng 0.
   */
  dayOffByReason: Partial<Record<DayOffReason, number>>
}

/** `start`/`end` bao gồm cả 2 đầu; so sánh chuỗi `yyyy-MM-dd` là đủ (cùng định dạng, cùng độ dài). */
export function isWithinSpan(date: string, span: DateSpan): boolean {
  return date >= span.start && date <= span.end
}

/**
 * Bảng tra đơn giá riêng theo cặp (nơi làm việc, loại công) — O(1) thay vì quét
 * lại danh sách cho từng bản ghi công. Gọi MỘT lần rồi tái dùng cho cả kỳ.
 *
 * Key `"<workplace_id>|<work_type_id>"`: JS không có tuple làm key như Dart
 * `(int, int)`, nên nối chuỗi. Dùng `|` vì UUID không chứa ký tự này.
 *
 * ⚠️ Bỏ qua dòng có `member_id` — đó là tầng của chế độ **Doanh nghiệp** (đơn giá
 * riêng theo người). Trộn vào đây sẽ làm đơn giá của một thành viên đè lên đơn
 * giá Cá nhân của chính người đang xem.
 */
export function buildRateLookup(rates: WorkplaceRate[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const rate of rates) {
    if (rate.member_id != null) continue
    map.set(`${rate.workplace_id}|${rate.work_type_id}`, Number(rate.unit_rate))
  }
  return map
}

/**
 * Đơn giá áp dụng cho một bản ghi công — **chỗ DUY NHẤT** quyết định việc này.
 *
 * ⚠️ COPY 1:1 luật của `so_cham_cong_app/lib/utils/rate_resolver.dart`. Hai tầng:
 *   1. đơn giá riêng của cặp (nơi làm việc, loại công)
 *   2. `workType.unit_rate` mặc định
 *
 * 🔴 So sánh với `undefined`, **KHÔNG** dùng `||`/truthiness: đơn giá **0** là
 * khai thật (làm không lương / tình nguyện) và phải **thắng** đơn giá mặc định.
 * `override || workType.unit_rate` sẽ âm thầm bỏ qua số 0 — đúng cái bẫy mà bản
 * app đã ghi chú để tránh.
 */
export function resolveUnitRate(
  workType: WorkType,
  workplaceId: string | null,
  ratesByPair: Map<string, number>,
): number {
  if (workplaceId != null) {
    const override = ratesByPair.get(`${workplaceId}|${workType.id}`)
    if (override !== undefined && Number.isFinite(override)) return override
  }
  return Number(workType.unit_rate)
}

/** Số ngày của kỳ, **tính cả 2 đầu** — khớp `DateSpan.days` bên app. */
// ⚠️ BẢN THỨ HAI ở backend: `payroll_net.ts#days_in_span` (xem ghi chú ở
// `allowanceDailyRate` phía trên) — sửa thì sửa cả hai bên.
export function spanDays(span: DateSpan): number {
  const [ys, ms, ds] = span.start.split('-').map(Number)
  const [ye, me, de] = span.end.split('-').map(Number)
  const start = Date.UTC(ys, ms - 1, ds)
  const end = Date.UTC(ye, me - 1, de)
  // `Date.UTC` chứ không `new Date(y, m, d)`: giờ địa phương có DST sẽ làm phép
  // trừ ra 23h/25h và chia 86400000 bị lệch 1 ngày ở đúng những kỳ chứa mốc đổi
  // giờ. Việt Nam không có DST, nhưng công thức không nên phụ thuộc điều đó.
  return Math.round((end - start) / 86_400_000) + 1
}

/**
 * Quy đổi phụ cấp về mức tương đương **theo ngày**, để phân bổ theo tỷ lệ trên
 * một khoảng thời gian bất kỳ.
 *
 * ⚠️ COPY 1:1 từ `Allowance.dailyRate` bên app
 * (`so_cham_cong_app/lib/data/models/allowance.dart`) — kể cả các con số "kỳ lạ"
 * (`hour` × 8 giờ của một ngày công chuẩn, `week` ÷ 7, `month` ÷ 30). Sửa bên nào
 * thì phải sửa cả bên kia, nếu không cùng một tài khoản sẽ ra 2 con số thu nhập.
 */
// ⚠️ BẢN THỨ HAI ở backend: `so_cham_cong_backend/src/modules/attendance/`
// `payroll_settlement/payroll_net.ts` (org_payroll_settlement T2, 2026-09-01) —
// sửa hàm này thì sửa cả bên đó + bảng ca test ở CẢ HAI bên trong cùng một lượt.
export function allowanceDailyRate(allowance: Pick<Allowance, 'amount' | 'frequency'>): number {
  const amount = Number(allowance.amount)
  if (!Number.isFinite(amount)) return 0
  switch (allowance.frequency) {
    case 'hour':
      return amount * 8
    case 'day':
      return amount
    case 'week':
      return amount / 7
    case 'month':
      return amount / 30
    default:
      return 0
  }
}

/**
 * **Phụ cấp áp cho MỘT nhân sự** — lọc theo `member_id`.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 SỬA MỘT LỖI SAI SỐ TIỀN, không phải dọn dẹp (2026-08-09)
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Trước hàm này, **cả ba** màn tính tiền cộng **toàn bộ** phụ cấp của tổ chức mà
 * không lọc gì (`slip/page.tsx`, `org/[memberId]/MemberPeriodMoney.tsx`,
 * `reconcile/OrgReconcile.tsx`) ⇒ **phụ cấp riêng của một người được trả cho mọi
 * người**.
 *
 * Đo trên dữ liệu UAT: phụ cấp *"tay nghề 500.000/tháng"* gắn `member_id` của **đúng
 * một** nhân sự vẫn được cộng vào phiếu công của **cả 8 người**. Khoản dư giống hệt
 * nhau ở mọi người: `(35.000 + 300.000/30 + 500.000/30) × 31 = 1.911.667`.
 *
 * Triệu chứng nhìn thấy được: **`Thực nhận` > `Thu nhập gộp`** trên phiếu công trong
 * khi *đã ứng = 0* và *khoản trừ = 0* — và tờ phiếu **không có dòng nào** giải thích
 * khoản dư. Đó là **chứng từ hai bên sắp ký**.
 *
 * ## Hai giá trị của `member_id` là hai ý khác nhau — đừng gộp
 *
 * | `member_id` | Nghĩa |
 * |---|---|
 * | `null` | áp cho **mọi** nhân sự (mặc định của backend, OQ-2) |
 * | có id | **chỉ** người đó |
 *
 * Backend đã phân biệt từ đầu ở đường **ghi**
 * (`settings/org-allowance-actions.ts`); thứ thiếu là **không đường đọc nào tôn
 * trọng nó**. Nên đây là lỗi *"tính năng có mà không ai dùng"*, không phải thiếu
 * tính năng.
 *
 * ⚠️ `undefined` cũng coi là *"áp cho mọi người"*: phụ cấp **cá nhân** (chế độ Cá
 * nhân) không có cột `member_id`, và chúng vốn đã thuộc đúng một người.
 *
 * ⚠️ Ràng buộc là `T extends object`, **không** `T extends { member_id?: … }` — bản đầu
 * viết vậy và `typecheck` từ chối ngay: kiểu `Allowance` của **chế độ Cá nhân** không hề
 * có field đó, nên TS báo *"has no properties in common"*. Đó là **bằng chứng** loại phụ
 * cấp thứ hai có thật, không phải một ca giả định.
 */
// ⚠️ BẢN THỨ HAI ở backend: `so_cham_cong_backend/src/modules/attendance/`
// `payroll_settlement/payroll_net.ts` (org_payroll_settlement T2, 2026-09-01) —
// sửa hàm này thì sửa cả bên đó + bảng ca test ở CẢ HAI bên trong cùng một lượt.
export function allowancesForMember<T extends object>(
  allowances: readonly T[],
  memberId: string,
): T[] {
  return allowances.filter((a) => {
    const owner = (a as { member_id?: string | null }).member_id
    return owner == null || owner === memberId
  })
}

/**
 * **Công quy đổi của MỘT bản ghi** — `coefficient × (hours / standard_hours)`.
 *
 * 🔴 Đây là **chỗ duy nhất** giữ công thức này ở web. Trích ra khỏi thân
 * `computePeriodStats` ngày 2026-07-31 khi `org_entries` (bảng công tổ chức) cần
 * đúng công thức đó: chép thân hàm sẽ làm **cùng một bản ghi ra hai con số khác
 * nhau tuỳ chỗ xem**, đi ngược ràng buộc ghi ở đầu file này (*"cùng 1 tài khoản xem
 * trên web và trên app phải ra CÙNG một số"*).
 *
 * `null` = **không quy đổi được**, không phải `0`:
 * `standard_hours` = 0 thì bỏ qua bản ghi đó thay vì chia cho 0 → `Infinity`/`NaN`
 * lan ra toàn bộ tổng. Backend cho phép `standard_hours` ≥ 0 nên trường hợp này
 * có thể xảy ra thật. Nơi gọi phải phân biệt `null` với `0` — `0` nghĩa là *"đã quy
 * đổi và bằng không"*.
 *
 * Nhận `Pick<...>` (structural) thay vì `WorkType`: loại công **cấp tổ chức**
 * (`OrgWorkType` ở `org-catalog.ts`) là một shape khác thật — nó không có
 * `unit_rate` khi người xem là Quản lý — nhưng hai field của công thức thì giống
 * nhau, và đó là tất cả những gì hàm này được biết.
 */
export function workUnitsFor(
  workType: Pick<WorkType, 'coefficient' | 'standard_hours'>,
  hours: number,
): number | null {
  // `<= 0` chứ không `!(> 0)`: giữ **đúng** hành vi cũ với `standard_hours = NaN`
  // (lọt qua, tổng thành NaN). Đổi thành chặt hơn ở đây là đổi số của đường Cá
  // nhân đang chạy — nếu muốn chặn NaN thì làm ở một thay đổi riêng, có chủ đích.
  if (workType.standard_hours <= 0) return null
  return workType.coefficient * (hours / workType.standard_hours)
}

/**
 * **Thực nhận** = (thu nhập từ bản ghi công + phụ cấp) − tạm ứng − khoản trừ.
 *
 * "Thu nhập từ bản ghi công" = công quy đổi × `unit_rate`, với công quy đổi lấy từ
 * `workUnitsFor`. Khớp `congFor`/`incomeFor` bên app (`stats_calculations.dart`).
 *
 * 🔴 **Nguồn DUY NHẤT của phép tính này.** Trích ra 2026-07-31 để chế độ **Tổ chức**
 * (O9, `specs/org_advance_deduction/` REQ-4.1) dùng lại thay vì cộng lại lần thứ hai.
 * Dự án đã có **3 lỗi lệch số thật** vì tính lại ở chỗ thứ hai (bỏ phụ cấp, bỏ
 * `workplace_id`, `workplace_id` không khai ở model) — và người dùng phát hiện đúng lúc
 * mang số đi đối soát với chủ.
 *
 * 🔴 **Nhận HAI phần rời, không nhận một "tổng"** — và đó không phải chuyện thẩm mỹ.
 *
 * Trong `computePeriodStats` có **hai** thứ cùng tên `totalIncome`: biến **cục bộ** chỉ
 * chứa phần bản ghi công, còn field **trả về** đã cộng phụ cấp. Truyền nhầm cái cục bộ
 * là **bỏ mất phụ cấp khỏi thực nhận** — sai âm thầm, không lỗi biên dịch.
 *
 * Nhận `entriesIncome` + `allowanceIncome` **riêng** làm chỗ nhầm đó biến mất: tên tham
 * số nói rõ nó là phần nào, và hàm tự cộng.
 *
 * ⚠️ **KHÔNG kẹp về 0.** Ứng nhiều hơn công đã làm là tình huống **có thật**, và số âm
 * chính là *"thợ đang nợ lại chủ"* — thông tin quan trọng nhất của kỳ đó. Đừng
 * `Math.max(0, …)`.
 */
// ⚠️ BẢN THỨ HAI ở backend: `so_cham_cong_backend/src/modules/attendance/`
// `payroll_settlement/payroll_net.ts` (org_payroll_settlement T2, 2026-09-01) —
// sửa hàm này thì sửa cả bên đó + bảng ca test ở CẢ HAI bên trong cùng một lượt.
export function netIncomeFrom(input: {
  /** Thu nhập từ **bản ghi công**, CHƯA gồm phụ cấp. */
  entriesIncome: number
  allowanceIncome: number
  /** Số **dương** — hàm tự trừ. */
  totalAdvances: number
  /** Số **dương** — hàm tự trừ. */
  totalDeductions: number
}): number {
  return input.entriesIncome + input.allowanceIncome - input.totalAdvances - input.totalDeductions
}

/**
 * **Thu nhập kỳ của nhân sự hưởng LƯƠNG THÁNG CỐ ĐỊNH** — O17 REQ-2
 * (`specs/org_monthly_salary/`).
 *
 *     lương cơ bản − (số ngày bị trừ × lương cơ bản / số ngày công chuẩn)
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 ĐÂY LÀ NƠI DUY NHẤT CÓ CÔNG THỨC NÀY — không màn nào được tự nhân chia lại
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Không phải sở thích cấu trúc: đây là **điều kiện** để Open Question 3 của O17 được
 * chốt theo hướng *"giữ phép tính ở web"*. Khi **O5** cần *"tổng quỹ lương toàn đội"* ở
 * server, thứ phải port là **một hàm** — không phải đi lùng mọi chỗ có phép nhân.
 *
 * Cùng luật với `netIncomeFrom` và `workUnitsFor`, và cùng lý do: repo này đã có **3 lỗi
 * lệch số thật** vì tính lại ở chỗ thứ hai.
 *
 * ## Hai mô hình lương chạy NGƯỢC CHIỀU
 *
 * Nhóm khoán **cộng** lên từ số công. Nhóm này **trừ** xuống từ lương đủ. Nên đừng tìm
 * cách gộp hai công thức: một ô *"0 công"* nghĩa là **không có thu nhập** với thợ và
 * **đủ lương** với kế toán.
 *
 * ## Bảng ca — đọc để hiểu ba luật dưới đây làm gì
 *
 * | `baseSalary` | `standardWorkDays` | `deductedDays` | → |
 * |---|---|---|---|
 * | 13.000.000 | 26 | 2 | **12.000.000** |
 * | 13.000.000 | 26 | 0 | 13.000.000 |
 * | 13.000.000 | 26 | 26 | 0 |
 * | 13.000.000 | 26 | 40 | **0** — kẹp, không âm |
 * | 13.000.000 | **0** | 2 | **13.000.000** — không chia cho 0 |
 * | 0 | 26 | 2 | 0 |
 *
 * ## 🔴 KHÔNG CÒN LÀ BẢN DUY NHẤT — đã port sang backend 2026-08-03 (O5b T4)
 *
 * Bản thứ hai: `so_cham_cong_backend/src/modules/attendance/period_lock/period_lock.salary.ts`
 * → `monthly_salary_income()`. Nó tồn tại vì O5b REQ-1.4 phải **chụp số tiền** của cả hai
 * mô hình lương vào bản ghi khoá sổ, và nhóm lương tháng **không có bản ghi công** nên
 * không suy ra được từ `entries` ở server.
 *
 * ⚠️ **Đổi hàm này thì phải đổi bản backend trong cùng một lượt** — và ngược lại. Hai bản
 * ở hai repo, hai lần build độc lập: **không compiler nào bắt được chỗ lệch**, cả hai vẫn
 * xanh. Thứ duy nhất còn giữ chúng khớp là **bảng ca giống nhau** — bảng trên được chép
 * nguyên vào `period_lock_salary.test.ts` của backend, nên sửa số ở đây mà không sửa ở đó
 * là một trong hai đang nói dối.
 *
 * Câu *"công thức chỉ tồn tại ở MỘT hàm"* (điều kiện của O17 Open Question 3) đã hoàn thành
 * đúng việc nó tồn tại để làm: port là **một hàm**, không phải đi lùng mọi chỗ có phép nhân.
 */
/**
 * Số **ngày dương lịch** người này thuộc tổ chức trong kỳ — F-004, 2026-09-04.
 *
 * 🔴 **Bản thứ hai của `membership_window()`** ở
 * `so_cham_cong_backend/src/modules/attendance/period_lock/period_lock.salary.ts`.
 * Không compiler nào bắt được chỗ lệch; thứ duy nhất giữ chúng khớp là **cùng
 * bộ ca test**. Sửa một bên ⇒ sửa cả ba (backend · web · app) trong một lượt.
 *
 * Đếm **bao gồm cả hai đầu**. `null`/`undefined` = không có biên tương ứng —
 * `undefined` nghĩa là *backend đang chạy chưa gửi field*, và nó phải hiểu
 * giống `null`, nên dùng `!= null` chứ đừng `typeof === 'string'`.
 *
 * 🔴 Kết quả bị **kẹp về `[0, periodDays]`**: `left_at` trước kỳ cho ra số âm,
 * và số âm đó đi thẳng vào `base × d / n` → **lương âm in trên phiếu**. Kẹp ở
 * cuối `monthlySalaryIncome` không cứu được, vì dòng "lương cơ bản kỳ này"
 * được in riêng.
 */
export function membershipWindow(
  periodStart: string,
  periodEnd: string,
  joinedAt: string | null | undefined,
  leftAt: string | null | undefined,
): { memberDays: number; periodDays: number } {
  // Cắt 10 ký tự: dữ liệu có thể tới dạng `2026-08-20T00:00:00.000Z`, và
  // `Number('20T00:00:00.000Z')` ra `NaN` — một lương `NaN` không ném lỗi ở đâu.
  const day = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  const start = day(periodStart)
  const end = day(periodEnd)
  const periodDays = end - start + 1

  const from = joinedAt != null ? Math.max(start, day(joinedAt)) : start
  const to = leftAt != null ? Math.min(end, day(leftAt)) : end

  const raw = to - from + 1
  return {
    memberDays: Math.min(Math.max(raw, 0), Math.max(periodDays, 0)),
    periodDays,
  }
}

export function monthlySalaryIncome(input: {
  /** Lương cơ bản tháng. `null` = người này không hưởng lương tháng → trả `0`. */
  baseSalary: number | null | undefined
  /** Số ngày **đã được đánh dấu** là vắng bị trừ. Không suy ra từ "không có bản ghi". */
  deductedDays: number
  /** Mẫu số — `organizations.standard_work_days`, mặc định 26. */
  standardWorkDays: number
  /**
   * F-004 — số ngày dương lịch người đó **thuộc tổ chức** trong kỳ, và độ dài kỳ.
   *
   * 🔴 **Bắt buộc cả hai**, không `?`: bỏ qua ở một nơi gọi là người vào làm
   * ngày 20 nhận **trọn lương tháng** — loại sai không ai kêu. Bắt buộc thì chỗ
   * quên sẽ **không biên dịch được**.
   *
   * Tổ chức không quản lý mốc: truyền `memberDays === periodDays`.
   */
  memberDays: number
  periodDays: number
}): number {
  const base = input.baseSalary ?? 0
  if (base <= 0) return 0

  /*
   * ═══════════════════════════════════════════════════════════════════════════
   * F-004 — chia theo tỷ lệ khi vào làm / nghỉ việc GIỮA KỲ
   * ═══════════════════════════════════════════════════════════════════════════
   *
   * 🟢 **Ngắn mạch khi phủ trọn kỳ** — mạnh hơn điều kiện "cả hai mốc null":
   * một tổ chức CÓ quản lý mốc, người vào làm từ trước kỳ, cũng phải ở nguyên
   * code path cũ. `31/31` không đảm bảo ra đúng `1.0` về mặt bit, mà
   * `total_income` được so BẰNG với ảnh chụp đã đóng băng.
   *
   * 🔴 **NHÂN TRƯỚC, CHIA SAU** — `base * d / n` và `base / n * d` ra hai số
   * double khác nhau. Ba repo, ba người viết: thứ tự chốt ở đây.
   */
  const prorated =
    input.memberDays >= input.periodDays || input.periodDays <= 0
      ? base
      : (base * input.memberDays) / input.periodDays

  /*
   * ⚠️ `standardWorkDays <= 0` → trả **nguyên lương**, không chia.
   *
   * Cùng cách `workUnitsFor` xử lý `standard_hours <= 0`. Chia cho 0 ra `Infinity`, và
   * `Infinity` **không** dừng chương trình lại — nó chảy qua phép trừ thành `-Infinity`
   * rồi hiện lên màn hình ở ô "thực nhận". Một CHECK ở DB đã chặn giá trị này, nên
   * nhánh đây chỉ để phòng dữ liệu tới từ một backend chưa deploy.
   */
  if (input.standardWorkDays <= 0) return prorated

  /*
   * ⚠️ Đơn giá một ngày vắng vẫn là `base / standardWorkDays` — lương **GỐC**,
   * không phải lương đã chia tỷ lệ. Đúng, không phải bỏ sót: lương đã chia tỷ lệ
   * tương đương `hệ số × standardWorkDays` ngày công, nên mỗi ngày vắng vẫn trừ
   * đúng một ngày. Chia lại lần hai là **trừ thiếu**.
   */
  const perDay = base / input.standardWorkDays
  const income = prorated - input.deductedDays * perDay

  /*
   * 🔴 Kẹp về 0 (REQ-2.2) — khác hẳn `netIncomeFrom`, hàm CỐ Ý cho số âm.
   *
   * Ở `netIncomeFrom`, số âm có nghĩa thật: *"thợ đang nợ lại chủ"* vì ứng nhiều hơn
   * công đã làm. Ở đây số âm **không có nghĩa nào**: vắng nhiều hơn số ngày chuẩn là
   * chuyện xảy ra được (nghỉ dài, vào làm giữa kỳ), nhưng *"người này nợ công ty tiền
   * lương"* là kết luận sản phẩm không được tự rút ra.
   */
  return Math.max(0, income)
}

/**
 * **Thu nhập kỳ của nhân sự hưởng lương theo GIỜ** — O22 REQ-3
 * (`specs/hourly_pay_model/`).
 *
 *     mỗi ngày: min(tổng giờ, ngưỡng) × đơn giá + max(0, tổng giờ − ngưỡng) × đơn giá × hệ số
 *
 * 🔴 **NƠI DUY NHẤT có công thức này trên web** — matrix / `/reconcile` / `/slip` /
 * `OrgMyEntriesList` đều gọi hàm này, cùng luật `netIncomeFrom`.
 *
 * ## Làm-thêm tính theo NGÀY, không theo bản ghi
 *
 * Hai ca 5h + 4h cùng ngày là 9h ⇒ 1h vượt. Tính theo từng bản ghi thì không ca nào
 * vượt và luật làm-thêm thành trang trí — đó là lý do hàm nhận **danh sách bản ghi**
 * chứ không phải một tổng giờ.
 *
 * - Bản ghi **ĐANG MỞ** (`is_open` — có giờ vào, chưa có giờ ra, O23) không đóng góp:
 *   chưa tan ca thì chưa có số. Bản ghi kiểu tick đóng góp bằng `hours` của nó.
 * - **Không đọc hệ số / đơn giá / giờ chuẩn của loại công** (REQ-3.1) — với người
 *   HOURLY, loại công chỉ là nhãn ca.
 * - `pending` vẫn tính (OQ-3) — cùng luật khoán.
 * - Ngưỡng `0` ⇒ MỌI giờ là làm-thêm (hợp lệ).
 *
 * ## Bảng ca — chép nguyên vào test của CẢ HAI bên
 *
 * | ngày (giờ) | rate | ngưỡng | hệ số | → |
 * |---|---|---|---|---|
 * | [8] | 25.000 | 8 | 1,5 | 200.000 |
 * | [5, 4] cùng ngày | 25.000 | 8 | 1,5 | **237.500** |
 * | [4] | 25.000 | 8 | 1,5 | 100.000 |
 * | [10] | 20.000 | 8 | 2 | 240.000 |
 * | [3] ngưỡng 0 | 25.000 | 0 | 1,5 | 112.500 |
 * | rate null | — | — | — | 0 |
 *
 * ## 🔴 CÓ BẢN THỨ HAI Ở BACKEND — cùng số phận `monthlySalaryIncome` ngay trên
 *
 * `so_cham_cong_backend/src/modules/attendance/period_lock/period_lock.salary.ts`
 * → `hourly_income_for_span()` (khoá sổ chụp số ở server). Hai repo, hai lần build
 * độc lập, không compiler nào bắt được chỗ lệch — **đổi hàm này thì đổi bản backend
 * + bảng ca ở cả hai bên trong cùng một lượt**.
 */
export function hourlyIncome(input: {
  /** Bản ghi công của MỘT nhân sự trong kỳ — `weighted_hours` chỉ dùng ở `by_time`. */
  entries: { date: string; hours: number; is_open?: boolean; weighted_hours?: number | null }[]
  /** Đơn giá 1 giờ. `null`/vắng = không được xem hoặc chưa đặt → trả `0`. */
  hourlyRate: number | null | undefined
  /** `organizations.ot_threshold_hours` — ngưỡng làm-thêm theo NGÀY (chỉ `flat`). */
  otThresholdHours: number
  /** `organizations.ot_multiplier` — hệ số phần giờ vượt (chỉ `flat`). */
  otMultiplier: number
  /** org_time_blocks REQ-2 — `by_time`: ngưỡng/hệ số đã phân bổ LÚC GHI vào khối; ở đây chỉ cộng. */
  rateScheme?: 'flat' | 'by_time'
}): number {
  const rate = input.hourlyRate ?? 0
  if (rate <= 0) return 0
  if (input.rateScheme === 'by_time') {
    let sum = 0
    for (const e of input.entries) {
      if (e.is_open) continue
      sum += Number(e.weighted_hours ?? e.hours) * rate
    }
    return sum
  }

  const hoursByDay = new Map<string, number>()
  for (const e of input.entries) {
    if (e.is_open) continue
    hoursByDay.set(e.date, (hoursByDay.get(e.date) ?? 0) + e.hours)
  }

  const threshold = Math.max(0, input.otThresholdHours)
  let income = 0
  for (const dayHours of hoursByDay.values()) {
    const normal = Math.min(dayHours, threshold)
    const overtime = Math.max(0, dayHours - threshold)
    income += normal * rate + overtime * rate * input.otMultiplier
  }
  return income
}

/**
 * Khoản trừ này có chạm tới `span` không.
 *
 * Mục `period` chỉ chạm kỳ chứa ngày của nó. Mục `daily` chạm mọi kỳ giao với khoảng
 * `[date, end_date]` — lọc cũ `isWithinSpan(item.date)` làm mục bắt đầu từ tháng trước
 * **biến mất** khỏi tháng này và Thực nhận thiếu khoản trừ.
 */
export function advanceDeductionOverlapsSpan(item: AdvanceDeduction, span: DateSpan): boolean {
  if ((item.scope ?? 'period') !== 'daily') return isWithinSpan(item.date, span)
  if (item.date > span.end) return false
  return !item.end_date || item.end_date >= span.start
}

/**
 * Quy đổi từng khoản tạm ứng/khoản trừ ra TIỀN trong `span` (REQ-10).
 * Trả `id → số tiền`; mục không chạm kỳ có giá trị 0.
 *
 * | Mục              | Số tiền trong kỳ                                          |
 * |------------------|-----------------------------------------------------------|
 * | tiền × theo kỳ   | `amount` nếu ngày của mục nằm trong kỳ                    |
 * | % × theo kỳ      | `percent/100 × thu nhập gộp của kỳ`, nếu ngày trong kỳ    |
 * | tiền × theo ngày | `amount × số ngày CÓ CÔNG` trong khoảng ∩ kỳ              |
 * | % × theo ngày    | Σ `percent/100 × thu nhập của từng ngày CÓ CÔNG`          |
 *
 * Khoảng của mục theo ngày là `[date, end_date ?? hết kỳ]`. Mục có `workplace_id` chỉ lấy
 * cơ sở tính từ bản ghi của nơi đó.
 *
 * 🔴 NƠI DUY NHẤT tính khoản trừ trên web: mọi trang đọc `PeriodStats.deductionById`. Đừng
 * cộng `item.amount` cho khoản trừ ở chỗ khác — mục % có `amount = 0` và sẽ ra 0 đ IM LẶNG.
 *
 * ⚠️ BẢN GƯƠNG của `deductionAmountsInSpan` ở app
 * (`so_cham_cong_app/lib/features/stats/deduction_amounts.dart`) — sửa một bên phải sửa
 * bên kia, và dùng CHUNG bảng ca test (`stats.test.ts` ↔ `deduction_amounts_test.dart`).
 *
 * ⚠️ Lệch có sẵn, không thuộc tính năng này: model `Allowance` web chưa có `workplace_id`
 * nên mọi phụ cấp được coi là "không gắn nơi" — với mục gắn nơi, phụ cấp bị loại (đúng luật
 * app cho phụ cấp không gắn nơi), kể cả khi trong app nó thực ra gắn một nơi.
 */
export function deductionAmountsInSpan(input: {
  items: AdvanceDeduction[]
  span: DateSpan
  entries: Entry[]
  workTypes: WorkType[]
  workplaceRates: WorkplaceRate[]
  allowances: Allowance[]
}): Record<string, number> {
  const { items, span, allowances } = input
  const workTypeById = new Map(input.workTypes.map((wt) => [wt.id, wt]))
  const ratesByPair = buildRateLookup(input.workplaceRates)
  const spanEntries = input.entries.filter((e) => isWithinSpan(e.date, span))
  const dailyAllowance = allowances.reduce((sum, a) => sum + allowanceDailyRate(a), 0)

  const incomeOf = (entry: Entry): number => {
    const workType = workTypeById.get(entry.work_type_id)
    if (!workType) return 0
    const units = workUnitsFor(workType, entry.hours)
    if (units === null) return 0
    return units * resolveUnitRate(workType, entry.workplace_id, ratesByPair)
  }
  const entriesIncome = (list: Entry[]) => list.reduce((sum, e) => sum + incomeOf(e), 0)

  const result: Record<string, number> = {}
  for (const item of items) {
    result[item.id] = 0
    if (!advanceDeductionOverlapsSpan(item, span)) continue

    const place = item.workplace_id ?? null
    const base = place === null ? spanEntries : spanEntries.filter((e) => e.workplace_id === place)
    // Phụ cấp web đều "không gắn nơi" → chỉ vào cơ sở của mục KHÔNG gắn nơi.
    const allowancePerDay = place === null ? dailyAllowance : 0
    const percent = Number(item.percent ?? 0)
    const isPercent = (item.value_mode ?? 'amount') === 'percent'
    const amount = Number(item.amount)

    if ((item.scope ?? 'period') !== 'daily') {
      if (isPercent) {
        result[item.id] =
          (percent / 100) * (entriesIncome(base) + allowancePerDay * spanDays(span))
      } else if (Number.isFinite(amount)) {
        result[item.id] = amount
      }
      continue
    }

    // Theo ngày: mỗi ngày CÓ CÔNG trong [date, end_date ?? hết kỳ] ∩ kỳ.
    const last = item.end_date && item.end_date < span.end ? item.end_date : span.end
    const byDate = new Map<string, Entry[]>()
    for (const e of base) {
      if (e.date >= item.date && e.date <= last) {
        byDate.set(e.date, [...(byDate.get(e.date) ?? []), e])
      }
    }
    if (!isPercent) {
      result[item.id] = Number.isFinite(amount) ? amount * byDate.size : 0
      continue
    }
    let total = 0
    for (const dayEntries of byDate.values()) {
      total += (percent / 100) * (entriesIncome(dayEntries) + allowancePerDay)
    }
    result[item.id] = total
  }
  return result
}

/**
 * Nhãn mô tả QUY TẮC của khoản trừ, hiện cạnh số tiền đã quy đổi (REQ-11):
 * `2%`, `10%/ngày`, `20.000 ₫/ngày`, kèm khoảng ngày cho mục theo ngày. `null` với mục
 * tiền × theo kỳ (hành vi cũ). Chuỗi do chỗ gọi truyền vào để dùng được ở cả Server
 * Component (`getTranslations`) lẫn Client Component (`useTranslations`) mà không kéo
 * namespace vào đây.
 */
export function deductionRuleLabel(
  item: AdvanceDeduction,
  fmt: {
    percent: (value: string) => string
    dailyPercent: (value: string) => string
    dailyAmount: (value: string) => string
    rangeFromTo: (from: string, to: string) => string
    rangeFrom: (from: string) => string
    /** `2.5` → `"2,5"` (tối đa 2 số thập phân, bỏ số 0 thừa). */
    percentText: (value: number) => string
    /** Số tiền kèm ký hiệu tiền tệ. */
    moneyText: (value: number) => string
    date: (iso: string) => string
  },
): string | null {
  const isPercent = (item.value_mode ?? 'amount') === 'percent'
  const isDaily = (item.scope ?? 'period') === 'daily'
  if (!isPercent && !isDaily) return null

  const rule = isPercent
    ? (isDaily ? fmt.dailyPercent : fmt.percent)(fmt.percentText(Number(item.percent ?? 0)))
    : fmt.dailyAmount(fmt.moneyText(Number(item.amount)))
  if (!isDaily) return rule

  const from = fmt.date(item.date)
  const range = item.end_date ? fmt.rangeFromTo(from, fmt.date(item.end_date)) : fmt.rangeFrom(from)
  return `${rule} · ${range}`
}

export function computePeriodStats(
  entries: Entry[],
  workTypes: WorkType[],
  span: DateSpan,
  /**
   * Tạm ứng / khoản trừ của cùng kỳ (feature `advance_deduction`, REQ-3).
   *
   * Mặc định `[]` có chủ đích: tham số này thêm vào sau khi hàm đã có nơi gọi,
   * nên mặc định giữ mọi lời gọi cũ chạy đúng như trước thay vì buộc sửa hết.
   */
  advanceDeductions: AdvanceDeduction[] = [],
  /**
   * Phụ cấp định kỳ (P2). Mặc định `[]` cùng lý do như `advanceDeductions`.
   *
   * 🔴 Bỏ tham số này = **lệch số với app**: app tính
   * `entriesIncome + allowancesDailyRate × span.days`
   * (`stats_calculations.dart`), nên thiếu phụ cấp thì web hiện thu nhập **thấp
   * hơn** app cho cùng một tài khoản — trái với chính lời hứa ở đầu file này.
   */
  allowances: Allowance[] = [],
  /**
   * Ngày nghỉ (P7). Mặc định `[]`.
   *
   * ⚠️ CHỈ dùng để ĐẾM (REQ-4). Ngày nghỉ **không** sinh công và **không** sinh
   * thu nhập (REQ-2) — đừng đưa nó vào `totalWorkUnits`, `totalIncome` hay
   * `breakdown` dưới bất kỳ hình thức nào. Nếu một ngày vừa có ngày nghỉ vừa có
   * bản ghi công (đi làm bù nửa buổi, REQ-5) thì bản ghi công đó vẫn tính bình
   * thường — hai thứ cùng tồn tại được, không loại trừ nhau.
   */
  dayOffs: DayOff[] = [],
  /**
   * Đơn giá riêng theo cặp (nơi làm việc, loại công) — P9 REQ-5. Mặc định `[]`.
   *
   * 🔴 Bỏ tham số này = **tính sai tiền** cho mọi buổi chấm có gán nơi làm việc,
   * vì đơn giá riêng của cặp (nơi, loại công) **đè lên** `work_types.unit_rate`.
   * Xem `resolveUnitRate`.
   */
  workplaceRates: WorkplaceRate[] = [],
): PeriodStats {
  const workTypeById = new Map(workTypes.map((wt) => [wt.id, wt]))
  const ratesByPair = buildRateLookup(workplaceRates)
  const inSpan = entries.filter((entry) => isWithinSpan(entry.date, span))

  let totalHours = 0
  let totalWorkUnits = 0
  let totalIncome = 0
  const days = new Set<string>()
  const perType = new Map<string, { entryCount: number; workUnits: number; income: number }>()
  let unconvertibleCount = 0
  const perWorkplace = new Map<string, { entryCount: number; workUnits: number; income: number }>()

  for (const entry of inSpan) {
    days.add(entry.date)
    totalHours += entry.hours

    const workType = workTypeById.get(entry.work_type_id)
    // Loại công đã xoá mềm: entry vẫn tính vào số giờ/số ngày (nó có thật), nhưng
    // không quy đổi được ra công/tiền vì thiếu hệ số + đơn giá.
    // 🔴 F-012 — bỏ qua thì phải ĐẾM. Im lặng là để người dùng nhìn "8 giờ / 0 đ"
    // rồi tự đoán.
    if (!workType) {
      unconvertibleCount += 1
      continue
    }

    const workUnits = workUnitsFor(workType, entry.hours)
    if (workUnits === null) {
      // `standard_hours <= 0` — cùng hệ quả, cùng cách xử.
      unconvertibleCount += 1
      continue
    }
    // 🔴 Đơn giá qua `resolveUnitRate`, KHÔNG dùng thẳng `workType.unit_rate`:
    // cặp (nơi làm việc, loại công) có thể có đơn giá riêng đè lên (P9 REQ-5).
    // Dùng thẳng `unit_rate` là tính sai tiền cho mọi buổi có gán nơi làm việc.
    const income = workUnits * resolveUnitRate(workType, entry.workplace_id, ratesByPair)
    totalWorkUnits += workUnits
    totalIncome += income

    // Bóc tách theo nơi: khoá `''` đại diện "không gán nơi" (Map không phân biệt
    // được `null` với chuỗi rỗng khi đọc lại, nên chuẩn hoá về `''` rồi map ngược
    // thành `null` lúc build kết quả).
    const wpKey = entry.workplace_id ?? ''
    const wpBucket = perWorkplace.get(wpKey) ?? { entryCount: 0, workUnits: 0, income: 0 }
    wpBucket.entryCount += 1
    wpBucket.workUnits += workUnits
    wpBucket.income += income
    perWorkplace.set(wpKey, wpBucket)

    const bucket = perType.get(workType.id) ?? { entryCount: 0, workUnits: 0, income: 0 }
    bucket.entryCount += 1
    bucket.workUnits += workUnits
    bucket.income += income
    perType.set(workType.id, bucket)
  }

  const breakdown: WorkTypeBreakdown[] = [...perType.entries()]
    .map(([id, bucket]) => ({ workType: workTypeById.get(id)!, ...bucket }))
    .sort((a, b) => b.workUnits - a.workUnits)

  // Chỉ trả bảng này khi thật sự có ≥1 buổi gán nơi: người không dùng nơi làm
  // việc sẽ có đúng 1 nhóm `null`, và một bảng một dòng "không gán: 100%" là
  // nhiễu chứ không phải thông tin.
  const hasAnyWorkplace = [...perWorkplace.keys()].some((k) => k !== '')
  const workplaceBreakdown: WorkplaceBreakdown[] = hasAnyWorkplace
    ? [...perWorkplace.entries()]
        .map(([key, bucket]) => ({ workplaceId: key === '' ? null : key, ...bucket }))
        .sort((a, b) => b.income - a.income)
    : []

  // `Number(...)` phòng backend trả FLOAT dạng chuỗi — đã gặp ở API khác. Cộng
  // chuỗi mà không ép kiểu sẽ ra "1000500" thay vì 1500, im lặng và rất khó thấy.
  // Khoản trừ % / theo ngày không cộng thẳng `amount` được — quy đổi qua hàm duy nhất
  // `deductionAmountsInSpan` (REQ-10). Tạm ứng luôn tiền × theo kỳ nên cũng đi qua đó cho đồng nhất.
  const deductionById = deductionAmountsInSpan({
    items: advanceDeductions,
    span,
    entries,
    workTypes,
    workplaceRates,
    allowances,
  })
  let totalAdvances = 0
  let totalDeductions = 0
  for (const item of advanceDeductions) {
    const amount = deductionById[item.id] ?? 0
    if (!Number.isFinite(amount)) continue
    if (item.type === 'advance') totalAdvances += amount
    else totalDeductions += amount
  }

  // Phụ cấp phân bổ theo SỐ NGÀY CỦA KỲ, không theo số ngày có chấm công: đó là
  // khoản định kỳ (ăn trưa, xăng xe) chứ không gắn với buổi làm nào. Khớp app.
  const allowanceIncome =
    allowances.reduce((sum, a) => sum + allowanceDailyRate(a), 0) * spanDays(span)

  // REQ-4 — chỉ ĐẾM, không tính tiền/công. Xem cảnh báo ở tham số .
  const dayOffsInSpan = dayOffs.filter((d) => isWithinSpan(d.date, span))
  const dayOffByReason: Partial<Record<DayOffReason, number>> = {}
  for (const d of dayOffsInSpan) {
    dayOffByReason[d.reason] = (dayOffByReason[d.reason] ?? 0) + 1
  }

  return {
    span,
    entryCount: inSpan.length,
    dayCount: days.size,
    totalHours,
    totalWorkUnits,
    entriesIncome: totalIncome,
    unconvertibleCount,
    allowanceIncome,
    totalIncome: totalIncome + allowanceIncome,
    breakdown,
    workplaceBreakdown,
    totalAdvances,
    totalDeductions,
    deductionById,
    dayOffCount: dayOffsInSpan.length,
    dayOffByReason,
    // 🔴 Gọi `netIncomeFrom` — KHÔNG viết lại phép trừ ở đây. Xem docstring của nó.
    netIncome: netIncomeFrom({
      entriesIncome: totalIncome,
      allowanceIncome,
      totalAdvances,
      totalDeductions,
    }),
  }
}

/**
 * org_time_blocks REQ-9 — phần THÊM của lương tháng ở `by_time`:
 * `premiumHours × (lương ÷ ngày công chuẩn ÷ 8)`. Lương tháng đã bao phần giờ thường.
 * Gương của backend `monthly_premium` — sửa một bên phải sửa bên kia (cùng bộ test).
 */
export function monthlyPremium(input: {
  baseSalary: number | null | undefined
  standardWorkDays: number
  premiumHours: number
}): number {
  const base = input.baseSalary ?? 0
  if (base <= 0 || input.standardWorkDays <= 0 || input.premiumHours <= 0) return 0
  return (input.premiumHours * base) / input.standardWorkDays / 8
}
