import { headers } from 'next/headers'
import { ApiError, WEB_ERROR_CODE, type ApiResponse } from './api-types'

/**
 * Gọi `so_cham_cong_backend` từ Server Component / Server Action.
 *
 * CHỈ dùng được server-side — không cần `import 'server-only'` vì bản thân
 * `next/headers` đã làm build fail nếu file này bị import vào Client
 * Component. Client Component gọi auth qua `src/lib/http.ts` (axios →
 * Route Handler `/bff/auth/*`), xem `docs/api-integration.md`.
 *
 * Type/class dùng chung với client (`ApiError`, `ApiResponse`, ...) nằm ở
 * `./api-types` — import từ đó, không import từ file này.
 */

function baseUrl(): string {
  const url = process.env.API_BASE_URL
  if (!url) {
    // Fail rõ ràng thay vì fetch tới "undefined/entries" rồi báo lỗi khó hiểu.
    throw new ApiError(WEB_ERROR_CODE.MISCONFIGURED, 'Thiếu env API_BASE_URL — xem .env.example', 0)
  }
  return url.replace(/\/$/, '')
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** Body dạng object, tự `JSON.stringify` — không truyền string đã stringify. */
  body?: unknown
}

/**
 * Next.js điều khiển luồng bằng cách THROW error đặc biệt: `redirect()`,
 * `notFound()`, và cả tín hiệu "route này phải render động"
 * (`DynamicServerError`, phát ra khi `headers()` được gọi trong lúc Next đang
 * thử prerender). Chúng đều mang `digest` dạng string.
 *
 * Bọc chúng vào `ApiError` là chặn cơ chế của framework: `redirect` im lặng
 * không chạy, còn route đáng lẽ dynamic thì build fail với lỗi "không gọi được
 * backend" hoàn toàn sai hướng (đã gặp thật khi build trang `/work-types`).
 * Nên `catch` ở dưới phải cho những error này đi tiếp.
 */
function isNextControlFlowError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'digest' in error &&
    typeof (error as { digest?: unknown }).digest === 'string'
  )
}

/**
 * Chuyển tiếp cookie của request hiện tại sang backend.
 *
 * Đọc header `cookie` gốc (nguyên chuỗi) — KHÔNG dùng `cookies().toString()`:
 * `cookies()` trả `ReadonlyRequestCookies`, `.toString()` của nó không ra
 * đúng format header `Cookie:` nên sẽ forward sai mà không báo lỗi (backend
 * trả 401 không rõ nguyên nhân).
 */
async function forwardedCookie(): Promise<string> {
  return (await headers()).get('cookie') ?? ''
}

/**
 * Gọi backend, trả về `data` đã unwrap khỏi `ApiResponse`.
 *
 * Ném `ApiError` cho MỌI trường hợp không thành công (lỗi mạng, body sai
 * shape, `success: false`) — nơi gọi chỉ cần `try/catch` 1 kiểu lỗi duy nhất.
 *
 * `cache: 'no-store'` là bắt buộc, không phải tối ưu: dữ liệu ở đây gắn với
 * từng user (cookie session), cache lại giữa các request sẽ khiến user này
 * thấy dữ liệu của user khác.
 *
 * 401 do access token hết hạn (15 phút) KHÔNG tự refresh ở đây — Server
 * Component không được set cookie nên không thể lưu token mới. Việc refresh
 * chủ động làm ở `src/proxy.ts`, xem `docs/api-integration.md` mục
 * "Refresh token cho Server Component/Action".
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body } = options
  const url = `${baseUrl()}${path.startsWith('/') ? path : `/${path}`}`

  let res: Response
  try {
    res = await fetch(url, {
      method,
      cache: 'no-store',
      headers: {
        cookie: await forwardedCookie(),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch (cause) {
    if (isNextControlFlowError(cause)) throw cause
    throw new ApiError(WEB_ERROR_CODE.NETWORK, `Không gọi được backend: ${method} ${url}`, 0, cause)
  }

  let parsed: unknown
  try {
    parsed = await res.json()
  } catch {
    // Có status nhưng body không phải JSON — thường là trang lỗi HTML của
    // proxy/gateway. Giữ status thật để nơi gọi phân biệt được 401 vs 500.
    throw new ApiError(
      WEB_ERROR_CODE.MALFORMED,
      `Response không phải JSON: ${method} ${url} (HTTP ${res.status})`,
      res.status,
    )
  }

  if (typeof parsed !== 'object' || parsed === null || !('success' in parsed)) {
    throw new ApiError(
      WEB_ERROR_CODE.MALFORMED,
      `Response không đúng shape ApiResponse: ${method} ${url} (HTTP ${res.status})`,
      res.status,
    )
  }

  const payload = parsed as ApiResponse<T>
  if (!payload.success) {
    throw new ApiError(payload.error.code, payload.error.message, res.status, payload.error.details)
  }

  return payload.data
}
