'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { DayOff, DayOffReason } from '@/lib/models'

/**
 * Server Action cho ngày nghỉ (P7) — gọi thẳng `so_cham_cong_backend`, KHÔNG qua
 * BFF (`/bff/*` chỉ dành cho auth).
 *
 * Trả `{ ok }` thay vì throw: throw trong Server Action thay cả màn bằng trang
 * lỗi (`(app)/error.tsx`) và làm mất form đang điền.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface DayOffInput {
  /** `yyyy-MM-dd`. */
  date: string
  reason: DayOffReason
  note?: string
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidateDayOffs() {
  // Màn "Chấm công" — nơi đánh dấu nghỉ và xem bản ghi công cùng một dòng ngày
  // (REQ-3 chuyển thể). Từ 2026-07-30 gộp `/day-offs` vào đây nên chỉ còn 1 route.
  revalidatePath('/[locale]/entries', 'page')
  // Đối soát đếm số ngày nghỉ trong kỳ (REQ-4).
  revalidatePath('/[locale]/reconcile', 'page')
}

/**
 * ⚠️ `POST /day-offs` là **UPSERT theo `date`**, không phải insert — backend tìm
 * bản ghi cùng ngày rồi update nếu có (REQ-1.1: một ngày tối đa một bản ghi).
 *
 * Nghĩa là **không cần** `updateDayOff` riêng, và **không** phải bắt lỗi 409:
 * đánh dấu lại một ngày đã nghỉ với lý do khác là thao tác hợp lệ, ý người dùng
 * là "ngày này nghỉ vì lý do X". Đừng thêm đường update thứ hai.
 */
export async function saveDayOff(input: DayOffInput): Promise<ActionResult> {
  try {
    await apiFetch<DayOff>('/day-offs', { method: 'POST', body: input })
    revalidateDayOffs()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/** REQ-1.2 — bỏ đánh dấu ngày nghỉ. */
export async function deleteDayOff(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/day-offs/${id}`, { method: 'DELETE' })
    revalidateDayOffs()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
