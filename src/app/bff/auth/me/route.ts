import type { NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

/**
 * GET (không POST như các route auth khác) — chỉ đọc thông tin user hiện tại.
 * Dùng bởi `(app)/layout.tsx` để gác route cần đăng nhập (REQ-7).
 */
export function GET(req: NextRequest) {
  return proxyAuthRequest(req, '/auth/me')
}
