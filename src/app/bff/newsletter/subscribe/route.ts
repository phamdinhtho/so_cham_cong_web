import type { NextRequest } from 'next/server'
import { proxyBackendRequest } from '@/lib/auth-proxy'

/**
 * `POST /newsletter/subscribe` — đăng ký nhận tin.
 * Contract: `../../../../../../specs/newsletter/design.api.md`.
 *
 * Endpoint backend là **public** nhưng vẫn qua BFF, hai lý do đều có thật:
 *
 * 1. Rate limit của backend (5/giờ) đếm theo `req.ip` — cần `x-forwarded-for`,
 *    nếu không thì **mọi** người dùng dồn vào một hạn mức dùng chung và một
 *    người thử vài lần là chặn cả thế giới (bài học `personal_web_app` T8).
 * 2. `API_BASE_URL` **không** có tiền tố `NEXT_PUBLIC_` → browser không biết URL
 *    backend.
 *
 * ⚠️ Chỉ `POST`. Một `GET` đăng ký/xác nhận là quay lại đúng bẫy "con quét nạp
 * link → đổi dữ liệu" mà `design.api.md` đã loại bỏ.
 *
 * 📌 `proxyBackendRequest` forward cookie vô điều kiện. Chấp nhận được ở đây vì
 * `NewsletterController` **không có** middleware auth nào nên cookie bị bỏ qua.
 * Cái phải giữ là **backend không đọc** cookie đó — đừng thêm
 * `optional_auth_middleware` vào controller (REQ-7).
 */
export function POST(req: NextRequest) {
  return proxyBackendRequest(req, '/newsletter/subscribe')
}
