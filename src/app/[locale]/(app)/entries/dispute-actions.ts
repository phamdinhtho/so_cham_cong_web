'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { WEB_ERROR_CODE } from '@/lib/api-types'
import { apiErrorCode } from '@/lib/api-errors'
import type { DisputeReason } from '@/lib/org-disputes'
import type { ActionResult } from './org-entry-actions'

/**
 * Server Actions cho **báo sai bản ghi công** — O21
 * (`../../../../../../specs/org_entry_dispute/design.web.md`).
 *
 * 🔴 Cùng bẫy `?scope=org` như `org-entry-actions.ts`, nhưng hậu quả ở đây **nhẹ
 * hơn**: backend từ chối bằng 400 tường minh chứ không âm thầm rơi về đường cá
 * nhân (module này không tồn tại ở chế độ Cá nhân). Vẫn đi qua một hằng duy nhất
 * để không ai phải nhớ.
 */

const ORG_SCOPE = 'scope=org'

/**
 * `/entries` là nơi gửi và nơi xử lý. `/overview` **không** liên quan: báo sai
 * không đổi con số nào của bảng công — nó chỉ đổi khi ai đó thật sự sửa bản ghi,
 * và đường sửa đó đã tự revalidate.
 */
function revalidateDisputes() {
  revalidatePath('/[locale]/entries', 'page')
}

export interface CreateDisputeInput {
  /** `yyyy-MM-dd`. */
  date: string
  reason_code: DisputeReason
  /** Vắng = báo thiếu công cho `date` (REQ-1.2). */
  entry_id?: string | null
  note?: string | null
}

export async function createDispute(input: CreateDisputeInput): Promise<ActionResult> {
  try {
    await apiFetch(`/entry-disputes?${ORG_SCOPE}`, {
      method: 'POST',
      body: {
        date: input.date,
        reason_code: input.reason_code,
        ...(input.entry_id ? { entry_id: input.entry_id } : {}),
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      },
    })
    revalidateDisputes()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Ghi chú **bắt buộc** ở cả `resolve` lẫn `reject` — chặn ở đây ngoài việc UI đã
 * chặn, vì action là đường mọi lời gọi phải đi qua.
 *
 * ⚠️ `resolve` **không** sửa bản ghi công nào (Business Rule 4). Thứ duy nhất
 * người báo nhận lại là câu này, nên một ô trống biến "đã xử lý" thành một cái
 * nút đóng việc mà không trả lời ai.
 */
async function closeDispute(
  id: string,
  action: 'resolve' | 'reject',
  note: string,
): Promise<ActionResult> {
  const trimmed = note.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_REASON_REQUIRED }
  try {
    await apiFetch(`/entry-disputes/${id}/${action}?${ORG_SCOPE}`, {
      method: 'POST',
      body: { resolution_note: trimmed },
    })
    revalidateDisputes()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function resolveDispute(id: string, note: string): Promise<ActionResult> {
  return closeDispute(id, 'resolve', note)
}

export async function rejectDispute(id: string, note: string): Promise<ActionResult> {
  return closeDispute(id, 'reject', note)
}
