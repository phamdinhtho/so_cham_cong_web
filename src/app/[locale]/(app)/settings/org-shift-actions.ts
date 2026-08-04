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
