'use server'

import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Actions cho **mã QR chấm công động** — `../../specs/org_qr_clock/`
 * REQ-2. Khuôn Server Action như mọi thao tác org (KHÔNG BFF).
 *
 * ⚠️ KHÔNG `revalidatePath` ở đây — mã là dữ liệu sống theo giây, không phải
 * cache trang: client (`OrgQrDisplay`) tự poll theo `expires_in_seconds`.
 *
 * Bí mật không bao giờ tới đây — backend chỉ trả token đã băm.
 */

export interface QrTokenResult {
  ok: boolean
  /** Chuỗi đầy đủ để render thành ảnh QR: `SCC1.<workplace_id>.<token>`. */
  token?: string
  /** Số giây token còn sống — client hẹn poll kế tiếp theo đúng con số này. */
  expiresIn?: number
  errorCode?: string
}

export async function getQrToken(workplaceId: string): Promise<QrTokenResult> {
  try {
    const data = await apiFetch<{ token: string; expires_in_seconds: number }>(
      `/workplaces/${workplaceId}/qr-token?scope=org`,
    )
    return { ok: true, token: data.token, expiresIn: data.expires_in_seconds }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** REQ-2.2 — chỉ Chủ (server enforce); mã cũ vô hiệu NGAY. */
export async function rotateQrSecret(
  workplaceId: string,
): Promise<{ ok: boolean; errorCode?: string }> {
  try {
    await apiFetch(`/workplaces/${workplaceId}/qr-secret/rotate?scope=org`, { method: 'POST' })
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
