'use server'

import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Actions cho **bên quét** đăng nhập QR trên web — `../../../../../specs/login_approval_via_app/design.web.md`
 * mục "Đợt QR (bổ sung)". Khuôn Server Action như mọi thao tác ghi (KHÔNG BFF): `apiFetch` chạy ở server tự chuyển
 * cookie phiên, nên không cần route `/bff/qr-logins/scan|approve|deny`.
 *
 * ⚠️ KHÔNG `revalidatePath`: ba lệnh này không đổi dữ liệu nào đang hiển thị trên trang.
 *
 * Backend không đọc `X-Organization-Id` ở 3 endpoint này (phạm vi TÀI KHOẢN, không phạm vi tổ chức) — người thuộc
 * nhiều công ty duyệt được như nhau, dù `apiFetch` có gắn header đó hay không.
 *
 * Lỗi luôn trả `{ ok: false, errorCode }` — không để nổi thành trang lỗi.
 */

export interface QrLoginRequestView {
  id: string
  verifyCode: string
  deviceName: string | null
  ip: string | null
  requestedAt: string
  expiresAt: string
}

export interface ScanQrLoginResult {
  ok: boolean
  request?: QrLoginRequestView
  errorCode?: string
}

export interface QrDecisionResult {
  ok: boolean
  errorCode?: string
}

interface ScanPayload {
  request_id: string
  verify_code: string
  device_name: string | null
  ip: string | null
  requested_at: string
  expires_at: string
}

/** Quét KHÔNG cấp gì cho trình duyệt hiện mã — chỉ giữ mã cho người quét đầu tiên và trả thông tin để quyết. */
export async function scanQrLogin(qrPayload: string): Promise<ScanQrLoginResult> {
  try {
    const data = await apiFetch<ScanPayload>('/qr-logins/scan', {
      method: 'POST',
      body: { qr_payload: qrPayload },
    })
    return {
      ok: true,
      request: {
        id: data.request_id,
        verifyCode: data.verify_code,
        deviceName: data.device_name,
        ip: data.ip,
        requestedAt: data.requested_at,
        expiresAt: data.expires_at,
      },
    }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function approveQrLogin(id: string): Promise<QrDecisionResult> {
  try {
    await apiFetch(`/qr-logins/${encodeURIComponent(id)}/approve`, { method: 'POST' })
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function denyQrLogin(id: string): Promise<QrDecisionResult> {
  try {
    await apiFetch(`/qr-logins/${encodeURIComponent(id)}/deny`, { method: 'POST' })
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
