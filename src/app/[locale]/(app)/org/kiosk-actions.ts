'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Actions quản trị **thiết bị kiosk** (O24 — `../../specs/org_kiosk/`
 * REQ-1, REQ-5). Chỉ Chủ (server enforce `assert_owner`).
 *
 * 🔴 Mã thô trong kết quả `createKioskToken` là lần DUY NHẤT nó tồn tại
 * ngoài dạng hash — component hiển thị một lần cho người dùng copy, không
 * lưu đâu khác.
 */

export async function createKioskToken(): Promise<{
  ok: boolean
  token?: string
  errorCode?: string
}> {
  try {
    const data = await apiFetch<{ token: string }>('/organizations/kiosk-token', {
      method: 'POST',
    })
    revalidatePath('/[locale]/org', 'page')
    return { ok: true, token: data.token }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function revokeKioskToken(): Promise<{ ok: boolean; errorCode?: string }> {
  try {
    await apiFetch('/organizations/kiosk-token', { method: 'DELETE' })
    revalidatePath('/[locale]/org', 'page')
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-4 — đặt (`pin` 4 số) hoặc xoá (`pin: null`) PIN kiosk của một nhân sự. */
export async function setKioskPin(
  memberId: string,
  pin: string | null,
): Promise<{ ok: boolean; errorCode?: string }> {
  try {
    await apiFetch(`/organizations/members/${memberId}/kiosk-pin`, {
      method: 'PUT',
      body: { pin },
    })
    revalidatePath('/[locale]/org', 'page')
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** O6b REQ-2 — đặt lại thiết bị tin cậy (xoá → lần tự chấm sau gắn máy mới). */
export async function resetTrustedDevice(
  memberId: string,
): Promise<{ ok: boolean; errorCode?: string }> {
  try {
    await apiFetch(`/organizations/members/${memberId}/trusted-device`, { method: 'DELETE' })
    revalidatePath('/[locale]/org', 'page')
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
