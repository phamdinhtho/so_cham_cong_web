import { NextResponse, type NextRequest } from 'next/server'
import { WEB_ERROR_CODE } from './api-types'
import { ORG_COOKIE, parseOrgId } from './org-select'

/**
 * Lớp BFF: chuyển tiếp request từ browser sang `so_cham_cong_backend`
 * (xem `docs/api-integration.md`).
 *
 * Vì sao phải có: web deploy ở origin khác backend, cookie session
 * `SameSite=strict` sẽ không bao giờ được gửi cross-origin. Đi qua Route Handler
 * này thì với browser, cookie trở thành first-party same-origin → không cần đổi
 * `AUTH_COOKIE_SAMESITE` hay thêm CSRF middleware phía backend.
 *
 * Dùng chung cho mọi route dưới `/bff/*` thay vì copy logic relay cookie ở từng
 * route — chỗ dễ sai nhất là `Set-Cookie` (xem dưới), sai 1 chỗ là đăng nhập vỡ
 * theo cách khó lần ra.
 *
 * ⚠️ Tên file vẫn là `auth-proxy.ts` vì lịch sử (ban đầu chỉ có 7 route auth),
 * nhưng nội dung **không còn riêng cho auth** — `POST /bff/contact` cũng dùng.
 * Đổi tên file được, chỉ là chưa làm để không sửa 8 dòng import đang chạy đúng.
 */

/** Header của request browser cần chuyển tiếp NGUYÊN VẸN sang backend. */
function forwardedRequestHeaders(req: NextRequest, hasBody: boolean): HeadersInit {
  const headers: Record<string, string> = {
    // Cookie phải forward: `/auth/login` đọc `device_id`,
    // `/auth/refresh-token` + `/auth/logout` đọc `refresh_token`,
    // `/auth/me` đọc `access_token`. Thiếu cái này là mọi endpoint 401.
    cookie: req.headers.get('cookie') ?? '',
  }

  // Backend lưu `user_agent` vào bảng trusted_device (xem auth.service.ts).
  // Không forward thì mọi thiết bị mang UA mặc định của Node → tính năng
  // "thiết bị đã tin cậy" gộp hết làm một, mất tác dụng bảo mật.
  const userAgent = req.headers.get('user-agent')
  if (userAgent) headers['user-agent'] = userAgent

  // ⚠️ Rate limit của backend (`login_rate_limiter`: 10 req/15 phút/IP) đếm
  // theo `req.ip`. Qua BFF thì MỌI người dùng đều đến từ 1 IP duy nhất (server
  // Next) → hạn mức biến thành hạn mức chung cho toàn bộ user, 10 lần đăng
  // nhập sai của 1 người là chặn tất cả những người khác. Forward IP thật để
  // backend đếm đúng từng người — CẦN `TRUST_PROXY=true` phía backend, xem
  // ghi chú ở tasks.md T8.
  const forwardedFor = req.headers.get('x-forwarded-for')
  if (forwardedFor) headers['x-forwarded-for'] = forwardedFor
  const realIp = req.headers.get('x-real-ip')
  if (realIp) headers['x-real-ip'] = realIp

  /*
   * Công ty đang làm việc (rbac_tenant REQ-4.2) — funnel thứ HAI, song song
   * với `api.ts#forwardedHeaders`. Cần ở đây vì route xuất CSV đi qua
   * `/bff/*` và tự gọi `/organizations/me`: thiếu header thì người thuộc
   * nhiều công ty tải về bảng công của **công ty khác**.
   *
   * `req.cookies` chứ không `next/headers`: hàm này chạy trong Route
   * Handler, có sẵn request object.
   */
  const selectedOrgId = parseOrgId(req.cookies.get(ORG_COOKIE)?.value)
  if (selectedOrgId) headers['x-organization-id'] = selectedOrgId

  if (hasBody) {
    headers['content-type'] = req.headers.get('content-type') ?? 'application/json'
  }

  return headers
}

function failure(code: string, message: string, status: number): NextResponse {
  // Giữ đúng shape `ApiFailure` của backend để client xử lý lỗi 1 kiểu duy
  // nhất (`apiErrorCode()` trong src/lib/api-errors.ts đọc được cả 2 nguồn).
  return NextResponse.json({ success: false, error: { code, message } }, { status })
}

/**
 * Chuyển tiếp một request bất kỳ từ browser sang `so_cham_cong_backend`.
 *
 * `proxyAuthRequest` là **chính hàm này**, giữ tên cũ cho 7 route
 * `/bff/auth/*` đang dùng (xem alias ở cuối file). Endpoint mới nên gọi tên
 * `proxyBackendRequest` — hàm chưa bao giờ có gì riêng của auth: nó forward 4
 * header (`cookie`, `user-agent`, `x-forwarded-for`, `x-real-ip`) và relay
 * `Set-Cookie` nếu backend có gửi. Với endpoint không set cookie (vd.
 * `POST /contact`) thì vòng lặp `getSetCookie()` chạy 0 lần — không cần nhánh
 * riêng, và cũng không nên copy hàm này ra chỗ khác chỉ để bỏ 3 dòng đó.
 *
 * Vẫn cần đi qua BFF dù endpoint là public: `API_BASE_URL` **không** có tiền tố
 * `NEXT_PUBLIC_` nên browser không biết URL backend, rate limit backend cần
 * `x-forwarded-for` để đếm đúng IP từng người, và cookie session phải được
 * forward để backend nhận ra người gửi nếu họ đang đăng nhập.
 *
 * @param backendPath đường dẫn trên backend. Route handler truyền hằng số cứng
 *   — KHÔNG lấy từ URL người dùng, tránh biến BFF thành open proxy tới backend.
 */
export async function proxyBackendRequest(
  req: NextRequest,
  backendPath: string,
): Promise<NextResponse> {
  const base = process.env.API_BASE_URL
  if (!base) {
    return failure(WEB_ERROR_CODE.MISCONFIGURED, 'Thiếu env API_BASE_URL — xem .env.example', 500)
  }

  const url = `${base.replace(/\/$/, '')}${backendPath}`
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  const body = hasBody ? await req.text() : undefined

  let backendRes: Response
  try {
    backendRes = await fetch(url, {
      method: req.method,
      headers: forwardedRequestHeaders(req, hasBody && body !== ''),
      body: body === '' ? undefined : body,
      cache: 'no-store',
      // Không để fetch tự chạy theo redirect: response 3xx kèm Set-Cookie sẽ
      // bị mất nếu bị follow ngầm.
      redirect: 'manual',
    })
  } catch {
    return failure(WEB_ERROR_CODE.NETWORK, `Không gọi được backend: ${backendPath}`, 502)
  }

  const text = await backendRes.text()
  const res = new NextResponse(text, {
    status: backendRes.status,
    headers: {
      'content-type': backendRes.headers.get('content-type') ?? 'application/json',
    },
  })

  // `Set-Cookie` có thể xuất hiện NHIỀU lần trong 1 response (login trả cùng
  // lúc access_token + refresh_token [+ device_id]). `getSetCookie()` trả mảng;
  // phải `.append` từng cái — dùng `.set` sẽ ghi đè và chỉ còn cookie cuối,
  // khiến đăng nhập "thành công" nhưng session không đầy đủ.
  for (const cookie of backendRes.headers.getSetCookie()) {
    res.headers.append('set-cookie', cookie)
  }

  return res
}

/**
 * Tên cũ, giữ lại cho 7 route `/bff/auth/*` đang dùng — cùng một hàm, không có
 * gì khác. Không xoá để tránh sửa 7 file đang chạy đúng chỉ vì đổi tên; endpoint
 * mới thì dùng `proxyBackendRequest`.
 */
export const proxyAuthRequest = proxyBackendRequest
