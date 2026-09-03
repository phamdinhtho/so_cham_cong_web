'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { Allowance, AllowanceFrequency } from '@/lib/models'

/**
 * Server Action cho CRUD phụ cấp định kỳ (P2) — gọi thẳng
 * `so_cham_cong_backend`, KHÔNG qua BFF (`/bff/*` chỉ dành cho auth).
 *
 * Trả `{ ok }` thay vì throw: lỗi throw trong Server Action thay cả màn bằng
 * trang lỗi và làm mất form đang điền (cùng lý do ở `work-types/actions.ts`).
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface AllowanceInput {
  name: string
  amount: number
  frequency: AllowanceFrequency
  sort_order: number
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidateAllowances() {
  revalidatePath('/[locale]/settings', 'page')
  // BẮT BUỘC: phụ cấp là một phần của thu nhập (`allowanceIncome` trong
  // `computePeriodStats`), nên đổi phụ cấp mà không revalidate Thống kê là để
  // người dùng nhìn một con số thu nhập đã cũ.
  revalidatePath('/[locale]/reconcile', 'page')
}

export async function createAllowance(input: AllowanceInput): Promise<ActionResult> {
  try {
    await apiFetch<Allowance>('/allowances', { method: 'POST', body: input })
    revalidateAllowances()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function updateAllowance(
  id: string,
  input: AllowanceInput,
): Promise<ActionResult> {
  try {
    await apiFetch<Allowance>(`/allowances/${id}`, { method: 'PUT', body: input })
    revalidateAllowances()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function deleteAllowance(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/allowances/${id}`, { method: 'DELETE' })
    revalidateAllowances()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
