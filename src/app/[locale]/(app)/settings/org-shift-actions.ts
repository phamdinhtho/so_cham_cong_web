'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Action cho **policy ngoài khung giờ ca** — O23 W11
 * (`specs/clock_in_out/design.web.md`).
 *
 * File riêng theo pattern một-file-một-mối-quan-tâm của folder settings
 * (`org-period-actions` · `org-salary-actions` · `org-workplace-actions`…).
 *
 * Chỉ Owner (backend enforce qua `PATCH /organizations`); Server Action là
 * một endpoint HTTP thật nên không dựng thêm cửa chặn client nào — 403 của
 * backend là câu trả lời đúng.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export async function updateOutOfWindowPolicy(
  policy: 'pending' | 'block',
): Promise<ActionResult> {
  try {
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: { out_of_window_policy: policy },
    })
    /*
     * ⚠️ Khuôn `/[locale]/...` — thiếu segment là khớp 0 route, thất bại im
     * lặng. Revalidate cả `/entries`: policy đổi hành vi nút Vào ca ngay.
     */
    revalidatePath('/[locale]/settings', 'page')
    revalidatePath('/[locale]/entries', 'page')
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * O22 REQ-2 — cấu hình làm-thêm của nhóm lương GIỜ. Cùng file với policy
 * ngoài-khung vì cùng mối quan tâm "luật giờ của tổ chức", cùng đi qua
 * `PATCH /organizations`.
 *
 * Kiểm ở đây chỉ để người dùng nhận câu tiếng Việt — luật thật ở DTO backend
 * (`@Min`/`@Max`) + CHECK `organizations_ot_chk`.
 */
export async function updateOvertimeConfig(
  thresholdHours: number,
  multiplier: number,
): Promise<ActionResult> {
  try {
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: { ot_threshold_hours: thresholdHours, ot_multiplier: multiplier },
    })
    /*
     * Đổi luật làm-thêm là đổi SỐ TIỀN của mọi nhân sự lương giờ — làm mới cả
     * 4 màn có tiền, cùng danh sách với `revalidateSalary` bên
     * `org-salary-actions.ts`, cộng `/overview` (ma trận bảng công).
     */
    for (const route of ['settings', 'overview', 'entries', 'reconcile', 'slip']) {
      revalidatePath(`/[locale]/${route}`, 'page')
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * org_time_blocks REQ-8 — chế độ + 8 hệ số của tổ chức (một PATCH, cùng đường với `ot_*`).
 * Áp cho công chấm từ giờ trở đi (REQ-8.1) nên revalidate cả các trang tính tiền.
 */
export async function updateRateScheme(
  scheme: 'flat' | 'by_time',
  rates: Record<string, number>,
): Promise<ActionResult> {
  try {
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: { rate_scheme: scheme, ...rates },
    })
    for (const route of ['settings', 'overview', 'entries', 'reconcile', 'slip']) {
      revalidatePath(`/[locale]/${route}`, 'page')
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
