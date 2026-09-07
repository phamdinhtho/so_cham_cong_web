import type { NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

export function POST(req: NextRequest) {
  return proxyAuthRequest(req, '/login-approvals/fallback-email')
}
