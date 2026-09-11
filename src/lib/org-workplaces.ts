import { isOwner, type BusinessType, type OrgRole } from './org'

/**
 * **Công trình / địa điểm cấp tổ chức** — O12, spec `../../../specs/org_workplaces/`.
 *
 * Cùng bảng `workplaces` với "Nơi làm việc" của chế độ Cá nhân (P9), chỉ khác cột chủ
 * sở hữu: cá nhân dùng `user_id`, tổ chức dùng `organization_id`. Backend enforce bằng
 * CHECK `chk_workplaces_owner` — **không bao giờ** cả hai.
 *
 * 🔴 Cờ `orgV2Enabled()` đã bị xoá 2026-08-03 — KHÔNG còn cửa chặn nào trước các
 * endpoint ở đây, và rủi ro cũ vẫn nguyên: backend **đang chạy** mà chưa deploy A5 sẽ
 * trả **200 OK kèm công trình CÁ NHÂN** của người gọi — không phải 400, không phải 404.
 * Đây là suy giảm **nguy hiểm** và **im lặng**, khác hẳn O13/O17 nơi vắng field chỉ dẫn
 * tới mặc định cũ. Đánh đổi đã chấp nhận khi xoá cờ; gặp nó thì deploy backend, đừng
 * dựng lại một cờ thứ hai (xem CLAUDE.md của repo).
 */

export interface OrgWorkplace {
  id: string
  /** Luôn `null` ở phạm vi tổ chức — cột chủ sở hữu là `organization_id`. */
  user_id: string | null
  organization_id: string
  name: string
  /**
   * ARGB int — **BIGINT** ở Postgres, nên `pg` có thể trả về **chuỗi**. Dùng
   * `argbToNumber()` của `org-catalog.ts` trước mọi phép tính, đừng tự `Number()`.
   */
  color_value: number | string
  note: string | null
  /**
   * O6a (`org_gps_clock` REQ-1) — toạ độ + bán kính điểm chấm công. CẢ BA
   * cùng có hoặc cùng `null` (CHECK ở DB). `undefined` = backend chưa deploy
   * O6a — UI đọc bằng `!= null`, không phân biệt hai trường hợp.
   */
  latitude?: number | null
  longitude?: number | null
  radius_m?: number | null
  /** Đã lưu trữ — vẫn trả về vì bản ghi công cũ còn trỏ tới. */
  is_archived: boolean
  sort_order: number
  /**
   * `org_branches` REQ-3 — ngày nghỉ tuần **riêng** của chi nhánh, ISO weekday 1..7.
   *
   * 🔴 Ba giá trị, ba nghĩa — đừng coi `null` và `[]` là một:
   *   `null` = chưa cấu hình → **không thêm** ngày nghỉ nào (REQ-5.2.2)
   *   `[]`   = Chủ cố ý đặt chi nhánh này không nghỉ ngày nào
   *   `[1]`  = nghỉ Thứ Hai
   *
   * `undefined` = backend chưa deploy `org_branches`. Web deploy **độc lập** với
   * backend nên trường hợp này có thật, cùng lý do đã ghi ở `business_type?`.
   */
  weekly_rest_days?: number[] | null
  /**
   * `org_branches` REQ-4 — ca nào áp cho chi nhánh này.
   *
   * 🔴 **Rỗng = MỌI ca đều áp dụng** (REQ-4.2), không phải "không ca nào". Đọc mảng này
   * rồi kết luận chi nhánh không có ca nào là làm nhân viên không chấm được công.
   */
  work_type_ids?: string[]
  /**
   * `org_branches` REQ-16 (đợt 2) — số nhân sự **chưa nghỉ việc** đang gán vào chi
   * nhánh này.
   *
   * 🔴 `undefined` và `0` là **hai ca khác nhau**: `undefined` = backend chưa deploy
   * ⇒ không render gì; `0` = chi nhánh thật sự chưa có ai ⇒ hiện *"chưa có ai"*.
   * Gộp bằng `?? 0` là hiện "chưa có ai" cho mọi chi nhánh ngay hôm deploy web trước
   * backend.
   */
  member_count?: number
}

/** Kết quả `DELETE /workplaces/:id?scope=org` — cùng khuôn `OrgWorkTypeDeleteOutcome`. */
export interface OrgWorkplaceDeleteOutcome {
  archived: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Quyền — GƯƠNG của backend, chỉ dùng để BỐ CỤC
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 🔴 **MỌI vai đọc được, kể cả `MANAGER`.**
 *
 * Đây là hàm quyền **đầu tiên** của chế độ Tổ chức mà Quản lý được `true` — mọi hàm
 * trước nó (`canSeeMoney`, `canReadOrgRates`, `canReadOrgAllowances`) đều loại vai này.
 *
 * ⛔ **Đừng "dọn cho gọn" bằng `canSeeMoney(role)`.** Tên công trình **không phải trường
 * tiền**, và Quản lý *cần* nó để chấm công đúng ngữ cảnh. Thay bằng `canSeeMoney` sẽ
 * **ẩn oan** cả khối khỏi đúng người dùng nó nhiều nhất — và backend vẫn trả 200, nên
 * không có gì kêu. Đó chính là cái bẫy `org-rates.test.ts` đã ghi lại ở chiều ngược lại.
 *
 * Viết ra tường minh dù thân hàm là `true` để nơi gọi không tự suy — và để `org.test.ts`
 * có thứ khoá lại.
 */
const ROLES_THAT_CANNOT_READ_WORKPLACES: readonly OrgRole[] = []

export function canReadOrgWorkplaces(role: OrgRole): boolean {
  return !ROLES_THAT_CANNOT_READ_WORKPLACES.includes(role)
}

/** Ghi: **chỉ Chủ** (REQ-1.1). Kế toán thấy đủ tiền nhưng không sửa danh mục. */
export function canWriteOrgWorkplaces(role: OrgRole): boolean {
  return isOwner(role)
}

/**
 * Mở màn hiện mã QR chấm công của một điểm làm việc — **Chủ và Quản lý**.
 *
 * 🔴 Tách khỏi [canWriteOrgWorkplaces] ngày 08/09. Trước đó lối vào duy nhất tới
 * `/org/qr/[workplaceId]` trong cả sản phẩm nằm trong khối `canWrite` = `isOwner`,
 * nên **Quản lý không có nút nào để bấm** dù backend đã cấp quyền cho họ
 * (`assert_can_manage_members` trong `workplace.service.ts#get_qr_token`) và chính
 * trang đó cũng cho họ vào (`org/qr/[workplaceId]/page.tsx`). Đúng vai mà
 * `org_qr_clock` REQ-2.1 viện dẫn để cấp quyền — *"Quản lý là người ở hiện
 * trường"* — lại là vai không có đường vào.
 *
 * ⚠️ Xem mã ≠ đổi mã. Xoay lại secret vẫn **chỉ Chủ** (`assert_owner` ở
 * `rotate_qr_secret`), và trang tự gate việc đó bằng `canRotate`.
 *
 * 🔴 **Tham số thứ hai thêm 2026-09-11** (`org_qr_clock` REQ-8, đợt 2): Chủ uỷ
 * quyền được cho **một nhân sự cụ thể** (tổ trưởng ca) mở màn mã —
 * `organization_members.can_display_qr`. Chốt Q-B: cờ trên nhân sự, **không**
 * thêm vai thứ năm.
 *
 * ⚠️ Phải truyền cờ ở **cả hai** chỗ dùng (`OrgWorkplaceManager` + gate của
 * `org/qr/[workplaceId]/page.tsx`). Bỏ sót một chỗ là lặp lại đúng bẫy 08/09:
 * backend cấp quyền mà UI không có đường vào — chỉ khác vai.
 */
export function canDisplayOrgQr(role: OrgRole, canDisplayQr = false): boolean {
  return isOwner(role) || role === 'MANAGER' || canDisplayQr === true
}

// ─────────────────────────────────────────────────────────────────────────────
// Sắp xếp & lọc
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Thứ tự hiển thị: công trình **đang hoạt động** trước, đã lưu trữ xuống cuối; trong
 * mỗi nhóm thì theo `sort_order`.
 *
 * Trả mảng **mới** (`[...items]`) vì `Array.prototype.sort` sửa **tại chỗ** — sort thẳng
 * props là sửa dữ liệu của Server Component, và React sẽ không thấy thay đổi ở lần render
 * sau. Cùng lý do đã ghi ở `sortOrgWorkTypes`.
 */
export function sortOrgWorkplaces(items: readonly OrgWorkplace[]): OrgWorkplace[] {
  return [...items].sort(
    (a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort_order - b.sort_order,
  )
}

/**
 * Danh sách cho **ô chọn khi chấm công** — bỏ hàng đã lưu trữ.
 *
 * 🔴 Lọc ở **client**, cố ý: endpoint trả cả hàng `is_archived` vì bản ghi công cũ còn
 * trỏ tới chúng. Lọc ở server thì bảng công tháng trước hiện "công trình không tồn tại"
 * — mất nhãn của dữ liệu đã chốt.
 *
 * ⚠️ **Chỉ dùng cho ô CHỌN, không dùng cho BỘ LỌC.** Bộ lọc phải giữ hàng đã lưu trữ,
 * nếu không người dùng mất đường tra lại công trình đã đóng.
 */
export function activeOrgWorkplaces(items: readonly OrgWorkplace[]): OrgWorkplace[] {
  return items.filter((item) => !item.is_archived)
}

// ─────────────────────────────────────────────────────────────────────────────
// org_branches — chiều chi nhánh: khi nào hiện, và gọi nó là gì
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `org_branches` REQ-2 — chiều chi nhánh chỉ tồn tại từ **2 chi nhánh chưa lưu trữ**
 * trở lên.
 *
 * 🔴 **Đây là một hàm, không phải một điều kiện để chép ở 4 trang.** Điều kiện cũ ở
 * `/overview` là `workplaces.length > 0` — tức **một** chi nhánh cũng hiện bộ lọc, và đó
 * là vi phạm REQ-2 (*"dưới 2 chi nhánh thì ẩn hoàn toàn"*). Chỉ cần một trang tự đếm sai
 * là chữ "chi nhánh" rò ra với tổ chức một điểm, và không có gì cảnh báo.
 *
 * ⚠️ Đếm **chưa lưu trữ**: hai chi nhánh mà một cái đã đóng cửa thì doanh nghiệp đang
 * vận hành **một** điểm, và K2 (*"≤ 2 phút tới ngày chấm đầu"*) không cho phép bắt họ
 * đi qua một bộ chọn một lựa chọn.
 */
export function hasBranches(items: readonly OrgWorkplace[]): boolean {
  return items.filter((item) => !item.is_archived).length >= 2
}

/**
 * `org_branches` REQ-1 (K7) — khoá i18n của **chữ trên màn hình**, theo loại hình
 * kinh doanh (O32). Dữ liệu là **một** thực thể; chỉ chữ đổi.
 *
 * Khoá nằm trong namespace `orgWorkplace` — namespace đó đã ở trong `clientMessages`
 * nên cả Server lẫn Client Component đọc được.
 *
 * 🔴 **`check:messages` KHÔNG nhìn thấy được `t(BRANCH_LABEL_KEY[type])`** vì khoá là
 * biến, không phải chuỗi literal ở chỗ gọi. Phần bù là `org-workplaces.test.ts`: nó
 * khẳng định mọi giá trị `BUSINESS_TYPES` map sang một khoá **có mặt ở cả `vi.json` và
 * `en.json`**. Không có test đó thì thêm loại hình thứ 9 sẽ ra *"message not found"*
 * **lúc chạy**, đúng lớp lỗi mà `build` xanh không bắt được.
 */
export const BRANCH_LABEL_KEY: Record<BusinessType, string> = {
  CAFE: 'labelBranch',
  RESTAURANT: 'labelBranch',
  RETAIL: 'labelBranch',
  SERVICE: 'labelBranch',
  CONSTRUCTION: 'labelSite',
  MANUFACTURING: 'labelWorkshop',
  TRANSPORT: 'labelDepot',
  OTHER: 'labelNeutral',
}

/**
 * Khoá nhãn cho một tổ chức. `null`/`undefined` → nhãn trung tính.
 *
 * 📌 `business_type` là `BusinessType | null | undefined`: `null` = tổ chức tạo **trước**
 * O32, `undefined` = backend chưa deploy O32. Cả hai rơi vào nhãn trung tính — và
 * **không** được viết `?? 'OTHER'` (luật của `src/lib/org.ts`).
 */
export function branchLabelKey(businessType: BusinessType | null | undefined): string {
  return businessType ? BRANCH_LABEL_KEY[businessType] : 'labelNeutral'
}

/**
 * `org_branches` REQ-4.1 — lọc loại công theo chi nhánh đang chọn.
 *
 * 🔴 **Hai đường vào đều KHÔNG lọc**, và cả hai là luật nghiệp vụ:
 *   - chi nhánh chưa cấu hình (`work_type_ids` rỗng/vắng) → mọi ca áp dụng (REQ-4.2)
 *   - lọc ra **rỗng** → **bỏ lọc**, hiện đủ
 *
 * Lý do đường thứ hai: một cấu hình sai sẽ chặn ghi công, và *"mất công là mất tiền của
 * người lao động"*. Cùng luật với app và với máy chủ (máy chủ **không** từ chối cặp
 * ngoài cấu hình) — ba nơi, một luật.
 */
export function workTypesForBranch<T extends { id: string }>(
  workTypes: readonly T[],
  branch: OrgWorkplace | null | undefined,
): T[] {
  const allowed = branch?.work_type_ids
  if (!allowed || allowed.length === 0) return [...workTypes]
  const filtered = workTypes.filter((wt) => allowed.includes(wt.id))
  return filtered.length > 0 ? filtered : [...workTypes]
}

// ─────────────────────────────────────────────────────────────────────────────
// Bộ lọc bảng công
// ─────────────────────────────────────────────────────────────────────────────

export interface WorkplaceFilterOption {
  /**
   * `null` = nhóm **"chưa gán công trình"**.
   *
   * 🔴 Khoá là `null`, **không** phải `''`. Chuỗi rỗng là một `workplace_id` hợp lệ về
   * mặt kiểu, nên dùng nó làm khoá canh sentinel là trộn "chưa gán" với một id thật.
   */
  workplaceId: string | null
  /** `null` với nhóm "chưa gán" — nơi gọi tự lấy chuỗi i18n. */
  workplace: OrgWorkplace | null
  /** Số bản ghi thuộc nhóm này trong tập đang xét. */
  count: number
}

/**
 * Sinh option cho bộ lọc bảng công theo công trình — REQ-3.1.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 Nhóm "chưa gán công trình" là một option RIÊNG, không gộp vào đâu cả
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Với OQ-3 đã chốt (*chấm công **không** bắt buộc chọn công trình*), nhóm `null` là nhóm
 * **đông nhất** trong nhiều tháng đầu: **mọi** bản ghi tạo trước spec này đều nằm đó.
 * Gộp nó vào một công trình nào đó, hoặc bỏ nó đi, là làm phần lớn dữ liệu **biến mất**
 * khỏi màn hình đã lọc — và người dùng không có cách nào biết.
 *
 * 📌 Chỉ trả nhóm `null` khi nó **thật sự có bản ghi**. Một tổ chức đã gán hết thì không
 * cần thấy một dòng "chưa gán: 0".
 *
 * ⚠️ **Giữ cả công trình đã lưu trữ** — khác `activeOrgWorkplaces`. Bản ghi công cũ vẫn
 * trỏ tới chúng, và bộ lọc là chỗ người dùng đi tìm chính những thứ đã đóng.
 */
export function workplaceFilterOptions(
  workplaces: readonly OrgWorkplace[],
  entries: readonly { workplace_id: string | null }[],
): WorkplaceFilterOption[] {
  const counts = new Map<string | null, number>()
  for (const entry of entries) {
    // `?? null` chuẩn hoá `undefined` (field vắng) về cùng một khoá với `null`.
    const key = entry.workplace_id ?? null
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  const options: WorkplaceFilterOption[] = sortOrgWorkplaces(workplaces).map((workplace) => ({
    workplaceId: workplace.id,
    workplace,
    count: counts.get(workplace.id) ?? 0,
  }))

  const unassigned = counts.get(null) ?? 0
  if (unassigned > 0) {
    options.push({ workplaceId: null, workplace: null, count: unassigned })
  }

  return options
}

/**
 * Lọc bản ghi theo lựa chọn của bộ lọc.
 *
 * `undefined` = "tất cả" (mặc định, REQ-3). `null` = nhóm chưa gán.
 *
 * 🔴 Ba trạng thái, **không** rút thành hai: nếu gộp "tất cả" với "chưa gán" thì chọn
 * nhóm chưa gán sẽ hiện **toàn bộ** bảng — sai một cách trông rất giống đúng.
 */
export function filterEntriesByWorkplace<T extends { workplace_id: string | null }>(
  entries: readonly T[],
  selected: string | null | undefined,
): T[] {
  if (selected === undefined) return [...entries]
  return entries.filter((entry) => (entry.workplace_id ?? null) === selected)
}
