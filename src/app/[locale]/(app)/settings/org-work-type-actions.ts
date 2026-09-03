'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { OrgWorkType, OrgWorkTypeDeleteOutcome } from '@/lib/org-catalog'

/**
 * Server Actions cho **danh mục loại công của tổ chức** (O2 —
 * `specs/org_work_types/`).
 *
 * Tất cả đi qua **route cũ + `?scope=org`**, không phải một cây route riêng:
 * backend dùng **một** service + **một** transformer cho hai chế độ, chỉ khác bộ
 * lọc và bộ quyền. Hai cây route song song nghĩa là hai chỗ phải nhớ sửa mỗi lần
 * đổi shape — bỏ sót một chỗ là dữ liệu hai chế độ lệch nhau.
 *
 * 🔴 **Thiếu `scope` ⇒ `personal`.** Đó là mặc định của backend và nó phải như vậy
 * (app v1.x đang chạy trên máy người dùng thật, không bao giờ gửi tham số này). Hệ
 * quả cho file này: **quên `?scope=org` không báo lỗi gì cả** — nó lặng lẽ ghi vào
 * danh mục **cá nhân** của chính người đang đăng nhập, trả `200 OK`, và người dùng
 * tin rằng danh mục tổ chức đã đổi. Vì thế mọi đường dẫn ở đây đi qua `ORG_SCOPE`,
 * không viết chuỗi rời từng chỗ.
 */

const ORG_SCOPE = 'scope=org'

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

/**
 * Kết quả xoá — mang theo `archived` để UI **nói đúng cái vừa xảy ra**.
 *
 * `archived` chỉ có mặt khi `ok` là `true`. Đừng đọc nó như boolean khi action lỗi:
 * `undefined` ở đó nghĩa là *"chưa có gì xảy ra"*, không phải *"đã xoá"*.
 */
export interface DeleteOrgWorkTypeResult extends ActionResult {
  archived?: boolean
}

/**
 * Payload tạo/sửa.
 *
 * 🔴 `unit_rate` là `undefined` ⇒ **không gửi field**, và đó là đường của vai trò
 * **Quản lý** (REQ-2). Chuỗi lý do, theo thứ tự:
 *
 * 1. Quản lý gửi `unit_rate` → backend trả **403** (`assert_no_money_fields_in_write`
 *    chạy **trước cả** query tìm hàng). Nên gửi là tạo lỗi **chắc chắn**, không phải
 *    rủi ro.
 * 2. Backend **cố ý** giữ `unit_rate` trong DTO để trường đó **đến được** service —
 *    bỏ khỏi DTO thì `class-validator` cắt nó trước, thành đúng cái "bỏ qua im lặng"
 *    mà REQ-2.1 tồn tại để chặn.
 * 3. Vì vậy file này **không** được "cho an toàn" bằng cách xoá `unit_rate` khỏi
 *    body của Quản lý. Ẩn ô nhập là việc của UI; nếu một request vẫn mang trường đó
 *    tới đây thì để backend trả 403 — 403 là câu trả lời **đúng**, còn tự strip là
 *    dựng lại đúng cái bỏ-qua-im-lặng ở tầng khác.
 */
export interface OrgWorkTypeInput {
  name: string
  /** ARGB int. Backend `@IsInt()` — phải là số nguyên, không phải chuỗi. */
  color_value: number
  coefficient: number
  icon_code_point: number
  /** ⚠️ Xem ghi chú trên: `undefined` = không gửi = đường của Quản lý. */
  unit_rate?: number
  standard_hours?: number
  /**
   * O23 — khung giờ ca, **chỉ Owner** (backend 403 với Quản lý, guard
   * `assert_owner_only_shift_fields` cùng khuôn `unit_rate`). Cặp start/end
   * đi cùng nhau; `null` CẢ CẶP = gỡ khung — nên `null` phải được GỬI,
   * khác hẳn `undefined` (không đổi).
   */
  shift_start?: string | null
  shift_end?: string | null
  shift_margin_minutes?: number
  /** org_qr_clock REQ-1 — chi Owner (backend 403 vai khac, OWNER_ONLY_SHIFT_FIELDS). */
  require_qr?: boolean
  require_location?: boolean
}

/**
 * Chỉ trang `/settings` tiêu thụ danh mục này (quyết định IA của O2: `/settings`
 * **mode-aware**, không thêm route).
 *
 * ⚠️ Đường dẫn phải là khuôn route **`/[locale]/settings`**, không phải `/settings`
 * — mọi trang đều nằm dưới `[locale]`, nên `revalidatePath('/settings')` khớp
 * **không** route nào và nó thất bại **im lặng**: action trả `ok`, bảng vẫn hiện
 * dữ liệu cũ, người dùng bấm lại lần nữa.
 *
 * ⚠️ **Khoảng trống đã biết**: chỉ revalidate `/settings`. Bảng công tổ chức giờ CÓ
 * (`/overview`, `/overview/print`, `/entries`) và đổi hệ số/đơn giá của một loại
 * công là đổi mọi con số dẫn xuất từ nó — nhưng các trang đó không được làm mới ở
 * đây, nên chúng còn hiện số cũ tới lần revalidate kế tiếp.
 */
function revalidateCatalog() {
  revalidatePath('/[locale]/settings', 'page')
}

/**
 * Tạo loại công của tổ chức.
 *
 * **Không gửi `sort_order`**: server tự tính `MAX+1` trong phạm vi tổ chức. Đây là
 * khác biệt thật với `PUT /work-types/replace-all` (chỗ đó client **bắt buộc** gửi
 * `sort_order` vì nó phải giữ đúng thứ tự ở local) — nhưng `replace-all` **không
 * nhận** `?scope=org` (400), nên đường đó không tồn tại ở đây.
 */
export async function createOrgWorkType(input: OrgWorkTypeInput): Promise<ActionResult> {
  try {
    await apiFetch<OrgWorkType>(`/work-types?${ORG_SCOPE}`, {
      method: 'POST',
      body: buildBody(input),
    })
    revalidateCatalog()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Sửa một loại công của tổ chức.
 *
 * `Partial` + chỉ gửi field có mặt: hai người có thể sửa cùng một danh mục, nên gửi
 * cả bộ mỗi lần là **ghi đè** những trường người dùng không chạm tới bằng giá trị
 * họ đã đọc từ trước.
 */
export async function updateOrgWorkType(
  id: string,
  input: Partial<OrgWorkTypeInput>,
): Promise<ActionResult> {
  try {
    await apiFetch<OrgWorkType>(`/work-types/${id}?${ORG_SCOPE}`, {
      method: 'PUT',
      body: buildBody(input),
    })
    revalidateCatalog()
    return { ok: true }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Xoá — **hoặc lưu trữ**, và chỉ backend biết là cái nào.
 *
 * 🔴 Trả `archived` ra tới UI, không quy về `{ ok: true }`. Backend chọn nhánh bằng
 * cách đếm bản ghi công đang trỏ tới loại công đó (`count_references`), tức **client
 * không thể biết trước**. Nếu action này bỏ cờ đó đi thì UI buộc phải **đoán**, và
 * đoán sai nghĩa là nói với Owner rằng dữ liệu đã mất trong khi nó còn — hoặc tệ
 * hơn, nói "đã lưu trữ, thống kê cũ giữ nguyên" trong khi bản ghi vừa bị xoá mềm.
 */
export async function deleteOrgWorkType(id: string): Promise<DeleteOrgWorkTypeResult> {
  try {
    const outcome = await apiFetch<OrgWorkTypeDeleteOutcome>(`/work-types/${id}?${ORG_SCOPE}`, {
      method: 'DELETE',
    })
    revalidateCatalog()
    return { ok: true, archived: outcome.archived }
  } catch (error) {
    return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
  }
}

/**
 * Chuẩn hoá body trước khi gửi.
 *
 * Hai việc, cả hai đều là **chuẩn hoá**, không phải validate (validate thật nằm ở
 * backend — action là một endpoint HTTP thật, gọi trực tiếp được, nên không tin
 * client):
 *
 * 1. `name.trim()` — `@MinLength(1)` của backend cho `"   "` đi qua, nên không trim
 *    ở đây là lưu được một loại công tên toàn dấu cách. Trim rồi rỗng thì backend
 *    trả 400 (`VALIDATION_001`), đúng chỗ nó nên bị chặn.
 * 2. Bỏ key có giá trị `undefined`. `JSON.stringify` cũng tự bỏ, nhưng làm tường
 *    minh vì với `unit_rate` thì "không có key" và "có key giá trị undefined" là hai
 *    ý nghĩa khác nhau ở phía backend: `assert_no_money_fields_in_write` chỉ tính
 *    những key **có mặt và khác `undefined`**.
 */
function buildBody(input: Partial<OrgWorkTypeInput>): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  if (input.name !== undefined) body.name = input.name.trim()
  if (input.color_value !== undefined) body.color_value = input.color_value
  if (input.coefficient !== undefined) body.coefficient = input.coefficient
  if (input.icon_code_point !== undefined) body.icon_code_point = input.icon_code_point
  if (input.unit_rate !== undefined) body.unit_rate = input.unit_rate
  if (input.standard_hours !== undefined) body.standard_hours = input.standard_hours
  // O23 — `null` PHẢI đi qua (gỡ khung), chỉ `undefined` mới là "không đổi".
  if (input.shift_start !== undefined) body.shift_start = input.shift_start
  if (input.shift_end !== undefined) body.shift_end = input.shift_end
  if (input.shift_margin_minutes !== undefined)
    body.shift_margin_minutes = input.shift_margin_minutes
  // org_qr_clock — cung khuon.
  if (input.require_qr !== undefined) body.require_qr = input.require_qr
  if (input.require_location !== undefined) body.require_location = input.require_location
  return body
}
