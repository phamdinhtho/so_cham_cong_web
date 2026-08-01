/**
 * Một khoản **tạm ứng / khoản trừ cấp tổ chức** — shape của
 * `GET /advance-deductions?scope=org` (**O9**).
 *
 * File **kiểu riêng**, tách khỏi `org-advance-actions.ts`: file kia có `'use server'`,
 * và mọi thứ export từ một module Server Action **phải là hàm async**. Xuất một
 * `interface` từ đó thì Next.js báo lỗi lúc build.
 */
export interface OrgAdvance {
  id: string
  /**
   * `organization_members.id` của người **bị ứng/trừ**.
   *
   * Khai `| null` vì cột cho phép NULL (bản ghi **cá nhân**), nhưng một hàng trả về từ
   * `?scope=org` thì **luôn** có — CHECK `advance_deductions_identity_chk` bắt buộc.
   * Khai vậy để nơi gọi phải nghĩ tới nó thay vì `!` cho qua.
   */
  member_id: string | null
  /**
   * `users.id` của người bị ứng — **`null` với managed worker** (nhân sự không tài
   * khoản), và đó chính là nhóm hay được ứng tiền nhất.
   */
  user_id: string | null
  /** `yyyy-MM-dd`. */
  date: string
  /**
   * Luôn **dương**. Dấu +/− là việc của tầng tính toán (`netIncomeFrom`), không lưu số
   * âm — giữ đúng luật của đường cá nhân.
   *
   * ⚠️ Backend trả `NUMERIC`, mà `pg` có thể đưa về dưới dạng **chuỗi**. Mọi phép tính
   * phải `Number(...)` trước — cùng bẫy đã ghi ở `OrgAllowance.amount`.
   */
  amount: number
  type: 'advance' | 'deduction'
  note: string | null
  /** Xoá **mềm** ở đường tổ chức. Hàng đã xoá không về trong `list_org`. */
  deleted_at?: string | null
  created_at?: string
}
