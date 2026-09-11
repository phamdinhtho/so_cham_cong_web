'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { ApiError } from '@/lib/api-types'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Actions cho **mã QR chấm công** — `../../specs/org_qr_clock/` REQ-2
 * (đợt 1) + REQ-7/9/10 (đợt 2). Khuôn Server Action như mọi thao tác org
 * (KHÔNG BFF).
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
  /**
   * Số giây token còn sống — client hẹn poll kế tiếp theo đúng con số này.
   *
   * 🔴 `null` ⇔ chế độ **mã cố định** (REQ-10, đợt 2): không đếm ngược, không
   * hẹn poll. Trước 2026-09-11 client gộp `== null` vào nhánh lỗi — xem
   * docblock của `OrgQrDisplay`.
   */
  expiresIn?: number | null
  /** Chế độ hiệu dụng của điểm chấm công. */
  qrMode?: 'rotating' | 'static'
  /** `details` của `ORG_061` — để dựng câu có số mét thật. */
  details?: Record<string, unknown>
  errorCode?: string
}

/**
 * Toạ độ của **thiết bị đang hiện mã** — REQ-9 (đợt 2).
 *
 * 🔴 Phải lấy ở **Client Component** rồi truyền xuống: Server Action không đọc
 * được `navigator.geolocation`. Chốt Q-A: geofence áp cho MỌI bề mặt kể cả web,
 * nên Chủ ngồi ở nhà không mở được mã trên laptop nữa — đó là thay đổi hành vi
 * có chủ đích của tính năng đã ship.
 */
export interface QrGeoFix {
  lat: number
  lng: number
  accuracyM?: number
}

export async function getQrToken(
  workplaceId: string,
  fix?: QrGeoFix,
): Promise<QrTokenResult> {
  try {
    const params = new URLSearchParams({ scope: 'org' })
    if (fix) {
      params.set('lat', String(fix.lat))
      params.set('lng', String(fix.lng))
      if (fix.accuracyM != null) params.set('accuracy_m', String(fix.accuracyM))
    }

    const data = await apiFetch<{
      token: string
      expires_in_seconds: number | null
      qr_mode?: 'rotating' | 'static'
    }>(`/workplaces/${workplaceId}/qr-token?${params.toString()}`)

    return {
      ok: true,
      token: data.token,
      expiresIn: data.expires_in_seconds,
      qrMode: data.qr_mode ?? 'rotating',
    }
  } catch (error) {
    return {
      ok: false,
      errorCode: apiErrorCode(error) ?? undefined,
      // `ORG_061` mang `distance_m`/`radius_m`/`workplace_name` — người mở màn
      // cần biết THIẾU BAO NHIÊU MÉT, không chỉ "bạn ở ngoài vùng".
      details:
        error instanceof ApiError && typeof error.details === 'object' && error.details !== null
          ? (error.details as Record<string, unknown>)
          : undefined,
    }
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

/**
 * REQ-8 (đợt 2) — Chủ uỷ quyền cho **một nhân sự cụ thể** mở màn hiện mã QR.
 *
 * 📌 Chốt Q-B: cờ trên nhân sự, **không** thêm vai thứ năm. Thêm vai là đổi ma
 * trận quyền của cả sản phẩm cho đúng một việc.
 *
 * ⚠️ Xem mã ≠ đổi mã: cờ này **không** cấp quyền `rotateQrSecret`.
 *
 * 🔴 `revalidatePath` phải có segment `[locale]` — thiếu nó là khớp **0** route
 * và thất bại **im lặng** (bẫy đã ghi trong CLAUDE.md của repo).
 */
export async function setMemberCanDisplayQr(
  memberId: string,
  canDisplayQr: boolean,
): Promise<{ ok: boolean; errorCode?: string }> {
  try {
    await apiFetch(`/organizations/members/${memberId}/can-display-qr?scope=org`, {
      method: 'PATCH',
      body: { can_display_qr: canDisplayQr },
    })
    revalidatePath('/[locale]/org', 'page')
    revalidatePath('/[locale]/org/[memberId]', 'page')
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
