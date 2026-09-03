'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Action cho **chốt trả lương** (O9 phần sau) — gọi thẳng
 * `so_cham_cong_backend`, KHÔNG qua BFF (`/bff/*` chỉ dành cho auth).
 *
 * Contract: `../../../../../../specs/org_payroll_settlement/design.api.md` —
 * 🔴 không action nào gửi số tiền: snapshot do server tính.
 *
 * Trả `{ ok }` thay vì throw (cùng lý do `advance-deductions/actions.ts`):
 * lỗi throw trong Server Action thay cả màn bằng trang lỗi và làm mất ngữ cảnh
 * màn đang xem.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidatePayroll() {
  // 🔴 PHẢI đủ segment `[locale]` — thiếu nó thì khớp 0 route và thất bại im lặng.
  revalidatePath('/[locale]/payroll', 'page')
  // Dòng "đã trả/chưa trả" của nhân sự nằm ở /overview (REQ-2.2).
  revalidatePath('/[locale]/overview', 'page')
}

/** Đánh dấu "đã trả" một nhân sự trong kỳ chứa `date` — REQ-1. */
export async function markPaid(memberId: string, date: string): Promise<ActionResult> {
  try {
    await apiFetch('/payroll-settlements', {
      method: 'POST',
      body: { member_id: memberId, date },
    })
    revalidatePayroll()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/** Đánh dấu "đã trả" cả kỳ theo lô — REQ-1.4. */
export async function bulkMark(date: string): Promise<ActionResult> {
  try {
    await apiFetch('/payroll-settlements/bulk', { method: 'POST', body: { date } })
    revalidatePayroll()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/** Bỏ dấu "đã trả" — REQ-1.2 (xoá mềm ở server, có nhật ký). */
export async function unmark(settlementId: string): Promise<ActionResult> {
  try {
    await apiFetch(`/payroll-settlements/${settlementId}`, { method: 'DELETE' })
    revalidatePayroll()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
