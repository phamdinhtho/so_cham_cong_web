import type { NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

/** Tạo mã QR đăng nhập — công khai, chưa có phiên. Client gửi body `{}` (body rỗng thì proxy không gắn content-type). */
export function POST(req: NextRequest) {
  return proxyAuthRequest(req, '/qr-logins')
}
