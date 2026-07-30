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
  /** ARGB int — dùng `cssColor()` ở `src/lib/entity-colors.ts` để render. */
  color_value: number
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
  /** `yyyy-MM-dd`. */
  date: string
  amount: number
  type: AdvanceDeductionType
  note: string | null
}
