'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import { WEB_ERROR_CODE } from '@/lib/api-types'
import { orgV2Enabled } from '@/lib/org'

/**
 * Ngày chốt công **cấp tổ chức** (O13 — `../../../../../specs/org_pay_period/`).
 *
 * Gọi thẳng `PATCH /organizations`, KHÔNG qua BFF (`/bff/*` chỉ dành cho auth).
 *
 * ## Vì sao file riêng, không nhét vào `period-actions.ts`
 *
 * `period-actions.ts` ghi ngày chốt **cá nhân** vào `/user-settings`. Hai đường khác
 * nhau ở cả ba mặt: **endpoint** (`/user-settings` vs `/organizations`), **quyền**
 * (chính chủ vs **chỉ Owner**), và **phạm vi ảnh hưởng** (một người vs cả tổ chức).
 * Gộp lại thành một hàm nhận `scope` là tạo ra một hàm mà đọc lời gọi **không biết
 * được nó đang đổi kỳ của ai** — với một ranh giới tiền thì đó là mập mờ không chấp
 * nhận được.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

/**
 * 🔴 Bốn đường, **mỗi đường phải có segment `[locale]`**.
 *
 * Thiếu `[locale]` thì `revalidatePath` khớp **0** route và **thất bại im lặng**:
 * action trả `ok`, dữ liệu cũ vẫn hiện. Đây là bẫy đã ghi sẵn ở `org/actions.ts`.
 *
 * Vì sao phải làm mới cả ba màn kia chứ không chỉ `/settings`: ngày chốt công là **tham
 * số của kỳ**, mà kỳ là thứ ba màn đó dựng toàn bộ con số lên trên. Chỉ làm mới
 * `/settings` thì người dùng lưu xong, mở bảng công, thấy **kỳ cũ**, và kết luận là lưu
 * hỏng — trong khi nó đã lưu đúng.
 */
function revalidatePeriod() {
  for (const route of ['settings', 'overview', 'reconcile', 'slip']) {
    revalidatePath(`/[locale]/${route}`, 'page')
  }
}

/**
 * `0` = theo tháng dương lịch · `1..28` = ngày chốt công.
 *
 * ⚠️ Kiểm ở đây **không thay thế** kiểm phía server — backend có `@ValidateIf/@IsInt/
 * @Min/@Max` và CHECK constraint. Chỗ này chỉ để người dùng nhận câu tiếng Việt giải
 * thích được thay vì một mã lỗi.
 */
export async function updateOrgPeriod(payPeriodEndDay: number): Promise<ActionResult> {
  if (!Number.isInteger(payPeriodEndDay) || payPeriodEndDay < 0 || payPeriodEndDay > 28) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_PERIOD_INVALID }
  }

  /*
   * Chặn ở **server**, không phải chỉ ẩn nút ở client — cùng khuôn `assertV2()` của
   * `org/actions.ts`. Server Action là một endpoint HTTP thật, gọi trực tiếp được.
   *
   * `PATCH /organizations` là **một trong 6 thứ nằm sau cờ** (xem `lib/org.ts`
   * `orgV2Enabled()`): CI chỉ deploy từ `main`, nên code đã ở `develop` không đồng nghĩa
   * với backend đang chạy đã có nó.
   */
  if (!orgV2Enabled()) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_V2_REQUIRED }
  }

  try {
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: { pay_period_end_day: payPeriodEndDay },
    })
    revalidatePeriod()
    return { ok: true }
  } catch (err) {
    /*
     * Trả `{ ok: false }` thay vì để lỗi nổi lên `error.tsx`: **403 `ORG_NOT_OWNER` là
     * tình huống bình thường**, không phải sự cố — một Quản lý mở DevTools gọi thử sẽ
     * chạm vào nó. Ném ra trang lỗi cho một request bị từ chối đúng luật là phản ứng
     * quá tay, và nó làm mất cả form đang điền.
     */
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
