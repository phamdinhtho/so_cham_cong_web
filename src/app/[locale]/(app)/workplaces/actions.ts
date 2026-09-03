'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { Workplace } from '@/lib/models'

/**
 * Server Action cho nơi làm việc / chủ thuê (P9) — gọi thẳng
 * `so_cham_cong_backend`, KHÔNG qua BFF.
 *
 * Trả `{ ok }` thay vì throw: throw trong Server Action thay cả màn bằng trang
 * lỗi (`(app)/error.tsx`) và làm mất form đang điền.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface WorkplaceInput {
  name: string
  color_value: number
  note?: string
  sort_order: number
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidateWorkplaces() {
  revalidatePath('/[locale]/settings', 'page')
  // Bộ chọn nơi làm việc khi chấm công đọc danh sách này (REQ-3).
  revalidatePath('/[locale]/entries', 'page')
  // Thu nhập phụ thuộc đơn giá theo cặp (nơi, loại công) — REQ-5.
  revalidatePath('/[locale]/reconcile', 'page')
}

export async function createWorkplace(input: WorkplaceInput): Promise<ActionResult> {
  try {
    await apiFetch<Workplace>('/workplaces', { method: 'POST', body: input })
    revalidateWorkplaces()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function updateWorkplace(
  id: string,
  input: Partial<WorkplaceInput> & { is_archived?: boolean },
): Promise<ActionResult> {
  try {
    await apiFetch<Workplace>(`/workplaces/${id}`, { method: 'PUT', body: input })
    revalidateWorkplaces()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/**
 * ⚠️ **Xoá chỉ dùng cho nơi CHƯA được gán cho bản ghi nào** (REQ-2.3).
 *
 * Nơi đã được gán thì **lưu trữ** (`is_archived = true`, REQ-2.2) chứ không xoá:
 * xoá sẽ làm các bản ghi công cũ mất nhãn nơi làm việc — im lặng, và đúng lớp
 * lỗi mất dữ liệu mà dự án này liên tục chống.
 *
 * Backend là lớp bảo hiểm thứ hai (service tự archive thay vì xoá khi nơi đó đã
 * dùng — xem `workplace` module), nhưng UI **không** được dựa vào đó để bấm xoá
 * bừa: người dùng cần thấy đúng hành động mình đang làm.
 */
export async function deleteWorkplace(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/workplaces/${id}`, { method: 'DELETE' })
    revalidateWorkplaces()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
