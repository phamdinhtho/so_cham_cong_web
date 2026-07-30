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
