import { NextResponse, type NextRequest } from 'next/server'

/**
 * BFF proxy cho luồng trò chuyện với trợ lý (`ai_assistant` REQ-2).
 *
 * 🔴 **Là Route Handler, không phải Server Action** — và đó là ngoại lệ có lý
 * do, không phải quên: endpoint này trả **SSE**, mà Server Action trả dữ liệu
 * về cho React chứ không trả được một luồng. Cùng hạng với
 * `bff/export/entries-csv` (một lượt tải file) và `bff/kiosk` (phiên thiết bị).
 *
 * Browser **không bao giờ** gọi thẳng backend: `API_BASE_URL` cố ý không có
 * tiền tố `NEXT_PUBLIC_`. Handler này chuyển tiếp cookie phiên y như `apiFetch`.
 *
 * ⚪ Không kiểm quyền ở đây. Backend đã gác (đăng nhập + hạn mức + trợ lý có
 * bật không); dựng thêm một tầng ở web là tạo ra chỗ thứ hai có thể lệch.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const base = process.env.API_BASE_URL
  if (!base) {
    return NextResponse.json(
      { success: false, error: { code: 'WEB_MISCONFIGURED', message: 'Thiếu API_BASE_URL' } },
      { status: 500 },
    )
  }

  const upstream = await fetch(`${base.replace(/\/$/, '')}/assistant/chat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // Nguyên chuỗi cookie gốc — cùng lý do `lib/api.ts` không dùng
      // `cookies().toString()`.
      cookie: request.headers.get('cookie') ?? '',
    },
    body: await request.text(),
    cache: 'no-store',
    // Người dùng bấm dừng -> client abort -> tín hiệu đi thẳng tới backend,
    // backend huỷ yêu cầu tới nhà cung cấp (REQ-2.1).
    signal: request.signal,
  })

  // Lỗi trả về dạng JSON như thường — chỉ nhánh thành công mới là luồng.
  if (!upstream.ok || !upstream.body) {
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: { 'content-type': 'application/json' },
    })
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      // `no-transform` là bắt buộc: một proxy nén giữa đường sẽ gom cả luồng
      // lại rồi trả một cục, tức chữ không còn hiện dần nữa.
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  })
}
