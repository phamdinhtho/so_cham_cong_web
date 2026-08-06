import { NextRequest, NextResponse } from 'next/server'

/**
 * BFF proxy cho **phiên kiosk** (O24 — `../../specs/org_kiosk/` REQ-1.1).
 *
 * Phiên kiosk là phiên THIẾT BỊ (header `x-kiosk-token`), không cookie —
 * cùng họ với BFF auth: browser không bao giờ gọi backend trực tiếp
 * (quyết định kiến trúc ở `.env.example`, `API_BASE_URL` cố ý không
 * `NEXT_PUBLIC_`). Handler này chỉ chuyển tiếp nguyên trạng
 * `/bff/kiosk/<path>` → `${API_BASE_URL}/kiosk/<path>` kèm header token;
 * mọi phán xử (mã đúng/sai, PIN, quyền) là việc của backend.
 *
 * ⚠️ KHÔNG cache: bảng kiosk là trạng thái sống ("ai đang trong ca").
 */
async function forward(request: NextRequest, path: string[]): Promise<NextResponse> {
  const base = process.env.API_BASE_URL
  if (!base) {
    return NextResponse.json(
      { success: false, error: { code: 'WEB_MISCONFIGURED', message: 'Thiếu API_BASE_URL' } },
      { status: 500 },
    )
  }

  const upstream = await fetch(`${base}/kiosk/${path.join('/')}`, {
    method: request.method,
    headers: {
      'content-type': 'application/json',
      'x-kiosk-token': request.headers.get('x-kiosk-token') ?? '',
    },
    body: request.method === 'GET' ? undefined : await request.text(),
    cache: 'no-store',
  })

  const body = await upstream.text()
  return new NextResponse(body, {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  })
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await ctx.params).path)
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await ctx.params).path)
}
