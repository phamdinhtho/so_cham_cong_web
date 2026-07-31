'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { OrgWorkplaceRate } from '@/lib/org-rates'

/**
 * Lưu **ma trận đơn giá theo người** của chế độ Doanh nghiệp — O2 REQ-4 tầng 3
 * (`specs/org_work_types/`).
 *
 * File riêng, **không** gộp vào `settings/actions.ts`: file đó là đường **Cá nhân**
 * (`saveRateMatrix`, trục nơi-làm-việc × loại-công, `POST` **bắt buộc**
 * `workplace_id`). Hai đường đi qua cùng route `/workplace-rates` nhưng shape body
 * **loại trừ nhau** — backend phải tách 2 DTO nghiêm ngặt vì đúng lý do đó. Gộp
 * hai action vào một hàm với `if (scope)` là cách nhanh nhất để một hôm nào đó
 * `workplace_id` bị gửi kèm `?scope=org` và người dùng nhận 400, hoặc tệ hơn:
 * quên `?scope=org` và **khai đơn giá cá nhân của chính Owner** trong khi họ tưởng
 * vừa khai cho nhân sự (controller ghi rõ đây là kiểu lỗi tệ nhất của module).
 */

/** `?scope=org` — thiếu là rơi về đường **cá nhân** trong im lặng. Không nội suy. */
const ORG_SCOPE = '?scope=org'

export interface OrgRateActionResult {
  ok: boolean
  errorCode?: string
  /**
   * Số ô đã ghi xong **trước khi** lỗi xảy ra. Backend không có endpoint ghi hàng
   * loạt cho `?scope=org` (`replace-all` cố ý không hỗ trợ scope này vì nó là thao
   * tác **mất dữ liệu** với danh mục nhiều người dùng chung), nên "hoặc xong hết
   * hoặc không gì cả" là **bất khả thi** ở tầng này. Thay vì im lặng, ta nói đúng
   * số ô đã lưu — người dùng biết bảng đang ở trạng thái nào mà không phải đoán.
   */
  appliedCount: number
}

/**
 * Một ô đã đổi. `member_id` + `work_type_id` là trục; `existing_id` quyết định
 * nhánh (xem `saveOrgRateMatrix`).
 */
export interface OrgRateChange {
  /** `organization_members.id`. */
  member_id: string
  work_type_id: string
  /**
   * `null` = **bỏ khai** → cặp đó quay về `work_types.unit_rate` (tầng 4).
   *
   * 🔴 `0` là giá trị HỢP LỆ và **khác** `null` (REQ-4.1): làm không lương / tình
   * nguyện là khai thật. Backend cố ý `@Min(0)` chứ không `@IsPositive`. Đừng coi
   * `0` là "chưa khai" ở bất kỳ tầng nào — xem `parseRateInput` ở `lib/org-rates.ts`.
   */
  unit_rate: number | null
  /** `id` của hàng đang có; `null` nếu cặp này chưa khai. */
  existing_id: string | null
}

/**
 * ⚠️ Ba nhánh, **không** phải upsert.
 *
 * `POST /workplace-rates?scope=org` ném **409** (`WORKPLACE_005`) khi cặp (loại
 * công, nhân sự) đã có đơn giá — service kiểm `findOne` rồi `AppException.conflict`
 * trước khi `create`. Nên phải tự phân nhánh:
 *
 * | Đang có | Giá trị mới | Việc |
 * |---|---|---|
 * | không | số | `POST` (**không** kèm `workplace_id`, **bắt buộc** `member_id`) |
 * | có | số khác | `PUT /:id?scope=org` |
 * | có | rỗng | `DELETE /:id?scope=org` → về đơn giá chung |
 * | có | số y cũ | bỏ qua (client đã lọc, chặn thêm ở đây) |
 *
 * Một action cho **mọi** ô đổi, không phải một lượt gọi mỗi lần blur: người dùng
 * sửa nhiều ô cùng lúc và chỉ nên nhận **một** thông báo lỗi.
 *
 * 🔴 `revalidatePath` chạy **cả khi lỗi**, và đó là phần quan trọng nhất của hàm.
 * Vì không có ghi hàng loạt, một lỗi giữa đường để lại N ô đã ghi + M ô chưa. Nếu
 * chỉ revalidate ở nhánh thành công thì bảng tiếp tục hiện **dữ liệu trước khi
 * lưu** cho cả N ô đã ghi — người dùng bấm lưu lại và ô nào đã `POST` sẽ ăn 409.
 * Revalidate luôn ⇒ bảng phản ánh đúng thứ đã vào DB, và bấm lưu lại là **an
 * toàn**: ô đã ghi thành `id` thật nên lần sau đi nhánh `PUT`/"bỏ qua".
 */
export async function saveOrgRateMatrix(changes: OrgRateChange[]): Promise<OrgRateActionResult> {
  let applied = 0
  try {
    for (const change of changes) {
      if (change.unit_rate === null) {
        // Rỗng → rỗng là không có việc gì; chỉ xoá khi trước đó CÓ khai.
        if (change.existing_id) {
          await apiFetch(`/workplace-rates/${change.existing_id}${ORG_SCOPE}`, { method: 'DELETE' })
          applied++
        }
        continue
      }

      if (change.existing_id) {
        await apiFetch<OrgWorkplaceRate>(`/workplace-rates/${change.existing_id}${ORG_SCOPE}`, {
          method: 'PUT',
          body: { unit_rate: change.unit_rate },
        })
      } else {
        await apiFetch<OrgWorkplaceRate>(`/workplace-rates${ORG_SCOPE}`, {
          method: 'POST',
          // ⛔ KHÔNG có `workplace_id`: đơn giá cấp tổ chức luôn `workplace_id IS
          // NULL` (tầng 3), và controller trả **400** nếu thấy field đó — cố ý,
          // để không lừa client rằng đơn giá vừa gắn vào một công trình.
          body: {
            work_type_id: change.work_type_id,
            member_id: change.member_id,
            unit_rate: change.unit_rate,
          },
        })
      }
      applied++
    }

    return { ok: true, appliedCount: applied }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined, appliedCount: applied }
  } finally {
    // Chỉ tốn công khi thực sự có ghi — `changes` rỗng thì client đã không gọi,
    // nhưng Server Action là endpoint thật nên vẫn kiểm ở đây.
    if (applied > 0) {
      revalidatePath('/[locale]/settings', 'page')
      // Đơn giá riêng đi thẳng vào mọi con số tiền của tổ chức (`resolve_rate`) —
      // không revalidate là để người dùng nhìn số cũ ở bảng điều khiển tổ chức
      // ngay sau khi vừa sửa đơn giá.
      revalidatePath('/[locale]/overview', 'page')
    }
  }
}
