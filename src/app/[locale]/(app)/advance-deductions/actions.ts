'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type {
  AdvanceDeduction,
  AdvanceDeductionScope,
  AdvanceDeductionType,
  AdvanceDeductionValueMode,
} from '@/lib/models'

/**
 * Server Action cho CRUD tạm ứng / khoản trừ — gọi thẳng
 * `so_cham_cong_backend`, KHÔNG qua BFF (`/bff/*` chỉ dành cho auth).
 *
 * Trả `{ ok }` thay vì throw, cùng lý do như `work-types/actions.ts` và
 * `entries/actions.ts`: lỗi throw trong Server Action thay cả màn bằng trang
 * lỗi và làm mất form đang điền.
 *
 * Contract: `../../../../../../specs/advance_deduction/design.api.md`
 * (backend không đổi gì cho web — endpoint đã xong 2026-07-27).
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface AdvanceDeductionInput {
  /** `yyyy-MM-dd`. Với `scope = 'daily'` là ngày bắt đầu của khoảng. */
  date: string
  /** Luôn dương — dấu nằm ở `type`. Vắng khi `value_mode = 'percent'` (server ghi 0). */
  amount?: number
  type: AdvanceDeductionType
  note?: string
  /**
   * 🔴 Bốn trường dưới đây LUÔN được gửi, cả create lẫn update (REQ-8, REQ-9, REQ-12).
   * Server gộp update với hàng hiện có rồi mới kiểm hình dạng: gửi thiếu `value_mode`
   * khi sửa một mục % sẽ bị 400 vì `amount` còn 0.
   */
  value_mode: AdvanceDeductionValueMode
  scope: AdvanceDeductionScope
  /** `(0, 100]`; chỉ khi `value_mode = 'percent'`. */
  percent?: number
  /** `yyyy-MM-dd`; chỉ khi `scope = 'daily'`, vắng = không giới hạn. */
  end_date?: string
}

function failed(error: unknown): ActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

function revalidateAdvanceDeductions() {
  // Chỉ MỘT route: từ 2026-07-30 danh sách tạm ứng **và** con số "Thực nhận" tính
  // từ nó đều nằm trên `/reconcile` (gộp từ `/stats` + `/advance-deductions`).
  // Trước đó là 2 lời gọi tới 2 trang khác nhau.
  revalidatePath('/[locale]/reconcile', 'page')
}

/**
 * `workplace_id` cố ý KHÔNG gửi: form tạm ứng trên web không có ô chọn nơi làm
 * việc, dù trục đó đã có ở web (`workplaces/actions.ts`, P9). Backend nhận thiếu
 * field optional này thì ghi NULL — đúng ý muốn với bản ghi tạo từ web.
 */
export async function createAdvanceDeduction(
  input: AdvanceDeductionInput,
): Promise<ActionResult> {
  try {
    await apiFetch<AdvanceDeduction>('/advance-deductions', { method: 'POST', body: input })
    revalidateAdvanceDeductions()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/**
 * ⚠️ Cũng KHÔNG gửi `workplace_id` — và điều đó **an toàn**, đã kiểm code thật:
 * `advance_deduction.service.ts` update bằng spread-nếu-`!== undefined`, nên
 * field không gửi thì **giữ nguyên giá trị cũ**, không bị ghi NULL.
 *
 * Vì sao phải ghi rõ ở đây: nếu backend đổi sang ghi đè toàn phần, người dùng
 * gắn tạm ứng cho "chủ A" trong app rồi sang web sửa số tiền sẽ **mất nhãn chủ**
 * — im lặng. Đổi backend thì phải sửa cả chỗ này để gửi lại `workplace_id`.
 *
 * 📌 Đừng tin comment ở `UpdateEntryDto` của backend ("không gửi field thì server
 * ghi NULL") — nó nói về `create`, không phải `update`, và trái với code service.
 */
export async function updateAdvanceDeduction(
  id: string,
  input: AdvanceDeductionInput,
): Promise<ActionResult> {
  try {
    await apiFetch<AdvanceDeduction>(`/advance-deductions/${id}`, {
      method: 'PUT',
      body: input,
    })
    revalidateAdvanceDeductions()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function deleteAdvanceDeduction(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/advance-deductions/${id}`, { method: 'DELETE' })
    revalidateAdvanceDeductions()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
