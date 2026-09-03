'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { Entry } from '@/lib/models'

/**
 * Server Action cho CRUD lần chấm công — gọi thẳng `so_cham_cong_backend`,
 * KHÔNG qua BFF (`/bff/*` chỉ dành cho auth).
 *
 * Trả `{ ok }` thay vì throw, cùng lý do như `work-types/actions.ts`: lỗi throw
 * trong Server Action thay cả màn bằng trang lỗi và mất form đang điền.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface EntryInput {
  /** `yyyy-MM-dd`. */
  date: string
  work_type_id: string
  hours: number
  note?: string
  /**
   * Nơi làm việc (P9 REQ-3). `null` = bỏ gán — **là giá trị hợp lệ**, không phải
   * "không đổi": bản ghi không có nơi vẫn hợp lệ (REQ-3.2).
   *
   * ⚠️ Phân biệt `null` với `undefined`: backend update dùng
   * spread-nếu-`!== undefined`, nên **không gửi** field = giữ nguyên, còn gửi
   * `null` = xoá nhãn nơi. Hai thứ khác nhau, đừng gộp.
   */
  workplace_id?: string | null
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidateEntries() {
  revalidatePath('/[locale]/entries', 'page')
  // Thống kê tính từ chính danh sách entry — không revalidate là số liệu lệch
  // ngay sau khi thêm/sửa/xoá.
  revalidatePath('/[locale]/reconcile', 'page')
}

/**
 * 🔴 **Sửa 2026-07-30.** Comment cũ ở đây ghi *"`workplace_id` cố ý KHÔNG gửi:
 * thuộc feature `workplace`, ngoài phạm vi MVP"*. **Không còn đúng** — nơi làm
 * việc (P9) đã được đưa lên web, nên `workplace_id` giờ **được gửi** khi người
 * dùng chọn.
 *
 * Bỏ nó không chỉ là thiếu tính năng mà còn **sai tiền**: đơn giá riêng của cặp
 * (nơi, loại công) đè lên `work_types.unit_rate` (REQ-5), nên một buổi chấm mất
 * nhãn nơi sẽ được tính bằng đơn giá mặc định thay vì đơn giá của chủ đó.
 */
export async function createEntry(input: EntryInput): Promise<ActionResult> {
  try {
    await apiFetch<Entry>('/entries', { method: 'POST', body: input })
    revalidateEntries()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function updateEntry(id: string, input: EntryInput): Promise<ActionResult> {
  try {
    await apiFetch<Entry>(`/entries/${id}`, { method: 'PUT', body: input })
    revalidateEntries()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function deleteEntry(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/entries/${id}`, { method: 'DELETE' })
    revalidateEntries()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
