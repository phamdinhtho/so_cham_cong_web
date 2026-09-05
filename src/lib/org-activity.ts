/**
 * Nhật ký hoạt động cấp tổ chức (**O11**) — kiểu + luật đọc bộ lọc.
 * Spec: `../../../specs/org_activity_log/`.
 *
 * Thuần TS, không import React: nó là **luật**, và luật phải kiểm được mà không cần
 * dựng cây component.
 */

/**
 * Sáu loại thao tác — khớp `EntryAuditAction` ở backend.
 *
 * 🔴 **Đủ SÁU, không phải ba.** Hôm nay chỉ `create`/`update`/`delete` có nguồn sinh
 * (`org_attendance_entry` REQ-7); `approve`/`reject` là **O3 Phase 2** và
 * `sync_overwrite` là **O4**.
 *
 * Khai thiếu ba cái kia thì `AuditAction` hẹp hơn dữ liệu thật, và ngày O4 ship sẽ có
 * một `action` mà web không có nhãn — next-intl ném **lúc CHẠY**, còn `build` hôm nay
 * **vẫn xanh**. Đó là kiểu hỏng đắt nhất: nó không xuất hiện trong lần review nào.
 */
export const AUDIT_ACTIONS = [
  'create',
  'update',
  'delete',
  'approve',
  'reject',
  'sync_overwrite',
] as const

export type AuditAction = (typeof AUDIT_ACTIONS)[number]

/**
 * Loại đối tượng của một dòng nhật ký — O12, gương của `AuditTargetType` phía backend.
 *
 * 🔴 **Khai đủ mọi giá trị, kể cả loại web chưa render riêng** — cùng cảnh báo đã ghi
 * cho `AUDIT_ACTIONS` ngay trên: khai thiếu thì kiểu này **hẹp hơn dữ liệu thật**, và
 * ngày `org_teams` ship sẽ có một `target_type` không có nhãn → **next-intl ném lúc
 * CHẠY**, còn `build` vẫn xanh.
 *
 * 📌 Khi `org_teams` thêm `manager_scope` + `member_workplace`: sửa mảng này **và**
 * thêm nhãn ở `messages/{vi,en}.json` — hai việc, cùng một commit.
 */
export const AUDIT_TARGET_TYPES = [
  'entry',
  'member',
  'workplace',
  // 2026-09-05 (T32) — bay loai da co o backend từ lâu nhưng web chưa khai. Thiếu là
  // `targetTypeLabel` rơi về "bản ghi công" cho một dòng đổi cài đặt tổ chức.
  'organization',
  'member_workplace',
  'manager_scope',
  'payroll_settlement',
  'period_lock',
  'org_deletion',
  'owner_transfer',
  // org_work_calendar REQ-4 — lịch là đầu vào của tiền, có vết.
  'org_calendar',
] as const

export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number]

/** Một trường bị đổi. Cả hai đầu **đã format sẵn thành chuỗi ở server**. */
export interface AuditChange {
  before: string | null
  after: string | null
}

/**
 * Một dòng nhật ký — khớp `to_payload` của `entry_audit_log.service.ts`.
 *
 * 🔴 `subject_display_name` / `actor_display_name` là **ảnh chụp tại thời điểm thao
 * tác**, không phải khoá ngoại để tra lại tên.
 *
 * ⛔ **Đừng** tra tên từ `/organizations/members`: nhân sự đã bị gỡ khỏi tổ chức thì
 * **không còn** trong danh sách đó, và một dòng *"(không rõ) đã sửa công của (không
 * rõ)"* là vô giá trị đúng lúc cần nó nhất — lúc tranh chấp. Đổi tên hiển thị sau này
 * cũng **không được** làm nhật ký cũ đọc ra tên mới.
 */
export interface AuditLogRow {
  id: string
  /** `null` khi bản ghi công đã bị **xoá cứng** (FK `ON DELETE SET NULL`). */
  entry_id: string | null
  /**
   * 🔴 `null` với dòng **không phải bản ghi công** — một thay đổi vai trò hay một
   * công trình **không có ngày**. Nơi đọc phải bỏ ô đi, không thay bằng dấu gạch.
   */
  entry_date: string | null
  subject_member_id: string | null
  /** 🔴 `null` với dòng về **công trình** — không có nhân sự chủ thể nào. */
  subject_display_name: string | null
  /** Dòng này nói về cái gì. Hàng ghi trước 2026-08-03 đều là `'entry'`. */
  target_type: AuditTargetType
  /** Định danh đối tượng — `null` với dòng `entry` (đã có `entry_id`). */
  target_id: string | null
  /**
   * Tên đối tượng **tại thời điểm thao tác**. Backend không có FK cho `target_id`,
   * nên sau khi đối tượng bị xoá đây là **nguồn đọc duy nhất**.
   */
  target_display_name: string | null
  actor_user_id: string | null
  /** `null` khi **hệ thống** ghi, không phải người — dùng cho `sync_overwrite` (O4). */
  actor_display_name: string | null
  action: AuditAction
  /** Luôn `null` tới khi có O6/O23. */
  check_in_method: string | null
  changes: Record<string, AuditChange> | null
  /**
   * Số trường **tiền** bị ẩn với vai của người xem.
   *
   * Có ở **mọi** response, kể cả Chủ (`=0`) — nên nơi gọi đọc **thẳng** field này.
   * ⛔ **Không** tự suy từ `changes`, và **không** `?? 0`.
   */
  hidden_field_count: number
  reason: string | null
  /** Luôn `null` tới khi có O6. */
  verification: unknown | null
  created_at: string
}

/*
 * 🔴 **KHÔNG khai `AuditLogPage` ở đây nữa** (bỏ 2026-07-31).
 *
 * Bản đầu khai `{ data, total_items, page, page_size }` — **sai cả tên lẫn tầng**:
 *
 * - Shape thật của `paginated()` là `{ success, data: T[], meta: { page, page_size,
 *   total, total_pages } }`. Tên là **`total`**, không phải `total_items`, và nó nằm
 *   trong `meta`.
 * - `apiFetch` **vứt `meta` đi** và chỉ trả `data`, nên `apiFetch<AuditLogPage>()` trả
 *   về một **mảng** — `page.data.length` ném `TypeError`, trang **500**.
 *
 * `tsc` không bắt được: kiểu TypeScript là **lời khai**, không phải sự thật về JSON
 * chạy tới. Bắt được nhờ tải HTML thật (`scripts/smoke-org-pages.mjs`).
 *
 * Dùng `apiFetchPaged()` + `PaginationMeta` sẵn có ở `lib/api-types.ts`.
 */

/**
 * Số dòng mỗi trang — **hằng, không đọc từ URL**.
 *
 * Server đã kẹp `@Max(200)`, nhưng để client tự đặt nghĩa là một link `?page_size=200`
 * lan truyền rồi **mọi** lần mở trang đều tải 200 dòng. Nhật ký giữ **vĩnh viễn**
 * (không purge), nên một tổ chức lâu năm có hàng trăm nghìn dòng — đây không phải
 * bảng để "xem hết".
 */
export const ACTIVITY_PAGE_SIZE = 50

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export interface ActivityFilters {
  page: number
  /** `organization_members.id` của người **bị chấm**, không phải `users.id`. */
  member: string | null
  from: string | null
  to: string | null
  action: AuditAction | null
  /** Lọc theo loại đối tượng — O12 REQ-4. `null` = tất cả. */
  target: AuditTargetType | null
}

/**
 * Đọc bộ lọc từ `searchParams`.
 *
 * 🔴 Bộ lọc nằm trong **URL**, không phải state (REQ-2.1): một dòng nhật ký đang tranh
 * chấp phải **chia sẻ được bằng link**, và back/forward phải đúng.
 *
 * ⚪ Giá trị rác bị **bỏ qua âm thầm** ở đây, và đó là đúng chỗ duy nhất trong dự án
 * này chấp nhận "âm thầm": một URL bị sửa tay thì hành vi hợp lý là *"lọc đó không áp
 * dụng"*, chứ không phải một trang lỗi. Server vẫn validate lần nữa
 * (`ListEntryAuditLogQueryDto`) nên không có gì lọt xuống DB.
 */
export function parseActivityFilters(sp: {
  page?: string
  member?: string
  from?: string
  to?: string
  action?: string
  target?: string
}): ActivityFilters {
  const page_raw = Number(sp.page)
  return {
    page: Number.isInteger(page_raw) && page_raw > 0 ? page_raw : 1,
    member: sp.member?.trim() ? sp.member.trim() : null,
    from: sp.from && DATE_RE.test(sp.from) ? sp.from : null,
    to: sp.to && DATE_RE.test(sp.to) ? sp.to : null,
    action: isAuditAction(sp.action) ? sp.action : null,
    target: isAuditTargetType(sp.target) ? sp.target : null,
  }
}

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === 'string' && (AUDIT_ACTIONS as readonly string[]).includes(value)
}

/**
 * 🔴 Dùng hàm này để **lọc kết quả của `/entry-audit-logs/target-types`** trước khi
 * dựng `<option>`. Backend có thể trả một loại mà bản web đang chạy chưa có nhãn (đúng
 * kịch bản `org_teams` deploy trước web) — đưa thẳng vào `<option>` là next-intl **ném
 * lúc chạy**. Bỏ qua giá trị lạ ở đây là suy giảm êm: dòng log của loại đó **vẫn hiện**
 * trong danh sách, chỉ là không lọc riêng được.
 */
export function isAuditTargetType(value: unknown): value is AuditTargetType {
  return typeof value === 'string' && (AUDIT_TARGET_TYPES as readonly string[]).includes(value)
}

/**
 * Có bộ lọc nào đang bật không — quyết định hiện **câu rỗng nào** (REQ-3).
 *
 * 🔴 Phân biệt hai trạng thái rỗng bằng **đây**, không bằng `total_items`:
 * - *"tổ chức chưa có hoạt động nào"* → chờ dữ liệu
 * - *"không có kết quả cho bộ lọc này"* → nới bộ lọc
 *
 * `total_items === 0` **không** phân biệt được hai cái đó, và gộp chúng lại thì người
 * dùng ngồi chờ một thứ đã có sẵn.
 *
 * ⚪ `page` **không** tính là bộ lọc: trang 3 rỗng không có nghĩa là "bộ lọc quá hẹp".
 */
export function hasActiveFilters(f: ActivityFilters): boolean {
  return (
    f.member !== null || f.from !== null || f.to !== null || f.action !== null || f.target !== null
  )
}

/** Query string cho `GET /entry-audit-logs` — chỉ gửi field có giá trị. */
export function buildActivityQuery(f: ActivityFilters): string {
  const q = new URLSearchParams()
  q.set('page', String(f.page))
  q.set('page_size', String(ACTIVITY_PAGE_SIZE))
  if (f.member) q.set('subject_member_id', f.member)
  if (f.from) q.set('from_date', f.from)
  if (f.to) q.set('to_date', f.to)
  if (f.action) q.set('action', f.action)
  // Tên khác nhau hai đầu: `target` ở URL, `target_type` ở API — xem `activityHref`.
  if (f.target) q.set('target_type', f.target)
  return q.toString()
}

/**
 * Link nội bộ tới `/activity` với bộ lọc — dùng cho phân trang và nút xoá bộ lọc.
 *
 * Tên tham số ở URL của **web** (`member`/`from`/`to`) cố ý **ngắn hơn** tên ở API
 * (`subject_member_id`/`from_date`/`to_date`): URL là thứ người dùng **copy vào Zalo**
 * để chỉ nhau xem, nên nó nên đọc được. Chỗ dịch hai tên là `buildActivityQuery`.
 */
export function activityHref(f: Partial<ActivityFilters>): string {
  const q = new URLSearchParams()
  if (f.page && f.page > 1) q.set('page', String(f.page))
  if (f.member) q.set('member', f.member)
  if (f.from) q.set('from', f.from)
  if (f.to) q.set('to', f.to)
  if (f.action) q.set('action', f.action)
  if (f.target) q.set('target', f.target)
  const s = q.toString()
  return s ? `/activity?${s}` : '/activity'
}

/*
 * ⛔ **`totalPages()` đã bỏ** (2026-07-31). Server trả sẵn `meta.total_pages` — tự tính
 * lại là nhân đôi một phép chia, và hai bản sẽ lệch nhau ngay lần đầu ai đó đổi
 * `page_size` ở một chỗ mà quên chỗ kia.
 *
 * Dùng `meta.total_pages`.
 */
