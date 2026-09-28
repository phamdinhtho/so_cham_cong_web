import type { NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

/** Đổi mã đã duyệt lấy phiên — backend cấp 3 cookie, `auth-proxy` relay từng cái bằng `.append`. */
export function POST(req: NextRequest) {
  return proxyAuthRequest(req, '/qr-logins/claim')
}
