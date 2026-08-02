'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import { WEB_ERROR_CODE } from '@/lib/api-types'
import { orgV2Enabled } from '@/lib/org'

/**
 * **Ngày vắng bị trừ lương** — O17 REQ-3
 * (`../../../../../specs/org_monthly_salary/`).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 Đây là thao tác TRỪ TIỀN của người khác, không phải một ô tick
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Mỗi hàng tạo ra ở đây trừ đúng `lương cơ bản ÷ số ngày công chuẩn` khỏi thu nhập kỳ
 * của một con người. Vì vậy:
 *
 * - **lý do bắt buộc** — chặn ở đây để người dùng không phải nhận một 400 từ server;
 * - **bỏ dấu là xoá mềm** — câu hỏi *"ai bỏ, lúc nào"* phải trả lời được.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

/**
 * Ba đường, mỗi đường có segment `[locale]`.
 *
 * `/entries` là nơi bấm nút; `/reconcile` và `/slip` là nơi **con số đổi**. Thiếu hai
 * đường sau thì người dùng đánh dấu xong, mở đối soát, thấy số cũ, và kết luận là
 * không lưu được.
 */
function revalidateAbsence() {
  for (const route of ['entries', 'reconcile', 'slip']) {
    revalidatePath(`/[locale]/${route}`, 'page')
  }
}

export async function markAbsence(
  memberId: string,
  date: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_ABSENCE_REASON_REQUIRED }
  if (!orgV2Enabled()) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_V2_REQUIRED }

  try {
    await apiFetch('/member-absences', {
      method: 'POST',
      body: { member_id: memberId, date, reason: trimmed },
    })
    revalidateAbsence()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function updateAbsenceReason(id: string, reason: string): Promise<ActionResult> {
  const trimmed = reason.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_ABSENCE_REASON_REQUIRED }
  if (!orgV2Enabled()) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_V2_REQUIRED }

  try {
    await apiFetch(`/member-absences/${id}`, { method: 'PUT', body: { reason: trimmed } })
    revalidateAbsence()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function removeAbsence(id: string): Promise<ActionResult> {
  if (!orgV2Enabled()) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_V2_REQUIRED }

  try {
    await apiFetch(`/member-absences/${id}`, { method: 'DELETE' })
    revalidateAbsence()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
