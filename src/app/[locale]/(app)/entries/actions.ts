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
 * trong Server Action nổi lên `error.tsx` và mất form đang điền.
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
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidateEntries() {
  revalidatePath('/[locale]/entries', 'page')
  // Thống kê tính từ chính danh sách entry — không revalidate là số liệu lệch
  // ngay sau khi thêm/sửa/xoá.
  revalidatePath('/[locale]/stats', 'page')
}

/**
 * `workplace_id` cố ý KHÔNG gửi: thuộc feature `workplace`, ngoài phạm vi MVP
 * (xem `design.api.md` "Data Model"). Backend nhận thiếu field optional này thì
 * ghi NULL, đúng ý muốn.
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
