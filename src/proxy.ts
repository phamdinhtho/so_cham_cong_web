import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'

export default createMiddleware(routing)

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
