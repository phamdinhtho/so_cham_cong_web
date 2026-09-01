/**
 * Công ty đang làm việc — `rbac_tenant` REQ-4.2.
 *
 * Từ 2026-08-13 một tài khoản **thuộc được nhiều công ty** (bỏ ràng buộc
 * 1-user-1-org). Backend cần biết đang hỏi về công ty nào: nó đọc header
 * `X-Organization-Id`, và giá trị header đó lấy từ cookie này.
 *
 * 🔴 **Cookie, không localStorage** — cùng lý do với `scc_mode` (xem
 * `src/lib/mode.ts`): Server Component phải biết công ty **trước khi** render,
 * nếu không người dùng thấy nháy số liệu của công ty khác. Ở đây hậu quả nặng
 * hơn `scc_mode` một bậc: đó là dữ liệu của một tổ chức khác.
 *
 * ⚠️ **Không phải dữ liệu bảo mật.** Sửa cookie này bằng tay chỉ khiến backend
 * trả 403 `ORG_041` (không phải thành viên) — nó **chọn** ngữ cảnh chứ không
 * **cấp** quyền. Membership vẫn được backend đọc live ở mọi request.
 *
 * Khác `scc_mode`: **không** có tầng bền thứ hai qua `/user-settings`. Công ty
 * đang làm việc là ngữ cảnh của phiên trên máy này, không phải sở thích cần
 * đồng bộ sang thiết bị khác.
 */

/**
 * Không tiền tố `__Host-`/`__Secure-`: hai tiền tố đó đòi HTTPS nên ở dev
 * (HTTP thuần) trình duyệt **bỏ cookie im lặng** — kiểu hỏng khó tìm nhất.
 */
export const ORG_COOKIE = 'scc_org_id'

/** UUID bất kỳ phiên bản — backend mới là chỗ siết v4 và siết membership. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Giá trị lạ → `null`.
 *
 * Cookie do client gửi lên nên `raw` là dữ liệu **không tin được**. Gửi một
 * chuỗi rác vào header sẽ khiến MỌI lời gọi backend trả 400 `ORG_040` — cả
 * app đứng vì một cookie hỏng. `null` thì backend tự fallback về công ty tạo
 * sớm nhất, app vẫn chạy.
 */
export function parseOrgId(raw: string | undefined): string | null {
  return raw !== undefined && UUID_RE.test(raw) ? raw.toLowerCase() : null
}

/**
 * Cookie đang trỏ tới một công ty **không còn** trong danh sách của mình?
 *
 * 🔴 Vì sao phải suy ra thay vì bắt lỗi 403 `ORG_041`:
 * `GET /organizations/me` là **ngoại lệ có chủ đích** của backend — với công ty
 * lạ nó trả `200 data: null` chứ không ném lỗi (design.api.md § cảnh báo).
 * Nên đường `try/catch` của layout **không bao giờ** thấy `ORG_041`, và
 * "cookie hỏng" trông y hệt "chưa thuộc tổ chức nào" — người dùng bị mời đi
 * **tạo tổ chức mới** trong khi họ đang có công ty.
 *
 * So khớp với danh sách membership (endpoint đó KHÔNG org-scoped nên luôn đúng)
 * là tín hiệu chắc chắn, không phải đoán theo mã lỗi.
 */
export function isStaleOrgSelection(
  selectedOrgId: string | null,
  memberships: readonly { organization: { id: string } }[],
): boolean {
  if (selectedOrgId === null || memberships.length === 0) return false
  return !memberships.some((m) => m.organization.id === selectedOrgId)
}
