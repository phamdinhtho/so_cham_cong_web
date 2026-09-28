import type { NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

/** GET — hỏi công tắc khẩn cấp `QR_LOGIN_MODE` để quyết định có hiện nút "Đăng nhập bằng mã QR" hay không. */
export function GET(req: NextRequest) {
  return proxyAuthRequest(req, '/qr-logins/availability')
}
