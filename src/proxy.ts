import createMiddleware from 'next-intl/middleware'
import type { NextRequest } from 'next/server'
import { routing } from './i18n/routing'
import { ACCESS_COOKIE, REFRESH_COOKIE, refreshSession } from './lib/session-refresh'

const handleI18n = createMiddleware(routing)

/**
 * Hai việc, theo đúng thứ tự này:
 * 1. Làm mới phiên nếu `access_token` đã (hoặc sắp) hết hạn — xem
 *    `lib/session-refresh.ts` để biết vì sao việc này chỉ làm được ở đây.
 * 2. Định tuyến locale của next-intl.
 *
 * 🔴 Vì sao patch cookie trên chính `request` TRƯỚC khi gọi `handleI18n`:
 * middleware của next-intl clone header của request (`new Headers(req.headers)`)
 * rồi trả về `NextResponse.rewrite(url, { request: { headers } })`. Đó là cơ
 * chế duy nhất đưa header sửa đổi lên tới Server Component (docs Next 16,
 * `NextResponse.next()` — `{ request: { headers } }` đi LÊN app, còn
 * `{ headers }` đi XUỐNG client). Nhờ vậy `access_token` mới tới được ngay
 * lượt render NÀY. Set cookie chỉ trên response thì lượt hiện tại vẫn 401 và
 * người dùng vẫn bị đá về `/login` một lần — đúng cái lỗi đang sửa.
 *
 * ⚠️ Thứ tự không đổi được: patch xong mới gọi `handleI18n`. Gọi trước thì nó
 * đã chụp header cũ, cookie mới không lên tới đâu.
 *
 * Chi phí: thêm 1 lượt gọi backend mỗi ~15 phút cho mỗi phiên (refresh xong
 * `access_token` sống 15 phút nên các request sau đều rơi vào nhánh `skipped`).
 * `rejected` XOÁ `refresh_token` để lượt sau không thử lại — thiếu bước này
 * là mỗi lần mở trang một lượt gọi, đốt hết hạn mức 30 req/15 phút.
 */
export default async function proxy(request: NextRequest) {
  const outcome = await refreshSession(request)

  if (outcome.kind === 'refreshed') request.cookies.set(ACCESS_COOKIE, outcome.accessToken)
  if (outcome.kind === 'rejected') request.cookies.delete(REFRESH_COOKIE)

  const response = await handleI18n(request)

  if (outcome.kind === 'refreshed') {
    // Nguyên văn `Set-Cookie` của backend — giữ đúng `Max-Age`/`HttpOnly`/
    // `SameSite`/`Domain` mà `auth_session_cookies.ts` đã tính, thay vì tự
    // dựng lại và lệch cấu hình. `.append` chứ không `.set`: một response có
    // thể mang nhiều cookie (bài học đã ghi ở `auth-proxy.ts`).
    for (const cookie of outcome.setCookies) response.headers.append('set-cookie', cookie)
  }
  if (outcome.kind === 'rejected') {
    // `Max-Age=0` là dòng CHỊU LỰC ở đây. `request.cookies.delete` phía trên
    // cũng làm rơi ra một `Set-Cookie: refresh_token=` (không có Max-Age) —
    // vô hại nhưng đó là chi tiết cài đặt của Next, đừng dựa vào nó để xoá
    // cookie phía trình duyệt.
    response.cookies.set(REFRESH_COOKIE, '', { maxAge: 0, path: '/' })
  }

  return response
}

export const config = {
  // Bỏ qua:
  // - `bff` — Route Handler auth (`src/app/bff/auth/*`). BẮT BUỘC loại trừ:
  //   next-intl sẽ thêm prefix locale thành `/vi/bff/auth/login`, một path
  //   không tồn tại → mọi lời gọi auth 404.
  // - `api` — giữ loại trừ dù hiện chưa có route nào ở đó, để sau này thêm mà
  //   không vỡ theo cùng cách.
  // - `_next`, file có phần mở rộng (asset trong public/).
  // - `privacy-policy` — URL cũ từ site tĩnh, Play Console/Search Console đã
  //   index. `next.config.ts` rewrite thẳng sang `/vi/privacy`; nếu để
  //   middleware xử lý trước, nó thêm prefix thành `/vi/privacy-policy` (không
  //   tồn tại) và rewrite kia không còn cơ hội chạy → 404.
  matcher: ['/((?!bff|api|_next|privacy-policy|.*\\..*).*)'],
}
