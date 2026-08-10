'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { ActionResult } from '../entries/org-entry-actions'

/**
 * Server Actions cho trung tâm thông báo — O10
 * (`../../../../../../specs/org_notification/design.web.md`).
 */

const ORG_SCOPE = 'scope=org'

/**
 * Revalidate **cả layout**: huy hiệu chưa đọc nằm trên header của `AppShell`,
 * không nằm trong trang. Chỉ revalidate `/notifications` sẽ làm danh sách hết
 * đậm trong khi con số trên chuông vẫn giữ giá trị cũ — đúng loại lệch mà người
 * dùng nhìn thấy ngay.
 */
function revalidateNotifications() {
  revalidatePath('/[locale]', 'layout')
}

export async function markRead(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/notifications/${id}/read?${ORG_SCOPE}`, { method: 'POST' })
    revalidateNotifications()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function markAllRead(): Promise<ActionResult> {
  try {
    await apiFetch(`/notifications/read-all?${ORG_SCOPE}`, { method: 'POST' })
    revalidateNotifications()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
