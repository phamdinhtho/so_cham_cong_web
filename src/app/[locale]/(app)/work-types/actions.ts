'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { WorkType } from '@/lib/models'

/**
 * Server Action cho CRUD loại công — gọi thẳng `so_cham_cong_backend`, KHÔNG
 * qua lớp BFF (`/bff/*` chỉ dành cho auth, xem `docs/api-integration.md`).
 *
 * Trả về `{ ok }` thay vì throw: lỗi throw trong Server Action thay cả màn bằng
 * trang lỗi (`(app)/error.tsx`) và mất luôn form đang điền — trang đó xin lỗi tử
 * tế nhưng không trả lại được thứ người dùng vừa gõ. Nơi gọi (Client Component)
 * nhận `errorCode` rồi tra copy song ngữ bằng `apiErrorMessageKey`.
 */

export interface ActionResult {
  ok: boolean
  /** `error.code` của backend (hoặc `WEB_*`) khi thất bại — dùng để tra copy. */
  errorCode?: string
}

/** Field gửi lên backend khi tạo/sửa. `sort_order` do server tự tính khi tạo. */
export interface WorkTypeInput {
  name: string
  color_value: number
  coefficient: number
  icon_code_point: number
  unit_rate: number
  standard_hours: number
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

/**
 * Revalidate theo route PATTERN (`/[locale]/...`), không phải path đã resolve:
 * cách này làm mới cả `/vi/...` và `/en/...` bằng 1 lời gọi, không cần biết
 * người dùng đang ở locale nào.
 */
function revalidateWorkTypes() {
  revalidatePath('/[locale]/settings', 'page')
  // Trang chấm công hiển thị tên/màu loại công trong danh sách entry, và trang
  // thống kê tính theo hệ số + đơn giá — cả 2 lệch ngay khi loại công đổi.
  revalidatePath('/[locale]/entries', 'page')
  revalidatePath('/[locale]/reconcile', 'page')
}

export async function createWorkType(input: WorkTypeInput): Promise<ActionResult> {
  try {
    await apiFetch<WorkType>('/work-types', { method: 'POST', body: input })
    revalidateWorkTypes()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function updateWorkType(id: string, input: WorkTypeInput): Promise<ActionResult> {
  try {
    await apiFetch<WorkType>(`/work-types/${id}`, { method: 'PUT', body: input })
    revalidateWorkTypes()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function deleteWorkType(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/work-types/${id}`, { method: 'DELETE' })
    revalidateWorkTypes()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
