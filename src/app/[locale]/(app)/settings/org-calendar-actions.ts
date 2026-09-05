'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { OrgHoliday } from '@/lib/org-calendar'

/**
 * `specs/org_work_calendar/` — Server Actions ghi lịch của tổ chức (chỉ Chủ; server
 * tự kiểm, đây không phải lớp phân quyền).
 *
 * Lịch là **đầu vào của tiền** nhưng dấu `day_kind` đóng băng trên từng bản ghi
 * (REQ-3.1), nên đổi lịch không làm số cũ đổi — vì thế chỉ revalidate các trang sẽ
 * **ghi** bản ghi mới hoặc **vẽ** lịch, không phải bảng lương.
 */
export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface SeedResult extends ActionResult {
  seeded?: number
  skipped?: number
}

function revalidateCalendar() {
  for (const route of ['settings', 'overview', 'entries']) {
    // 🔴 Phải có segment `[locale]`, thiếu là khớp 0 route và thất bại im lặng.
    revalidatePath(`/[locale]/${route}`, 'page')
  }
}

export async function updateRestDays(days: number[]): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/calendar', {
      method: 'PATCH',
      body: { weekly_rest_days: days },
    })
    revalidateCalendar()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function addHoliday(date: string, name: string): Promise<ActionResult> {
  try {
    await apiFetch<OrgHoliday>('/organizations/calendar/holidays', {
      method: 'POST',
      body: { date, name },
    })
    revalidateCalendar()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function updateHoliday(
  id: string,
  patch: { name?: string; date?: string; enabled?: boolean },
): Promise<ActionResult> {
  try {
    await apiFetch<OrgHoliday>(`/organizations/calendar/holidays/${id}`, {
      method: 'PATCH',
      body: patch,
    })
    revalidateCalendar()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function deleteHoliday(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/calendar/holidays/${id}`, { method: 'DELETE' })
    revalidateCalendar()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function seedHolidays(year: number): Promise<SeedResult> {
  try {
    const result = await apiFetch<{ seeded: number; skipped: number }>(
      '/organizations/calendar/holidays/seed',
      { method: 'POST', body: { year } },
    )
    revalidateCalendar()
    return { ok: true, seeded: result?.seeded, skipped: result?.skipped }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
