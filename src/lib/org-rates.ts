/**
 * **Đơn giá riêng theo người** của chế độ Doanh nghiệp (O2, `specs/org_work_types/`)
 * — kiểu dữ liệu + helper cho **một** thứ duy nhất: bảng
 * `workplace_rates` ở **tầng 3** của `resolve_rate` (`workplace_id IS NULL`,
 * `member_id IS NOT NULL`).
 *
 * Vì sao là file riêng chứ không nhét vào `src/lib/models.ts`: `models.ts` khai
 * shape của **đường Cá nhân** (`WorkplaceRate` có `workplace_id: string`, tức tầng
 * 2). Hai đường đi qua cùng một bảng nhưng **loại trừ nhau** — backend cũng phải
 * tách thành 2 DTO nghiêm ngặt vì đúng lý do đó (xem `workplace.dto.ts`, khối
 * `CreateWorkplaceRateBodyDto`). Gộp vào một kiểu là mở lại đúng cái cửa mà
 * CHECK `wr_scope_chk` đang đóng.
 */

import type { OrgMember, OrgRole } from '@/lib/org'

// ─────────────────────────────────────────────────────────────────────────────
// Kiểu dữ liệu — khớp response `?scope=org` của backend
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Một cột của ma trận: loại công **của tổ chức** (`GET /work-types?scope=org`).
 *
 * Khai **structural** (không import kiểu của Track C1) là chủ ý: ma trận chỉ cần 4
 * field này, nên bất kỳ kiểu đầy đủ hơn cũng gán được vào đây mà không tạo phụ
 * thuộc vòng giữa hai khối cùng màn `/settings`.
 *
 * 🔴 `color_value` khai `number | string`: pg trả `BIGINT` thành **string**. Đường
 * cá nhân đã âm thầm chịu lỗi này (`cssColor` sống được nhờ `&` tự ép chuỗi), nên
 * ở đây `Number()` **trước** khi đưa vào `cssColor` — xem `OrgRateMatrix.tsx`.
 */
export interface OrgWorkTypeColumn {
  id: string
  name: string
  color_value: number | string
  /**
   * Đơn giá chung của loại công — tầng 4, hiện làm `placeholder` của ô trống.
   *
   * 🔴 **Tuỳ chọn vì key này BIẾN MẤT với `MANAGER`** (`strip_money` xoá hẳn, không
   * trả `0` — `0` là đơn giá hợp lệ nên trả `0` cho người không được xem là **nói
   * sai số**). Ở khối này Manager không bao giờ render, nhưng kiểu phải khớp
   * `OrgWorkType` của khối loại công cùng màn, nếu không chỗ nối hai khối phải
   * `as`-cast — mà cast chính là chỗ `?? 0` mọc lên sau này.
   *
   * ⛔ Đừng viết `unit_rate ?? 0`: hiện `0` như đơn giá chung là bịa một con số rồi
   * đem đi cộng.
   */
  unit_rate?: number
  /** Chỉ có nghĩa với loại công tổ chức (REQ-5). `undefined` = backend chưa trả. */
  is_archived?: boolean
  sort_order?: number
}

/**
 * Một hàng đơn giá riêng theo người (`GET /workplace-rates?scope=org`).
 *
 * `workplace_id` khai `string | null` dù backend **luôn** trả `null` ở đường này:
 * kiểu phải mô tả được cái đọc vào, không phải cái mình mong. Web **không** lọc
 * lại theo field này — service đã lọc `workplace_id: null` và đó là **định danh**
 * của tầng 3, không phải bộ lọc cho gọn.
 */
export interface OrgWorkplaceRate {
  id: string
  workplace_id: string | null
  work_type_id: string
  member_id: string
  unit_rate: number
  /**
   * ⚠️ **Chỉ để hiển thị, KHÔNG dùng để suy quyền** (design.api.md). Ở endpoint
   * này nó **luôn** `0` vì vai trò duy nhất bị strip (`MANAGER`) đã bị 403 từ
   * trước. Khai ra để không ai tưởng response không có key này.
   */
  hidden_field_count?: number
}

// ─────────────────────────────────────────────────────────────────────────────
// Quyền — GƯƠNG của backend, KHÔNG phải nguồn sự thật
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 🔴 Backend mới là nơi chặn (`assert_can_read_org_rates`, `assert_owner` trong
 * `workplace.service.ts`). Hai hàm dưới chỉ để **bố cục**: không render một khối
 * chắc chắn 403, không hiện một ô nhập chắc chắn bị từ chối.
 *
 * Viết riêng ở đây thay vì dùng `canSeeMoney()` của `src/lib/org.ts` — dù hôm nay
 * hai tập **trùng nhau** (cùng là "mọi vai trò trừ MANAGER"). Lý do: chúng trùng
 * do **tình cờ**, không do cùng một luật. `canSeeMoney` là danh sách **allowlist**
 * ("ai được thấy tiền"), còn backend ở đây là **denylist** — nó chỉ hỏi đúng một
 * câu `role === MANAGER`. Nếu O-nào-đó thêm vai trò thứ 5, allowlist sẽ **ẩn oan**
 * khối này còn backend thì vẫn cho đọc. Giữ đúng hình dạng của backend là cách
 * duy nhất để chỗ lệch (nếu có) lệch cùng chiều.
 */
export function canReadOrgRates(role: OrgRole): boolean {
  return role !== 'MANAGER'
}

/** REQ-2.2 — chỉ Owner ghi. Không ai sửa một con số mà mình không được thấy. */
export function canWriteOrgRates(role: OrgRole): boolean {
  return role === 'OWNER'
}

// ─────────────────────────────────────────────────────────────────────────────
// Mã lỗi backend cần copy RIÊNG ở khối này
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Hai mã của nhóm `WORKPLACE_*` mà `src/lib/api-errors.ts` **chưa** đăng ký — nhóm
 * đó bị xếp là "web chưa gọi tới", đúng cho tới khi O2 lên web.
 *
 * Chưa đăng ký nghĩa là `errorMessageKeyForCode` trả `unknown` ⇒ người dùng thấy
 * *"lỗi không rõ"* cho hai tình huống **hoàn toàn rõ** và đều là **đua ghi giữa 2
 * Owner**, không phải lỗi gõ sai. Nên xử lý TẠI CHỖ với copy của `orgCatalog` —
 * cùng khuôn `ContactForm`/`QuickLogin` đã dùng cho `CONTACT_001`/`SOCIAL_00x`.
 *
 * 📌 Đường sửa bền vẫn là đăng ký 2 mã vào `KNOWN_ERROR_CODES` + `messages.errors`
 * (ngoài phạm vi track này — đã báo ra).
 */
export const ORG_RATE_ERROR = {
  /** 409 — cặp (loại công, nhân sự) đã có đơn giá; bảng đang xem là bản cũ. */
  ALREADY_EXISTS: 'WORKPLACE_005',
  /** 404 — hàng đã bị người khác xoá giữa lúc mình đang sửa. */
  GONE: 'WORKPLACE_004',
} as const

// ─────────────────────────────────────────────────────────────────────────────
// Chỉ mục ô
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Khoá ô của ma trận. Trục là **(nhân sự, loại công)** — khác ma trận Cá nhân
 * (`RateMatrix`) là (nơi làm việc, loại công). Cùng bài toán, đổi trục.
 */
export function orgRateKey(memberId: string, workTypeId: string): string {
  return `${memberId}|${workTypeId}`
}

/** Tách khoá ô về lại 2 id. Cặp với `orgRateKey` — đừng `split` rải rác. */
export function parseOrgRateKey(key: string): { memberId: string; workTypeId: string } {
  const [memberId, workTypeId] = key.split('|')
  return { memberId, workTypeId }
}

export function indexOrgRates(rates: OrgWorkplaceRate[]): Map<string, OrgWorkplaceRate> {
  return new Map(rates.map((r) => [orgRateKey(r.member_id, r.work_type_id), r]))
}

// ─────────────────────────────────────────────────────────────────────────────
// Đọc ô nhập — 🔴 chỗ dễ gây SAI SỐ TIỀN nhất của cả file
// ─────────────────────────────────────────────────────────────────────────────

export type ParsedRate =
  | { ok: true; /** `null` = bỏ khai → quay về đơn giá chung (tầng 4). */ value: number | null }
  | { ok: false }

/**
 * 🔴 `0` là giá trị **HỢP LỆ** và **KHÁC** ô trống (REQ-4.1).
 *
 * Làm không lương / tình nguyện là **khai thật**, không phải "chưa khai" — backend
 * cố ý dùng `@Min(0)` chứ không `@IsPositive`, và `resolve_rate` so với
 * `undefined` chứ không dùng truthiness. Cả 3 tầng phải giữ đúng phân biệt này.
 *
 * ⛔ **Tuyệt đối không** viết `Number(raw) || null`: `0 || null` trả `null`, tức
 * âm thầm biến "không lương" thành "chưa khai" → người đó **được trả theo đơn giá
 * chung**. Đó là lỗi **tính tiền sai**, không phải lỗi hiển thị, và nó không có
 * dấu hiệu nào trên giao diện.
 *
 * Tách thành hàm riêng thay vì viết trong `onChange` chính vì vậy: một chỗ để đọc,
 * một chỗ để sửa nếu sau này có ô nhập thứ hai.
 */
export function parseRateInput(raw: string): ParsedRate {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: true, value: null }

  const parsed = Number(trimmed)
  // `Number('')` là 0 (đã chặn ở trên), `Number('abc')` là NaN, `Number(' ')` là 0
  // (trim rồi nên cũng đã chặn). Còn lại chỉ cần loại NaN/Infinity và số âm.
  if (!Number.isFinite(parsed) || parsed < 0) return { ok: false }
  return { ok: true, value: parsed }
}

// ─────────────────────────────────────────────────────────────────────────────
// Trục của ma trận
// ─────────────────────────────────────────────────────────────────────────────

export interface OrgRateRow {
  /** `organization_members.id` — **không** phải `users.id`. */
  memberId: string
  /** `null` khi nhân sự không còn trong danh sách (đã bị gỡ) — xem dưới. */
  member: OrgMember | null
}

/**
 * Hàng của ma trận, kèm **hàng mồ côi**.
 *
 * 🔴 Hàng mồ côi là bắt buộc, không phải trường hợp biên cho đủ bộ.
 * `GET /organizations/members` lọc `deleted_at: null`, còn `list_rates_org` **cố ý
 * KHÔNG lọc** — backend ghi rõ lý do: hàng đơn giá của người đã bị gỡ **vẫn tồn
 * tại** (FK `RESTRICT`) và `resolve_rate` **vẫn đọc** khi tính lại kỳ lương cũ,
 * nên *"một hàng vô hình mà vẫn thắng thì tệ hơn một hàng thấy được"*. Nếu web chỉ
 * render giao của 2 danh sách thì ta dựng lại **đúng** cái hàng vô hình đó, chỉ ở
 * tầng khác.
 *
 * ⚠️ Với `MEMBER`: backend đã lọc theo hàng (chỉ trả đơn giá của chính họ), nhưng
 * trục dọc đến từ **endpoint khác** (`/organizations/members`) và endpoint đó trả
 * **cả tổ chức**. Render hết sẽ là **bịa thông tin**: các hàng rỗng của đồng nghiệp
 * đọc ra thành *"những người này không có đơn giá riêng"* — một câu API chưa bao
 * giờ nói. Nên với `MEMBER` ta lấy trục dọc từ **chính dữ liệu API đã trả**.
 *
 * 📌 `viewerMemberId` là đường đúng cho việc đó, nhưng **backend hiện không cấp**:
 * `GET /organizations/me` trả `{organization, role}` không kèm id thành viên, và
 * `to_member_response` không trả `user_id` để đối chiếu với `/auth/me`. Nên tham số
 * này để `undefined` là chuyện thường; khi backend bổ sung thì truyền vào để Member
 * **chưa** có đơn giá riêng vẫn thấy hàng của mình (đang dùng đơn giá chung).
 */
export function orgRateRows(
  members: OrgMember[],
  rates: OrgWorkplaceRate[],
  role: OrgRole,
  viewerMemberId?: string,
): OrgRateRow[] {
  const byId = new Map(members.map((m) => [m.id, m]))

  if (role === 'MEMBER') {
    if (viewerMemberId) {
      return [{ memberId: viewerMemberId, member: byId.get(viewerMemberId) ?? null }]
    }
    const own = [...new Set(rates.map((r) => r.member_id))]
    return own.map((id) => ({ memberId: id, member: byId.get(id) ?? null }))
  }

  const rows: OrgRateRow[] = members.map((m) => ({ memberId: m.id, member: m }))
  for (const id of new Set(rates.map((r) => r.member_id))) {
    if (!byId.has(id)) rows.push({ memberId: id, member: null })
  }
  return rows
}

/**
 * Cột của ma trận: loại công còn hoạt động, **cộng** loại công đã lưu trữ mà vẫn
 * còn đơn giá riêng trỏ tới.
 *
 * Cùng lý do như hàng mồ côi: `?scope=org` trả **cả** loại công đã lưu trữ (client
 * cần cho lọc lịch sử), và `assert_org_work_type` chỉ chặn `is_delete`, **không**
 * chặn `is_archived` — nên một đơn giá riêng gắn với loại công đã lưu trữ vẫn được
 * `resolve_rate` dùng khi tính lại kỳ cũ. Ẩn cột đó đi là để Owner không có đường
 * nào xoá nó.
 *
 * Nhưng **không** mở cột lưu trữ khi nó chưa có đơn giá nào: thêm đơn giá riêng cho
 * một loại công không chấm mới được nữa là mời gọi dữ liệu vô nghĩa.
 */
export function orgRateColumns(
  workTypes: OrgWorkTypeColumn[],
  rates: OrgWorkplaceRate[],
): OrgWorkTypeColumn[] {
  const used = new Set(rates.map((r) => r.work_type_id))
  return workTypes.filter((wt) => !wt.is_archived || used.has(wt.id))
}

/**
 * Ô **chỉ đọc kể cả với Owner**: nhân sự đã bị gỡ, hoặc loại công đã lưu trữ, và ô
 * đó **chưa** có đơn giá.
 *
 * Sửa/xoá hàng đã có thì được (đó là lý do hàng/cột đó hiện ra). Nhưng `POST` mới
 * sẽ bị backend từ chối **404** — `assert_member_in_org` lọc `deleted_at: null` —
 * nên cho gõ vào là hứa một việc chắc chắn thất bại.
 */
export function isOrgRateCellCreatable(
  row: OrgRateRow,
  column: OrgWorkTypeColumn,
  hasExistingRate: boolean,
): boolean {
  if (hasExistingRate) return true
  return row.member !== null && !column.is_archived
}
