'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import type { AllowanceFrequency } from '@/lib/models'
import type { OrgAllowance } from '@/lib/org-allowances'

/**
 * Server Action cho phụ cấp **cấp tổ chức** (O2 REQ-2.2, REQ-7) — gọi thẳng
 * `so_cham_cong_backend`, KHÔNG qua BFF (`/bff/*` chỉ dành cho auth).
 *
 * File **riêng** với `(app)/allowances/actions.ts` (phụ cấp cá nhân) chứ không thêm
 * tham số `scope` vào các hàm ở đó. Lý do không phải gu:
 *
 * 1. Hai đường có **bộ quyền khác nhau** (cá nhân: chính chủ; tổ chức: **chỉ
 *    Owner**) và **payload khác nhau** (`member_id`). Một hàm nhận `scope` là một
 *    hàm mà đọc lời gọi **không** biết được nó đang ghi dữ liệu của ai.
 * 2. `revalidatePath` cần khác nhau: phụ cấp cá nhân đi vào `/reconcile` (Thực
 *    nhận của chính user), phụ cấp tổ chức thì chưa đi vào màn nào khác.
 *
 * Trả `{ ok }` thay vì throw: lỗi throw trong Server Action thay cả màn bằng trang
 * lỗi và làm mất form đang điền (cùng lý do đã ghi ở `work-types/actions.ts`).
 */

/**
 * 🔴 **Thiếu `?scope=org` là ghi SAI CHỖ chứ không phải lỗi.** Backend mặc định
 * `personal` (cố ý, vì tương thích ngược với app v1.x) — nên một lời gọi quên
 * `scope` sẽ tạo/sửa phụ cấp **cá nhân của chính Owner**, trả `201`, và màn hình
 * tổ chức vẫn trống mà không có lỗi nào để lần theo.
 *
 * Vì vậy nó là một hằng số ở đây, không phải chuỗi rời rạc dán vào từng URL: bỏ sót
 * ở **một** trong ba hàm dưới là đủ để có lớp lỗi trên.
 */
const ORG_SCOPE = '?scope=org'

export interface OrgAllowanceActionResult {
  ok: boolean
  errorCode?: string
}

export interface CreateOrgAllowanceInput {
  name: string
  amount: number
  frequency: AllowanceFrequency
  /**
   * **Bắt buộc** trên đường tạo của web: form luôn chọn một nhân sự cụ thể.
   *
   * 🔴 Backend **cho phép** `member_id: null` = *"áp cho mọi nhân sự"* (OQ-2,
   * `CreateOrgAllowanceDto` dùng `@IsOptional()`), và web **đọc/hiển thị** được các
   * hàng đó. Nhưng **chưa có đường TẠO** hàng như vậy từ web — cố ý: "áp cho mọi
   * người" là một quyết định về chi phí toàn tổ chức, và một ô select mà tuỳ chọn
   * đầu tiên vô tình là "mọi người" thì mỗi lần chọn sai sẽ nhân khoản tiền lên bằng
   * số nhân sự. Khi cần, thêm một tuỳ chọn **tách biệt và có xác nhận**, đừng nới
   * kiểu ở đây thành `string | null`.
   */
  member_id: string
}

export interface UpdateOrgAllowanceInput {
  name: string
  amount: number
  frequency: AllowanceFrequency
  /**
   * 🔴 `undefined` = **"không đổi người nhận"**, và đó là thứ duy nhất web gửi.
   *
   * Backend phân biệt "không gửi" (`undefined`) với "gửi `null`" bằng
   * `dto.member_id !== undefined`: gửi `null` là **đổi hàng đó thành phụ cấp áp cho
   * mọi người**. Nên với một hàng `member_id === null` (áp cho mọi người), form sửa
   * tên/số tiền phải **bỏ hẳn** trường này — nếu không, mỗi lần Owner sửa một chữ
   * trong tên sẽ âm thầm biến khoản chung thành khoản của một người, hoặc ngược lại.
   *
   * ⚠️ Đừng "dọn" chỗ này thành `member_id: string | null`: hai giá trị đó là hai ý
   * định khác nhau, và `??`/falsy-check là đúng cách để gộp chúng lại thành một lỗi.
   */
  member_id?: string
}

function failed(error: unknown): OrgAllowanceActionResult {
  return { ok: false, errorCode: apiErrorCode(error) ?? undefined }
}

/**
 * Chỉ `/settings` — đó là màn **duy nhất** hiện đọc phụ cấp cấp tổ chức.
 *
 * Cố ý **không** revalidate `/reconcile`: màn đó là "Thực nhận" của **cá nhân** đang
 * đăng nhập (`GET /allowances` không có `scope`), nên phụ cấp tổ chức không vào con
 * số của nó. Thêm vào đây là làm chậm mỗi lần ghi để làm mới một trang không đổi.
 *
 * 📌 Khi O5 (bảng công/khoá sổ) hoặc O13/O17 (kỳ lương, lương tháng) có màn đọc phụ
 * cấp tổ chức, **phải thêm vào đây** — nếu không Owner sửa phụ cấp rồi mở bảng lương
 * ra vẫn thấy con số cũ, đúng lớp lỗi mà `revalidateAllowances()` của đường cá nhân
 * đã phải sửa một lần.
 */
function revalidateOrgAllowances() {
  revalidatePath('/[locale]/settings', 'page')
}

/**
 * `id` đi qua `encodeURIComponent`: nó tới từ phía client, và một giá trị chứa
 * `/`/`?` sẽ nối thành **một URL khác** (đổi endpoint, hoặc thêm query đè
 * `?scope=org`) thay vì thành một 404 rõ ràng.
 */
function orgAllowancePath(id: string): string {
  return `/allowances/${encodeURIComponent(id)}${ORG_SCOPE}`
}

/**
 * `name` được `trim()` ở đây **ngoài** lần trim của component: Server Action là một
 * endpoint thật, gọi được trực tiếp, nên không được tin phần làm sạch của client.
 *
 * Còn lại (rỗng, > 100 ký tự, `amount` âm, `frequency` lạ, `member_id` không thuộc
 * tổ chức) **cố ý** để backend từ chối bằng `VALIDATION_001`/`ORG_006` thay vì kiểm
 * lại ở đây: mỗi phép kiểm nhân bản là một cơ hội để web nói "được" cho thứ backend
 * nói "không" (hoặc ngược lại — tệ hơn, vì người dùng thấy một lỗi không có thật).
 * Phần kiểm **tại chỗ** ở component chỉ để trả lời nhanh, không phải để thay thế.
 */
export async function createOrgAllowance(
  input: CreateOrgAllowanceInput,
): Promise<OrgAllowanceActionResult> {
  try {
    // ⛔ KHÔNG gửi `sort_order`: `CreateOrgAllowanceDto` không có trường đó và
    // `create_org` tự tính `MAX(sort_order)+1` trong phạm vi **cả tổ chức**. Khác
    // đường cá nhân (nơi component tự quyết `sort_order`) — đừng copy sang.
    await apiFetch<OrgAllowance>(`/allowances${ORG_SCOPE}`, {
      method: 'POST',
      body: { ...input, name: input.name.trim() },
    })
    revalidateOrgAllowances()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

export async function updateOrgAllowance(
  id: string,
  input: UpdateOrgAllowanceInput,
): Promise<OrgAllowanceActionResult> {
  try {
    // Dựng body tường minh thay vì `{ ...input }`: spread sẽ mang theo key
    // `member_id: undefined`, và `JSON.stringify` bỏ key đó đi — đúng ý ở đây,
    // nhưng nó đúng **do tình cờ**. Một lần đổi cách serialize (form-data, hay
    // `JSON.stringify` có replacer) là biến "không gửi" thành `null` = đổi khoản đó
    // thành "áp cho mọi nhân sự". Viết rõ điều kiện để không phụ thuộc vào đó.
    const body: Record<string, unknown> = {
      name: input.name.trim(),
      amount: input.amount,
      frequency: input.frequency,
    }
    if (input.member_id !== undefined) body.member_id = input.member_id

    await apiFetch<OrgAllowance>(orgAllowancePath(id), { method: 'PUT', body })
    revalidateOrgAllowances()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}

/**
 * ⚠️ **Xoá cứng** — bảng `allowances` không có xoá mềm ở cả hai chế độ (quy tắc 10
 * của module backend). Không có đường hoàn tác, nên nơi gọi phải hỏi xác nhận.
 */
export async function deleteOrgAllowance(id: string): Promise<OrgAllowanceActionResult> {
  try {
    await apiFetch(orgAllowancePath(id), { method: 'DELETE' })
    revalidateOrgAllowances()
    return { ok: true }
  } catch (error) {
    return failed(error)
  }
}
