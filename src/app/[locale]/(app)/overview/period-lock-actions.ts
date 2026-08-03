'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import { WEB_ERROR_CODE } from '@/lib/api-types'

/**
 * Server Actions **khoá / mở khoá sổ kỳ lương** — O5b
 * (spec `../../../../../../specs/org_period_lock/design.web.md`).
 *
 * ⚠️ **Không dùng BFF** — BFF chỉ dành cho auth + endpoint tổng hợp. Mọi thao tác ghi cấp
 * tổ chức trong repo này là Server Action, file này theo đúng khuôn
 * (`org-entry-actions.ts`, `org-advance-actions.ts`, `org-workplace-actions.ts`).
 *
 * 🔴 **Đường GHI KHÔNG nuốt lỗi.** `.catch(() => null)` ở `design.web.md` chỉ áp cho đường
 * **đọc** trạng thái khoá. Người bấm "Chốt sổ" phải biết nó thất bại — trả `ActionResult`
 * có `errorCode` để nơi gọi map qua `lib/api-errors.ts`, chứ không để lỗi nổi lên thành
 * trang lỗi.
 *
 * ⚪ **Phân quyền thật ở server** (3 allowlist của `design.api.md`): đọc = mọi vai · khoá =
 * Chủ + Kế toán · mở khoá = **chỉ Chủ**. Việc web không dựng nút cho vai khác là **bố
 * cục**, không phải bảo mật.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

/**
 * 🔴 Revalidate **BA** màn — khoá sổ đổi bố cục của cả ba:
 *
 * | `/overview` | badge "Đã chốt sổ" + cột tổng đọc từ ảnh chụp |
 * | `/entries`  | nút thêm/sửa/xoá bản ghi biến mất |
 * | `/reconcile`| nút thêm/sửa tạm ứng biến mất |
 *
 * ⚠️ Dạng **có** segment `[locale]`. `'/overview'` khớp **0** route và thất bại **im
 * lặng**: action trả `ok`, badge không xuất hiện, và người dùng bấm "Chốt sổ" lần nữa —
 * lần này nhận `ORG_011` và tưởng hệ thống lỗi. Cùng bẫy đã ghi ở `org-advance-actions.ts`.
 */
function revalidateLockScreens() {
  revalidatePath('/[locale]/overview', 'page')
  revalidatePath('/[locale]/entries', 'page')
  revalidatePath('/[locale]/reconcile', 'page')
}

/**
 * Chốt sổ kỳ chứa `anchor`.
 *
 * 📌 Gửi `anchor` (một ngày trong kỳ), **không** gửi `period_start`/`period_end`: ranh giới
 * kỳ là kết quả của `pay_period_end_day` cấp **tổ chức**, và để client tự tính rồi gửi lên
 * là mở đường cho hai client tính ra hai ranh giới khác nhau cho cùng một kỳ.
 */
export async function lockPeriod(anchor: string): Promise<ActionResult> {
  /*
   * 🔴 **Cửa chặn cờ `orgV2Enabled()` KHÔNG ở đây — nó ở nơi render.**
   *
   * `overview/page.tsx` không dựng `OrgPeriodLockPanel` khi cờ tắt, nên không có nút nào
   * để bấm và hai hàm trong file này không tới lượt chạy. Một cửa, ở chỗ quyết định
   * *"người dùng có thấy tính năng này không"*.
   *
   * ⚠️ Hệ quả phải biết: gọi hai hàm này từ một nơi **không** gate cờ (một component mới,
   * một route khác) sẽ đi thẳng tới backend và nhận **404 thô** khi cờ tắt — người dùng
   * thấy "lỗi không rõ". Thêm nơi gọi thì thêm gate ở nơi gọi đó.
   */
  try {
    await apiFetch('/period-locks', { method: 'POST', body: { anchor } })
    revalidateLockScreens()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Mở khoá — **`reason` bắt buộc** (REQ-3).
 *
 * 🔴 Kiểm `reason` ở đây **ngoài** việc dialog đã chặn: dialog là bố cục, còn đây là đường
 * mà mọi lời gọi phải đi qua. Bất đối xứng "khoá không cần lý do, mở khoá thì cần" là **có
 * chủ đích** — hành động **nới lỏng** một ràng buộc cần giải trình, hành động **siết** thì
 * không. Cùng khuôn `entry_audit_log` REQ-2.1.
 *
 * ⚠️ `reason` đi trong **body** của `DELETE`, không phải query param — nó là chữ viết về
 * một quyết định nghiệp vụ và không được nằm trong access log của proxy. **Rủi ro đã biết**:
 * một số proxy **cắt body của DELETE**, khi đó Chủ nhận 400 *dù đã nhập*. Phải smoke qua
 * đường triển khai thật.
 */
export async function unlockPeriod(lockId: string, reason: string): Promise<ActionResult> {

  // `trim()` rồi mới kiểm: chuỗi toàn khoảng trắng dài hơn 0 nên `@MinLength(1)` phía
  // server một mình cũng cho qua — service backend cũng trim lần nữa, hai lớp là cố ý.
  const trimmed = reason.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_UNLOCK_REASON_REQUIRED }

  try {
    await apiFetch(`/period-locks/${lockId}`, { method: 'DELETE', body: { reason: trimmed } })
    revalidateLockScreens()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
