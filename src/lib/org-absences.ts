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
  /**
   * 🔴 F-004 (2026-09-04) — hai mốc của **chính người đó**. Bỏ qua ⇒ đếm cả
   * những ngày vắng **ngoài khoảng họ thuộc tổ chức**.
   *
   * Vì sao chuyện đó xảy ra được: guard `assert_within_membership_dates` chỉ
   * bắn lúc **TẠO** hàng vắng; `joined_at`/`left_at` sửa được sau đó. Đổi mốc
   * xong, hàng vắng cũ nằm ngoài cửa sổ mới — vừa không được lương (đã bị
   * prorate cắt), vừa **vẫn bị trừ một ngày**. Cùng một ngày tính tiền hai lần.
   *
   * Để tuỳ chọn (không bắt buộc như `memberDays`): tổ chức không quản lý mốc
   * gọi hàm này y như cũ, và kết quả không đổi.
   */
  bounds?: { joined_at?: string | null; left_at?: string | null },
): number {
  const rows = byMember.get(memberId) ?? []
  if (!bounds?.joined_at && !bounds?.left_at) return rows.length

  const from = bounds.joined_at?.slice(0, 10)
  const to = bounds.left_at?.slice(0, 10)
  return rows.filter((row) => {
    const d = row.date.slice(0, 10)
    if (from && d < from) return false
    if (to && d > to) return false
    return true
  }).length
}
