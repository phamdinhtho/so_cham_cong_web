import type { NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

/**
 * Zalo trên web → `POST /auth/zalo/callback` (nhận `{ code, redirect_uri }`).
 *
 * ⚠️ **KHÔNG trỏ `/auth/zalo`.** Endpoint đó nhận `access_token` và dành cho **app di
 * động** (SDK trên máy trả token trực tiếp). Luồng OAuth của Zalo cho web chỉ trả về
 * `code`, và đổi `code` sang token cần `ZALO_APP_SECRET` — secret đó cố ý **không tồn tại
 * trong repo web**. Xem `../../../../../../specs/social_login/design.web.md` § "Zalo trên
 * web" để biết 2 phương án đã bị loại và vì sao.
 *
 * Backend whitelist `redirect_uri` theo origin của `FRONTEND_DOMAIN`
 * (`AuthService.assert_allowed_redirect_uri`) — nên giá trị web gửi lên phải cùng origin,
 * nếu không sẽ nhận 400 `redirect_uri is not allowed`.
 */
export function POST(req: NextRequest) {
  return proxyAuthRequest(req, '/auth/zalo/callback')
}
