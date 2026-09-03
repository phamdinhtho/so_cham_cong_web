'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Action cho **Tài khoản & bảo mật** (S7 + đổi mật khẩu + xoá tài khoản).
 *
 * Gộp 3 nhóm việc vốn nằm rải rác (hoặc chưa có trên web) vào một chỗ, theo yêu
 * cầu 2026-07-30: các tiện ích bảo mật nằm trong menu Tài khoản trên header.
 *
 * Trả `{ ok }` thay vì throw: throw trong Server Action thay cả màn bằng trang
 * lỗi (`(app)/error.tsx`) và làm mất form đang điền.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidateAccount() {
  revalidatePath('/[locale]/account', 'page')
  // Header hiện tên + avatar (đọc `/auth/me` ở `(app)/layout.tsx`), nên đổi hồ sơ
  // mà không revalidate layout là tên trên header vẫn là tên cũ.
  revalidatePath('/[locale]', 'layout')
}

export interface ProfileInput {
  full_name?: string
  gender?: 'male' | 'female' | 'other'
  date_of_birth?: string
  phone_number?: string
}

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  try {
    await apiFetch('/user-info', { method: 'PUT', body: input })
    revalidateAccount()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/**
 * ⚠️ Mật khẩu mới chỉ cần **≥ 8 ký tự** — cố ý **không** đòi thêm chữ hoa/số.
 *
 * Đây là luật đã chốt 2026-07-28 sau khi phát hiện `ChangePasswordDto` là **chỗ
 * duy nhất** siết hơn 3 chỗ còn lại (đăng ký, đặt lại mật khẩu, và 2 màn tương
 * ứng phía app đều `≥8`). Hệ quả của lệch đó: **mật khẩu đăng ký được lại bị từ
 * chối khi đổi**. Đừng "tăng cường bảo mật" ở riêng chỗ này — nó sẽ tạo lại đúng
 * cái lệch vừa được gỡ.
 */
export async function changePassword(input: {
  current_password: string
  new_password: string
  confirm_password: string
}): Promise<ActionResult> {
  try {
    await apiFetch('/user-info/change-password', { method: 'PUT', body: input })
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/** Yêu cầu xoá tài khoản — 30 ngày ân hạn, huỷ được (`docs/business_specs/shared/S03_xoa-tai-khoan.md`). */
export async function requestAccountDeletion(password: string): Promise<ActionResult> {
  try {
    await apiFetch('/account-deletion/request', { method: 'POST', body: { password } })
    revalidateAccount()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function cancelAccountDeletion(): Promise<ActionResult> {
  try {
    await apiFetch('/account-deletion/cancel', { method: 'PATCH' })
    revalidateAccount()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
