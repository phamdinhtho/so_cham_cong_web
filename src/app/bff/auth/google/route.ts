import type { NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

/**
 * `POST /auth/google` — nhận `{ id_token }`, backend tự xác minh chữ ký/`iss`/`exp`/`aud`.
 * Contract: `../../../../../../specs/social_login/design.api.md`.
 *
 * Dùng `proxyAuthRequest` (không phải `proxyBackendRequest`) vì đúng nghĩa ở đây: endpoint
 * này **trả `Set-Cookie`**, và relay cookie chính là REQ-10.1 — session của người dùng được
 * cấp bằng cách đó.
 */
export function POST(req: NextRequest) {
  return proxyAuthRequest(req, '/auth/google')
}
