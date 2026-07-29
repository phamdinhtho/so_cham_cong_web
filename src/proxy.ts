import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'

export default createMiddleware(routing)

export const config = {
  // Bỏ qua /api, file tĩnh trong public/, asset nội bộ Next, và /privacy-policy
  // (URL cũ từ site tĩnh, Play Console/Search Console đã index — next.config.ts
  // tự rewrite thẳng sang /vi/privacy; nếu để middleware này xử lý trước, nó sẽ
  // tự thêm prefix locale thành /vi/privacy-policy, một path không tồn tại, và
  // rewrite trong next.config.ts không còn cơ hội chạy nữa → 404).
  matcher: ['/((?!api|_next|privacy-policy|.*\\..*).*)'],
}
