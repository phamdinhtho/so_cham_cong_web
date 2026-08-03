'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
// Dùng HẰNG SỐ, không chuỗi rời: một typo trong chuỗi không phải lỗi biên dịch —
// nó lặng lẽ thành `unknown` và người dùng thấy 'lỗi không xác định' cho một lỗi
// hoàn toàn rõ. Đã xảy ra thật với 2 mã của P10.
import { WEB_ERROR_CODE } from '@/lib/api-types'
import type { MemberStatus, OrgRole, OrgSize } from '@/lib/org'
import { orgV2Enabled } from '@/lib/org'

/**
 * Server Actions cho chế độ **Doanh nghiệp** (O1 + `specs/organization_foundation/`).
 *
 * 🔴 **Ba action cuối file chỉ chạy được khi backend đã merge `v2`** — chúng gọi
 * `assertV2()` trước tiên và trả `WEB_ORG_V2_REQUIRED` nếu chưa. Xem
 * `src/lib/org.ts`'s `orgV2Enabled()` để biết vì sao là một cờ, không phải sáu.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
}

/**
 * ⚠️ Đường dẫn phải là **khuôn route** (`/[locale]/org`), không phải `/org` —
 * `revalidatePath('/org')` khớp **không** route nào vì mọi trang đều nằm dưới
 * `[locale]`, và nó thất bại **im lặng**: action trả `ok`, dữ liệu cũ vẫn hiện.
 *
 * 🔴 **HAI route, thêm 2026-08-03 (O1 — hồ sơ nhân sự).** Bản trước chỉ revalidate
 * `/[locale]/org` với lý do *"một trang duy nhất tiêu thụ toàn bộ dữ liệu tổ chức"* —
 * câu đó **hết đúng** từ khi có `/org/[memberId]`, nơi gọi **cùng** các action này. Thiếu
 * dòng thứ hai thì đổi vai trò ngay tại trang hồ sơ trả `ok` mà **giá trị không hiện
 * lại**, và người dùng bấm lại lần nữa.
 *
 * 📌 Với route động, `revalidatePath('/[locale]/org/[memberId]', 'page')` làm mới **mọi**
 * hồ sơ đã cache, không chỉ người vừa sửa. Đó là ý muốn: một lần đổi vai trò cũng đổi
 * dòng nhật ký của người đó, mà nhật ký hiện ở hồ sơ.
 */
function revalidateOrg() {
  revalidatePath('/[locale]/org', 'page')
  revalidatePath('/[locale]/org/[memberId]', 'page')
}

/**
 * Chặn ở **server**, không phải chỉ ẩn nút ở client.
 *
 * Ẩn nút là đủ cho người dùng thường, nhưng action là một endpoint HTTP thật —
 * gọi trực tiếp được. Không có guard này thì lời gọi đi tới backend `develop` và
 * người dùng nhận một lỗi mạng thô thay vì một câu giải thích được.
 */
function assertV2(): ActionResult | null {
  if (orgV2Enabled()) return null
  return { ok: false, errorCode: WEB_ERROR_CODE.ORG_V2_REQUIRED }
}

// ─────────────────────────────────────────────────────────────────────────────
// Onboarding — có trên `develop`
// ─────────────────────────────────────────────────────────────────────────────

export async function createOrganization(name: string, size: OrgSize): Promise<ActionResult> {
  const trimmed = name.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_NAME_REQUIRED }
  try {
    await apiFetch('/organizations', { method: 'POST', body: { name: trimmed, size } })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * Nhận **cả hai** loại mã, và đó là chủ đích của backend: mã tổ chức tĩnh (dùng
 * cho lần đầu, khi chưa có nhân sự cụ thể nào để gắn vào) **và** mã lời mời cá
 * nhân có hạn 7 ngày. Người dùng không cần biết mình đang cầm loại nào — nên ô
 * nhập ở UI cũng chỉ có **một**.
 */
export async function joinOrganization(inviteCode: string): Promise<ActionResult> {
  // Backend tự `.trim().toUpperCase()`, nhưng chuẩn hoá ở đây để `MinLength(6)`
  // không đánh trượt một mã đúng chỉ vì người dùng dán kèm dấu cách.
  const code = inviteCode.trim().toUpperCase()
  if (code.length < 6) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_CODE_TOO_SHORT }
  try {
    await apiFetch('/organizations/join', { method: 'POST', body: { invite_code: code } })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Nhân sự — có trên `develop`
// ─────────────────────────────────────────────────────────────────────────────

export async function addManagedMember(input: {
  display_name: string
  phone_number?: string
  note?: string
}): Promise<ActionResult> {
  const display_name = input.display_name.trim()
  if (!display_name) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_NAME_REQUIRED }
  try {
    await apiFetch('/organizations/members', {
      method: 'POST',
      body: {
        display_name,
        // Gửi `undefined` (không gửi field) thay vì `''`: `@MaxLength` cho qua
        // chuỗi rỗng, nên `''` sẽ được lưu thành một số điện thoại rỗng thật.
        ...(input.phone_number?.trim() ? { phone_number: input.phone_number.trim() } : {}),
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/** Một dòng thất bại khi nhập hàng loạt — đủ để UI giữ lại và nói vì sao. */
export interface BulkAddFailure {
  displayName: string
  phoneNumber: string
  errorCode?: string
}

export interface BulkAddResult {
  createdCount: number
  failures: BulkAddFailure[]
}

/**
 * Nhập nhân sự **hàng loạt** — epic **O15**, phần "dán nhiều dòng".
 *
 * 🔴 **Không có endpoint bulk ở backend, và cố ý chưa xin.** Action này gọi lặp
 * `POST /organizations/members` — endpoint **đã có từ O1**. Nhờ vậy O15 là thay đổi
 * **chỉ-web**, không đổi contract, nên không phải đi qua `specs/` ở root (xem
 * `CLAUDE.md`'s "Specs-Driven Workflow").
 *
 * Đánh đổi đã biết và chấp nhận: **không có transaction**. Dán 50 người mà dòng 23
 * lỗi thì 22 người đầu **đã được tạo thật**. Vì vậy giá trị thật của action này nằm
 * ở chỗ nó **báo cáo trung thực dòng nào trượt** — chứ không phải ở chỗ nó nhanh.
 *
 * ⚠️ **Chạy TUẦN TỰ, không `Promise.all`.** Ba lý do, không phải sự cẩn thận suông:
 *
 * 1. **Rate limit** — backend có giới hạn theo IP; 50 lời gọi đồng thời từ một
 *    server action là cách chắc nhất để tự chặn mình.
 * 2. **Quy được lỗi về đúng dòng** — song song thì thứ tự trả về không còn khớp
 *    thứ tự dán, và thông báo *"dòng nào trượt"* mất chính xác.
 * 3. **Tôn trọng thứ tự người dùng dán** — họ thường dán theo thứ tự có nghĩa
 *    (theo tổ, theo thâm niên).
 *
 * `revalidateOrg()` gọi **một lần ở cuối**, không phải mỗi dòng: revalidate 50 lần
 * là 50 lần dựng lại trang cho đúng một kết quả cuối cùng.
 */
export async function bulkAddManagedMembers(
  rows: { display_name: string; phone_number?: string }[],
): Promise<BulkAddResult> {
  let createdCount = 0
  const failures: BulkAddFailure[] = []

  for (const row of rows) {
    const display_name = row.display_name.trim()
    const phone_number = row.phone_number?.trim() ?? ''

    // Dòng không có tên: trượt tại đây, KHÔNG tốn một vòng mạng. Client đã lọc
    // nhưng action là endpoint thật, gọi trực tiếp được — nên kiểm lại ở server.
    if (!display_name) {
      failures.push({
        displayName: '',
        phoneNumber: phone_number,
        errorCode: WEB_ERROR_CODE.ORG_NAME_REQUIRED,
      })
      continue
    }

    try {
      await apiFetch('/organizations/members', {
        method: 'POST',
        body: {
          display_name,
          // Cùng lý do với `addManagedMember`: gửi `undefined` thay vì `''`, vì
          // `@MaxLength` cho qua chuỗi rỗng và ta sẽ lưu một SĐT rỗng thật.
          ...(phone_number ? { phone_number } : {}),
        },
      })
      createdCount++
    } catch (err) {
      failures.push({
        displayName: display_name,
        phoneNumber: phone_number,
        errorCode: apiErrorCode(err) ?? undefined,
      })
    }
  }

  // Revalidate kể cả khi mọi dòng đều trượt: rẻ, và nếu một phần đã tạo thì bảng
  // phải hiện đúng — bỏ qua bước này là để người dùng nhìn danh sách cũ rồi tưởng
  // không có gì được tạo, trong khi thực tế đã tạo một nửa.
  revalidateOrg()

  return { createdCount, failures }
}

export async function updateMemberRole(memberId: string, role: OrgRole): Promise<ActionResult> {
  // `OWNER` không đi qua đường này — backend `@IsIn` cũng từ chối. Chặn sớm để
  // thông báo nói đúng việc cần làm thay vì trả 400 chung.
  if (role === 'OWNER') return { ok: false, errorCode: WEB_ERROR_CODE.ORG_USE_TRANSFER }
  if (role === 'ACCOUNTANT') {
    const blocked = assertV2()
    if (blocked) return blocked
  }
  try {
    await apiFetch(`/organizations/members/${memberId}/role`, { method: 'PATCH', body: { role } })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function updateMemberStatus(
  memberId: string,
  status: MemberStatus,
): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/members/${memberId}/status`, {
      method: 'PATCH',
      body: { status },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * Gỡ nhân sự.
 *
 * 📌 Trên backend `v2` đây là **xoá mềm** (`deleted_at`) — bản ghi công và nhật ký
 * của người đó giữ nguyên. Trên `develop` nó vẫn là **xoá cứng**. UI dùng cùng một
 * câu xác nhận cho cả hai, và câu đó phải đúng ở trường hợp **xấu hơn**: nói "giữ
 * lại lịch sử" khi backend đang xoá cứng là hứa sai.
 */
export async function removeMember(memberId: string): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/members/${memberId}`, { method: 'DELETE' })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Lời mời — có trên `develop`
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Sinh lời mời **gắn vào một nhân sự có sẵn** — người đó nhận tài khoản và
 * **giữ nguyên toàn bộ lịch sử công** đã chấm hộ trước đó.
 *
 * Khác hẳn `createStandaloneInvite`: mã độc lập tạo ra **hàng mới** khi dùng, tức
 * là cùng một con người sẽ có hai hàng nhân sự và lịch sử bị chẻ đôi. Đó là lý do
 * UI để nút này **trên chính dòng** của nhân sự đó, không phải trong một khối
 * "mời người" riêng.
 *
 * Backend tự thu hồi lời mời cũ của cùng nhân sự → gọi lại là **idempotent**,
 * luôn chỉ có một mã còn hiệu lực cho mỗi người.
 */
export async function createInviteForMember(
  memberId: string,
  role?: OrgRole,
): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/members/${memberId}/invite`, {
      method: 'POST',
      body: role ? { role } : {},
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function createStandaloneInvite(role?: OrgRole): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/invites', { method: 'POST', body: role ? { role } : {} })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function revokeInvite(inviteId: string): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/invites/${inviteId}/revoke`, { method: 'POST' })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * Công tắc **tổng** chặn mọi lời tham gia bằng mã tổ chức tĩnh.
 *
 * ⚠️ Không ảnh hưởng `organization_invites` (lời mời cá nhân) — chúng đã có hạn 7
 * ngày và thu hồi được riêng. Nên tắt cái này **không** làm các mã đã phát mất
 * hiệu lực, và UI phải nói rõ điều đó, nếu không Owner tắt nó rồi tưởng đã khoá
 * hết đường vào.
 */
export async function setInviteEnabled(enabled: boolean): Promise<ActionResult> {
  try {
    await apiFetch('/organizations/invite-code', { method: 'PUT', body: { enabled } })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 🔴 CHỈ CÓ TRÊN `v2` — xem `orgV2Enabled()`
// ─────────────────────────────────────────────────────────────────────────────

export async function updateOrgSettings(input: {
  name?: string
  size?: OrgSize
  require_approval?: boolean
}): Promise<ActionResult> {
  const blocked = assertV2()
  if (blocked) return blocked

  const name = input.name?.trim()
  if (input.name !== undefined && !name)
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_NAME_REQUIRED }
  try {
    // PATCH: chỉ gửi field thật sự đổi. Gửi cả 3 mỗi lần là ghi đè hai thứ người
    // dùng không chạm tới — vô hại hôm nay, nhưng sai ngay khi có 2 người sửa.
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: {
        ...(name !== undefined ? { name } : {}),
        ...(input.size !== undefined ? { size: input.size } : {}),
        ...(input.require_approval !== undefined
          ? { require_approval: input.require_approval }
          : {}),
      },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * Chuyển quyền Owner — **người gọi tự hạ mình xuống Manager**.
 *
 * Không hoàn tác được từ phía người gọi: sau khi xong họ **không còn** quyền Owner
 * để chuyển ngược lại. UI phải bắt gõ lại tên tổ chức để xác nhận, không phải một
 * hộp "OK/Cancel".
 */
export async function transferOwnership(memberId: string): Promise<ActionResult> {
  const blocked = assertV2()
  if (blocked) return blocked
  try {
    await apiFetch('/organizations/transfer-ownership', {
      method: 'POST',
      body: { member_id: memberId },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * Đặt/xoá **ngày vào làm** và **ngày nghỉ việc** (REQ-2).
 *
 * ⚠️ `null` = **xoá mốc**, `undefined` = **không đổi**. Hai nghĩa khác nhau và
 * backend phân biệt chúng; gộp lại là người dùng không xoá được mốc đã đặt.
 * `JSON.stringify` **bỏ hẳn** key có giá trị `undefined`, nên trải có điều kiện
 * như dưới đây truyền đúng ngữ nghĩa đó qua dây.
 */
export async function updateMemberDates(
  memberId: string,
  dates: { joined_at?: string | null; left_at?: string | null },
): Promise<ActionResult> {
  const blocked = assertV2()
  if (blocked) return blocked

  const { joined_at, left_at } = dates
  // Backend chặn lại lần nữa; chặn ở đây để người dùng thấy lỗi ngay trên form
  // thay vì sau một vòng mạng.
  if (joined_at && left_at && left_at < joined_at) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_LEFT_BEFORE_JOINED }
  }
  try {
    await apiFetch(`/organizations/members/${memberId}/dates`, {
      method: 'PATCH',
      body: {
        ...(joined_at !== undefined ? { joined_at } : {}),
        ...(left_at !== undefined ? { left_at } : {}),
      },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}
