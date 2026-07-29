import type { NextRequest } from 'next/server'
import { proxyBackendRequest } from '@/lib/auth-proxy'

/**
 * `POST /contact` — form liên hệ công khai.
 * Contract: `../../../../../specs/contact/design.api.md`.
 *
 * Endpoint backend là **public** (không cần đăng nhập) nhưng vẫn đi qua BFF, ba
 * lý do đều có thật:
 *
 * 1. Rate limit của backend đếm theo `req.ip` — cần `x-forwarded-for` để đếm
 *    đúng IP từng người, nếu không thì mọi người dùng dồn vào 1 hạn mức dùng
 *    chung (REQ-3.1, đúng bài học `personal_web_app` T8).
 * 2. `API_BASE_URL` **không** có tiền tố `NEXT_PUBLIC_` → browser không biết URL
 *    backend. Gọi thẳng từ client là phải lộ nó ra.
 * 3. Cookie `access_token` được forward để `optional_auth_middleware` phía
 *    backend nhận ra người gửi nếu họ đang đăng nhập (REQ-6, REQ-7).
 *
 * Chỉ `POST` — không mở `GET`: không có gì để đọc, và một endpoint tra cứu theo
 * mã là mời người ta dò mã của người khác (xem `design.api.md` § Endpoints).
 */
export function POST(req: NextRequest) {
  return proxyBackendRequest(req, '/contact')
}
