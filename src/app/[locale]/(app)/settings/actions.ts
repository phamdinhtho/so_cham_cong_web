'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { WorkplaceRate } from '@/lib/models'

/**
 * Lưu **ma trận đơn giá** (nơi làm việc × loại công) — `workplace` REQ-5.
 *
 * Trước 2026-07-30 web **đọc và tính đúng** `workplace_rates` nhưng **không có
 * đường tạo/sửa** — đơn giá riêng theo chủ chỉ khai được trên app. Đây là chỗ
 * thiếu cuối cùng của P9 trên web.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface RateChange {
  workplace_id: string
  work_type_id: string
  /**
   * Đơn giá riêng. `null` = **bỏ khai** → cặp đó quay về `work_types.unit_rate`
   * (REQ-5.1).
   *
   * 🔴 `0` là giá trị HỢP LỆ và **khác** `null`: làm không lương / tình nguyện là
   * khai thật, và backend cố ý dùng `@Min(0)` chứ không `@IsPositive`. Đừng coi
   * `0` là "chưa khai" ở bất kỳ tầng nào — `resolveUnitRate` cũng dựa vào đúng
   * phân biệt này.
   */
  unit_rate: number | null
  /** `id` của bản ghi đơn giá đang có; `null` nếu cặp này chưa khai. */
  existing_id: string | null
}

/**
 * ⚠️ Ba nhánh, **không** phải upsert.
 *
 * `POST /workplace-rates` **ném 409** khi cặp (nơi, loại công) đã có đơn giá —
 * khác `POST /day-offs` (là upsert theo ngày). Nên phải tự phân nhánh:
 *
 * | Đang có | Giá trị mới | Việc |
 * |---|---|---|
 * | không | số | `POST` |
 * | có | số khác | `PUT /:id` |
 * | có | rỗng | `DELETE /:id` → về đơn giá mặc định (REQ-5.1) |
 * | có | số y cũ | bỏ qua (client đã lọc, nhưng chặn thêm ở đây) |
 *
 * Gộp mọi ô đổi vào **một** action thay vì gọi từng ô lúc blur: người dùng sửa
 * nhiều ô cùng lúc, và một lượt lưu thì hoặc xong hết hoặc báo lỗi một lần —
 * không để bảng ở trạng thái nửa vời.
 */
export async function saveRateMatrix(changes: RateChange[]): Promise<ActionResult> {
  try {
    for (const change of changes) {
      if (change.unit_rate === null) {
        if (change.existing_id) {
          await apiFetch(`/workplace-rates/${change.existing_id}`, { method: 'DELETE' })
        }
        continue
      }
      if (change.existing_id) {
        await apiFetch<WorkplaceRate>(`/workplace-rates/${change.existing_id}`, {
          method: 'PUT',
          body: { unit_rate: change.unit_rate },
        })
      } else {
        await apiFetch<WorkplaceRate>('/workplace-rates', {
          method: 'POST',
          body: {
            workplace_id: change.workplace_id,
            work_type_id: change.work_type_id,
            unit_rate: change.unit_rate,
          },
        })
      }
    }

    revalidatePath('/[locale]/settings', 'page')
    // Đơn giá riêng đi thẳng vào thu nhập (`resolveUnitRate`) — không revalidate
    // là để người dùng nhìn con số cũ ở Đối soát sau khi vừa sửa đơn giá.
    revalidatePath('/[locale]/reconcile', 'page')
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
