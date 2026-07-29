import type { NextRequest } from 'next/server'
import { proxyBackendRequest } from '@/lib/auth-proxy'

/**
 * `POST /newsletter/confirm` — xác nhận đăng ký bằng token trong thư.
 * Contract: `../../../../../../specs/newsletter/design.api.md`.
 *
 * Qua BFF vì `API_BASE_URL` không có tiền tố `NEXT_PUBLIC_` → browser không biết
 * URL backend.
 *
 * ⚠️ Chỉ `POST`, **không** export `GET`. Nhiều máy chủ thư và phần mềm bảo mật
 * tự nạp trước mọi link trong thư để quét; một `GET` xác nhận sẽ tự xác nhận
 * thay người dùng và phá luôn ý nghĩa của double opt-in.
 */
export function POST(req: NextRequest) {
  return proxyBackendRequest(req, '/newsletter/confirm')
}
