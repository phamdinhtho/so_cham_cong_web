'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { WEB_ERROR_CODE } from '@/lib/api-types'
import { apiErrorCode } from '@/lib/api-errors'
import type { LeaveType } from '@/lib/org-leave'
import type { ActionResult } from './org-entry-actions'

/**
 * Server Actions cho **đơn nghỉ phép** — O8
 * (`../../../../../../specs/org_leave_request/design.web.md`).
 */

const ORG_SCOPE = 'scope=org'

/**
 * 🔴 Khác O21: đơn nghỉ **không lương** của người hưởng lương tháng **đổi số
 * tiền** (nó sinh ngày vắng trừ lương), nên `/overview` và `/slip` phải tải lại
 * — không chỉ `/entries`. Thiếu chỗ này thì bảng lương vẫn hiện con số cũ và
 * không có gì báo.
 */
function revalidateLeave() {
  revalidatePath('/[locale]/entries', 'page')
  revalidatePath('/[locale]/overview', 'page')
  revalidatePath('/[locale]/slip', 'page')
}

export interface CreateLeaveInput {
  leave_type: LeaveType
  start_date: string
  end_date: string
  half_day?: boolean
  reason?: string | null
}

export async function createLeave(input: CreateLeaveInput): Promise<ActionResult> {
  if (input.end_date < input.start_date) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_PERIOD_INVALID }
  }
  try {
    await apiFetch(`/leave-requests?${ORG_SCOPE}`, {
      method: 'POST',
      body: {
        leave_type: input.leave_type,
        start_date: input.start_date,
        end_date: input.end_date,
        half_day: input.half_day === true,
        ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
      },
    })
    revalidateLeave()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function approveLeave(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/leave-requests/${id}/approve?${ORG_SCOPE}`, { method: 'POST' })
    revalidateLeave()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/** Lý do BẮT BUỘC (REQ-4.1) — chặn ở đây ngoài việc UI đã chặn. */
export async function rejectLeave(id: string, note: string): Promise<ActionResult> {
  const trimmed = note.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_REASON_REQUIRED }
  try {
    await apiFetch(`/leave-requests/${id}/reject?${ORG_SCOPE}`, {
      method: 'POST',
      body: { decision_note: trimmed },
    })
    revalidateLeave()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function cancelLeave(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/leave-requests/${id}/cancel?${ORG_SCOPE}`, { method: 'POST' })
    revalidateLeave()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
