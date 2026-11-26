/**
 * Chế độ **Doanh nghiệp** (epic O1 + `specs/organization_foundation/`) — kiểu dữ
 * liệu, luật vai trò, và **một** chỗ duy nhất quyết định endpoint nào gọi được.
 *
 * Chủ dự án (2026-07-30): *"mode Doanh Nghiệp là phần quan trọng nhất, đa số user
 * trên web là ở mode này vì mode cá nhân thì user thích bản mobile hơn."*
 */

// ─────────────────────────────────────────────────────────────────────────────
// Kiểu dữ liệu — khớp response của backend
// ─────────────────────────────────────────────────────────────────────────────

export type OrgSize = 'SMALL' | 'MEDIUM' | 'LARGE'

/**
 * Loại hình kinh doanh của tổ chức — `../../specs/org_business_type/` REQ-2.
 * Trục thứ hai hỏi cùng lúc với `size` ở form tạo tổ chức.
 *
 * Cột bên backend là `STRING(20)` chứ không phải Postgres ENUM, vì danh sách này
 * **chắc chắn còn mở rộng** — đó là lý do feature tồn tại (chủ dự án: *"để phục vụ
 * cho mục đích sau này"*).
 *
 * 🔴 `null` **khác** `'OTHER'`, và cả giá trị của trục này nằm ở chỗ phân biệt được:
 * `null` = tổ chức tạo trước khi có câu hỏi này; `'OTHER'` = người dùng đã được hỏi
 * và chủ động chọn "Khác". Đừng viết `?? 'OTHER'` ở bất kỳ đâu.
 */
export type BusinessType =
  | 'CONSTRUCTION'
  | 'TRANSPORT'
  | 'RESTAURANT'
  | 'CAFE'
  | 'RETAIL'
  | 'MANUFACTURING'
  | 'SERVICE'
  | 'OTHER'

/**
 * Thứ tự **hiển thị** của 8 loại hình — nguồn duy nhất, đừng rải mảng thứ hai ở
 * component. `'OTHER'` luôn cuối (REQ-2): ô hứng đặt giữa danh sách thì người dùng
 * dừng lại ở đó thay vì đọc tiếp.
 */
export const BUSINESS_TYPES: readonly BusinessType[] = [
  'CONSTRUCTION',
  'TRANSPORT',
  'RESTAURANT',
  'CAFE',
  'RETAIL',
  'MANUFACTURING',
  'SERVICE',
  'OTHER',
] as const

/**
 * `ACCOUNTANT` (Kế toán) — trước 2026-08-03 vai này nằm sau cờ `orgV2Enabled()` vì
 * backend đang chạy có thể chưa biết nó. Cờ đã bị xoá; vai này giờ luôn chọn được.
 */
export type OrgRole = 'OWNER' | 'MANAGER' | 'ACCOUNTANT' | 'MEMBER'

/**
 * Mô hình lương của **từng nhân sự** — O17. Gương của `SalaryModel` phía backend.
 *
 * Hai mô hình **chạy ngược chiều**: khoán **cộng** lên từ số công, lương tháng **trừ**
 * xuống từ lương đủ. Đừng tìm cách gộp chúng vào một công thức.
 *
 * `HOURLY` là giá trị **thứ ba** (O22, 2026-08-04) — cột bên backend là `STRING(20)` chứ
 * không phải Postgres ENUM đúng vì lý do đó. Nhóm này **cộng** như khoán nhưng từ
 * `giờ × đơn giá giờ` (làm-thêm theo NGÀY), không đọc hệ số/đơn giá loại công —
 * công thức ở `stats.ts#hourlyIncome()`.
 */
export type SalaryModel = 'PIECE_RATE' | 'MONTHLY' | 'HOURLY'

/**
 * Ba trạng thái quan hệ lao động — `../../specs/deletion_data_lifecycle/` REQ-9.
 *
 * `INACTIVE` = **tạm nghỉ** — nghỉ phép/thời vụ, quay lại được, KHÔNG đặt `left_at`.
 * `RESIGNED` = **đã nghỉ hẳn** — chấm dứt, CÓ `left_at`, thống kê kẹp từ mốc đó.
 *
 * 🔴 `RESIGNED` **khác** `deleted_at`: hàng nhân sự vẫn còn và tên vẫn hiện trong
 * danh sách (nhóm "Đã nghỉ", làm mờ) — REQ-11. Lọc họ khỏi danh sách là đúng thứ
 * REQ-11 cấm.
 */
export type MemberStatus = 'ACTIVE' | 'INACTIVE' | 'RESIGNED'

/**
 * Chế độ duyệt công 3 mức do Chủ chọn — `../../specs/org_entry_approval/` REQ-1,
 * thay cờ nhị phân `require_approval` từ 2026-08-05.
 *
 * `auto` KHÔNG tắt luật khung giờ ca: vào–ra ngoài khung vẫn rơi vào `pending`
 * (REQ-2.2) — nên `auto` vẫn có người duyệt (Chủ + Quản lý).
 */
export type ApprovalMode = 'auto' | 'manager' | 'owner'

export interface Organization {
  id: string
  name: string
  size: OrgSize
  /**
   * Loại hình kinh doanh (`org_business_type` REQ-5). `?` vì **deploy** — cùng lý do
   * `pay_period_end_day`: backend đang chạy có thể là bản chưa có field này. `null` =
   * tổ chức tạo trước đợt này. Cả hai trường hợp đều hiển thị "chưa chọn", **không**
   * suy thành `'OTHER'`.
   */
  business_type?: BusinessType | null
  /**
   * ⚠️ LEGACY từ 2026-08-05 — server đã xoá cột thật, giá trị này SUY RA từ
   * `approval_mode` (`mode !== 'auto'`). Giữ để code cũ không gãy; logic mới
   * đọc `approval_mode` qua `effectiveApprovalMode()` (lib/org-approval.ts).
   */
  require_approval: boolean
  /** O24 — tổ chức đang có mã kiosk hoạt động. `?` vì deploy (backend cũ chưa có). */
  kiosk_enabled?: boolean
  /**
   * Nguồn sự thật mới của luật duyệt. `?` vì DEPLOY — cùng lý do
   * `pay_period_end_day` ngay dưới: backend **đang chạy** production có thể là
   * bản chưa có field này. Vắng → `effectiveApprovalMode()` suy từ
   * `require_approval` cũ, không đoán mò.
   */
  approval_mode?: ApprovalMode
  /**
   * Ngày chốt công của **cả tổ chức** — O13 (`../../../specs/org_pay_period/`).
   *
   * `0` = theo tháng dương lịch · `1..28` = ngày chốt công.
   *
   * Backend trả field này cho **mọi vai**, kể cả Nhân sự (REQ-1.4) — nó không phải thông
   * tin nhạy cảm, nó nằm ngay trên tờ phiếu công họ cầm. Khác hẳn `invite_code`/
   * `invite_enabled` ngay dưới, những thứ backend cố ý giấu Member.
   *
   * ⚠️ **`?` không phải vì phân quyền — vì DEPLOY.** `design.web.md` bản đầu khai nó
   * bắt buộc; sai. CI chỉ deploy từ `main` (xem `orgV2Enabled()`), nên backend **đang
   * chạy** có thể là bản chưa có cột này. Khai bắt buộc là nói dối trình biên dịch về
   * một thứ thật sự vắng mặt trong production hôm nay.
   *
   * Vắng → `hasCustomPayPeriod(undefined)` trả `false` → tháng dương lịch, tức **đúng
   * bằng hành vi hiện tại**. Đó là cách suy giảm đúng, không phải lỗi.
   */
  pay_period_end_day?: number

  /**
   * Số ngày công **chuẩn** của kỳ — mẫu số của `lương ngày` (O17 REQ-5). Mặc định 26.
   *
   * Trả cho **mọi vai**, cùng lý do với `pay_period_end_day`. `?` vì backend đang chạy
   * có thể chưa deploy O17.
   */
  standard_work_days?: number
  /** O8 REQ-1 — mức phép năm mặc định của tổ chức. Backend mặc định `12`. */
  annual_leave_days?: number

  /**
   * O23 REQ-3.2 — mốc VÀO ngoài khung giờ ca: `'pending'` = ghi nhận + chờ
   * duyệt (mặc định), `'block'` = chặn (ORG_013). Trả cho **mọi vai** —
   * người bấm Vào ca cần hiểu vì sao mình bị chặn/chờ duyệt. `?` vì backend
   * đang chạy có thể chưa deploy O23; vắng ⇒ coi như `'pending'`.
   */
  out_of_window_policy?: 'pending' | 'block'

  /**
   * Bậc gói (`specs/org_plan_tier/`). `'free'` là giá trị duy nhất đang tồn
   * tại; kiểu là `string` MỞ vì bậc trả phí chưa chốt — đừng thu hẹp thành
   * union khi backend còn chưa khắc enum. `?` vì backend đang chạy có thể
   * chưa deploy; vắng ⇒ đối xử như `'free'`.
   */
  plan?: string

  /**
   * Cấu hình làm-thêm của mô hình lương GIỜ — O22 REQ-2. Ngưỡng theo **NGÀY**
   * (tổng giờ trong một ngày vượt ngưỡng thì phần vượt nhân hệ số).
   *
   * Trả cho **mọi vai** (không phải trường tiền — người bấm Vào ca cần biết luật
   * giờ của mình). `?` vì backend đang chạy có thể chưa deploy O22; vắng ⇒ 8 / 1.5
   * — đọc qua `orgOvertimeConfig(membership)`, đừng viết lại hằng.
   */
  ot_threshold_hours?: number
  ot_multiplier?: number
  /** org_work_calendar REQ-1 — ISO weekday 1..7 (7 = Chủ nhật). Vắng = backend cũ. */
  weekly_rest_days?: number[]
  /** org_time_blocks REQ-8 — 'flat' | 'by_time'; vắng = backend cũ = flat. 8 hệ số DECIMAL về dạng string. */
  rate_scheme?: string
  rate_day_regular?: number | string
  rate_night_regular?: number | string
  rate_day_ot?: number | string
  rate_night_ot?: number | string
  rate_rest_day?: number | string
  rate_rest_night?: number | string
  rate_holiday_day?: number | string
  rate_holiday_night?: number | string

  /** ⚠️ Chỉ có khi người xem là Owner/Manager — backend cố ý không trả cho Member. */
  invite_code?: string
  invite_enabled?: boolean

  /**
   * `org_qr_clock` REQ-10 (đợt 2) — chế độ mã QR **mặc định** của tổ chức.
   * Từng chi nhánh ghi đè qua `OrgWorkplace.qr_mode`.
   */
  qr_mode?: 'rotating' | 'static'

  /**
   * `org_operating_mode` REQ-12 — **ba công tắc độc lập**.
   *
   * 🔴 **ĐỌC CỜ, KHÔNG ĐỌC NHÃN.** `operating_mode` trả `'custom'` cho 5 trong
   * 7 tổ hợp hợp lệ — `switch` trên nó rồi quên `'custom'` là vẽ sai trạng thái.
   *
   * `?` vì deploy: backend cũ không trả. So `!== false` (không phải `=== true`)
   * để vắng field ⇒ coi như ĐANG BẬT — mặc định `false` sẽ âm thầm ẩn hết nút
   * chấm công.
   */
  self_clock_enabled?: boolean
  proxy_clock_enabled?: boolean
  onsite_clock_enabled?: boolean
  /**
   * `org_operating_mode` REQ-16/17 (đợt 3) — cột THỨ TƯ, độc lập với ba công
   * tắc trên và với preset A/B. `?` vì backend cũ không trả field này.
   *
   * 🔴 So `=== true` (KHÔNG PHẢI `!== false` như ba cờ trên) — mặc định của
   * cột này là TẮT, nên vắng field phải đọc thành TẮT, không phải BẬT.
   */
  owner_self_clock_enabled?: boolean
  /**
   * O23 VĐ-1 — Quản lý đặt được giờ ca không. Chỉ Chủ bật/tắt, **mặc định BẬT**.
   * `?` + so `!== false` vì backend cũ không trả field này (vắng ⇒ coi như BẬT).
   */
  manager_can_set_shift_hours?: boolean
  /** Nhãn hiển thị SUY RA từ hai công tắc đầu. Chỉ để in chữ. */
  operating_mode?: 'A' | 'B' | 'custom'
}

export interface OrgMembership {
  organization: Organization
  role: OrgRole
  /**
   * `organization_members.id` của **chính người đang gọi**.
   *
   * 🔴 Thêm vào backend ngày 2026-07-31 vì màn Thiết lập tổ chức cần nó. Trước đó
   * `/organizations/me` chỉ trả `{organization, role}` và `to_member_response` không
   * trả `user_id` — nên web **không có đường nào** biết hàng nào trong danh sách nhân
   * sự là của mình.
   *
   * Hệ quả cụ thể của việc thiếu nó: yêu cầu *"Nhân sự chỉ thấy hàng của mình"* trên ma
   * trận đơn giá **không thực hiện đúng được** — một Nhân sự chưa có đơn giá riêng sẽ
   * thấy 0 hàng và không có chỗ nào nói *"bạn đang dùng đơn giá chung"*.
   *
   * `null` khi backend chưa xác định được. Đây là **lỗ hợp đồng** do agent Track C2
   * phát hiện, không phải bug: không có gì chạy sai, chỉ thiếu dữ liệu để làm đúng.
   */
  member_id: string | null
  /**
   * O29 REQ-1.4 — tổ chức đang trong **ân hạn 30 ngày** chờ xóa (ISO datetime).
   * `null`/vắng = không có yêu cầu xóa nào. `?` vì **deploy** (backend cũ chưa có T5).
   *
   * 🔴 **Ở TOP-LEVEL của membership, KHÔNG nằm trong `organization`** — khớp
   * `to_response` của backend và `OrganizationMembership` bên mobile. Bản đầu (T26)
   * đặt nhầm vào `Organization` nên banner REQ-1.4 đọc ra `undefined` **mãi mãi** —
   * hỏng im lặng, chỉ smoke T13 (2026-08-13) mới lộ ra.
   */
  deletion_scheduled_at?: string | null
  /**
   * rbac_tenant REQ-3.1 — quyền scope **công ty** của chính người đang gọi,
   * server suy từ (vai × cấu hình tổ chức). `?` vì deploy: backend đang chạy
   * có thể chưa có field này.
   *
   * 🔴 Đọc qua `hasPerm()`, đừng `.includes()` thẳng — vắng field phải ra
   * `false`, không phải nổ.
   */
  permissions?: string[]
  /**
   * `org_qr_clock` REQ-8 (đợt 2) — **chính người đang gọi** có được mở màn hiện
   * mã QR không (Chủ uỷ quyền cho tổ trưởng ca).
   *
   * `?` vì deploy: backend đang chạy có thể chưa có field. Vắng ⇒ `false` ⇒
   * chỉ Chủ/Quản lý thấy đường vào, đúng hành vi trước đợt 2.
   */
  can_display_qr?: boolean
  /**
   * `org_operating_mode` REQ-22 — đếm ngược tạm ngừng doanh nghiệp nhiều tài khoản.
   * Server chỉ trả khác `null` cho **Owner** có ≥1 tài khoản khác — nơi đọc không lọc
   * vai lại. 🔴 Top-level của membership như `deletion_scheduled_at`, không trong
   * `organization`. `?` vì deploy.
   */
  multi_account_sunset?: MultiAccountSunset | null
}

export type MultiAccountSunset = {
  /** "YYYY-MM-DD" giờ VN. */
  on: string
  /** Server tính theo giờ VN — web render ở UTC nên KHÔNG tự tính lại. */
  days_left: number
  other_account_count: number
}

/**
 * Ngày mốc thành `Date` để format với `timeZone: 'Asia/Ho_Chi_Minh'`. Không dùng
 * `new Date(on)`: chuỗi ngày trần là nửa đêm UTC.
 */
export function sunsetDate(on: string): Date {
  return new Date(`${on}T00:00:00+07:00`)
}

/** Đọc ở top-level của membership — một chỗ duy nhất, có test khoá bài học T13 của O29. */
export function multiAccountSunsetOf(
  membership: Pick<OrgMembership, 'multi_account_sunset'> | null | undefined,
): MultiAccountSunset | null {
  return membership?.multi_account_sunset ?? null
}

/**
 * 1 phần tử của `GET /organizations/memberships` — rbac_tenant REQ-4.1.
 *
 * Gọn hơn `OrgMembership`: chỉ đủ để vẽ bộ chọn công ty (id, tên, vai). Cố ý
 * KHÔNG tái dùng `OrgMembership` — endpoint này trả `organization` rút gọn
 * (không `require_approval`, không `pay_period_end_day`…), khai kiểu đầy đủ
 * ở đây là hứa những field server không gửi.
 */
export interface OrgMembershipSummary {
  organization: Pick<Organization, 'id' | 'name' | 'size'>
  role: OrgRole
  permissions: string[]
  joined_at: string | null
  created_at: string
}

/**
 * Người đang gọi có quyền này trong công ty đang chọn? — rbac_tenant REQ-3.1.
 *
 * ⚠️ Đây là **phản chiếu**, không phải lớp chặn: backend là nguồn sự thật duy
 * nhất và vẫn chốt ở mọi endpoint. Ẩn nút bằng hàm này thì **vẫn phải** có
 * copy lỗi cho đường người dùng gọi thẳng.
 *
 * Vắng `permissions` (backend cũ) ⇒ `false`: ẩn nút một cách vô hại, thay vì
 * mở nút rồi để backend trả 403.
 *
 * 📌 Code MỚI dùng hàm này. 8 helper vai trò cũ trong file này giữ nguyên —
 * chuyển 42 file sang `hasPerm` là vòng dọn riêng (design.web.md § Phạm vi v1).
 */
export function hasPerm(
  membership: Pick<OrgMembership, 'permissions'> | null | undefined,
  code: string,
): boolean {
  return membership?.permissions?.includes(code) ?? false
}

/**
 * Lời đề nghị chuyển quyền Owner đang chờ — O29 REQ-6, `GET /organizations/owner-transfer`.
 *
 * Endpoint chỉ trả lời đề nghị CHƯA có kết cục, nên `status` ở web thực tế chỉ gặp
 * `pending` hoặc `expired` (quá hạn mà cron theo giờ chưa kịp đánh dấu). Các giá trị
 * còn lại có mặt cho đủ contract của backend.
 */
export interface OwnerTransferOffer {
  id: string
  to_member_id: string
  to_display_name: string
  from_display_name: string
  /** ISO datetime. */
  expires_at: string
  status: 'pending' | 'accepted' | 'rejected' | 'revoked' | 'expired'
}

export interface PendingInvite {
  id: string
  expires_at: string
  /** ⚠️ Chỉ Owner/Manager thấy mã thật. Member thấy "đang chờ" mà không thấy mã. */
  code?: string
}

export interface OrgMember {
  id: string
  display_name: string
  /** O24 — người này có PIN kiosk (kiosk sẽ hỏi trước khi chấm). `?` vì deploy. */
  has_kiosk_pin?: boolean
  /** O6b — đã gắn thiết bị tin cậy (TOFU); Chủ reset được. `?` vì deploy. */
  has_trusted_device?: boolean
  /**
   * `org_branches` REQ-15 (đợt 2) — Quản lý này đã được gán phạm vi chi nhánh chưa.
   *
   * 🔴 `false` nghĩa là họ **thấy TOÀN BỘ doanh nghiệp** (luật O12 *"vắng phạm vi =
   * toàn tổ chức"*), **không** phải "không thấy gì". Đặt tên là `is_limited` sẽ làm
   * câu cảnh báo nói ngược — đó là lý do tên trường là thế này.
   *
   * `undefined` = backend chưa deploy đợt 2 ⇒ **ẩn cảnh báo**. Dùng `=== false`,
   * ⛔ không `!x`: web deploy **độc lập** với backend nên ca này có thật.
   */
  has_manager_scope?: boolean
  /** O26 — nhãn thời vụ. `?` vì deploy (backend cũ không trả field này). */
  is_seasonal?: boolean
  /** O26 REQ-2 — SERVER phán: thời vụ quá 30 ngày không công. */
  is_dormant?: boolean
  /** Ngày công gần nhất `yyyy-MM-dd`; `null` = chưa từng có công. */
  last_entry_date?: string | null
  phone_number: string | null
  note: string | null
  role: OrgRole
  status: MemberStatus
  /** Nhân sự không tài khoản (Owner/Manager chấm hộ). */
  is_managed: boolean
  has_account: boolean
  /**
   * REQ-6b — tên trong **hồ sơ tài khoản** của chính họ; `null` = chưa có tài khoản.
   *
   * ⚠️ **Chỉ `GET /organizations/members/:id` trả field này.** Đường danh sách cố ý
   * không join `user_profiles`, nên ở `/org` nó luôn `undefined` — đừng thiết kế cột
   * "tên tài khoản" cho bảng đó.
   */
  account_name?: string | null
  /**
   * REQ-6b — Chủ **đã cố ý** đặt tên phụ chưa. Không dùng cờ này để chọn hiển thị
   * tên nào (luôn hiển thị `display_name`); nó chỉ để màn hồ sơ nói đúng câu.
   */
  alias_set_by_owner?: boolean
  /**
   * Hai mốc này **chỉ có trên `v2`** → trên `develop` chúng là `undefined`, không
   * phải `null`. Phân biệt quan trọng: `null` = *"tổ chức không quản lý mốc"*,
   * `undefined` = *"backend chưa biết khái niệm mốc"*. Hiện ô trống cho cái thứ
   * hai là nói sai — nên UI đọc cờ, không đọc giá trị.
   */
  joined_at?: string | null
  left_at?: string | null
  /** org_work_calendar REQ-1.1 — ngày nghỉ tuần riêng; `null` = theo tổ chức. Vắng = backend cũ. */
  weekly_rest_days?: number[] | null
  /**
   * O12 REQ-7 — công trình nhân sự này làm việc
   * (`../../../specs/org_teams/` design.api.md Changelog 2026-08-31).
   *
   * `?` vì **deploy**: backend đang chạy có thể chưa có. Vắng ⇒ đối xử như `[]`, và
   * `/org` tự ẩn bộ lọc + cột (REQ-6 — chưa có công trình thì giống hệt hôm nay).
   *
   * ⚠️ Chỉ `GET /organizations/members` trả field này; các đường tạo/sửa một người
   * trả `[]`. Đừng đọc nó từ payload của `updateMemberRole`.
   */
  workplaces?: { id: string; name: string }[]
  /**
   * Mô hình lương — O17 (`../../../specs/org_monthly_salary/`).
   *
   * Backend trả cho **mọi vai**, kể cả Quản lý: nó **không phải trường tiền**, và
   * Quản lý *cần* nó để đọc đúng bảng công — với họ, ô "0 công" của một kế toán nghĩa
   * là **đủ lương**, không phải **không có thu nhập**.
   *
   * `?` vì backend đang chạy có thể chưa deploy O17 — vắng thì coi như khoán.
   */
  salary_model?: SalaryModel
  /**
   * 🔴 **TRƯỜNG TIỀN** — key **biến mất khỏi object** khi người xem không được thấy.
   *
   * Luật không phải theo vai mà theo **từng hàng**: Chủ/Kế toán thấy của mọi người,
   * Nhân sự chỉ thấy **của chính mình**, Quản lý không thấy của ai.
   *
   * ⛔ Đừng viết `?? 0`: `0` là một mức lương **hợp lệ**, nên `?? 0` biến "không được
   * xem" thành "lương 0 đồng" — một con số sai mà màn hình sẽ hiện như thật.
   */
  base_salary?: number
  /**
   * 🔴 **TRƯỜNG TIỀN** — đơn giá 1 GIỜ của nhóm `HOURLY` (O22). Cùng luật với
   * `base_salary` ngay trên: key **biến mất** khi người xem không được thấy,
   * và ⛔ đừng viết `?? 0` — `0` là một đơn giá hợp lệ.
   */
  hourly_rate?: number
  pending_invite: PendingInvite | null
}

// ─────────────────────────────────────────────────────────────────────────────
// Luật vai trò — GƯƠNG của backend, KHÔNG phải nguồn sự thật
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 🔴 **Backend mới là nơi chặn.** Ba danh sách dưới đây chỉ dùng để **bố cục** —
 * ẩn một cột tiền luôn rỗng, ẩn một nút chắc chắn 403. Không được dùng chúng như
 * biện pháp bảo mật: người dùng sửa được mọi thứ chạy trên máy họ.
 *
 * Nguồn thật: `so_cham_cong_backend/src/modules/identity/organization/organization.permission.ts`.
 * Khi file đó đổi, **phải đổi ở đây** — không có compiler nào bắt được chỗ lệch,
 * và bản web lệch chỉ gây UI sai (ẩn oan / hiện nút 403), không gây lộ dữ liệu.
 */

/** Manager **cố ý không có** ở đây: chấm hộ được nhưng không thấy tiền (O11 REQ-8). */
export const ROLES_THAT_SEE_MONEY: readonly OrgRole[] = ['OWNER', 'ACCOUNTANT', 'MEMBER']

/** Xuất file là mang dữ liệu **ra ngoài** — chặt hơn "xem trên màn hình". */
export const ROLES_THAT_CAN_EXPORT: readonly OrgRole[] = ['OWNER', 'ACCOUNTANT']

/** Kế toán **không** ở đây: kế toán đọc tiền, không chấm công. */
export const ROLES_THAT_CAN_WRITE_ENTRIES: readonly OrgRole[] = ['OWNER', 'MANAGER']

export const canSeeMoney = (role: OrgRole) => ROLES_THAT_SEE_MONEY.includes(role)
export const canExport = (role: OrgRole) => ROLES_THAT_CAN_EXPORT.includes(role)

/**
 * Vai được **GHI** tạm ứng & khoản trừ cấp tổ chức (**O9**).
 *
 * 🔴 **Danh sách RIÊNG, cố ý không dùng lại `ROLES_THAT_SEE_MONEY`.** Danh sách đó có
 * `MEMBER` vì Nhân sự được **xem** khoản của chính mình — nhưng họ không được **tự
 * ghi** cho mình. Nếu được, *"tôi đã ứng 5 triệu"* trở thành điều thợ tự khai, và số
 * "thực nhận" trên phiếu công không còn là chứng từ.
 *
 * Xem và ghi là hai danh sách khác nhau — cùng lý do `ROLES_THAT_CAN_EXPORT` tách rời.
 *
 * ⚠️ **Quản lý không có mặt.** Business spec O9 viết *"Owner/Manager nhập"*, nhưng câu
 * đó viết **trước** khi có vai Kế toán và trước khi luật tiền được chốt. Ứng tiền là
 * **đưa tiền mặt** — việc của người giữ két, không phải người có mặt ở công trường.
 *
 * 🔴 Gương của `ROLES_THAT_MANAGE_MONEY` ở backend
 * (`organization.permission.ts`). Backend mới là nơi chặn; đây chỉ để **bố cục**.
 */
export const ROLES_THAT_MANAGE_MONEY: readonly OrgRole[] = ['OWNER', 'ACCOUNTANT']

export const canManageMoney = (role: OrgRole) => ROLES_THAT_MANAGE_MONEY.includes(role)
export const canWriteEntries = (role: OrgRole) => ROLES_THAT_CAN_WRITE_ENTRIES.includes(role)

/** Quản lý nhân sự: thêm/mời/ngưng/gỡ. Đổi vai trò và mốc ngày thì **chỉ Owner**. */
export const canManageMembers = (role: OrgRole) => role === 'OWNER' || role === 'MANAGER'
export const isOwner = (role: OrgRole) => role === 'OWNER'

/**
 * Vai trò được phép **chọn** khi đổi vai trò một nhân sự.
 *
 * `OWNER` **không** có trong danh sách một cách cố ý — nâng người lên Owner phải
 * qua `POST /organizations/transfer-ownership` vì nó đổi **hai** hàng trong **một**
 * giao dịch. Cho chọn ở đây là mời gọi trạng thái *2 Owner hoặc 0 Owner*.
 *
 * 📌 **Bỏ tham số `v2: boolean` ngày 2026-08-03** cùng lúc xoá cờ `orgV2Enabled()` —
 * `ACCOUNTANT` giờ luôn chọn được. Bản trước trả `['MEMBER','MANAGER']` khi cờ tắt, vì
 * backend đang chạy có thể chưa biết vai Kế toán.
 */
export function assignableRoles(): OrgRole[] {
  return ['MEMBER', 'MANAGER', 'ACCOUNTANT']
}

/**
 * Người xem này có đang bị **giới hạn phạm vi** không? — O12
 * (`../../../specs/org_teams/` REQ-5, REQ-6.1).
 *
 * 🔴 **Vắng phạm vi ⇒ TOÀN TỔ CHỨC, không phải rỗng.** `hasLimitedScope('MANAGER', [])`
 * phải là `false`. Hiểu ngược thì web **ẩn sạch giao diện** của gần như mọi Quản lý
 * đang chạy — vì đại đa số chưa được gán phạm vi bao giờ.
 *
 * 📌 Backend chống đúng lỗi này bằng **kiểu** (`MemberScope` có nhãn `kind`). Web nhận
 * một mảng JSON nên không có kiểu tương đương — ở đây **test là lớp chống duy nhất**.
 *
 * ⛔ Đây là **bộ lọc**, không phải vai trò thứ 5. Không thêm gì vào `OrgRole`.
 *
 * ⚠️ Chỉ để **bố cục** (ẩn dòng chắc chắn 404, chọn câu copy cho `ORG_006`). Backend
 * mới là nơi chặn — sai ở đây làm xấu giao diện, không làm lộ dữ liệu.
 */
export function hasLimitedScope(role: OrgRole, scopeWorkplaceIds: readonly string[]): boolean {
  if (role !== 'MANAGER') return false
  return scopeWorkplaceIds.length > 0
}

/**
 * Ai **nhận được quyền Chủ tổ chức** — O29 REQ-2.1/3.1 (`../../../specs/org_lifecycle/`).
 *
 * Gương của `assert_can_become_owner` + `count_eligible_successors` phía backend: phải là
 * **tài khoản thật** (`has_account`) và **đang hoạt động** (`status === 'ACTIVE'`), và
 * đương nhiên không phải Chủ hiện tại.
 *
 * 🔴 **Vì sao cần hàm riêng chứ không chỉ ẩn/hiện một nút.** REQ-2.1 đòi câu chặn Chủ chỉ
 * nêu **những đường thật sự khả thi**: có người nhận được ⇒ nêu *chuyển quyền hoặc xóa tổ
 * chức*; **không** có ai ⇒ nêu **chỉ** xóa tổ chức. Nêu chuyển quyền khi không ai nhận
 * được là mời người dùng đi làm một việc bất khả thi — đúng cái bế tắc mà T6 tồn tại để
 * gỡ. Nên con số này quyết định **câu chữ**, không chỉ quyết định một nút.
 *
 * ⚠️ **`has_account` chứ không phải `!is_managed`.** Hai cờ đó gần nhau nhưng không bằng
 * nhau: một nhân sự managed **đã được mời và đã nhận tài khoản** có `has_account === true`.
 * Dùng `!is_managed` sẽ loại oan đúng nhóm người mà luồng mời US-1.3 tạo ra.
 */
export function eligibleSuccessors(members: OrgMember[]): OrgMember[] {
  return members.filter((m) => m.has_account && m.status === 'ACTIVE' && m.role !== 'OWNER')
}

/**
 * Người dùng **gõ lại tên tổ chức** có khớp không — dùng để bật/tắt nút phá huỷ.
 *
 * 🔴 **`normalize('NFC')` KHÔNG phải chi tiết làm đẹp.** Tiếng Việt gõ trên macOS/iOS ra
 * **NFD** (`e` + dấu rời), copy từ web thường là **NFC** (một ký tự). Hai chuỗi **hiển thị
 * y hệt nhau** vẫn `!==` nếu so thô — và hậu quả ở đây tệ hơn một câu báo lỗi: nút bị
 * **khoá vĩnh viễn**, người dùng gõ đúng tên mình đang nhìn thấy mà **không có gì giải
 * thích tại sao không bấm được**. Đây là bug thật đã bắt được ở phía backend
 * (`name_confirmation_matches`, `specs/org_lifecycle/` T2); bản client phải chuẩn hoá
 * **cùng cách**, nếu không nó chỉ dịch chỗ hỏng sang một tầng khó thấy hơn.
 *
 * ⚠️ **Cửa client không được chặt hơn server.** Nó chỉ thêm ma sát; quyết định thật là
 * `400 ORG_030` của backend. Chặt hơn = một ca người dùng **không thể** đi tới được server
 * để nghe câu trả lời đúng.
 *
 * 📌 **Phân biệt chữ hoa/thường là CỐ Ý** — backend cũng không hạ chữ. Ma sát mất tác dụng
 * nếu `"tổ chức a"` cũng qua được cửa xoá tổ chức tên `"Tổ chức A"`.
 */
export function nameConfirmationMatches(typed: string, actual: string): boolean {
  return typed.trim().normalize('NFC') === actual.trim().normalize('NFC')
}

// ─────────────────────────────────────────────────────────────────────────────
// Thống kê tổ chức — dùng cho dải số ở đầu màn hình
// ─────────────────────────────────────────────────────────────────────────────

export interface OrgHeadcount {
  total: number
  active: number
  inactive: number
  /** Nhân sự không tài khoản — Owner/Manager chấm hộ. */
  managed: number
  /** Đã có tài khoản, tự chấm được. */
  withAccount: number
  /** Đang chờ nhận lời mời (mã còn hiệu lực, chưa dùng). */
  pendingInvites: number
  byRole: Record<OrgRole, number>
  /** Có `left_at` trong quá khứ — chỉ đếm được khi backend `v2` (xem `OrgMember`). */
  leftCount: number
  /**
   * O26 REQ-4 — đếm RIÊNG nhân sự thời vụ: trộn hai nhóm làm sai con số
   * "số người có công" của O5.
   */
  seasonal: number
}

/**
 * Gộp một lượt, thay vì `.filter().length` rải rác trong JSX.
 *
 * Lý do không phải gọn code: dải số ở đầu màn phải **cộng lại đúng** với bảng
 * ngay dưới nó. Đếm ở nhiều chỗ là cách chắc nhất để hai con số lệch nhau mà
 * không ai thấy.
 */
export function computeHeadcount(members: OrgMember[], todayIso: string): OrgHeadcount {
  const byRole: Record<OrgRole, number> = { OWNER: 0, MANAGER: 0, ACCOUNTANT: 0, MEMBER: 0 }
  let active = 0
  let managed = 0
  let withAccount = 0
  let pendingInvites = 0
  let leftCount = 0
  let seasonal = 0

  for (const m of members) {
    if (m.is_seasonal) seasonal++
    byRole[m.role] = (byRole[m.role] ?? 0) + 1
    if (m.status === 'ACTIVE') active++
    if (m.is_managed) managed++
    if (m.has_account) withAccount++
    if (m.pending_invite) pendingInvites++
    // So sánh chuỗi `yyyy-MM-dd` là đủ: cùng định dạng, cùng độ dài. Không dựng
    // `Date` để tránh lệch múi giờ một ngày ở hai đầu tháng.
    if (m.left_at && m.left_at <= todayIso) leftCount++
  }

  return {
    total: members.length,
    seasonal,
    active,
    inactive: members.length - active,
    managed,
    withAccount,
    pendingInvites,
    byRole,
    leftCount,
  }
}

/** `true` khi mã mời đã hết hạn — backend vẫn trả nó ra, hạn nằm ở `expires_at`. */
export function inviteExpired(invite: PendingInvite, now = new Date()): boolean {
  return new Date(invite.expires_at).getTime() < now.getTime()
}

// ─────────────────────────────────────────────────────────────────────────────
// Cảnh báo — MỘT bản duy nhất, dùng ở cả `/org` và bảng điều khiển tổ chức
// ─────────────────────────────────────────────────────────────────────────────

export interface OrgAlert {
  /** Khoá i18n trong namespace `org`. */
  key: string
  /** Có thì truyền vào `t(key, values)` — hiện chỉ dùng `count`. */
  count?: number
}

/**
 * 🔴 Gom về đây (2026-07-30) khi thêm bảng điều khiển tổ chức vào `/overview`.
 *
 * Trước đó danh sách này nằm **trong** `OrgPanel`. Nếu để nguyên rồi viết bản thứ
 * hai cho dashboard, hai bên sẽ trôi lệch: dashboard cảnh báo "3 người chưa được
 * mời" mà mở `/org` ra lại thấy con số khác, hoặc tệ hơn là dashboard **im lặng**
 * về một việc `/org` đang báo. Một danh sách cảnh báo mà người dùng không tin được
 * thì tệ hơn không có cảnh báo nào.
 *
 * Nguyên tắc chọn: **chỉ những thứ CÓ VIỆC PHẢI LÀM.** Không đưa vào đây thứ chỉ
 * mang tính thông tin — một danh sách mà dòng nào cũng bỏ qua được thì lần có cảnh
 * báo thật cũng bị bỏ qua.
 */
export function computeOrgAlerts(
  members: OrgMember[],
  organization: Organization,
  /** Vai trò của **người đang xem** — Member không thấy cảnh báo quản lý nào. */
  role: OrgRole,
): OrgAlert[] {
  const alerts: OrgAlert[] = []
  if (!canManageMembers(role)) return alerts

  if (organization.invite_enabled === false) alerts.push({ key: 'alertInviteOff' })

  // Nhân sự chấm hộ mà chưa từng được mời: họ **không bao giờ** tự chấm được, và
  // đây là lý do #1 khiến Owner tưởng đã "thêm người xong".
  const managedNoInvite = members.filter((m) => m.is_managed && !m.has_account && !m.pending_invite)
  if (managedNoInvite.length > 0) {
    alerts.push({ key: 'alertManagedNoInvite', count: managedNoInvite.length })
  }

  const expired = members.filter((m) => m.pending_invite && inviteExpired(m.pending_invite))
  if (expired.length > 0) alerts.push({ key: 'alertInviteExpired', count: expired.length })

  // Không ai đủ điều kiện nhận quyền Owner → tổ chức không có đường chuyển quyền
  // nếu Owner rời đi.
  const successors = members.filter(
    (m) => m.role !== 'OWNER' && m.has_account && m.status === 'ACTIVE',
  )
  if (isOwner(role) && successors.length === 0) alerts.push({ key: 'alertNoSuccessor' })

  return alerts
}

/**
 * Ngày chốt công của tổ chức, để truyền vào `resolveMonthSpan`/`shiftMonthSpan` — O13.
 *
 * ## Vì sao cần một hàm ba dòng
 *
 * Trước O13, ba màn tổ chức (`/overview`, `/reconcile`, `/slip`) đều viết
 * `resolveMonthSpan(anchor, 0)` — hằng `0` nằm rải ở **ba** file. Hàm này tồn tại để nó
 * không mọc lại lần thứ tư, và để chỗ sửa khi O5 (khoá sổ) tới chỉ có **một**.
 *
 * ## `?? 0` ở đây là ĐÚNG — và đó là đảo ngược so với `design.web.md`
 *
 * Bản design viết *"⛔ không viết `?? 0`, nó sẽ giấu lỗi đặt nhầm nhánh
 * `can_see_invite_settings` phía backend"*. Lập luận đó **hỏng ở một mắt xích**: lỗi
 * đặt nhầm nhánh đã có người canh rồi — ca `Nhan su CUNG doc duoc pay_period_end_day`
 * trong `so_cham_cong_backend/scripts/smoke-org-scope.js` (A5), chạy trên HTTP thật với
 * đúng vai Nhân sự. Nó **đỏ ngay tại backend**, không cần dòng này để lộ ra.
 *
 * Và có một nguyên nhân vắng mặt **hợp lệ** mà bản design bỏ sót: backend **đang chạy**
 * chưa được deploy (CI chỉ deploy từ `main`). Khi đó `undefined` không phải lỗi, nó là
 * trạng thái bình thường — và `0` (tháng dương lịch) là câu trả lời đúng.
 *
 * Nên `?? 0` ở đây không giấu gì cả: nó nói *"chưa biết thì dùng tháng dương lịch"*,
 * đúng bằng hành vi trước O13.
 */
export function orgPayPeriodEndDay(membership: OrgMembership): number {
  return membership.organization.pay_period_end_day ?? 0
}

/**
 * Số ngày công chuẩn của kỳ — mẫu số của `lương ngày` (O17 REQ-5).
 *
 * `?? 26` **là đúng** ở đây, và lý do khác với `orgPayPeriodEndDay`: `26` không phải một
 * giá trị trung tính "chưa biết" mà là **mặc định thật của sản phẩm** — cột bên DB là
 * `NOT NULL DEFAULT 26`. Nên `undefined` chỉ xảy ra khi backend đang chạy chưa deploy
 * O17, và khi đó `26` chính là con số nó sẽ trả ngay sau khi deploy.
 *
 * ⛔ Đừng để `0` lọt qua đây. `monthlySalaryIncome` có nhánh phòng `<= 0` (trả nguyên
 * lương thay vì chia cho 0), nhưng đó là **lưới an toàn**, không phải hành vi mong muốn:
 * một tổ chức có mẫu số 0 nghĩa là mọi ngày vắng đều **không trừ gì cả**.
 */
export function orgStandardWorkDays(membership: OrgMembership): number {
  return membership.organization.standard_work_days ?? 26
}

/** Nhân sự này tính lương theo tháng cố định? Vắng `salary_model` ⇒ khoán (mặc định). */
export function isMonthlySalary(member: Pick<OrgMember, 'salary_model'>): boolean {
  return member.salary_model === 'MONTHLY'
}

/** Nhân sự này tính lương theo GIỜ (O22)? Vắng `salary_model` ⇒ khoán (mặc định). */
export function isHourlySalary(member: Pick<OrgMember, 'salary_model'>): boolean {
  return member.salary_model === 'HOURLY'
}

/**
 * Cấu hình làm-thêm của tổ chức — O22 REQ-2. Vắng (backend chưa deploy) ⇒ 8 / 1.5,
 * đúng default của migration. Cùng khuôn `orgStandardWorkDays` ngay trên.
 */
export function orgOvertimeConfig(membership: OrgMembership): {
  thresholdHours: number
  multiplier: number
  /** org_time_blocks REQ-2 — `by_time` ⇒ tiền đọc `weighted_hours`, không nhân hệ số ở web. */
  rateScheme: 'flat' | 'by_time'
} {
  return {
    thresholdHours: membership.organization.ot_threshold_hours ?? 8,
    multiplier: membership.organization.ot_multiplier ?? 1.5,
    rateScheme: membership.organization.rate_scheme === 'by_time' ? 'by_time' : 'flat',
  }
}
