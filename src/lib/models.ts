/**
 * Shape các entity `so_cham_cong_backend` trả về, theo đúng field thật (đọc từ
 * model + transformer của backend, xem `specs/personal_web_app/design.api.md`).
 *
 * snake_case là CHỦ Ý — không đổi sang camelCase: backend dùng snake_case cho
 * mọi field JSON (quy ước ở `so_cham_cong_backend/.claude/rules/code-conventions.md`),
 * map qua lại sẽ thêm 1 tầng dễ sai mà không được gì.
 */

export interface Role {
  id: string
  code: string
  name: string
}

/** `GET /auth/me` và field `user` của login/register. */
export interface AuthUser {
  id: string
  user_name: string
  email: string
  full_name: string | null
  avatar: string | null
  phone_number: string | null
  email_verified: boolean
  roles: Role[]
}

/** `GET /work-types` — 1 loại công của user hiện tại. */
export interface WorkType {
  id: string
  name: string
  /**
   * ARGB int — dùng `cssColor()` ở `src/lib/entity-colors.ts` để render.
   *
   * 🔴 `number | string`, không phải `number` (sửa 2026-07-31). Cột là **BIGINT** ở
   * Postgres và driver `pg` trả BIGINT thành **string**. Đã xác minh bằng truy vấn
   * thật: `typeof = string`.
   *
   * Khai `number` là một **type lie** — nó chạy được suốt chỉ vì `cssColor` dùng
   * `argb & 0xffffff` và `&` tự ép chuỗi số. Bất kỳ `+`, so sánh, hay
   * `.toString(16)` nào sẽ sai. `cssColor` giờ tự `Number()` nên nơi gọi không phải
   * nhớ.
   */
  color_value: number | string
  coefficient: number
  /** Codepoint Flutter — dùng `iconNameForCodePoint()`, KHÔNG render trực tiếp. */
  icon_code_point: number
  sort_order: number
  unit_rate: number
  standard_hours: number
}

/**
 * `GET /user-settings` — trả về MẢNG các row key/value, không phải object map.
 * Key liên quan tới web hiện tại: `pay_period_end_day` (chuỗi số, do app di
 * động ghi qua feature `pay_period`).
 */
export interface UserSetting {
  key: string
  value: string
}

/** `GET /entries` — 1 lần chấm công. */
export interface Entry {
  id: string
  work_type_id: string
  /** `yyyy-MM-dd`. */
  date: string
  note: string | null
  hours: number
  /**
   * Nơi làm việc của buổi chấm này (P9), `null` nếu không gán.
   *
   * 🔴 **Trước 2026-07-30 field này KHÔNG được khai** dù backend vẫn trả về — và
   * đó là **lỗi lệch số**: đơn giá của cặp (nơi, loại công) ghi đè đơn giá mặc
   * định (`workplace_rates`), nên bỏ `workplace_id` là tính thu nhập bằng đơn giá
   * sai cho mọi buổi có gán nơi. Xem `resolveUnitRate` trong `stats.ts`.
   */
  workplace_id: string | null
}

/**
 * `GET /workplaces` — nơi làm việc / chủ thuê (P9).
 *
 * ⚠️ Backend còn `organization_id` (chế độ Doanh nghiệp, REQ-10) và `is_delete`.
 * Web chưa dùng nên không khai — đừng suy ra là backend không có.
 */
export interface Workplace {
  id: string
  name: string
  /**
   * ARGB int — dùng `cssColor()` ở `src/lib/entity-colors.ts` để render.
   *
   * 🔴 `number | string`, không phải `number` (sửa 2026-07-31). Cột là **BIGINT** ở
   * Postgres và driver `pg` trả BIGINT thành **string**. Đã xác minh bằng truy vấn
   * thật: `typeof = string`.
   *
   * Khai `number` là một **type lie** — nó chạy được suốt chỉ vì `cssColor` dùng
   * `argb & 0xffffff` và `&` tự ép chuỗi số. Bất kỳ `+`, so sánh, hay
   * `.toString(16)` nào sẽ sai. `cssColor` giờ tự `Number()` nên nơi gọi không phải
   * nhớ.
   */
  color_value: number | string
  note: string | null
  /** Đã lưu trữ: không cho gán mới, nhưng lịch sử vẫn giữ (REQ-2.2). */
  is_archived: boolean
  sort_order: number
}

/**
 * `GET /workplace-rates` — đơn giá riêng cho cặp (nơi làm việc, loại công), REQ-5.
 *
 * `member_id` là tầng của chế độ **Doanh nghiệp** (đơn giá riêng theo người) —
 * web Cá nhân không dùng, nhưng khai ra để không ai tưởng nó không tồn tại rồi
 * bỏ qua lúc lọc.
 */
export interface WorkplaceRate {
  id: string
  workplace_id: string
  work_type_id: string
  member_id: string | null
  unit_rate: number
}

/**
 * `GET /user-info` — thông tin cá nhân của user đang đăng nhập (S7).
 *
 * Tách khỏi `AuthUser` có chủ đích: `/auth/me` phục vụ việc **gác cổng** (định
 * danh + role, dùng ở `(app)/layout.tsx`), còn đây là **hồ sơ người dùng tự
 * sửa**. Hai endpoint, hai mục đích — đừng gộp rồi dùng lẫn.
 */
export interface UserInfo {
  full_name: string | null
  avatar: string | null
  gender: string | null
  /** ISO datetime — UI chỉ dùng phần ngày (`slice(0, 10)`). */
  date_of_birth: string | null
  phone_number: string | null
}

/** Lý do nghỉ — tập ĐÓNG 5 giá trị, khớp `@IsIn` backend + `DayOffReason` app. */
export type DayOffReason = 'normal' | 'sick' | 'leave' | 'holiday' | 'other'

/**
 * `GET /day-offs` — một ngày được đánh dấu là ngày nghỉ (P7).
 *
 * Ngày nghỉ **không sinh công, không sinh thu nhập**, và **không** xuất hiện
 * trong breakdown theo loại công (REQ-2). Nó là resource riêng, không phải một
 * loại công hệ số 0 — đó chính là lý do P7 tồn tại.
 *
 * Một ngày có **tối đa một** bản ghi (REQ-1.1) — backend enforce bằng cách để
 * `POST /day-offs` là **upsert theo `date`**, không phải insert.
 */
export interface DayOff {
  id: string
  /** `yyyy-MM-dd`. */
  date: string
  reason: DayOffReason
  note: string | null
}

/** Tần suất của phụ cấp — khớp `Allowance.frequency` phía app + `@IsIn` backend. */
export type AllowanceFrequency = 'hour' | 'day' | 'week' | 'month'

/**
 * `GET /allowances` — khoản phụ cấp định kỳ (ăn trưa, xăng xe...), **cộng** vào
 * thu nhập và **độc lập** với đơn giá của bất kỳ loại công nào (P2).
 */
export interface Allowance {
  id: string
  name: string
  amount: number
  frequency: AllowanceFrequency
  sort_order: number
}

/** Tạm ứng (đã nhận trước) hoặc khoản trừ (phạt, tiền cơm...) — cùng bảng. */
export type AdvanceDeductionType = 'advance' | 'deduction'

/**
 * `GET /advance-deductions` — 1 khoản tạm ứng hoặc khoản trừ.
 *
 * `amount` LUÔN dương (backend `@IsPositive()`); dấu nằm ở `type`, không ở số.
 *
 * ⚠️ Backend còn có `workplace_id` (trục "Nơi làm việc", feature `workplace`)
 * nhưng web **chưa có** trục đó nên không khai ở đây. Không khai KHÔNG có nghĩa
 * là được phép gửi thiếu khi update — xem `advance-deductions/actions.ts`.
 */
export interface AdvanceDeduction {
  id: string
  /** `yyyy-MM-dd`. Với `scope = 'daily'` là ngày **bắt đầu** của khoảng. */
  date: string
  /** `0` khi `value_mode = 'percent'` — đừng cộng thẳng trường này, xem `deductionAmountsInSpan`. */
  amount: number
  type: AdvanceDeductionType
  note: string | null
  /** Khoản trừ nhập bằng tiền hay bằng %. Hàng cũ / thiếu trường = `'amount'`. */
  value_mode?: AdvanceDeductionValueMode
  /** `'period'` = một ngày (như cũ); `'daily'` = mỗi ngày có công trong khoảng. */
  scope?: AdvanceDeductionScope
  /** `(0, 100]`, chỉ có khi `value_mode = 'percent'`. */
  percent?: number | null
  /** `yyyy-MM-dd`, chỉ khi `scope = 'daily'`; `null` = không giới hạn. */
  end_date?: string | null
  /**
   * Nơi làm việc của khoản này — **chỉ đọc** trên web (form không gửi nó). Khai ở đây để
   * quy đổi % lấy đúng cơ sở như app: mục gắn nơi chỉ tính trên ghi chú của nơi đó.
   */
  workplace_id?: string | null
}

export type AdvanceDeductionValueMode = 'amount' | 'percent'
export type AdvanceDeductionScope = 'period' | 'daily'
