# API Integration

Chưa có dòng code nào gọi `so_cham_cong_backend` trong repo này hôm nay —
tài liệu này ghi lại **shape thật** của backend (đọc trực tiếp từ
`so_cham_cong_backend/src/`, không suy đoán) để feature đầu tiên gọi API
(giai đoạn 2) không phải dò lại từ đầu, và phần "Proxy dự kiến"/"Fetch
wrapper dự kiến" ở cuối là minh hoạ hình dạng, **chưa implement**.

## Kiến trúc gọi API — BFF chỉ cho auth + endpoint tổng hợp (đã chốt)

Web app deploy ở **origin khác** `so_cham_cong_backend` (khác domain gốc,
không phải subdomain cùng site) — đã xác nhận. Nhưng **không phải mọi**
request đều đi qua 1 lớp BFF pass-through chung — đó sẽ chỉ là dựng lại
`so_cham_cong_backend` lần 2 không lý do. BFF (Route Handler/Server Action
ở Next.js) chỉ tồn tại cho 2 nhóm việc thật sự cần 1 tầng trung gian:

1. **Auth** — vì cần relay `Set-Cookie` chính xác giữa backend và browser
   (xem dưới), và vài luồng (redirect OAuth Google/Zalo, link trong email
   xác minh/quên mật khẩu) cần 1 HTTP endpoint thật để redirect/click vào
   — không thể là Server Action (Server Action không có URL để trỏ tới).
2. **Endpoint tổng hợp** (aggregation) — 1 view web cần dữ liệu ghép từ
   ≥2 backend call (ví dụ dashboard tổng hợp entry+allowance+stats trong 1
   round-trip) — đây mới là nghĩa đúng của "BFF": tầng thích nghi cho nhu
   cầu riêng của web, không tồn tại 1:1 trên backend, không phải chuyển
   tiếp nguyên trạng.

**Phần còn lại — đọc/ghi dữ liệu bình thường (entry, work type, allowance,
...) — KHÔNG qua BFF.** Server Component (đọc) và Server Action (ghi) đã
chạy server-side sẵn, tự gọi thẳng `so_cham_cong_backend` (server-to-server,
tự forward cookie đọc từ `next/headers headers()`), không cần thêm 1 hop
Route Handler trung gian chỉ để chuyển tiếp nguyên trạng — hop đó không
giải quyết gì thêm vì Server Component/Action không phải browser, không bị
giới hạn same-origin/CORS.

Riêng nhóm **auth**, luồng vẫn là:

```
browser → (same-origin) Next.js Route Handler /bff/auth/*  → (server-to-server) so_cham_cong_backend /auth/*
        ←  Set-Cookie relay lại thành cookie của web        ←  Set-Cookie gốc
```

Vì sao relay cookie qua Route Handler riêng cho auth, thay vì để browser
gọi thẳng backend + đổi `SameSite=none`:

- Cookie session backend trả về (`Set-Cookie`) được Next.js relay lại
  browser trong response của **chính nó** — với browser, cookie này trở
  thành first-party, same-origin. Không cần `SameSite=none`, không cần
  đổi `AUTH_COOKIE_SAMESITE`/`FRONTEND_DOMAIN` ở backend, **không cần sửa gì
  ở backend cả**.
- Không phụ thuộc cookie cross-site — tránh được rủi ro Safari ITP/Chrome
  đang dần siết cookie bên thứ ba, thứ mà hướng `SameSite=none` sẽ dính
  phải về lâu dài.
- CORS (`FRONTEND_DOMAIN`) trên backend trở thành không liên quan tới web
  nữa — chặng browser↔Next.js không qua CORS (cùng origin), chặng
  Next.js↔backend là server-to-server (CORS là cơ chế của browser, không
  áp dụng). Có thể để nguyên hoặc sau này siết chặt hơn, không phải thứ
  web cần backend đổi.

**Đảo lại kết luận trước đó**: mục "CSRF chưa có, backend phải vá trước"
(từng ghi ở đây) **không còn là điều kiện chặn** cho riêng vấn đề
cross-origin này — với BFF, cookie mà browser giữ là first-party
same-origin với chính Next.js, `SameSite=strict` (mặc định) hoạt động
đúng như 1 app monolith thông thường, CSRF classic (dựa vào browser tự
gắn cookie cross-site) không áp dụng ở chặng đó. Việc backend chưa có
CSRF middleware vẫn là 1 thiếu sót độc lập (chỉ thật sự cần nếu sau này có
client browser khác gọi backend trực tiếp) — không chặn feature web hiện
tại.

### Route Handler cho auth — hình dạng dự kiến (chưa implement)

1 Route Handler theo route auth thật (không phải catch-all chung), forward
sang backend kèm relay cookie 2 chiều — ví dụ `POST /auth/login`:

```ts
// src/app/bff/auth/login/route.ts (CHƯA TỒN TẠI — viết khi feature đầu
// tiên cần, theo design.api.md, không copy nguyên khối này)
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  const backendRes = await fetch(`${process.env.API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: await req.text(),
  })

  const res = new NextResponse(await backendRes.text(), { status: backendRes.status })
  for (const cookie of backendRes.headers.getSetCookie()) res.headers.append('set-cookie', cookie)
  return res
}
```

`Headers.getSetCookie()` (Node/undici — runtime Next.js dùng) trả về mảng
vì `Set-Cookie` có thể lặp lại nhiều header; dùng `.append`, không
`.set`, để không mất cookie thứ 2 (`access_token` + `refresh_token` set
cùng lúc khi login). 1 route riêng cho mỗi endpoint auth cần dùng (login,
register, refresh-token, logout, verify-device, forgot-password/*), không
phải 1 catch-all — số lượng nhỏ (≤10 route), không đáng đánh đổi tính rõ
ràng lấy tổng quát hoá.

### Server Component/Server Action — đọc/ghi dữ liệu thường (không qua BFF)

```ts
// ví dụ Server Component đọc danh sách entry — minh hoạ, chưa implement
import { headers } from 'next/headers'

async function getEntries() {
  const cookie = (await headers()).get('cookie') ?? '' // cookies()/headers() là async từ Next 15+ — phải await
  const res = await fetch(`${process.env.API_BASE_URL}/attendance/entries`, {
    headers: { cookie },
  })
  const body = await res.json() // ApiResponse<Entry[]>
  if (!body.success) throw new ApiError(body.error)
  return body.data
}
```

Đọc cookie qua `headers().get('cookie')` (header gốc, nguyên chuỗi) — KHÔNG
qua `cookies().toString()`: `cookies()` trả về `ReadonlyRequestCookies`,
không có `.toString()` ra đúng format `Cookie:` header, dễ forward sai mà
không báo lỗi rõ ràng (im lặng gửi cookie rỗng/sai, backend trả 401 không
rõ nguyên nhân).

Server Action (mutation) tương tự khi _đọc_ cookie — cũng qua
`(await headers()).get('cookie')`. Khi _set_ cookie mới (hiếm ở route
không phải auth) mới dùng `(await cookies()).set(...)` — Server Action
được phép set cookie, Server Component thì không (xem hạn chế dưới).

### Refresh token cho Server Component/Action — hạn chế cần biết

Access token sống 15 phút (xem mục Auth dưới). Route Handler auth
(`/bff/auth/refresh-token`) set lại cookie được vì nó là Route Handler.
**Server Component thì không** — Next.js không cho Server Component set
cookie, nên nếu fetch trực tiếp tới backend dính 401 vì token hết hạn giữa
lúc render, Server Component đó không có cách nào tự refresh-rồi-set-lại
cookie trong chính lượt render đó. Kiểu "401 → refresh → retry" mà
`AuthRefreshInterceptor` làm ở app Flutter (interceptor tại tầng HTTP
client) không áp dụng thẳng được cho Server Component.

✅ **ĐÃ LÀM 2026-09-08** ở `src/proxy.ts` (tên mới của `middleware.ts` theo
convention Next 16) + `src/lib/session-refresh.ts`. Refresh **chủ động**:
proxy chạy trước mọi Server Component và **được phép** set cookie lên
response. Nó xin access token mới khi cookie đã mất HOẶC `exp` còn ≤ 60s,
rồi patch cookie lên chính `request` trước khi gọi middleware next-intl —
next-intl clone `request.headers` và forward qua `request: { headers }`, nên
token mới tới được Server Component ngay trong lượt render ĐÓ. Đây vẫn nằm
trong nhóm "auth" nên không phá nguyên tắc BFF-chỉ-cho-auth ở trên.

⚠️ Mục này từng mô tả cách làm như một việc **chưa** làm, trong khi
`lib/api.ts` đã trỏ sang `src/proxy.ts` như thể có rồi — mà `proxy.ts` chỉ
có 4 dòng next-intl. Kết quả: phiên **hết hạn sau 15 phút** và người dùng bị
đá về `/login`, refresh token 7 ngày nằm không ai dùng. Đo được bằng HTTP
thật ngày 2026-09-08. Cả `so_cham_cong_admin` cũng thiếu y như vậy.

### Endpoint tổng hợp — hình dạng dự kiến (chưa implement)

Không có ví dụ cụ thể tới khi có 1 view thật sự cần ghép ≥2 nguồn — lúc đó
viết 1 Route Handler hoặc Server Action riêng (tên theo view, không theo
backend endpoint nào — ví dụ `/api/dashboard/summary`, không phải
`/api/attendance/*`), gọi `Promise.all` nhiều backend endpoint rồi ghép
kết quả, forward cookie giống Server Component ở trên (không cần relay
`Set-Cookie` — endpoint đọc, không đổi session).

## `ApiResponse` — shape thật (`shared/response/api_response.types.ts`)

```ts
interface ApiSuccessResponse<T> {
  success: true
  data: T
  meta?: { page: number; page_size: number; total: number; total_pages: number } // chỉ có ở endpoint phân trang
}

interface ApiErrorResponse {
  success: false
  error: {
    code: string // vd. "AUTH_001", "USER_003", "ORG_004" — xem error_codes.ts
    message: string // message kỹ thuật, tiếng Anh/Việt lẫn — KHÔNG hiển thị thẳng cho người dùng
    display_message?: string // đôi khi có sẵn bản hiển thị được — vẫn không có bản song ngữ
    details?: unknown
  }
}
```

**Không** hiển thị `message`/`display_message` trực tiếp cho người dùng —
chúng không có bản vi/en và không đi qua `<T>`. Map `error.code` sang copy
song ngữ tự viết ở phía web (tương tự cách backend nhóm code theo prefix:
`AUTH_*`, `USER_*`, `ORG_*`, `ACC_DEL_*`, `VALIDATION_*`, `COMMON_*` — xem
`so_cham_cong_backend/src/shared/exceptions/error_codes.ts` để lấy danh
sách đầy đủ khi cần, đừng chép lại toàn bộ enum vào đây vì sẽ lệch khi
backend thêm code mới).

## Auth — cookie session (`utils/auth_session_cookies.ts`, `auth.controller.ts`)

- Không có access/refresh token trong JSON response — backend set trực
  tiếp 2 cookie `httpOnly`: `access_token` (15 phút), `refresh_token` (7
  ngày). Có thêm `device_id` (30 ngày, cho luồng xác minh thiết bị lạ).
  Route Handler auth (`/bff/auth/*`) relay 2 cookie này qua Next.js,
  chúng trở thành cookie của chính domain web — browser không biết (và
  không cần biết) chúng vốn từ backend.
- Route chính (`@JsonController("/auth")`): `POST /auth/login`,
  `POST /auth/register`, `POST /auth/verify-device`,
  `POST /auth/verify-email`, `POST /auth/resend-email-otp`,
  `POST /auth/refresh-token`, `POST /auth/logout`, `GET /auth/me`,
  `POST /auth/google`, `POST /auth/zalo` (2 cái cuối còn là "sắp ra mắt" ở
  mobile, kiểm tra lại trạng thái trước khi dùng), 4 route
  `POST /auth/forgot-password/*`.
- 401 do access token hết hạn (15 phút) → gọi `POST /bff/auth/refresh-token`
  (qua proxy) rồi retry, giống `AuthRefreshInterceptor` bên app Flutter
  (`so_cham_cong_app/lib/services/bff/auth_refresh_interceptor.dart`) — khi
  viết fetch wrapper cho web, chép lại đúng logic "401 một lần → refresh →
  retry đúng 1 lần" từ đó, không tự nghĩ lại từ đầu.

## Base URL — env var

Chưa có file `.env.local`/`next.config.ts` env nào khai báo. Vì browser
không gọi backend trực tiếp nữa, base URL thật của backend **không cần
public**:

```
API_BASE_URL=http://localhost:3002/api        # dev, khớp SERVER_DOMAIN default của backend — chỉ đọc server-side
API_BASE_URL=<origin thật của backend production>  # prod
```

Không dùng tiền tố `NEXT_PUBLIC_` — chỉ Route Handler/Server
Component/Server Action (chạy server-side) cần đọc biến này. Client
Component gọi bằng path tương đối (`/bff/auth/login`, ...), không cần biết
origin backend là gì.

## Fetch wrapper dự kiến (phía Client Component, chỉ cho auth — chưa implement)

Chỉ auth cần gọi từ Client Component qua `/bff/auth/*` (form đăng
nhập/đăng ký cần phản hồi ngay trong lúc gõ, không đợi 1 lượt
render/submit form thường). Đọc/ghi dữ liệu thường không cần wrapper này —
đi qua Server Component/Server Action như mục trên.

Dùng instance Axios đã cấu hình sẵn (`src/lib/http.ts`, `baseURL: '/bff'`
— xem [adr/002-redux-axios-rhf-query.md](adr/002-redux-axios-rhf-query.md)),
không tự gọi `fetch` trần:

```ts
// ví dụ form đăng nhập — minh hoạ, chưa implement
import { http } from '@/lib/http'

async function login(username: string, password: string) {
  const res = await http.post('/auth/login', { username, password })
  return res.data // ApiResponse<T> — body.success/body.data/body.error, xem shape ở trên
}
```

Form đăng nhập/đăng ký dùng React Hook Form (đã cài, chưa có form nào
trong repo) để validate phía client trước khi gọi `login()` ở trên —
không tự viết validate tay bằng `useState` + `onChange` rải rác.

## Loading / Error / Empty — pattern chưa có, đề xuất khi cần

Không component nào trong repo xử lý 3 trạng thái này hôm nay (không có
API call). Khi thêm: Server Component fetch lỗi → `error.tsx` của route đó
bắt (App Router tự làm nếu fetch throw); rỗng (0 kết quả) phải là 1 khối
UI riêng, không tái dùng UI lỗi.

## Mock cho dev/test

Chưa cần — chưa có test nào gọi API (xem [testing.md](testing.md)). Khi
cần, đề xuất Mock Service Worker (`msw`) — chặn ở tầng network nên dùng
được cả cho test và cho dev khi backend local chưa chạy, không cần 2 cơ chế
mock khác nhau.
