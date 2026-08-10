/**
 * **Loại công cấp tổ chức** (epic O2 — `specs/org_work_types/`).
 *
 * Chỉ chứa kiểu dữ liệu + helper cho **danh mục loại công của tổ chức**. Ma trận
 * đơn giá theo người và phụ cấp theo người có file riêng — cố ý không gom vào
 * đây: ba khối đó đọc ba endpoint khác nhau và ba bảng quyền khác nhau, gom lại
 * thì một thay đổi ở khối này bắt người sửa phải đọc cả hai khối kia.
 *
 * 🔴 Không lẫn với `WorkType` ở `./models.ts`: đó là loại công **cá nhân**
 * (`GET /work-types`, không `scope`). Hai shape **khác nhau thật**, không phải
 * khác tên:
 *
 * | | cá nhân (`models.ts`) | tổ chức (file này) |
 * |---|---|---|
 * | `unit_rate` | luôn có | **mất hẳn key** khi người xem là Quản lý |
 * | `is_archived` | không có (Cá nhân cố ý không lưu trữ, REQ-5.2) | có |
 * | `hidden_field_count` | không có | có ở **mọi** response, kể cả Owner (=0) |
 *
 * Dùng chung một type cho cả hai là mời gọi đúng lỗi mà REQ-2 tồn tại để chặn:
 * `item.unit_rate` biên dịch được trên đường tổ chức rồi trả `undefined` lúc chạy.
 */

import { canManageMembers, canSeeMoney, type OrgRole } from './org'

// ─────────────────────────────────────────────────────────────────────────────
// Kiểu dữ liệu — khớp `OrgWorkTypePayload` của backend
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Một dòng của `GET /work-types?scope=org`.
 *
 * Nguồn sự thật:
 * `so_cham_cong_backend/src/modules/attendance/work_type/work_type.dto.ts`
 * (`OrgWorkTypePayload`). Không có compiler nào bắt được chỗ lệch giữa hai repo —
 * khi file đó đổi, phải đổi ở đây.
 */
export interface OrgWorkType {
  id: string
  organization_id: string
  name: string
  /**
   * ⚠️ **Có thể là string.** `work_types.color_value` là `BIGINT`, và driver `pg`
   * trả `BIGINT` về dạng **chuỗi** để không mất chính xác ngoài `Number.MAX_SAFE_INTEGER`.
   *
   * Đường tổ chức của backend *có* ép sang `number` ở transformer, nhưng khai
   * `number | string` ở đây là **cố ý**: đường cá nhân **không** ép (đó là hợp đồng
   * đang chạy với app v1.x), nên một hàm nhận cả hai nguồn sẽ gặp chuỗi. Luôn đi qua
   * `argbToNumber()` trước khi tính toán — xem cảnh báo ở đó.
   */
  color_value: number | string
  coefficient: number
  icon_code_point: number
  sort_order: number
  /**
   * 🔴 **Key này BIẾN MẤT** (không phải `null`, không phải `0`) khi người xem là
   * `MANAGER` — `strip_money` xoá hẳn nó (REQ-2).
   *
   * Vì sao backend không trả `0`: `0` là đơn giá **hợp lệ** (làm không lương / tình
   * nguyện, REQ-4.1). Trả `0` cho người không được xem là **nói sai số**, và con số
   * sai đó sẽ bị đem đi cộng.
   *
   * Hệ quả cho web: **đừng** viết `item.unit_rate ?? 0`. Với Quản lý thì đừng hiển
   * thị cột đó, đừng gửi trường đó.
   */
  unit_rate?: number
  standard_hours: number
  /**
   * REQ-5 — **lưu trữ, khác hẳn xoá**: không chấm mới được, nhưng thống kê/lịch sử
   * cũ vẫn đọc ra đúng tên/hệ số/đơn giá.
   *
   * `GET` **cố ý trả cả hàng `true`**: bảng công tháng trước còn trỏ tới chúng. Lọc
   * chúng khỏi **form chấm mới** là việc của client; lọc khỏi **bảng danh mục** thì
   * bảng công cũ hiện "loại công không tồn tại".
   */
  is_archived: boolean
  /**
   * O23 — khung giờ ca (`specs/clock_in_out/`). NULL cả cặp = loại công không
   * có khung (mặc định, và là trạng thái của mọi hàng trước 2026-08-04).
   * `shift_end <= shift_start` = ca qua đêm. KHÔNG phải trường tiền — mọi
   * vai đọc được. Khai `?` để dữ liệu cache/kiểm thử cũ không vỡ kiểu.
   */
  shift_start?: string | null
  shift_end?: string | null
  shift_margin_minutes?: number
  /** org_qr_clock REQ-1 — ca doi quet QR khi tu vao/tan ca. Vang (backend cu) = false. */
  require_qr?: boolean
  /** O6a `org_gps_clock` REQ-2 — cùng khuôn `require_qr`. */
  require_location?: boolean
  /**
   * Số trường tiền bị ẩn với vai trò của người xem. Có ở **mọi** response, kể cả
   * Owner (khi đó bằng `0`).
   *
   * ⚠️ **Không dùng để suy quyền** — suy quyền từ **vai trò**
   * (`orgWorkTypePermissions`). Với Owner/Kế toán con số này luôn `0`, mà `0` cũng
   * là giá trị của *"không có gì bị ẩn"*: hai câu trả lời khác nhau, cùng một số.
   * Nó chỉ dùng để **hiển thị** ("N trường bị ẩn").
   */
  hidden_field_count: number
}

/**
 * Kết quả `DELETE /work-types/:id?scope=org` — **không** phải `{ success: true }`.
 *
 * `archived: true` = đã có bản ghi công nên loại công được **lưu trữ** (REQ-5);
 * `false` = chưa có bản ghi nào nên nó bị **xoá mềm** (REQ-5.1). Hai kết quả này
 * khác nhau về nghĩa, nên câu thông báo cho người dùng phải khác nhau — backend
 * cố ý không trả `success: true` chung chung để client không phải **đoán**.
 */
export interface OrgWorkTypeDeleteOutcome {
  archived: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Màu — `BIGINT` của Postgres về tới đây có thể là chuỗi
// ─────────────────────────────────────────────────────────────────────────────

/**
 * ARGB int từ API → `number` chắc chắn.
 *
 * 🔴 Bọc **mọi** lần đọc `color_value`. Bug này ẩn được rất lâu vì `cssColor()` làm
 * `argb & 0xffffff`, và toán tử `&` của JS **tự ép chuỗi số sang number**. Chỉ `&`
 * mới tha: `+` sẽ **nối chuỗi** ("4279739750" + 1 → "42797397501"), so sánh sẽ so
 * theo thứ tự từ điển, và `.toString(16)` trên chuỗi thì **không tồn tại** — tức là
 * cái bẫy nằm chờ phép tính thứ hai, không phải phép tính đầu tiên.
 */
export function argbToNumber(value: number | string): number {
  return Number(value)
}

// ─────────────────────────────────────────────────────────────────────────────
// Quyền — GƯƠNG của backend, KHÔNG phải nguồn sự thật
// ─────────────────────────────────────────────────────────────────────────────

export interface OrgWorkTypePermissions {
  /** Thêm/sửa/xoá được một loại công của tổ chức. */
  canWrite: boolean
  /** Được thấy — và được gửi — `unit_rate`. */
  canSeeRate: boolean
}

/**
 * Bảng quyền của khối "loại công tổ chức", suy từ **vai trò người đang xem**.
 *
 * | Vai trò | Sửa danh mục | Thấy `unit_rate` |
 * |---|---|---|
 * | Owner | ✅ | ✅ |
 * | Quản lý | ✅ | ❌ — **cột không render, form không có ô** |
 * | Kế toán | ❌ chỉ đọc | ✅ |
 * | Nhân sự | ❌ chỉ đọc | ✅ |
 *
 * 🔴 **Backend mới là nơi chặn** (`organization.permission.ts`:
 * `assert_can_manage_members` + `assert_no_money_fields_in_write`). Hàm này chỉ để
 * **bố cục** — ẩn một cột luôn rỗng, ẩn một nút chắc chắn 403. Người dùng sửa được
 * mọi thứ chạy trên máy họ, nên nó tuyệt đối không phải biện pháp bảo mật.
 *
 * Dựng trên `canManageMembers`/`canSeeMoney` của `./org.ts` thay vì viết lại danh
 * sách vai trò: backend đã gom ba allowlist về **một** file sau khi phát hiện repo
 * có hai bản resolve quyền độc lập và **bản thứ hai thiếu một bộ lọc**. Chép một
 * bản thứ ba ở đây là dựng lại đúng cái đã bị gỡ.
 *
 * ⚠️ Quản lý **sửa được nhưng không thấy tiền** — đó là điểm mà O2 giải quyết một
 * mâu thuẫn trong business spec (OQ-1), không phải một trường hợp bỏ sót. Manager
 * thấy **số công** của mọi người (O5), nên biết `unit_rate` là **đủ để suy ra thu
 * nhập**: cho họ thấy nó làm luật cứng *"Manager không bao giờ thấy tiền"* bị vô
 * hiệu bằng một đường vòng.
 */
export function orgWorkTypePermissions(role: OrgRole): OrgWorkTypePermissions {
  return {
    canWrite: canManageMembers(role),
    canSeeRate: canSeeMoney(role),
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Sắp xếp & lọc
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Thứ tự hiển thị trong **bảng danh mục**: hàng còn dùng trước, hàng đã lưu trữ
 * xuống cuối, trong mỗi nhóm theo `sort_order` của server.
 *
 * Không lọc bỏ hàng đã lưu trữ — xem `OrgWorkType.is_archived`. Đẩy chúng xuống
 * cuối thay vì trộn lẫn: danh mục đang dùng là thứ Owner mở màn này để xem, còn
 * hàng lưu trữ chỉ cần **tra được**.
 *
 * Trả mảng mới (`[...items]`) vì `Array.prototype.sort` sửa **tại chỗ** — sort
 * thẳng props là sửa dữ liệu của Server Component, và React sẽ không thấy thay đổi
 * đó ở lần render sau.
 */
export function sortOrgWorkTypes(items: OrgWorkType[]): OrgWorkType[] {
  return [...items].sort(
    (a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort_order - b.sort_order,
  )
}

/**
 * Danh mục dùng cho **form chấm công mới** — bỏ hàng đã lưu trữ.
 *
 * 🔴 Việc lọc này là của **client**, cố ý: endpoint trả cả hàng `is_archived` vì
 * bản ghi công cũ còn trỏ tới chúng. Nếu lọc ở server thì bảng công tháng trước
 * hiện "loại công không tồn tại" — mất nhãn của dữ liệu đã chốt.
 *
 * Chưa có nơi gọi trong O2 (chấm công tổ chức là O3), nhưng khai ở đây để chỗ đó
 * không tự nghĩ ra bộ lọc thứ hai rồi lệch.
 */
export function activeOrgWorkTypes(items: OrgWorkType[]): OrgWorkType[] {
  return items.filter((item) => !item.is_archived)
}

/**
 * Số trường tiền đang bị ẩn trên một dòng, để **hiển thị** ("N trường bị ẩn").
 *
 * ⚠️ Đừng dùng kết quả này để quyết định ẩn/hiện cột — dùng
 * `orgWorkTypePermissions`. Với Owner nó luôn `0`, và danh mục rỗng cũng cho `0`:
 * ba tình huống khác nhau cùng một con số.
 */
export function hiddenMoneyFieldCount(items: OrgWorkType[]): number {
  return items.reduce((max, item) => Math.max(max, item.hidden_field_count), 0)
}
