/**
 * Nhận dạng loại mã QR vừa quét bằng camera (`QrScanDialog`) —
 * `../../../specs/login_approval_via_app/design.web.md` mục "Đợt QR (bổ sung)".
 *
 * 🔴 Bản Dart tương ứng là `classifyScan` ở app (`features/qr_scan/scan_classifier.dart`): hai nơi PHẢI cho cùng
 * kết quả với cùng một chuỗi — sửa một bên thì soát bên kia.
 *
 * ⛔ Không bao giờ đi theo URL đã quét. Mã mời là một URL do người lạ có thể đưa; ta chỉ đọc tham số `code`
 * rồi tự dựng đường đi nội bộ, nên không có open redirect và host của link không được tin.
 */

export type ScannedCode =
  | { kind: 'login'; payload: string } // sccqr:login:v1:<43 ký tự base64url>
  | { kind: 'invite'; code: string } // URL …/org?code=XXXXXX, hoặc mã trần
  | { kind: 'attendance' } // SCC1.… — mã QR chấm công (O6); web không chấm công bằng camera nên nói rõ
  | { kind: 'unknown' }

/** Chặn chuỗi rác/quá khổ trước khi chạy bất kỳ regex nào. */
const MAX_LENGTH = 512

const LOGIN_RE = /^sccqr:login:v1:[A-Za-z0-9_-]{43}$/
/**
 * Mã mời: 6–8 ký tự chữ-số. Khớp `inviteCodeFromScan` của app (`^[A-Z0-9]{6,8}$` sau khi in hoa)
 * và cột `code` STRING(8) của backend.
 */
const INVITE_CODE_RE = /^[A-Za-z0-9]{6,8}$/
/** `/org` hoặc `/en/org` (locale 2 chữ cái), có thể có `/` cuối. */
const ORG_PATH_RE = /^(\/[a-z]{2})?\/org\/?$/

export function classifyScanned(raw: string): ScannedCode {
  const value = raw.trim()
  if (value === '' || value.length > MAX_LENGTH) return { kind: 'unknown' }

  if (LOGIN_RE.test(value)) return { kind: 'login', payload: value }

  if (value.startsWith('SCC1.')) return { kind: 'attendance' }

  const fromUrl = inviteCodeFromUrl(value)
  if (fromUrl) return { kind: 'invite', code: fromUrl }

  // Mã trần: người dùng có thể in/dán riêng mã 6–8 ký tự. Vô hại nếu nhận nhầm — quét chỉ ĐIỀN SẴN.
  if (INVITE_CODE_RE.test(value)) return { kind: 'invite', code: value.toUpperCase() }

  return { kind: 'unknown' }
}

function inviteCodeFromUrl(value: string): string | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (!ORG_PATH_RE.test(url.pathname)) return null
  const code = url.searchParams.get('code')
  if (!code || !INVITE_CODE_RE.test(code)) return null
  return code.toUpperCase()
}
