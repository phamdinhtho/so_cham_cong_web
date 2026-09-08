import type { NextRequest } from 'next/server'
// Import TƯƠNG ĐỐI, không phải alias `@/`: vitest không có config alias nên
// một value-import qua `@/` làm cả suite của file này không nạp được. (`@/` ở
// các file khác trong `lib/` là `import type` — bị xoá lúc transform nên vô
// hại.) Đừng "dọn" lại thành `@/`.
import { routing } from '../i18n/routing'

/**
 * Đổi `refresh_token` lấy `access_token` mới, thực hiện trong `src/proxy.ts`.
 *
 * Đây là phần đã được THIẾT KẾ SẴN mà chưa ai viết: `docs/api-integration.md`
 * mục "Refresh token cho Server Component/Action" tả đúng cách làm này (khi đó
 * file còn tên `src/middleware.ts`), và `lib/api.ts` đã trỏ sang `src/proxy.ts`
 * như thể việc đó có rồi — nhưng `proxy.ts` chỉ có 4 dòng next-intl. Phát hiện
 * 2026-09-08 khi soát cổng admin: cả hai repo Next.js đều thiếu.
 *
 * ## Vì sao phải ở proxy, không phải chỗ nào khác
 *
 * Backend cấp `access_token` sống **15 phút** và `refresh_token` sống **7
 * ngày** (`utils/auth_session_cookies.ts`). Hết 15 phút, cookie `access_token`
 * biến mất khỏi trình duyệt; request kế tiếp không mang nó nữa nên backend trả
 * 401, `requireSession` đá về `/login` — trong khi refresh token 7 ngày vẫn
 * nằm đó không ai dùng. Đo bằng HTTP thật trên cổng admin 2026-09-08:
 * `/dashboard` chỉ còn `refresh_token` → `307 /login`, mà
 * `POST /bff/auth/refresh-token` với đúng cookie đó → `200` + token mới. Cơ
 * chế vẫn tốt, chỉ là chưa ai gọi.
 *
 * Không sửa được ở những chỗ tưởng là hợp lý hơn:
 * - **Server Component / `apiFetch`**: không set được cookie (đã ghi ở
 *   `lib/api.ts`), nên biết token mới cũng không lưu được.
 * - **Axios interceptor trong `lib/http.ts`**: axios chỉ phục vụ
 *   `/bff/auth/*`. Toàn bộ dữ liệu trang đi qua Server Component, không đi
 *   qua axios — thêm interceptor ở đó KHÔNG chữa được lỗi này. (Khác app
 *   Flutter: ở đó `AuthRefreshInterceptor` đúng chỗ vì MỌI lời gọi đều qua
 *   một Dio client.)
 * - `proxy.ts` là lớp duy nhất chạy trước khi render **và** set được cookie.
 *
 * ## Không nới lỏng việc thu hồi quyền
 *
 * `refresh_access_token` phía backend vẫn kiểm `revoked_at`, `expires_at`,
 * `user.is_active` và **`token_version`** — đổi mật khẩu / khoá tài khoản /
 * thu hồi role đều làm lệch `token_version` và refresh trả 401. Cộng thêm
 * `(app)/layout.tsx` đọc `/auth/me` mỗi request.
 *
 * ⚠️ `so_cham_cong_admin/src/lib/session-refresh.ts` là bản SONG SINH của file
 * này — sửa một bên thì soát bên kia. Khác nhau duy nhất là `AUTH_SEGMENTS`
 * (admin chỉ có màn `login`).
 */

export const ACCESS_COOKIE = 'access_token'
export const REFRESH_COOKIE = 'refresh_token'

/**
 * Màn hình auth — người dùng đang CHỦ ĐỘNG đăng nhập/đăng ký thì đừng lặng lẽ
 * khôi phục phiên cũ ở hậu trường, và cũng đừng đốt hạn mức
 * `auth_rate_limiter` cho một lượt xem form. Khớp `[locale]/(auth)/`.
 */
const AUTH_SEGMENTS: ReadonlySet<string> = new Set([
  'login',
  'register',
  'forgot-password',
  'verify-device',
])

/**
 * Refresh sớm bao nhiêu giây trước khi `access_token` hết hạn.
 *
 * 🔴 Vì sao không chỉ dựa vào "cookie đã biến mất": cookie có `Max-Age` bằng
 * đúng `exp` của JWT, nên hai thứ hết hạn CÙNG LÚC — chênh giờ giữa máy người
 * dùng và server để lại một khe vài giây mà trình duyệt vẫn gửi một token đã
 * chết, và request đó vẫn bị 401 → `/login`. `docs/api-integration.md` đã ghi
 * "hoặc gần hết hạn" ngay từ bản thiết kế; đây là phần đó.
 */
const RENEW_WINDOW_SECONDS = 60

/**
 * Số giây còn lại tới `exp` của một JWT; `null` nếu không đọc được.
 *
 * KHÔNG xác minh chữ ký — đó là việc của backend. Ở đây chỉ cần trả lời "có
 * nên xin token mới trước không", nên đọc `exp` là đủ. Cố ý tách thành hàm
 * thuần để test được không cần `NextRequest`.
 */
export function secondsUntilExpiry(token: string, nowMs: number): number | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const payload = parts[1]
  if (payload === undefined || payload === '') return null

  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)

  let parsed: unknown
  try {
    parsed = JSON.parse(atob(padded))
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const exp = (parsed as { exp?: unknown }).exp
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return null
  return Math.floor(exp - nowMs / 1000)
}

/**
 * Có nên xin access token mới không.
 *
 * ⚠️ Token không đọc được (`null`) thì trả `false` — CỐ Ý nghiêng về "đừng
 * gọi". Nghiêng ngược lại là một bug parse nhỏ biến thành lượt gọi backend ở
 * MỌI request, đốt sạch hạn mức 30 req/15 phút của `auth_rate_limiter`. Chọn
 * sai hướng này thì tệ nhất là quay về đúng hành vi cũ (401 → `/login`).
 */
export function needsRefresh(accessToken: string | undefined, nowMs: number): boolean {
  if (accessToken === undefined || accessToken === '') return true
  const left = secondsUntilExpiry(accessToken, nowMs)
  if (left === null) return false
  return left <= RENEW_WINDOW_SECONDS
}

export type RefreshOutcome =
  /** Token còn hạn, hoặc không có `refresh_token`, hoặc đang ở màn auth. */
  | { kind: 'skipped' }
  | { kind: 'refreshed'; accessToken: string; setCookies: string[] }
  /** Refresh token đã chết (401/403) — phải XOÁ nó, xem docblock của proxy. */
  | { kind: 'rejected' }
  /** Lỗi tạm (mạng, 5xx, thiếu env) — giữ nguyên cookie để lần sau thử lại. */
  | { kind: 'unavailable' }

/**
 * Đoạn đầu thật của đường dẫn, đã bỏ prefix locale. `localePrefix:
 * 'as-needed'` nên cùng một màn có 2 dạng URL (`/login` và `/en/login`) — so
 * chuỗi thô là bỏ sót đúng một nửa.
 */
export function firstPathSegment(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean)
  const head = parts[0]
  if (head !== undefined && (routing.locales as readonly string[]).includes(head)) {
    return parts[1] ?? ''
  }
  return head ?? ''
}

export function isAuthScreen(pathname: string): boolean {
  return AUTH_SEGMENTS.has(firstPathSegment(pathname))
}

/**
 * Giá trị của một cookie trong mảng `Set-Cookie` thô.
 *
 * 🔴 So tên phải khớp TRỌN vẹn. `raw.startsWith('access_token')` sẽ khớp cả
 * một cookie tương lai tên `access_token_v2` rồi gán sai giá trị — sai kiểu
 * im lặng, phiên vẫn "có token" nhưng token không dùng được.
 *
 * Cookie bị XOÁ tới dưới dạng `name=` (kèm `Max-Age=0`); trả `null` để nơi
 * gọi không nhầm chuỗi rỗng là một token hợp lệ.
 */
export function cookieValueFromSetCookies(
  setCookies: readonly string[],
  name: string,
): string | null {
  for (const raw of setCookies) {
    const pair = raw.split(';', 1)[0] ?? ''
    const eq = pair.indexOf('=')
    if (eq === -1) continue
    if (pair.slice(0, eq).trim() !== name) continue
    const value = pair.slice(eq + 1).trim()
    return value === '' ? null : value
  }
  return null
}

/**
 * Header chuyển tiếp sang `/auth/refresh-token` — danh sách CHO PHÉP, không
 * chép cả `request.headers` (docs Next cảnh báo đúng chỗ này).
 *
 * `cookie` là bắt buộc: backend đọc `refresh_token` từ đó. IP thật cũng bắt
 * buộc — `auth_rate_limiter` đếm 30 req/15 phút theo `req.ip`, không forward
 * thì mọi người dùng chung một hạn mức (cùng bài học đã ghi ở `auth-proxy.ts`;
 * cần `TRUST_PROXY=true` phía backend).
 *
 * CỐ Ý không gửi `user-agent`: khác `/auth/login`, `refresh_access_token`
 * không đọc UA và không ghi gì vào `trusted_device`.
 */
function forwardedHeaders(request: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {
    cookie: request.headers.get('cookie') ?? '',
  }
  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) headers['x-forwarded-for'] = forwardedFor
  const realIp = request.headers.get('x-real-ip')
  if (realIp) headers['x-real-ip'] = realIp
  return headers
}

export async function refreshSession(request: NextRequest): Promise<RefreshOutcome> {
  if (!needsRefresh(request.cookies.get(ACCESS_COOKIE)?.value, Date.now())) {
    return { kind: 'skipped' }
  }
  if (!request.cookies.has(REFRESH_COOKIE)) return { kind: 'skipped' }
  if (isAuthScreen(request.nextUrl.pathname)) return { kind: 'skipped' }

  const base = process.env.API_BASE_URL
  if (!base) return { kind: 'unavailable' }

  let response: Response
  try {
    response = await fetch(`${base.replace(/\/$/, '')}/auth/refresh-token`, {
      method: 'POST',
      headers: forwardedHeaders(request),
      cache: 'no-store',
      // Không tự đi theo 3xx: response chuyển hướng kèm `Set-Cookie` sẽ mất
      // cookie nếu bị follow ngầm (cùng lý do ở `auth-proxy.ts`).
      redirect: 'manual',
    })
  } catch {
    return { kind: 'unavailable' }
  }

  const setCookies = response.headers.getSetCookie()
  // Body không dùng, nhưng phải đọc hết — bỏ lửng là để socket treo.
  await response.text().catch(() => undefined)

  // 401/403 = refresh token không còn giá trị (revoke, hết hạn, tài khoản bị
  // khoá, `token_version` lệch). Đây là câu trả lời DỨT KHOÁT, không phải lỗi
  // tạm — phân biệt hai loại này là điều kiện để không lặp vô hạn.
  if (response.status === 401 || response.status === 403) return { kind: 'rejected' }
  if (!response.ok) return { kind: 'unavailable' }

  const accessToken = cookieValueFromSetCookies(setCookies, ACCESS_COOKIE)
  if (accessToken === null) return { kind: 'unavailable' }

  return { kind: 'refreshed', accessToken, setCookies }
}
