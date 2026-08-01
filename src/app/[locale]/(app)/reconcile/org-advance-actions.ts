'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'

/**
 * Server Actions ghi **tạm ứng & khoản trừ cấp tổ chức** — **O9**
 * (spec `../../../../../../specs/org_advance_deduction/`).
 *
 * 🔴 **Thiếu `?scope=org` ⇒ `personal`, và nó trả `200 OK`.**
 *
 * Đó là mặc định của backend và phải như vậy — app v1.x đang chạy trên máy người dùng
 * thật không gửi tham số này. Hệ quả ở **file này** là nặng nhất trong mọi file action:
 * quên `?scope=org` nghĩa là **ghi một khoản tiền vào sổ cá nhân của chính người đang
 * đăng nhập**, và người ghi tin rằng đã ghi cho nhân viên. Không có lỗi nào để lần theo.
 *
 * Vì vậy mọi đường dẫn đi qua `ORG_SCOPE` — không viết chuỗi rời từng chỗ.
 *
 * ⚪ **Chỉ Chủ + Kế toán** gọi được (server: `assert_can_manage_money`). Web **không
 * dựng** nút cho Quản lý và Nhân sự — nhưng đó là bố cục, không phải bảo mật.
 */

/** 🔴 Thiếu là ghi vào **sổ cá nhân** của người đang đăng nhập. Không nội suy. */
const ORG_SCOPE = 'scope=org'

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

export interface OrgAdvanceInput {
  /** `organization_members.id` của người **bị ứng/trừ** — không phải `users.id`. */
  member_id: string
  /** `yyyy-MM-dd`. */
  date: string
  /** Luôn **dương** — dấu +/− là việc của tầng tính toán (`netIncomeFrom`). */
  amount: number
  type: 'advance' | 'deduction'
  note?: string | null
}

/**
 * 🔴 Revalidate **4** route — một khoản tạm ứng đổi số của cả bốn:
 *
 * | `/reconcile` | thực nhận |
 * | `/overview` | tổng quan kỳ |
 * | `/slip` | 3 dòng tiền của phiếu công |
 * | `/entries` | (bảng công không đổi, nhưng cùng kỳ — giữ đồng bộ) |
 *
 * Bỏ sót một route nghĩa là hai màn hiện **hai con số khác nhau cho cùng một kỳ**, và
 * người dùng không biết tin màn nào — đúng lúc họ mang số đi đối soát.
 *
 * ⚠️ Dạng **có** segment `[locale]`. `'/reconcile'` khớp **0** route và thất bại **im
 * lặng**: action trả `ok`, màn vẫn hiện số cũ, người dùng bấm lại và ghi **trùng khoản**.
 */
function revalidateMoney() {
  revalidatePath('/[locale]/reconcile', 'page')
  revalidatePath('/[locale]/overview', 'page')
  revalidatePath('/[locale]/slip', 'page')
  revalidatePath('/[locale]/entries', 'page')
}

export async function createOrgAdvance(input: OrgAdvanceInput): Promise<ActionResult> {
  try {
    await apiFetch(`/advance-deductions?${ORG_SCOPE}`, {
      method: 'POST',
      body: {
        member_id: input.member_id,
        date: input.date,
        amount: input.amount,
        type: input.type,
        // `null` khi trống, không phải chuỗi rỗng: `''` là "ghi chú rỗng", `null` là
        // "không có ghi chú".
        note: input.note?.trim() ? input.note.trim() : null,
      },
    })
    revalidateMoney()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Sửa một khoản.
 *
 * ⛔ **`member_id` không sửa được** — server không nhận nó ở `PUT`. `:id` đã xác định
 * bản ghi, nên field đó chỉ có một tác dụng: **chuyển một khoản tiền sang người khác**.
 * Đó là thao tác đổi *ai đang nợ ai*, phải là một endpoint riêng có tên nói rõ việc đó.
 */
export async function updateOrgAdvance(
  id: string,
  input: Partial<Omit<OrgAdvanceInput, 'member_id'>>,
): Promise<ActionResult> {
  try {
    await apiFetch(`/advance-deductions/${id}?${ORG_SCOPE}`, {
      method: 'PUT',
      body: {
        ...(input.date !== undefined && { date: input.date }),
        ...(input.amount !== undefined && { amount: input.amount }),
        ...(input.type !== undefined && { type: input.type }),
        ...(input.note !== undefined && {
          note: input.note?.trim() ? input.note.trim() : null,
        }),
      },
    })
    revalidateMoney()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Xoá một khoản — **xoá mềm** ở server (`deleted_at`), khác đường cá nhân (xoá cứng).
 *
 * Lý do đã ghi ở `design.api.md`: đây là **tiền giữa hai người**. Một khoản 2 triệu biến
 * mất không dấu vết là thứ gây tranh chấp, và bên thiệt luôn là bên không giữ hệ thống.
 */
export async function deleteOrgAdvance(id: string): Promise<ActionResult> {
  try {
    await apiFetch(`/advance-deductions/${id}?${ORG_SCOPE}`, { method: 'DELETE' })
    revalidateMoney()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
