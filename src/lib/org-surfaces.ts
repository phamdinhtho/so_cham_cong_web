/**
 * Mọi **bề mặt tổ chức** — tức mọi route dưới `(app)` — dưới dạng **khuôn route** của
 * `revalidatePath` (chưa có tiền tố `/[locale]/`).
 *
 * Sinh ra cho O29 REQ-1.4 (`specs/org_lifecycle/`): xóa hoặc rời tổ chức đổi trạng thái
 * của *mọi* trang, không riêng `/org`, nên `revalidateOrgWide()` ở
 * `app/[locale]/(app)/org/lifecycle-actions.ts` phải kê đủ.
 *
 * 🔴 **Vì sao là file riêng có test, không phải một mảng inline trong hàm.** Bản danh sách
 * trong `design.web.md` đã **lệch với repo** ngay khi được viết: nó kê `work-types` và
 * `workplaces` (hai thư mục chỉ có `actions.ts`, **không** có `page.tsx`) và **bỏ sót**
 * `org/shifts`, `org/qr/[workplaceId]`, `overview/print`, `account`.
 *
 * Cả hai chiều lệch đều **hỏng im lặng**: `revalidatePath` không ném lỗi khi đường dẫn
 * không khớp route nào, và một route bị bỏ sót chỉ biểu hiện thành *"trang hiện dữ liệu
 * cũ"* — không lỗi, `build` xanh. Một mảng inline không có gì kiểm nó; `org-surfaces.test.ts`
 * **đọc thư mục thật** và so, nên lần lệch sau làm đỏ test thay vì trôi vào production.
 *
 * ⚠️ Thêm route mới dưới `(app)` → thêm vào đây, nếu không test đỏ (cố ý).
 */
export const ORG_SURFACE_ROUTES = [
  // `/account` không hiển thị dữ liệu tổ chức nào — nhưng dải cảnh báo REQ-1.4 nằm ở
  // `(app)/layout.tsx` nên nó **có** xuất hiện ở đó. Phủ thừa một route chỉ tốn một lần
  // render lại; phủ thiếu là một giá trị cũ hiện ra như thật.
  'account',
  'activity',
  'entries',
  'notifications',
  'org',
  'org/[memberId]',
  'org/qr/[workplaceId]',
  'org/shifts',
  'overview',
  'overview/print',
  // O9 phần sau — quỹ lương kỳ + phiếu gộp (specs/org_payroll_settlement/).
  'payroll',
  'payroll/print',
  'reconcile',
  'settings',
  'slip',
] as const
