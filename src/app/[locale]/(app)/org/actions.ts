'use server'

import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
// Dùng HẰNG SỐ, không chuỗi rời: một typo trong chuỗi không phải lỗi biên dịch —
// nó lặng lẽ thành `unknown` và người dùng thấy 'lỗi không xác định' cho một lỗi
// hoàn toàn rõ. Đã xảy ra thật với 2 mã của P10.
import { ApiError, WEB_ERROR_CODE } from '@/lib/api-types'
import type { ApprovalMode, BusinessType, MemberStatus, OrgRole, OrgSize } from '@/lib/org'

/**
 * Server Actions cho chế độ **Doanh nghiệp** (O1 + `specs/organization_foundation/`).
 *
 * 📌 **Cờ `orgV2Enabled()` đã bị xoá 2026-08-03** (quyết định chủ dự án). Trước đó 4
 * action ở đây gọi `assertV2()` và trả `WEB_ORG_V2_REQUIRED` khi backend đang chạy chưa
 * có endpoint. Giờ chúng gọi thẳng — nếu backend chưa deploy thì người dùng nhận lỗi
 * mạng thô, và đó là đánh đổi đã biết.
 */

export interface ActionResult {
  ok: boolean
  errorCode?: string
  /**
   * F-065 residual (2026-09-05) — chỉ `updateMemberStatus` với `RESIGNED`: số ngày
   * công ghi **sau** mốc nghỉ việc. Chúng rời khỏi tiền theo cửa sổ thuộc tổ chức,
   * nên UI phải nói ra ngay sau khi lưu — im lặng là cách một mốc gõ nhầm trở thành
   * lương thiếu.
   */
  entriesAfterLeftAt?: number
  /**
   * `org_starter_preset` REQ-6 — chỉ `createOrganization`: bộ dữ liệu mẫu vừa dựng.
   * `null`/vắng = đã tắt công tắc, hoặc preset thất bại âm thầm (REQ-7 — tổ chức
   * vẫn được tạo). Cả hai trường hợp UI **không** hiện lỗi.
   */
  starterPreset?: { work_types: number; workplaces: number; weekly_rest_days_set: boolean } | null
  /** 0.6 / REQ-4 — chỉ `createOrgEntry`: ngày có đơn nghỉ đã duyệt. Không phải lỗi. */
  leaveConflict?: { leave_request_id: string; leave_type: string; start_date: string; end_date: string } | null
  /**
   * REQ-9 — chỉ `addManagedMember`: những người đã có trong tổ chức trùng tên hoặc
   * trùng số điện thoại. **Không phải lỗi** — là một câu hỏi; gọi lại với
   * `confirm_duplicate: true` là tạo thật.
   */
  duplicates?: DuplicateCandidate[]
  /**
   * Chỉ `createStandaloneInvite`: mã vừa sinh. Mã độc lập không gắn với hàng
   * nhân sự nào (`member_id: null` cho tới lúc được dùng), nên khác
   * `createInviteForMember` — không có dòng nào trong bảng để revalidate ra
   * mã sau khi tạo. UI phải nhận mã thẳng từ đây, nếu không nó bị tạo ra rồi
   * mất luôn, không có nơi nào hiện lại.
   */
  invite?: { id: string; code: string; role: OrgRole; expires_at: string } | null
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
  /*
   * `org_operating_mode` REQ-16 nhắc lại bài học của T12 ở dưới (Server Action
   * đổi cấu hình phải revalidate MỌI trang tiêu thụ nó): `/entries` đọc
   * `self_clock_enabled`/`proxy_clock_enabled` để ẩn/hiện `OrgClockCard` và
   * affordance tạo — không revalidate thì Router Cache của client có thể còn
   * giữ bản render TRƯỚC khi đổi công tắc cho tới lần tải lại trang kế tiếp.
   */
  revalidatePath('/[locale]/entries', 'page')
}

/**
 * `org_operating_mode` REQ-15 (đợt 2) — đếm bản ghi **chờ duyệt** của cả tổ
 * chức, dùng để cảnh báo TRƯỚC khi Chủ tắt một đường ghi công đang bật.
 *
 * 🟢 Dùng đúng endpoint đã có sẵn (`design.api.md`: *"⛔ Không thêm endpoint
 * đếm bản ghi chờ duyệt — đã có `GET /entries?status=pending&scope=org`"*) —
 * không lọc theo kỳ, khớp đúng lời gọi đó.
 *
 * Lỗi mạng ⇒ trả `0` (không chặn thao tác lưu vì một lượt đếm thất bại — cảnh
 * báo này là thông tin thêm, không phải điều kiện bắt buộc để lưu được).
 */
export async function countPendingOrgEntries(): Promise<number> {
  try {
    const rows = await apiFetch<{ id: string }[]>('/entries?scope=org&status=pending')
    return rows.length
  } catch {
    return 0
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Onboarding — có trên `develop`
// ─────────────────────────────────────────────────────────────────────────────

export async function createOrganization(
  name: string,
  size: OrgSize,
  // `org_business_type` REQ-3 — bắt buộc bên backend (400 nếu thiếu). Không cho
  // `undefined` ở đây để TypeScript bắt chỗ gọi thiếu, thay vì phát hiện lúc chạy.
  businessType: BusinessType,
  // `org_starter_preset` REQ-5 — gửi TƯỜNG MINH. Backend mặc định bật khi thiếu
  // trường (để app cũ vẫn được hưởng preset), nên client mới phải nói rõ ý người dùng:
  // quên gửi thì cái tắt của họ không có tác dụng và không có gì kêu lên.
  applyStarterPreset: boolean,
  // REQ-1.2 — ngôn ngữ tên loại công được tạo, lấy từ locale của route.
  locale: string,
): Promise<ActionResult> {
  const trimmed = name.trim()
  if (!trimmed) return { ok: false, errorCode: WEB_ERROR_CODE.ORG_NAME_REQUIRED }
  try {
    const created = await apiFetch<{ starter_preset?: ActionResult['starterPreset'] }>(
      '/organizations',
      {
        method: 'POST',
        body: {
          name: trimmed,
          size,
          business_type: businessType,
          apply_starter_preset: applyStarterPreset,
          locale: locale === 'en' ? 'en' : 'vi',
        },
      },
    )
    revalidateOrg()
    return { ok: true, starterPreset: created?.starter_preset ?? null }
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

/** REQ-9 — một người đã có trong tổ chức, đủ để hộp thoại nói rõ đó là ai. */
export interface DuplicateCandidate {
  id: string
  display_name: string
  phone_number: string | null
  has_account: boolean
}

export async function addManagedMember(input: {
  display_name: string
  phone_number?: string
  note?: string
  /** O26 REQ-1 — nhãn thời vụ (mặc định false = nhân sự thường xuyên). */
  is_seasonal?: boolean
  /** REQ-9 — "tôi biết có người trùng, vẫn thêm". Bỏ qua bước cảnh báo. */
  confirm_duplicate?: boolean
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
        ...(input.is_seasonal ? { is_seasonal: true } : {}),
        ...(input.confirm_duplicate ? { confirm_duplicate: true } : {}),
      },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    /*
     * REQ-9 — `ORG_056` KHÔNG phải lỗi, là một câu hỏi. Trả danh sách người trùng
     * lên cho UI vẽ hộp thoại, cùng khuôn `entriesAfterLeftAt`/`leaveConflict`:
     * một kết quả không-phải-lỗi nhưng người dùng phải được nói cho biết.
     */
    if (err instanceof ApiError && err.code === 'ORG_056') {
      const details =
        typeof err.details === 'object' && err.details !== null
          ? (err.details as { duplicates?: DuplicateCandidate[] })
          : undefined
      return { ok: false, errorCode: err.code, duplicates: details?.duplicates ?? [] }
    }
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
          /*
           * ══════════════════════════════════════════════════════════════════
           * 🔴 REQ-9 — LUÔN gửi `confirm_duplicate` ở đường dán hàng loạt
           * ══════════════════════════════════════════════════════════════════
           *
           * Không có nó, REQ-9 **làm hỏng O15**: action này gọi lặp *chính*
           * `POST /organizations/members`, nên mỗi dòng dán trùng tên với người
           * đã có sẽ ăn 409 `ORG_056` và rơi vào `failures`. Dán 50 người thì một
           * loạt dòng hợp lệ tự nhiên trượt, không vì lý do gì người dùng hiểu
           * được — mà dán danh sách cả tổ thì trùng tên là chuyện thường.
           *
           * 📌 Đây KHÔNG phải bỏ qua cảnh báo. O15 EC-01 đã có bước **xem trước**
           * riêng để chỉ chỗ trùng *trước khi tạo*. Chặn lần thứ hai ở tầng dưới
           * là chặn sau lưng một bước đã hỏi rồi.
           */
          confirm_duplicate: true,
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
  try {
    await apiFetch(`/organizations/members/${memberId}/role`, { method: 'PATCH', body: { role } })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * Ba trạng thái quan hệ lao động — `specs/deletion_data_lifecycle/` REQ-9.
 *
 * `leftAt` (`yyyy-MM-dd`) **chỉ** đi cùng `RESIGNED`; gửi kèm `ACTIVE`/`INACTIVE`
 * thì server trả 400. Chiều ngược lại không cần gửi gì — server tự xoá `left_at`.
 */
export async function updateMemberStatus(
  memberId: string,
  status: MemberStatus,
  leftAt?: string,
): Promise<ActionResult> {
  try {
    const data = await apiFetch<{ entries_after_left_at?: number } | null>(
      `/organizations/members/${memberId}/status`,
      {
        method: 'PATCH',
        body: leftAt ? { status, left_at: leftAt } : { status },
      },
    )
    revalidateOrg()
    return { ok: true, entriesAfterLeftAt: data?.entries_after_left_at }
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
    const invite = await apiFetch<{ id: string; code: string; role: OrgRole; expires_at: string }>(
      '/organizations/invites',
      { method: 'POST', body: role ? { role } : {} },
    )
    revalidateOrg()
    return { ok: true, invite }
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
// Cài đặt tổ chức · chuyển quyền Chủ · mốc ngày
// ─────────────────────────────────────────────────────────────────────────────

export async function updateOrgSettings(input: {
  name?: string
  size?: OrgSize
  /**
   * `org_entry_approval` REQ-1.4 — thay `require_approval?: boolean` cũ.
   * Web và backend lên cùng đợt nên KHÔNG giữ alias ở phía này; alias legacy
   * cho client cũ là việc của DTO backend (đã có).
   */
  approval_mode?: ApprovalMode
  /**
   * `org_qr_clock` REQ-10 (đợt 2) — chế độ mã QR mặc định của tổ chức.
   * Chi nhánh ghi đè qua `PUT /workplaces/:id`.
   */
  qr_mode?: 'rotating' | 'static'
  /**
   * `org_operating_mode` REQ-12 — ba công tắc độc lập, hoặc `preset` A/B.
   *
   * ⚠️ Gửi `preset` **cùng** công tắc rời ⇒ server trả 400: hai nguồn sự thật
   * trong một request là chỗ không đáng phải đoán ý.
   */
  self_clock_enabled?: boolean
  proxy_clock_enabled?: boolean
  onsite_clock_enabled?: boolean
  /**
   * `org_operating_mode` REQ-16/17 (đợt 3) — cột THỨ TƯ, độc lập với ba công
   * tắc trên và với `preset`. Gửi cùng `preset` KHÔNG bị 400 (khác luật với
   * ba công tắc kia).
   */
  owner_self_clock_enabled?: boolean
  /** O23 VĐ-1 — Quản lý đặt được giờ ca không. Chỉ Chủ gọi được. */
  manager_can_set_shift_hours?: boolean
  preset?: 'A' | 'B'
}): Promise<ActionResult> {
  const name = input.name?.trim()
  if (input.name !== undefined && !name)
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_NAME_REQUIRED }
  try {
    /*
     * PATCH: chỉ gửi field thật sự đổi. Gửi cả 3 mỗi lần là ghi đè hai thứ người
     * dùng không chạm tới — vô hại hôm nay, nhưng sai ngay khi có 2 người sửa.
     *
     * 🔴 **Thêm field vào kiểu tham số thôi là CHƯA ĐỦ — phải thêm cả vào đây.**
     * Đợt 2 (11/09) khai `qr_mode` + ba công tắc + `preset` ở kiểu trên nhưng quên
     * dòng trải tương ứng, nên mọi nút ở khối "Chế độ vận hành" và "Chế độ mã QR"
     * gửi đi một body **rỗng**: backend trả 200, `revalidateOrg()` chạy, giao diện
     * vẽ lại y nguyên. Không lỗi, không cảnh báo, `typecheck` xanh — vì field có
     * thật trên kiểu. Bắt được bằng `e2e/operating-mode.spec.ts`.
     */
    await apiFetch('/organizations', {
      method: 'PATCH',
      body: {
        ...(name !== undefined ? { name } : {}),
        ...(input.size !== undefined ? { size: input.size } : {}),
        ...(input.approval_mode !== undefined
          ? { approval_mode: input.approval_mode }
          : {}),
        ...(input.qr_mode !== undefined ? { qr_mode: input.qr_mode } : {}),
        ...(input.self_clock_enabled !== undefined
          ? { self_clock_enabled: input.self_clock_enabled }
          : {}),
        ...(input.proxy_clock_enabled !== undefined
          ? { proxy_clock_enabled: input.proxy_clock_enabled }
          : {}),
        ...(input.manager_can_set_shift_hours !== undefined
          ? { manager_can_set_shift_hours: input.manager_can_set_shift_hours }
          : {}),
        ...(input.onsite_clock_enabled !== undefined
          ? { onsite_clock_enabled: input.onsite_clock_enabled }
          : {}),
        // org_operating_mode REQ-16/17 (đợt 3) — nhớ bài học ngay trên: khai
        // kiểu KHÔNG tự gửi, phải có dòng trải riêng.
        ...(input.owner_self_clock_enabled !== undefined
          ? { owner_self_clock_enabled: input.owner_self_clock_enabled }
          : {}),
        ...(input.preset !== undefined ? { preset: input.preset } : {}),
      },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/*
 * 📌 `transferOwnership` ĐÃ XOÁ ở T25 (O29, 2026-08-13) — endpoint
 * `POST /organizations/transfer-ownership` đổi nghĩa ở T4 [api]: nay nó chỉ TẠO
 * LỜI ĐỀ NGHỊ, vai trò đổi khi người nhận chấp nhận. Dùng `offerOwnerTransfer`
 * (+ accept/reject/revoke) ở `lifecycle-actions.ts`. Đổi cả TÊN hàm là cố ý:
 * buộc mọi chỗ gọi mở copy quanh nó ra đọc lại (xem design.web.md).
 */

/**
 * Đặt/xoá **ngày vào làm** và **ngày nghỉ việc** (REQ-2).
 *
 * ⚠️ `null` = **xoá mốc**, `undefined` = **không đổi**. Hai nghĩa khác nhau và
 * backend phân biệt chúng; gộp lại là người dùng không xoá được mốc đã đặt.
 * `JSON.stringify` **bỏ hẳn** key có giá trị `undefined`, nên trải có điều kiện
 * như dưới đây truyền đúng ngữ nghĩa đó qua dây.
 */
/** org_work_calendar REQ-1.1 — ngày nghỉ tuần riêng của một người; `null` = theo tổ chức. Chỉ Chủ. */
export async function updateMemberRestDays(memberId: string, days: number[] | null): Promise<ActionResult> {
  try {
    await apiFetch(`/organizations/members/${memberId}/rest-days`, {
      method: 'PATCH',
      body: { weekly_rest_days: days },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

export async function updateMemberDates(
  memberId: string,
  dates: { joined_at?: string | null; left_at?: string | null },
): Promise<ActionResult> {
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

// ─────────────────────────────────────────────────────────────────────────────
// Đợt 2 — vòng đời thông tin nhân sự (`../../../../../specs/team_management/`)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * REQ-6 — sửa thông tin một nhân sự đã có.
 *
 * `null` cho `phone_number`/`note` nghĩa là **xoá**; vắng field nghĩa là **không
 * đụng tới**. Hai chuyện khác nhau, và backend phân biệt được — nên đừng gộp
 * chúng lại thành chuỗi rỗng ở đây.
 *
 * ⚠️ `display_name` **không nhận `null`**: với nhân sự chưa có tài khoản, đó là
 * tên duy nhất của họ.
 */
export async function updateMemberInfo(
  memberId: string,
  input: {
    display_name?: string
    phone_number?: string | null
    note?: string | null
    is_seasonal?: boolean
  },
): Promise<ActionResult> {
  const name = input.display_name?.trim()
  if (input.display_name !== undefined && !name) {
    return { ok: false, errorCode: WEB_ERROR_CODE.ORG_NAME_REQUIRED }
  }
  const body: Record<string, unknown> = {}
  if (name !== undefined) body.display_name = name
  // `?? null` chứ không `|| null`: chuỗi rỗng người dùng gõ vào là **ý muốn xoá**,
  // và cả hai đều phải tới backend dưới dạng `null`, không phải biến mất khỏi body.
  if (input.phone_number !== undefined) body.phone_number = input.phone_number?.trim() || null
  if (input.note !== undefined) body.note = input.note?.trim() || null
  if (input.is_seasonal !== undefined) body.is_seasonal = input.is_seasonal

  if (Object.keys(body).length === 0) return { ok: true }

  try {
    await apiFetch(`/organizations/members/${memberId}`, { method: 'PATCH', body })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/** REQ-8b — một ngày mà cả hai nhân sự đều có bản ghi. */
export interface MergeConflictDay {
  date: string
  keep: 'target' | 'source' | 'both'
}

export interface MergePreview {
  keep_member: { id: string; display_name: string }
  from_member: { id: string; display_name: string }
  /** Ngày `yyyy-MM-dd` phải hỏi người dùng trước khi gộp. */
  conflict_days: string[]
  move_counts: Record<string, number>
  /** Rỗng = gộp được. Có phần tử = kỳ đã khoá/đã chốt, phải xử lý trước. */
  blocked_by: string[]
}

/**
 * REQ-8b — xem trước khi gộp.
 *
 * 📌 Server Action **chỉ đọc**, nghe ngược với luật *"đọc thì Server Component"*
 * nhưng đúng: đây là read do người dùng kích hoạt kèm tham số, không phải read
 * lúc dựng trang. Cùng khuôn `qr-actions.ts`'s `getQrToken`. Không `revalidate`.
 */
export async function getMergePreview(
  keepMemberId: string,
  fromMemberId: string,
): Promise<{ ok: boolean; preview?: MergePreview; errorCode?: string }> {
  try {
    const preview = await apiFetch<MergePreview>(
      `/organizations/members/${keepMemberId}/merge-preview?from_member_id=${encodeURIComponent(fromMemberId)}`,
    )
    return { ok: true, preview }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/**
 * REQ-8 — gộp thật. **Không hoàn tác được.**
 *
 * `resolutions` phải phủ **đúng và đủ** tập ngày va chạm; thiếu hoặc thừa đều bị
 * backend từ chối (`ORG_058`). UI khoá nút Gộp tới khi quyết đủ, nhưng người ta
 * gọi action này trực tiếp được nên vẫn phải đọc được lỗi đó.
 */
export async function mergeMembers(
  keepMemberId: string,
  fromMemberId: string,
  resolutions: MergeConflictDay[],
): Promise<ActionResult & { unresolvedDays?: string[] }> {
  try {
    await apiFetch(`/organizations/members/${keepMemberId}/merge`, {
      method: 'POST',
      body: { from_member_id: fromMemberId, resolutions },
    })
    revalidateOrg()
    return { ok: true }
  } catch (err) {
    const details =
      err instanceof ApiError && typeof err.details === 'object' && err.details !== null
        ? (err.details as { missing_days?: string[] })
        : undefined
    return {
      ok: false,
      errorCode: apiErrorCode(err) ?? undefined,
      unresolvedDays: details?.missing_days,
    }
  }
}

/**
 * REQ-8 — danh sách người có thể gộp vào, nạp **lười** khi mở panel.
 *
 * 📌 Cố ý không fetch ở `page.tsx`: gộp là thao tác hiếm và chỉ Chủ, nên bắt **mọi**
 * lượt mở hồ sơ trả giá cho một lời gọi mà hầu hết không ai dùng là sai chỗ.
 *
 * Cùng khuôn Server Action chỉ-đọc với `getMergePreview` / `qr-actions.ts`'s
 * `getQrToken`: không `revalidate`, trả `{ ok, data, errorCode }`.
 */
export async function listMergeCandidates(
  excludeMemberId: string,
): Promise<{ ok: boolean; members?: MergeCandidate[]; errorCode?: string }> {
  try {
    const all = await apiFetch<MergeCandidate[]>('/organizations/members')
    return {
      ok: true,
      // Bỏ chính mình và bỏ Chủ — backend chặn cả hai (`ORG_059`), nên hiện chúng
      // trong danh sách chỉ để người dùng chọn rồi ăn lỗi.
      members: all.filter((m) => m.id !== excludeMemberId && m.role !== 'OWNER'),
    }
  } catch (err) {
    return { ok: false, errorCode: apiErrorCode(err) ?? undefined }
  }
}

/** Đủ để vẽ danh sách chọn — không cần cả `OrgMember`. */
export interface MergeCandidate {
  id: string
  display_name: string
  phone_number: string | null
  has_account: boolean
  role: OrgRole
}
