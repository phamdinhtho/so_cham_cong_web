'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import { ORG_SURFACE_ROUTES } from '@/lib/org-surfaces'
// Dùng lại `ActionResult` của `./actions` thay vì khai lại inline như hai file cạnh
// (`kiosk-actions.ts`, `qr-actions.ts` viết thẳng `{ ok: boolean; errorCode?: string }`):
// `OrgPanel.tsx` sẽ import action từ **cả hai** file trong cùng lượt sửa của T25, và hai
// kiểu cấu trúc-giống-nhau-tên-khác nhau ở đó chỉ tạo cơ hội nhầm.
import type { ActionResult } from './actions'

/**
 * Server Actions cho **vòng đời tổ chức** — O29 (`../../../../../../specs/org_lifecycle/`):
 * xóa tổ chức có ân hạn 30 ngày (REQ-1, 1.5), tự rời tổ chức (REQ-3), và **lời đề nghị**
 * chuyển quyền Owner (REQ-6 → 6.3).
 *
 * 📌 **File riêng, không nhồi vào `actions.ts`** — đúng khuôn đã có trong **cùng folder
 * này**: `kiosk-actions.ts` và `qr-actions.ts` cũng tách theo trục nghiệp vụ. `actions.ts`
 * hiện ~400 dòng.
 *
 * ✅ **2026-08-13 (T4 + T25/T28): 4 action chuyển quyền đã CÓ endpoint thật và ĐÃ nối UI**
 * (`OrgPanel` + `MemberActionControls`). ⚠️ Ràng buộc còn lại là ràng buộc DEPLOY:
 * `POST /organizations/transfer-ownership` là endpoint đã ship bị **đổi nghĩa** (đổi vai
 * ngay → tạo lời đề nghị), nên bản web này phải lên **cùng đợt** với backend T4 — web mới
 * + backend cũ thì nút "Gửi lời đề nghị" sẽ **đổi vai trò ngay lập tức**, tệ hơn cả gãy.
 *
 * 📌 **Đọc trạng thái không nằm ở đây.** `GET /organizations/deletion` và
 * `GET /organizations/owner-transfer` là `apiFetch` **thẳng trong Server Component**
 * (`org/page.tsx`, `(app)/layout.tsx`) — quy ước của repo: **đọc** = `apiFetch` thẳng,
 * **ghi** = Server Action, BFF **chỉ** cho auth.
 */

/**
 * ⚠️ Đường dẫn phải là **khuôn route** (`/[locale]/…`), không phải `/…` — thiếu segment
 * `[locale]` thì `revalidatePath` khớp **0** route và **thất bại hoàn toàn im lặng**:
 * action vẫn trả `ok`, `build` vẫn xanh, chỉ là trang **không bao giờ** mới lại. Đây là
 * bẫy số 1 mà `actions.ts` đã nêu đích danh; nó lặp lại ở đây vì cùng lớp lỗi.
 *
 * `revalidateOrg()` của `actions.ts` làm mới đúng 2 route (`/org`, `/org/[memberId]`) —
 * **đủ** cho REQ-6 vì lời đề nghị chỉ hiện ở đó. **Không đủ** cho REQ-1 và REQ-3: xóa
 * hoặc rời tổ chức đổi trạng thái của **mọi** bề mặt tổ chức, nên cần bản rộng này.
 *
 * 🔴 **Danh sách route sống ở `lib/org-surfaces.ts` và CÓ TEST đọc thư mục thật**, không
 * phải một mảng inline copy từ `design.web.md`. Bản trong design sai 2 chiều — kê
 * `work-types`/`workplaces` (hai thư mục chỉ có `actions.ts`, không có `page.tsx`) và bỏ
 * sót `org/shifts`, `org/qr/[workplaceId]`, `overview/print`, `account`. Chi tiết + lý do
 * tách file: docblock của `ORG_SURFACE_ROUTES`.
 */
function revalidateOrgWide() {
  for (const route of ORG_SURFACE_ROUTES) {
    revalidatePath(`/[locale]/${route}`, 'page')
  }
  /*
   * 🔴 **LAYOUT, không chỉ page** — thêm 2026-09-04 (`specs/deletion_data_lifecycle/`
   * T23, đóng **F-111**).
   *
   * `(app)/layout.tsx` tự đọc membership để dựng thanh điều hướng và bộ chọn công ty.
   * Làm mới từng `page` mà bỏ layout thì sau khi rời tổ chức người dùng **kẹt lại
   * đúng công ty vừa rời**: layout vẫn là bản cache cũ, vẫn hiện tên công ty đó, và
   * đường thoát duy nhất là xoá cookie.
   *
   * Từ 13/08 một tài khoản thuộc được nhiều công ty, nên đây không còn là ca hiếm —
   * rời công ty A mà layout vẫn ghim A thì công ty B cũng không vào được.
   */
  revalidatePath('/[locale]/(app)', 'layout')
}

// ─────────────────────────────────────────────────────────────────────────────
// REQ-1 / REQ-1.5 — Xóa tổ chức, ân hạn 30 ngày
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Yêu cầu xóa tổ chức (REQ-1, chỉ Owner) — bắt đầu ân hạn **30 ngày**, huỷ được.
 *
 * ⚠️ `orgName` là **tên tổ chức người dùng gõ lại** để xác nhận (REQ-1.2), không phải tên
 * lấy sẵn từ props. Gửi tên lấy sẵn = bỏ hẳn lớp ma sát: backend so khớp và sẽ trả
 * `ORG_030` khi lệch, nhưng lúc đó **không còn ai gõ gì cả** nên nó luôn khớp.
 *
 * 🔴 So khớp là việc của **backend**, đừng so ở đây rồi bỏ qua lời gọi. Backend chuẩn hoá
 * **NFC** hai đầu trước khi so — tiếng Việt gõ trên macOS ra **NFD**, hai chuỗi hiển thị
 * **y hệt** nhau vẫn `!==` nếu so thô. Đó là bug thật của `T2 [api]`.
 */
export async function requestOrgDeletion(orgName: string): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/deletion', {
      method: 'POST',
      body: { organization_name: orgName },
    })
    revalidateOrgWide()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/** Huỷ yêu cầu xóa trong ân hạn (REQ-1.5, chỉ Owner) — tổ chức trở lại bình thường. */
export async function cancelOrgDeletion(): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/deletion', { method: 'DELETE' })
    revalidateOrgWide()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// REQ-3 — Tự rời tổ chức
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tự rời khỏi tổ chức (REQ-3).
 *
 * ⛔ **Owner gọi sẽ nhận 403 `ORG_033`** (REQ-3.1) — đừng ẩn nút rồi coi là xong: cấu hình
 * quyền có thể đổi ở máy khác giữa lúc trang đã render. Câu lỗi của `ORG_033` phải nêu
 * **2 lối ra** (chuyển quyền, hoặc xóa tổ chức), không chỉ nói "không được".
 *
 * 📌 Không hoàn tác được từ phía người rời: quay lại cần một mã mời mới. Vì thế REQ-3.2
 * đòi hộp xác nhận có link *"Xuất phiếu công của tôi"* → `/slip` **trước khi** rời — sau
 * khi rời thì `get_membership` chặn, dữ liệu công cũ không còn đọc được.
 */
export async function leaveOrganization(): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/members/me/leave', { method: 'POST' })
    revalidateOrgWide()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// REQ-6 → 6.3 — Lời đề nghị chuyển quyền Owner
//
// 🔴 Cả 4 action dưới đây cần `T4 [api]`. Xem cảnh báo ở docblock đầu file.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * **Gửi lời đề nghị** chuyển quyền Owner (REQ-6) — không đổi vai trò của ai.
 *
 * 🔴 Tên hàm là `offerOwnerTransfer`, **không** `transferOwnership`. Cùng endpoint
 * (`POST /organizations/transfer-ownership`), nhưng sau T4 nó mang **nghĩa khác**: tạo
 * một lời đề nghị chờ người nhận chấp nhận. Giữ tên cũ thì `typecheck` vẫn bắt được kiểu
 * response đổi — nhưng người review nhìn diff thấy một hàm cũ tên cũ và **không có lý do
 * gì mở copy quanh nó ra đọc**, mà copy đó (*"đã chuyển quyền"*) sau REQ-6 là **sai**.
 *
 * Người gọi **vẫn là Owner** sau khi hàm này trả `ok`, và **hoàn tác được**
 * (`revokeOwnerTransfer` — REQ-6.3). Đích phải là **tài khoản thật, đang hoạt động**;
 * backend kiểm bằng `assert_can_become_owner` — chuyển cho managed worker là tạo ra tổ
 * chức không ai đăng nhập được với quyền Owner.
 *
 * 📌 Chỉ `revalidateOrg`-phạm-vi là đủ về mặt dữ liệu, nhưng dùng bản rộng cho **thống
 * nhất**: chi phí là vài lần render lại, còn cái giá của việc phủ thiếu là một giá trị cũ
 * hiện ra như thật.
 */
export async function offerOwnerTransfer(memberId: string): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/transfer-ownership', {
      method: 'POST',
      body: { member_id: memberId },
    })
    revalidateOrgWide()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * Chấp nhận lời đề nghị (REQ-6.1) — **người gọi trở thành Owner**, người đề nghị xuống
 * Manager, hai hàng trong **một** giao dịch.
 *
 * ⚠️ Backend kiểm `assert_can_become_owner` **lần thứ hai** ngay tại đây, không chỉ lúc
 * đề nghị: giữa hai thời điểm người nhận có thể đã bị ngưng hoạt động hoặc bị gỡ.
 * `ORG_036` = lời đề nghị đã hết hạn (cron dọn sau 7 ngày).
 */
export async function acceptOwnerTransfer(): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/owner-transfer/accept', { method: 'POST' })
    revalidateOrgWide()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/** Từ chối lời đề nghị (REQ-6.2) — người gọi là người **nhận**; vai trò không ai đổi. */
export async function rejectOwnerTransfer(): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/owner-transfer/reject', { method: 'POST' })
    revalidateOrgWide()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/** Thu hồi lời đề nghị mình đã gửi (REQ-6.3) — người gọi là **Owner**, tức người đề nghị. */
export async function revokeOwnerTransfer(): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/owner-transfer', { method: 'DELETE' })
    revalidateOrgWide()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
