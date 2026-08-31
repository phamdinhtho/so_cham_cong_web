'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { ActionResult } from './actions'

/**
 * Server Actions cho **phạm vi nhân sự** — O12 (`../../../../../../specs/org_teams/`
 * REQ-1, REQ-2).
 *
 * 📌 **File riêng, không nhồi vào `actions.ts`** — đúng khuôn đã có trong cùng folder:
 * `kiosk-actions.ts`, `qr-actions.ts`, `lifecycle-actions.ts` đều tách theo trục nghiệp vụ.
 *
 * 📌 **Đọc không nằm ở đây.** `GET .../workplaces` và `GET .../scope` là `apiFetch` thẳng
 * trong Server Component `org/[memberId]/page.tsx` — quy ước của repo: **đọc** = `apiFetch`
 * thẳng, **ghi** = Server Action.
 *
 * 🔴 Cả hai là **PUT thay-toàn-bộ**. Mảng rỗng là hợp lệ, và với `setManagerScope` nó là
 * đường **quay về toàn tổ chức** (REQ-6.1/6.3) chứ không phải quyền rỗng — nơi gọi phải
 * hỏi lại người dùng trước khi gửi (xem `MemberActionControls`).
 */

/**
 * ⚠️ Khuôn route **phải có segment `[locale]`** — thiếu nó thì `revalidatePath` khớp **0**
 * route và thất bại **hoàn toàn im lặng**: action vẫn trả `ok`, `build` vẫn xanh, chỉ là
 * trang không bao giờ mới lại. Bẫy số 1 mà `actions.ts` đã nêu đích danh.
 *
 * Hai route là **đủ**: phạm vi chỉ hiển thị ở `/org` và `/org/[memberId]`. Các trang khác
 * (`/overview`, `/entries`) tự ngắn lại theo backend ở lần fetch kế — không cần revalidate,
 * và revalidate thừa chỉ làm chậm.
 */
function revalidateOrg() {
  revalidatePath('/[locale]/org', 'page')
  revalidatePath('/[locale]/org/[memberId]', 'page')
}

/** REQ-1 — công trình mà một nhân sự làm việc. Chỉ Chủ (backend chốt). */
export async function setMemberWorkplaces(
  memberId: string,
  workplaceIds: string[],
): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/members/${memberId}/workplaces`, {
      method: 'PUT',
      body: { workplace_ids: workplaceIds },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * REQ-2 — công trình mà một **Quản lý** phụ trách. Chỉ Chủ.
 *
 * Vai không phải `MANAGER` → backend trả 400 `ORG_038`. UI đã ẩn khối này cho vai khác,
 * nên mã đó là **lưới đỡ**, không phải đường đi thường.
 */
export async function setManagerScope(
  memberId: string,
  workplaceIds: string[],
): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/members/${memberId}/scope`, {
      method: 'PUT',
      body: { workplace_ids: workplaceIds },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
