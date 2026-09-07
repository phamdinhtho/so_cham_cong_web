'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { OrgWorkplace } from '@/lib/org-workplaces'

/**
 * Server Actions cho **công trình / địa điểm cấp tổ chức** (O12 —
 * `specs/org_workplaces/` W5).
 *
 * Đi qua **route cũ + `?scope=org`**, không phải một cây route riêng — cùng lý do đã
 * ghi ở `org-work-type-actions.ts`: backend dùng **một** service cho hai chế độ, chỉ
 * khác bộ lọc và bộ quyền.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 QUÊN `?scope=org` Ở ĐÂY NGUY HIỂM HƠN MỌI SERVER ACTION ORG ĐÃ CÓ
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Với loại công / phụ cấp, quên scope làm bẩn một danh mục **cấp tổ chức chưa ai
 * mở**. Ở đây thì khác hẳn: `/workplaces` **cá nhân** là **P9 — đã ship và đang được
 * dùng thật**.
 *
 * Quên scope nghĩa là Owner bấm *"Thêm công trình"*, nhận `200 OK`, danh sách tổ chức
 * **không đổi**, và một **"Nơi làm việc" mới xuất hiện trong màn Cá nhân của họ**.
 * Không lỗi, không cảnh báo, và người dùng sẽ bấm lại vài lần nữa.
 *
 * Vì thế mọi đường dẫn ở đây đi qua `ORG_SCOPE`, không viết chuỗi rời từng chỗ.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 …VÀ `?scope=org` CHỈ CÓ TÁC DỤNG KHI BACKEND ĐANG CHẠY ĐÃ CÓ A5
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Cảnh báo ở trên nói về việc **quên** viết scope. Nhưng có một đường thứ hai dẫn tới
 * **đúng cùng một hậu quả** mà không ai quên gì cả: backend chưa deploy A5 **đọc được**
 * `scope=org` (nó đã là giá trị hợp lệ từ 31/07) nhưng **không xử lý** nó — request đi
 * qua, trả `201`, và hàng vừa tạo là một **"Nơi làm việc" cá nhân** của Owner.
 *
 * Trước 2026-08-03 cả ba action ghi đều gác `orgV2Enabled()` trước khi gọi. Cờ đã bị
 * xoá toàn dự án (quyết định chủ dự án — bật hoàn toàn), nên giờ **không còn cửa chặn
 * client nào**: rủi ro trên là đánh đổi đã chấp nhận, và câu trả lời đúng khi gặp nó là
 * *"deploy backend"*, không phải dựng lại một cờ thứ hai (xem CLAUDE.md của repo).
 */

const ORG_SCOPE = 'scope=org'

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

/**
 * Kết quả xoá — mang theo `archived` để UI **nói đúng cái vừa xảy ra**.
 *
 * `archived` chỉ có nghĩa khi `ok === true`. `undefined` ở đó nghĩa là *"chưa có gì xảy
 * ra"*, **không** phải *"đã xoá"* — cùng khuôn `DeleteOrgWorkTypeResult`.
 */
export interface DeleteOrgWorkplaceResult extends ActionResult {
  archived?: boolean
}

export interface OrgWorkplaceInput {
  name: string
  color_value: number
  note?: string | null
  is_archived?: boolean
  sort_order?: number
  // O6a — bộ ba cùng gửi hoặc cùng null (xoá toạ độ); UI chặn lẻ bộ trước.
  latitude?: number | null
  longitude?: number | null
  radius_m?: number | null
  /**
   * `org_branches` REQ-3 — ngày nghỉ tuần riêng của chi nhánh, ISO weekday 1..7.
   *
   * 🔴 `null` là **giá trị**, không phải "không gửi": nó là cách Chủ **xoá** cấu hình để
   * chi nhánh quay về theo doanh nghiệp. Khác `[]` (cố ý không nghỉ ngày nào). Vì thế
   * kiểu là `number[] | null` và mọi chỗ đọc phải so `!== undefined`, không truthy.
   */
  weekly_rest_days?: number[] | null
  /**
   * `org_branches` REQ-4 — ca nào áp cho chi nhánh này. Mảng rỗng = gỡ hết ⇒ quay về
   * *"mọi ca đều áp dụng"* (REQ-4.2), **không** phải "không ca nào".
   */
  work_type_ids?: string[]
}

/**
 * 🔴 Revalidate **CẢ HAI** route, không chỉ `/settings`.
 *
 * Danh sách công trình nuôi bộ lọc ở `/overview`. Chỉ revalidate `/settings` thì người
 * dùng thêm một công trình xong, sang bảng công vẫn thấy bộ lọc cũ cho tới lần tải
 * trang sau — và họ sẽ kết luận là "thêm không được".
 *
 * ⚠️ **Phải có segment `[locale]`.** Thiếu nó thì `revalidatePath` khớp **0** route và
 * **thất bại im lặng** — không lỗi, không cảnh báo, chỉ là cache không bao giờ mới.
 */
function revalidate_workplace_surfaces() {
  revalidatePath('/[locale]/settings', 'page')
  revalidatePath('/[locale]/overview', 'page')
  /*
   * 🆕 `org_branches` REQ-4.1 — `/entries` cũng phải mới lại. Ô chọn loại công ở đó lọc
   * theo `work_type_ids` của chi nhánh, nên đổi cấu hình mà không revalidate là Chủ sửa
   * xong, sang màn chấm công vẫn thấy danh sách ca cũ.
   */
  revalidatePath('/[locale]/entries', 'page')
}

export async function createOrgWorkplace(input: OrgWorkplaceInput): Promise<ActionResult> {

  try {
    await apiFetch<OrgWorkplace>(`/workplaces?${ORG_SCOPE}`, {
      method: 'POST',
      body: input,
    })
    revalidate_workplace_surfaces()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

export async function updateOrgWorkplace(
  id: string,
  input: Partial<OrgWorkplaceInput>,
): Promise<ActionResult> {

  try {
    await apiFetch<OrgWorkplace>(`/workplaces/${id}?${ORG_SCOPE}`, {
      method: 'PUT',
      body: input,
    })
    revalidate_workplace_surfaces()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Xoá — backend trả `{ archived }`: `true` = còn bản ghi công tham chiếu nên chỉ **lưu
 * trữ**, `false` = chưa ai dùng nên **xoá mềm**.
 *
 * UI phải nói đúng cái nào vừa xảy ra. Nói "đã xoá" trong khi thực tế là "đã lưu trữ"
 * sẽ làm Owner đi tìm xem tại sao công trình vẫn còn trong bảng công tháng trước.
 */
export async function deleteOrgWorkplace(id: string): Promise<DeleteOrgWorkplaceResult> {

  try {
    const outcome = await apiFetch<{ archived: boolean }>(`/workplaces/${id}?${ORG_SCOPE}`, {
      method: 'DELETE',
    })
    revalidate_workplace_surfaces()
    return { ok: true, archived: outcome.archived }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}
