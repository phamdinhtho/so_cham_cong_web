import type { ApprovalMode, Organization, OrgRole } from './org'

/**
 * Luật duyệt công — bản đối chiếu của `can_approve_entries` phía backend
 * (`organization.permission.ts`), spec `../../specs/org_entry_approval/` REQ-3.
 *
 * Dùng để quyết **render hay không** khối "Chờ duyệt" (REQ-4.2) — bố cục,
 * không phải bảo mật: server vẫn là người giữ luật (403 `ORG_004`/`ORG_005`).
 *
 * Cùng khuôn 4 danh sách vai trò trong `org.ts` (đã có test khoá lại): sửa ở
 * đây mà backend đổi thì chỉ smoke HTTP thật bắt được — xem `org.test.ts`.
 */

/**
 * | `approval_mode` | Ai duyệt/từ chối được |
 * |---|---|
 * | `owner` | chỉ Chủ |
 * | `manager` / `auto` | Chủ + Quản lý |
 *
 * `auto` VẪN có người duyệt: bản ghi vào–ra **ngoài khung giờ ca** (O23,
 * policy `pending`) vẫn sinh ra ở chế độ đó và phải có người xử (REQ-2.2).
 * Kế toán/Nhân sự: không bao giờ, ở mọi chế độ.
 */
export function canApproveEntries(role: OrgRole, mode: ApprovalMode): boolean {
  if (mode === 'owner') return role === 'OWNER'
  return role === 'OWNER' || role === 'MANAGER'
}

/**
 * Mode hiệu lực của tổ chức — chịu được backend chưa deploy (field vắng):
 * suy từ cờ legacy `require_approval` theo đúng phép map của migration
 * (`false → auto`, `true → manager`), không bịa ra `owner`.
 */
export function effectiveApprovalMode(org: Organization): ApprovalMode {
  if (org.approval_mode) return org.approval_mode
  return org.require_approval ? 'manager' : 'auto'
}

/** Key i18n (namespace `org`) cho nhãn 3 mức — một chỗ, ba nơi dùng. */
export function approvalModeLabelKey(
  mode: ApprovalMode,
): 'approvalModeAuto' | 'approvalModeManager' | 'approvalModeOwner' {
  if (mode === 'auto') return 'approvalModeAuto'
  if (mode === 'owner') return 'approvalModeOwner'
  return 'approvalModeManager'
}
