'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { ActionResult } from '../org/actions'

/**
 * `org_starter_preset` REQ-8.3 — thêm bộ dữ liệu mẫu còn thiếu cho tổ chức đang chạy.
 *
 * Chỉ Chủ gọi được; backend chốt bằng `assert_owner` (403 `ORG_004`). Gate ở UI chỉ là
 * ẩn cho đỡ vô duyên.
 */
export async function applyStarterPreset(locale: string): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/starter-preset', {
      method: 'POST',
      body: { locale: locale === 'en' ? 'en' : 'vi' },
    })
    /*
     * 🔴 Ba trang, và **cả ba phải có segment `[locale]`**. Preset vừa thêm loại công
     * và nơi làm việc, nên hai trang đó đang hiển thị dữ liệu cũ.
     *
     * Thiếu `[locale]` thì lời gọi khớp **0** route và **thất bại im lặng** — không lỗi,
     * không cảnh báo, chỉ là trang không mới. Bẫy này đã ghi sẵn trong docblock của
     * `revalidateOrg()` ở `org/actions.ts`.
     */
    revalidatePath('/[locale]/settings', 'page')
    revalidatePath('/[locale]/work-types', 'page')
    revalidatePath('/[locale]/workplaces', 'page')
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
