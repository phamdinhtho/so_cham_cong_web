/**
 * Phân tích danh sách nhân sự **dán nhiều dòng** — epic **O15**.
 *
 * Lý do O15 tồn tại (xem `docs/business_specs/organization/O15_nhap-nhan-su-hang-loat.md`): O1 chỉ
 * thêm được **từng người**, trong khi chính O1 cho chọn quy mô *"trên 50 người"*.
 * Nhập tay 50 người trong buổi đầu là rào cản adoption chí tử — đó đúng là lúc
 * người dùng **chưa thấy giá trị gì** mà đã phải bỏ 30–40 phút. Và danh sách thì
 * **đã tồn tại sẵn**: trong sổ, trong Excel, trong nhóm Zalo.
 *
 * Đây cũng là cách thực hiện ràng buộc khả dụng **K2** (*"từ cài xong tới chấm được
 * ngày đầu ≤ 2 phút"*).
 *
 * 🔴 **File thuần TS, không import React và không gọi mạng** — theo quy ước `src/lib/`.
 * Tách ra khỏi UI vì đây là phần **duy nhất có luật thật** (tách dòng, nhận diện
 * trùng); phần còn lại chỉ là bảng và nút.
 */

import type { OrgMember } from './org'

/** Vì sao dòng này không tạo được nhân sự — hoặc cần người dùng xem lại. */
export type ImportRowIssue =
  /** Không có tên sau khi trim (vd. dòng chỉ có dấu phẩy). Không tạo được. */
  | 'empty'
  /** Trùng tên với một dòng **phía trên** trong cùng lần dán. */
  | 'duplicateInPaste'
  /** Trùng tên với nhân sự **đã có** trong tổ chức. */
  | 'duplicateExisting'

export interface ImportRow {
  /** Số dòng như người dùng thấy trong ô dán, tính từ 1 — để họ tìm lại được. */
  lineNumber: number
  displayName: string
  phoneNumber: string
  /** Rỗng nghĩa là dòng sạch, tạo được ngay. */
  issues: ImportRowIssue[]
}

export interface ParsedImport {
  rows: ImportRow[]
  /** Số dòng sẽ được tạo nếu bấm xác nhận — tức không có issue `empty`. */
  creatableCount: number
  /** Có dòng nào cần người dùng để ý (trùng) không. */
  warningCount: number
}

/**
 * So tên để nhận diện trùng.
 *
 * Chuẩn hoá **có chủ đích khá mạnh**: bỏ hoa/thường, gộp khoảng trắng liên tiếp.
 * Lý do: danh sách dán ra từ Excel/Zalo hay lẫn hai dấu cách hoặc viết hoa khác
 * nhau, mà `"Nguyễn  Văn A"` và `"nguyễn văn a"` **là cùng một người** trong mắt
 * người dùng — nếu ta không gộp thì cảnh báo trùng trở nên vô dụng đúng lúc cần
 * nhất.
 *
 * ⚠️ **KHÔNG bỏ dấu tiếng Việt.** `"Hà"` và `"Ha"` có thể là hai người thật, và
 * cảnh báo sai ở đây tệ hơn không cảnh báo: nó dạy người dùng bỏ qua cảnh báo.
 */
function nameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Tách một dòng thành `tên` + `SĐT`.
 *
 * Khuôn theo spec: *"mỗi dòng 1 tên, tuỳ chọn thêm SĐT sau dấu phẩy"*. Nhận cả
 * **tab** làm dấu tách vì dán trực tiếp từ Excel ra sẽ là tab, không phải phẩy —
 * đó là đường dán phổ biến nhất và bắt người dùng sửa tay là đánh mất chính cái
 * tiện mà O15 tồn tại để đem lại.
 *
 * Chỉ tách ở dấu **đầu tiên**: phần dư nhập vào SĐT thay vì bị bỏ im lặng, để
 * người dùng thấy trên bảng xem trước mà sửa.
 */
function splitLine(line: string): { displayName: string; phoneNumber: string } {
  const at = line.search(/[,\t;]/)
  if (at === -1) return { displayName: line.trim(), phoneNumber: '' }
  return {
    displayName: line.slice(0, at).trim(),
    phoneNumber: line.slice(at + 1).trim(),
  }
}

/**
 * Phân tích toàn bộ ô dán, đối chiếu với nhân sự **đã có** để cảnh báo trùng.
 *
 * `existing` là danh sách nhân sự hiện tại của tổ chức — spec yêu cầu *"phát hiện
 * trùng tên trong lúc xem trước, cho sửa trước khi tạo"*.
 *
 * ⚠️ **Trùng là CẢNH BÁO, không phải chặn.** Hai người cùng tên là chuyện thật ở
 * tổ chức Việt Nam (hai "Nguyễn Văn Hùng" trong một tổ 20 thợ không hề lạ). Chặn
 * cứng sẽ buộc người dùng bỏ hẳn một người thật; nên ta chỉ **nói ra** và để họ
 * quyết. Chỉ dòng **không có tên** mới thật sự không tạo được.
 *
 * Dòng trắng bị **bỏ hẳn**, không thành `empty`: dán từ Excel gần như luôn có dòng
 * trắng ở cuối, và báo lỗi cho nó là báo lỗi cho thứ người dùng không cố ý làm.
 */
export function parseMemberPaste(raw: string, existing: OrgMember[]): ParsedImport {
  const existingKeys = new Set(existing.map((m) => nameKey(m.display_name)))
  const seenInPaste = new Set<string>()
  const rows: ImportRow[] = []

  raw.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return // dòng trắng: bỏ, không phải lỗi

    const { displayName, phoneNumber } = splitLine(line)
    const issues: ImportRowIssue[] = []

    if (!displayName) {
      issues.push('empty')
    } else {
      const key = nameKey(displayName)
      if (seenInPaste.has(key)) issues.push('duplicateInPaste')
      else if (existingKeys.has(key)) issues.push('duplicateExisting')
      seenInPaste.add(key)
    }

    rows.push({ lineNumber: index + 1, displayName, phoneNumber, issues })
  })

  return {
    rows,
    creatableCount: rows.filter((r) => !r.issues.includes('empty')).length,
    warningCount: rows.filter((r) => r.issues.length > 0).length,
  }
}

/** Dựng lại nội dung ô dán từ một tập dòng — dùng để **giữ lại dòng thất bại**. */
export function rowsToPaste(rows: ImportRow[]): string {
  return rows
    .map((r) => (r.phoneNumber ? `${r.displayName}, ${r.phoneNumber}` : r.displayName))
    .join('\n')
}
