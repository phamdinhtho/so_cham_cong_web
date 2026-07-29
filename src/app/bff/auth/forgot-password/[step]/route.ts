import { NextResponse, type NextRequest } from 'next/server'
import { proxyAuthRequest } from '@/lib/auth-proxy'

/**
 * 4 bước quên mật khẩu gộp vào 1 dynamic route (thay vì 4 file gần như giống
 * nhau).
 *
 * ⚠️ `step` PHẢI đi qua whitelist dưới đây. Nếu ghép thẳng `step` vào đường dẫn
 * backend thì route này thành **open proxy**: ai cũng gọi được
 * `/bff/auth/forgot-password/../../<bất kỳ endpoint backend>` kèm cookie
 * session của chính họ. Đó là lý do duy nhất whitelist tồn tại — đừng đổi thành
 * "cho qua nếu khớp regex".
 */
const ALLOWED_STEPS = new Set(['find-account', 'send-otp', 'verify-otp', 'reset-password'])

export async function POST(req: NextRequest, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params

  if (!ALLOWED_STEPS.has(step)) {
    return NextResponse.json(
      { success: false, error: { code: 'COMMON_001', message: `Unknown step: ${step}` } },
      { status: 404 },
    )
  }

  return proxyAuthRequest(req, `/auth/forgot-password/${step}`)
}
