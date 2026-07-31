/**
 * Phụ cấp **cấp tổ chức** (O2, `specs/org_work_types/` REQ-7 + REQ-2.2 + REQ-3) —
 * kiểu dữ liệu + helper **chỉ cho đường tổ chức**.
 *
 * Vì sao là file riêng chứ không thêm vào `src/lib/models.ts`: `Allowance` ở đó là
 * hợp đồng của `GET /allowances` (đường **cá nhân**, app v1.x đang chạy). Payload
 * tổ chức là một shape **khác** — có `organization_id`, `member_id`,
 * `hidden_field_count` — và trộn hai shape vào một interface với toàn trường
 * optional là cách chắc nhất để một chỗ đọc `member_id` trên một hàng cá nhân rồi
 * suy ra điều vô nghĩa.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * 🔴 HAI GIÁ TRỊ `null` TRÔNG GIỐNG NHAU, NGHĨA TRÁI NGƯỢC — đọc trước khi sửa
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * | Vị từ | Nghĩa |
 * |---|---|
 * | `organization_id === null` | phụ cấp **CÁ NHÂN** — **không** thuộc màn này |
 * | `member_id === null` | phụ cấp **CỦA TỔ CHỨC, áp cho MỌI nhân sự** (OQ-2) |
 *
 * Nguồn: `so_cham_cong_backend/src/modules/attendance/allowance/CLAUDE.md` quy tắc
 * 1 và 9. Nhầm hai vị từ này ở backend là **mất dữ liệu**; ở web thì "chỉ" là hiển
 * thị sai, nhưng sai theo kiểu tệ nhất: một hàng phụ cấp áp cho cả tổ chức bị coi
 * là dữ liệu lỗi rồi **ẩn đi**, và người đối soát lương thiếu một khoản mà không có
 * dấu hiệu nào cho biết là thiếu.
 */

import type { AllowanceFrequency } from './models'
import { allowanceDailyRate } from './stats'
import { canSeeMoney, isOwner, type OrgMember, type OrgRole } from './org'

/**
 * `GET /allowances?scope=org` — khớp `OrgAllowanceResponse` phía backend
 * (`allowance.dto.ts`).
 *
 * `frequency` dùng lại `AllowanceFrequency` của đường cá nhân **có chủ đích**:
 * REQ-7 nói hai chế độ dùng **đúng cùng** tập giá trị và cùng cách phân bổ, nên
 * khai một union thứ hai ở đây là mở đường cho hai tập giá trị trôi lệch.
 */
export interface OrgAllowance {
  id: string
  /**
   * Luôn có giá trị trên đường `?scope=org` (service lấy từ membership của người
   * gọi). Khai `| null` vì contract của backend khai vậy — không tự thu hẹp kiểu
   * để rồi một hàng cá nhân lọt vào đây mà TypeScript nói là không thể.
   */
  organization_id: string | null
  /** 🔴 `null` = **áp cho mọi nhân sự**, KHÔNG phải "chưa gán ai". Xem đầu file. */
  member_id: string | null
  name: string
  /**
   * Cột tiền của bảng này tên `amount` (không phải `unit_rate`, không phải
   * `allowance_amount`). Backend trả `NUMERIC` — có thể là **chuỗi** qua `pg`, nên
   * mọi phép tính phải `Number(...)` trước. Xem `orgAllowanceAmount()`.
   */
  amount: number
  frequency: AllowanceFrequency
  sort_order: number
  created_at?: string
  updated_at?: string | null
  /**
   * Số trường tiền đã bị ẩn khỏi payload. **Chỉ để hiển thị** — ⛔ không được suy
   * ra quyền từ con số này (quyền suy từ **vai trò**), theo `allowance.dto.ts` và
   * `design.web.md`.
   *
   * Trên đường này nó **luôn** là `0`: mọi vai trò đọc được phụ cấp tổ chức đều là
   * vai trò thấy tiền (Manager bị chặn hẳn bằng 403). Vẫn khai + vẫn hiển thị khi
   * `> 0` để nếu backend sau này strip `amount` cho một vai trò mới, UI nói "có
   * thứ bị ẩn" thay vì vẽ một ô trống.
   */
  hidden_field_count?: number
}

// ─────────────────────────────────────────────────────────────────────────────
// Quyền — GƯƠNG của backend, KHÔNG phải nguồn sự thật
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 🔴 Backend mới là nơi chặn (`allowance.service.ts` →
 * `organization.permission.ts`). Hai hàm dưới đây chỉ để **bố cục**: ẩn một khối
 * chắc chắn 403, ẩn một nút chắc chắn 403.
 *
 * Cả hai **uỷ quyền** cho `canSeeMoney`/`isOwner` ở `src/lib/org.ts` thay vì khai
 * danh sách vai trò lần thứ hai — `org.ts` đã là bản gương duy nhất của
 * `organization.permission.ts`, và bảng quyền thứ hai trong repo là cách "câu trả
 * lời đúng" trở thành "câu trả lời có thể sai".
 */

/**
 * Ai **đọc** được phụ cấp tổ chức: Owner, Kế toán, Nhân sự.
 *
 * ⛔ `MANAGER` trả về `false` — và đó là **403 thật** từ backend
 * (`assert_can_read_org_allowance` → `can_see_money`), không phải một lựa chọn
 * giao diện. Với Manager, **cả khối bị ẩn**, không phải "ẩn cột tiền": một hàng phụ
 * cấp gần như chỉ gồm *tên người* + *một con số tiền*, nên strip `amount` đi thì
 * phần còn lại (*"ai được nhận phụ cấp gì"*) vẫn là thông tin về tiền.
 *
 * ⚠️ Hệ quả cho **nơi gọi**: Manager thì đừng gọi `GET /allowances?scope=org` nữa —
 * lời gọi đó là 403 và sẽ làm cả trang `/settings` lỗi, chứ không chỉ khối này
 * trống. Ẩn ở component là lớp cuối, không phải lớp duy nhất.
 */
export const canReadOrgAllowances = (role: OrgRole): boolean => canSeeMoney(role)

/**
 * Ai **ghi** được: **chỉ Owner** (REQ-2.2 — *không ai sửa được một con số mà mình
 * không được thấy*).
 *
 * Kế toán **không** có quyền ghi dù thấy đủ tiền (REQ-2.3), nên với Kế toán màn
 * này là **chỉ đọc** — đó là điều đã biết và đã ghi ở OQ-1, không phải bỏ sót.
 */
export const canWriteOrgAllowances = (role: OrgRole): boolean => isOwner(role)

// ─────────────────────────────────────────────────────────────────────────────
// Quy đổi về mức tương đương THEO NGÀY
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `amount` an toàn: `Number(...)` rồi loại `NaN`/`Infinity`.
 *
 * Cần thiết vì `NUMERIC` của Postgres có thể về dạng **chuỗi** qua `pg` (đã gặp
 * thật ở repo này với `color_value`), và cộng chuỗi không ép kiểu cho ra
 * `"1000" + "500" = "1000500"` — im lặng, và rất khó thấy trên một con số tiền.
 *
 * Trả `null` (không phải `0`) khi không đọc được: `0` là **giá trị hợp lệ** của
 * phụ cấp (REQ-4.1 — làm không lương là khai thật), nên gộp "không đọc được" vào
 * `0` là đúng lớp lỗi mà spec tồn tại để chặn. Nơi hiển thị dùng `null` để vẽ dấu
 * "—" thay vì một con số bịa.
 */
export function orgAllowanceAmount(allowance: Pick<OrgAllowance, 'amount'>): number | null {
  const amount = Number(allowance.amount)
  return Number.isFinite(amount) ? amount : null
}

/**
 * Quy phụ cấp về mức tương đương **theo ngày**, để so được các khoản khác tần suất
 * (10.000/giờ so với 2.000.000/tháng).
 *
 * ✅ **Không còn là bản copy** (sửa 2026-07-31). Hàm này **uỷ quyền** phép chia tần
 * suất cho `allowanceDailyRate` ở `src/lib/stats.ts` — trong web chỉ còn **một** bản.
 *
 * Bản trước tự lặp lại công thức, và agent Track C3 **nói thẳng là không đồng ý** với
 * chỉ thị "tự tính, đừng import `stats.ts`" của tôi. Họ đúng: chỉ thị đó chỉ nhằm giữ
 * tập file không giao nhau giữa 3 agent chạy song song, nhưng cái giá là công thức
 * **tiền** có ba bản copy mà **không compiler nào bắt được chỗ lệch**.
 *
 * **Lệch một con số nghĩa là web nói hai con số khác nhau cho CÙNG một khoản**: màn
 * này hiện "≈ 66.667/ngày" trong khi Đối soát cộng vào thu nhập một mức khác. Người
 * dùng không có cách nào biết bên nào đúng, và họ đang đối soát tiền.
 *
 * ⚠️ **Vẫn còn bản copy thứ hai, ngoài tầm compiler**: `Allowance.dailyRate` bên app
 * (`so_cham_cong_app/lib/data/models/allowance.dart`) — kể cả những con số "kỳ lạ"
 * `hour` × **8** (một ngày công chuẩn), `week` ÷ **7**, `month` ÷ **30**. Web và app là
 * hai ngôn ngữ nên không thể dùng chung hàm; chỗ lệch đó chỉ test đối chiếu bắt được.
 */
export function orgAllowanceDailyRate(
  allowance: Pick<OrgAllowance, 'amount' | 'frequency'>,
): number {
  const amount = orgAllowanceAmount(allowance)
  // `null` = không đọc được số tiền (Manager bị strip, hoặc dữ liệu lạ). Trả `0` ở đây
  // là đúng cho việc **hiển thị** — nơi gọi đã tự vẽ "—" thay vì "0 đ" khi cần.
  if (amount === null) return 0

  /*
   * 🔴 UỶ QUYỀN cho `allowanceDailyRate` ở `stats.ts` — sửa 2026-07-31.
   *
   * Bản trước tự lặp lại phép chia tần suất ở đây, và agent Track C3 **nói thẳng là
   * không đồng ý** với chỉ thị "tự tính, đừng import stats.ts" của tôi. Họ đúng: chỉ thị
   * đó nhằm giữ tập file không giao nhau giữa 3 agent song song, nhưng cái giá là công
   * thức tiền có **ba** bản copy (app Flutter, `stats.ts`, file này) mà **không compiler
   * nào bắt được chỗ lệch** — và lệch nghĩa là web nói **hai con số khác nhau cho cùng
   * một khoản**.
   *
   * `allowanceDailyRate` đã được nới xuống `Pick<Allowance, 'amount' | 'frequency'>` nên
   * nhận trực tiếp shape này, không cần cast.
   */
  return allowanceDailyRate({ amount, frequency: allowance.frequency })
}

// ─────────────────────────────────────────────────────────────────────────────
// Hàng phụ cấp → "khoản này áp cho ai"
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ba trạng thái, **cố ý** không gộp thành `string | null`:
 *
 * - `everyone` — `member_id === null`: áp cho **mọi nhân sự** của tổ chức.
 * - `member` — gán cho một người, tìm được tên trong `GET /organizations/members`.
 * - `orphan` — có `member_id` nhưng **không** có trong danh sách nhân sự.
 *
 * `orphan` là trường hợp **có thật, không phải phòng xa**: `DELETE /members/:id` là
 * **xoá mềm** (từ 2026-07-30) và **không** dọn các hàng `allowances` trỏ tới nhân sự
 * đó, nên một phụ cấp của người đã nghỉ vẫn nằm trong bảng. Hiện ô trống cho nó là
 * nói với Owner rằng khoản này không thuộc về ai — trong khi thật ra nó thuộc về một
 * người vừa bị gỡ, và đó chính là thứ Owner cần biết để đi xoá.
 */
export type OrgAllowanceTarget =
  | { kind: 'everyone' }
  | { kind: 'member'; member: OrgMember }
  | { kind: 'orphan'; memberId: string }

export function resolveOrgAllowanceTarget(
  allowance: Pick<OrgAllowance, 'member_id'>,
  members: readonly OrgMember[],
): OrgAllowanceTarget {
  // 🔴 `=== null` chứ không falsy-check: chuỗi rỗng không phải "áp cho mọi người",
  // nó là dữ liệu sai và phải rơi xuống nhánh `orphan` để nhìn thấy được.
  if (allowance.member_id === null) return { kind: 'everyone' }

  const member = members.find((m) => m.id === allowance.member_id)
  return member ? { kind: 'member', member } : { kind: 'orphan', memberId: allowance.member_id }
}

/**
 * Thứ tự hiển thị: theo `sort_order` của backend, **không** nhóm lại theo người.
 *
 * Nhóm theo người nghe hợp lý hơn nhưng sẽ tạo **thứ tự thứ hai** cho cùng một
 * bảng: backend tính `sort_order` trong phạm vi **cả tổ chức** (`create_org` lấy
 * `MAX+1`), nên một hàng vừa thêm sẽ nhảy vào giữa danh sách khi nhóm lại — người
 * dùng bấm "Thêm" rồi không thấy hàng mới của mình ở đâu.
 *
 * `?? 0` cho `sort_order` thiếu: chỉ để so sánh ổn định, không phải sửa dữ liệu.
 */
export function sortOrgAllowances(items: readonly OrgAllowance[]): OrgAllowance[] {
  return [...items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
}
