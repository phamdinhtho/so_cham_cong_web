/**
 * Shape response + lớp lỗi của `so_cham_cong_backend`.
 *
 * Tách riêng khỏi `src/lib/api.ts` có lý do: `api.ts` import `next/headers`
 * (server-only), nên bất kỳ file nào import nó cũng thành server-only. Client
 * Component (form đăng nhập/đăng ký) cần đọc `error.code` để tra copy song
 * ngữ → những type/class đó phải nằm ở file KHÔNG chạm `next/headers` như file
 * này. Đừng gộp lại.
 */

export interface PaginationMeta {
  page: number
  page_size: number
  total: number
  total_pages: number
}

export interface ApiSuccess<T> {
  success: true
  data: T
  /** Chỉ có ở endpoint phân trang — endpoint MVP hiện tại không dùng. */
  meta?: PaginationMeta
}

export interface ApiFailure {
  success: false
  error: {
    code: string
    message: string
    display_message?: string
    details?: unknown
  }
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure

/** Code tự sinh phía web cho lỗi không đến từ `ApiFailure` của backend. */
export const WEB_ERROR_CODE = {
  /** Không gọi được backend (DNS/refused/timeout), chưa có HTTP status. */
  NETWORK: 'WEB_NETWORK',
  /** Có HTTP status nhưng body không phải `ApiResponse` (vd. trang lỗi HTML). */
  MALFORMED: 'WEB_MALFORMED_RESPONSE',
  /** Thiếu cấu hình `API_BASE_URL`. */
  MISCONFIGURED: 'WEB_MISCONFIGURED',
  /**
   * Ngày chốt công ngoài 0..28 (P10). Do **Server Action tự kiểm**, không phải
   * backend trả — Server Action là endpoint thật, gọi trực tiếp được, nên không
   * dựa vào validate ở client.
   */
  INVALID_PAY_PERIOD: 'WEB_INVALID_PAY_PERIOD',
  /** Mục tiêu công ≤ 0. Cùng lý do như trên. */
  INVALID_GOAL: 'WEB_INVALID_GOAL',

  // ── Chế độ Doanh nghiệp (O1 + specs/organization_foundation) ──
  /** Tên tổ chức / tên nhân sự rỗng sau khi trim. */
  ORG_NAME_REQUIRED: 'WEB_ORG_NAME_REQUIRED',
  /** Mã mời < 6 ký tự — chặn trước khi tốn một vòng mạng. */
  ORG_CODE_TOO_SHORT: 'WEB_ORG_CODE_TOO_SHORT',
  /** Cố đặt vai trò `OWNER` qua đường đổi vai trò; phải dùng chuyển quyền Owner. */
  ORG_USE_TRANSFER: 'WEB_ORG_USE_TRANSFER',
  /** `left_at` < `joined_at`. */
  ORG_LEFT_BEFORE_JOINED: 'WEB_ORG_LEFT_BEFORE_JOINED',
  /**
   * Ngày chốt công tổ chức ngoài `0..28` (O13).
   *
   * ⚠️ Không phải "phòng thủ thừa" dù `<select>` không cho chọn sai: Server Action là
   * một endpoint HTTP thật, gọi trực tiếp được. Nhưng cũng **không thay thế** validate
   * phía server — backend có `@Min/@Max` và CHECK constraint. Mã này tồn tại để câu trả
   * lời cho người dùng là tiếng Việt giải thích được, không phải một mã lỗi thô.
   */
  ORG_PERIOD_INVALID: 'WEB_ORG_PERIOD_INVALID',
  /** O17 — chon luong thang ma khong nhap luong co ban > 0 (REQ-1.3). */
  ORG_SALARY_BASE_REQUIRED: 'WEB_ORG_SALARY_BASE_REQUIRED',
  /** O22 — chon luong theo GIO ma khong nhap don gia gio > 0 (REQ-1.1). */
  ORG_HOURLY_RATE_REQUIRED: 'WEB_ORG_HOURLY_RATE_REQUIRED',
  /**
   * O17 — danh dau vang ma khong ghi ly do (REQ-3.2).
   *
   * Ma RIENG chu khong dung lai ORG_NAME_REQUIRED: cau do noi ve TEN, va nguoi doc se
   * di tim mot o ten khong ton tai tren man hinh. Mot ma loi dung nghia la mot cau
   * nguoi dung lam theo duoc.
   */
  ORG_ABSENCE_REASON_REQUIRED: 'WEB_ORG_ABSENCE_REASON_REQUIRED',
  /**
   * O5b — mo khoa so ma khong ghi ly do (REQ-3).
   *
   * Ma RIENG chu khong dung lai `ORG_ABSENCE_REASON_REQUIRED`: cau do noi ve mot dong tru
   * luong, con day la mo khoa mot ky ke toan. Cung mot chu "ly do", hai viec khac han —
   * va nguoi doc cau sai se di tim mot o nhap khong ton tai tren man hinh dang mo.
   *
   * ⚠️ Web chan **truoc** khi gui (dialog + Server Action), khong de nguoi dung nhan 400
   * tu server sau khi da bam xac nhan.
   */
  ORG_UNLOCK_REASON_REQUIRED: 'WEB_ORG_UNLOCK_REASON_REQUIRED',
  /**
   * `org_entry_approval` REQ-3.2 — từ chối một bản ghi chờ mà không ghi lý do.
   * Mã RIÊNG, cùng lý lẽ với hai mã "lý do" ở trên: từ chối công của một người
   * là quyết định cần giải trình, và câu lỗi phải trỏ đúng ô nhập của màn duyệt.
   */
  ORG_REASON_REQUIRED: 'WEB_ORG_REASON_REQUIRED',
  /**
   * `navigator.clipboard` không dùng được — nó là **secure-context only**, nên trên
   * HTTP thuần (vd. mở bằng IP trong mạng nội bộ) nó không tồn tại.
   *
   * ⚠️ Không chặn việc: mã mời vẫn hiện dạng chữ ngay cạnh nút nên người dùng
   * chọn-copy tay được. Copy của mã này phải nói vậy, không được nói "thử lại".
   */
  CLIPBOARD_BLOCKED: 'WEB_CLIPBOARD_BLOCKED',
} as const

/**
 * Lỗi từ 1 lượt gọi backend. `code` là thứ UI dùng để tra copy song ngữ
 * (xem `src/lib/api-errors.ts`) — KHÔNG hiển thị `message` thô cho người
 * dùng, nó là text kỹ thuật của backend, không có bản dịch.
 */
export class ApiError extends Error {
  readonly code: string
  /** HTTP status, `0` nếu request chưa tới được server. */
  readonly status: number
  readonly details?: unknown

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}
