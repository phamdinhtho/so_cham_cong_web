/**
 * **Ngày vắng bị trừ lương** của nhân sự hưởng lương tháng — O17 REQ-3
 * (`../../../specs/org_monthly_salary/`).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 KHÔNG có hàng ⇒ ĐI LÀM. Đây là điểm đảo chiều so với nhóm khoán.
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Với nhóm khoán, một ngày không có bản ghi nghĩa là *"không làm, không tiền"* — con số
 * tự đúng. Nếu áp cùng logic đó cho nhóm lương tháng thì **hôm bật tính năng, mọi kế
 * toán và bảo vệ mất sạch lương**, vì chưa ai từng chấm công cho họ. Và nó sai **âm
 * thầm**: số `0` trông y hệt một số đã tính đúng.
 *
 * Nên ở đây chỉ có **ngoại lệ** mới được ghi lại, và mỗi hàng đều **trừ lương**.
 */

export interface OrgAbsence {
  id: string
  member_id: string
  /** `yyyy-MM-dd`. */
  date: string
  /**
   * ⚠️ **Chữ tự do** — vì vậy backend chỉ trả hàng của **chính mình** cho vai Nhân sự.
   * Một dòng có thể là *"nghỉ đi khám bệnh"*; đó là thông tin cá nhân của người khác,
   * và nó lộ nhiều hơn một ô tick trên bảng chấm công dán tường.
   */
  reason: string
}

/**
 * Gom ngày vắng theo `member_id` — một `Map` dùng chung cho `/reconcile`, `/slip`,
 * `/entries`.
 *
 * Tồn tại để ba màn không mỗi màn tự `filter` một kiểu. Đếm sai số ngày vắng là **sai
 * tiền**, không phải sai hiển thị: mỗi ngày lệch bằng `lương cơ bản ÷ số ngày chuẩn`.
 */
export function groupAbsencesByMember(absences: OrgAbsence[]): Map<string, OrgAbsence[]> {
  const byMember = new Map<string, OrgAbsence[]>()
  for (const a of absences) {
    const list = byMember.get(a.member_id)
    if (list) list.push(a)
    else byMember.set(a.member_id, [a])
  }
  /*
   * Sắp theo ngày **trong** hàm, không để chỗ gọi tự lo. Danh sách này lên phiếu công
   * (chứng từ hai bên ký) nên thứ tự phải ổn định và đọc được theo thời gian.
   */
  for (const list of byMember.values()) list.sort((a, b) => a.date.localeCompare(b.date))
  return byMember
}

/**
 * Số ngày bị trừ của một người — tham số `deductedDays` của `monthlySalaryIncome()`.
 *
 * Nhận `Map` chứ không nhận mảng thô, để chỗ gọi **buộc phải** đi qua
 * `groupAbsencesByMember` một lần thay vì quét lại mảng cho từng người (N×M).
 */
export function deductedDayCount(
  byMember: Map<string, OrgAbsence[]>,
  memberId: string,
): number {
  return byMember.get(memberId)?.length ?? 0
}
