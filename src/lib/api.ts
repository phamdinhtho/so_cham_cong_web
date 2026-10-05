import { headers } from 'next/headers'
import { resolveSelectedOrgId } from './org-select-server'
import { ApiError, WEB_ERROR_CODE, type ApiResponse, type PaginationMeta } from './api-types'

/**
 * Gọi `so_cham_cong_backend` từ Server Component / Server Action.
 *
 * CHỈ dùng được server-side — không cần `import 'server-only'` vì bản thân
 * `next/headers` đã làm build fail nếu file này bị import vào Client
 * Component. Client Component gọi auth qua `src/lib/http.ts` (axios →
 * Route Handler `/bff/auth/*`), xem `docs/api-integration.md`.
 *
 * Type/class dùng chung với client (`ApiError`, `ApiResponse`, ...) nằm ở
 * `./api-types` — import từ đó, không import từ file này.
 */

function baseUrl(): string {
  const url = process.env.API_BASE_URL
  if (!url) {
    // Fail rõ ràng thay vì fetch tới "undefined/entries" rồi báo lỗi khó hiểu.
    throw new ApiError(WEB_ERROR_CODE.MISCONFIGURED, 'Thiếu env API_BASE_URL — xem .env.example', 0)
  }
  return url.replace(/\/$/, '')
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** Body dạng object, tự `JSON.stringify` — không truyền string đã stringify. */
  body?: unknown
}

/**
 * Next.js điều khiển luồng bằng cách THROW error đặc biệt: `redirect()`,
 * `notFound()`, và cả tín hiệu "route này phải render động"
 * (`DynamicServerError`, phát ra khi `headers()` được gọi trong lúc Next đang
 * thử prerender). Chúng đều mang `digest` dạng string.
 *
 * Bọc chúng vào `ApiError` là chặn cơ chế của framework: `redirect` im lặng
 * không chạy, còn route đáng lẽ dynamic thì build fail với lỗi "không gọi được
 * backend" hoàn toàn sai hướng (đã gặp thật khi build trang `/work-types`).
 * Nên `catch` ở dưới phải cho những error này đi tiếp.
 */
function isNextControlFlowError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'digest' in error &&
    typeof (error as { digest?: unknown }).digest === 'string'
  )
}

/**
 * Header cần chuyển tiếp sang backend: `cookie` + **IP thật của người dùng**.
 *
 * ⚠️ `cookie` đọc từ header gốc (nguyên chuỗi) — **KHÔNG** dùng
 * `cookies().toString()`: `cookies()` trả `ReadonlyRequestCookies` và
 * `.toString()` của nó không ra đúng format header `Cookie:`, nên sẽ forward sai
 * **mà không báo lỗi** (backend trả 401 không rõ nguyên nhân).
 *
 * 🔴 **Thiếu IP là lỗi thật, không phải tinh chỉnh** (thêm 2026-07-30).
 * `AuthenticationController` có `auth_rate_limiter` ở cấp class — 30 req/15 phút
 * tính theo **`req.ip`** — và `GET /auth/me` nằm trong đó, được `(app)/layout.tsx`
 * gọi ở **mọi** lần render. Không forward IP thì backend thấy mọi request đến từ
 * **một** IP duy nhất (server Next), nên toàn bộ người dùng đã đăng nhập **dùng
 * chung một hạn mức 30/15 phút**: đủ vài người xem app cùng lúc là tất cả nhận
 * 429.
 *
 * `src/lib/auth-proxy.ts` đã forward đúng 2 header này từ trước — file này thì
 * không, và đó là lệch chứ không phải chủ đích.
 *
 * ⚠️ Cần `TRUST_PROXY=true` phía backend để `req.ip` đọc từ `x-forwarded-for`;
 * nếu không thì header được gửi nhưng backend vẫn đếm theo IP kết nối.
 */
async function forwardedHeaders(hasBody: boolean): Promise<Record<string, string>> {
  const incoming = await headers()
  const result: Record<string, string> = { cookie: incoming.get('cookie') ?? '' }

  const forwardedFor = incoming.get('x-forwarded-for')
  if (forwardedFor) result['x-forwarded-for'] = forwardedFor
  const realIp = incoming.get('x-real-ip')
  if (realIp) result['x-real-ip'] = realIp

  /*
   * Công ty đang làm việc (rbac_tenant REQ-4.2). Gắn ở ĐÂY chứ không ở từng
   * nơi gọi: đây là funnel duy nhất của `apiFetch`/`apiFetchPaged`, nên 13
   * call site `/organizations/me` và 140 chỗ `?scope=org` không phải sửa
   * dòng nào — và không đường nào quên gắn được.
   *
   * Thiếu cookie thì KHÔNG gửi header: backend tự chọn công ty tạo sớm nhất
   * (bảng luật resolve). Cookie rác đã bị `parseOrgId` chặn từ trước, nếu
   * lọt lên thì mọi endpoint trả 400 `ORG_040`.
   */
  const selectedOrgId = await resolveSelectedOrgId()
  if (selectedOrgId) result['x-organization-id'] = selectedOrgId

  if (hasBody) result['content-type'] = 'application/json'
  return result
}

/**
 * Gọi backend, trả về `data` đã unwrap khỏi `ApiResponse`.
 *
 * Ném `ApiError` cho MỌI trường hợp không thành công (lỗi mạng, body sai
 * shape, `success: false`) — nơi gọi chỉ cần `try/catch` 1 kiểu lỗi duy nhất.
 *
 * `cache: 'no-store'` là bắt buộc, không phải tối ưu: dữ liệu ở đây gắn với
 * từng user (cookie session), cache lại giữa các request sẽ khiến user này
 * thấy dữ liệu của user khác.
 *
 * 401 do access token hết hạn (15 phút) KHÔNG tự refresh ở đây — Server
 * Component không được set cookie nên không thể lưu token mới. Việc refresh
 * chủ động làm ở `src/proxy.ts`, xem `docs/api-integration.md` mục
 * "Refresh token cho Server Component/Action".
 */
/**
 * Đường ĐỌC khoản tạm ứng/khoản trừ Cá nhân. `v=2` báo server đây là client biết khoản
 * trừ theo % / theo ngày; thiếu nó server coi là app cũ và **giấu** những mục đó
 * (`specs/advance_deduction/design.api.md`, mục "Client cũ").
 *
 * 🔴 Quên `?v=2` ở một trang = trang đó đọc thiếu khoản trừ và Thực nhận CAO hơn thực tế,
 * không lỗi nào báo. Mọi chỗ đọc danh sách Cá nhân phải dùng hằng này, đừng gõ literal.
 * (Ghi — POST/PUT/DELETE — không cần `v`; đường tổ chức `?scope=org` không dùng.)
 */
export const ADVANCE_DEDUCTIONS_PATH = '/advance-deductions?v=2'

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await apiRequest<T>(path, options)).data
}

/**
 * Như `apiFetch`, nhưng **giữ lại `meta`** của endpoint phân trang.
 *
 * 🔴 Vì sao cần hàm riêng: `apiFetch` trả `payload.data` và **vứt `meta` đi**. Với
 * endpoint dùng `paginated()` ở backend, `data` là **mảng** còn số trang nằm ở `meta` —
 * nên `apiFetch<SomePage>()` trả về **mảng**, và mọi lời đọc `.total`/`.page` trên nó là
 * `undefined`.
 *
 * 📌 Thêm 2026-07-31 sau khi `/activity` **trả 500 thật** vì đúng lỗi đó: shape của
 * `paginated()` bị **đoán** từ chữ ký hàm thay vì đọc thân hàm. `tsc` không bắt được —
 * một kiểu TypeScript là **lời khai**, không phải sự thật về JSON chạy tới. Bắt được nhờ
 * tải HTML thật (`scripts/smoke-org-pages.mjs`).
 *
 * Shape thật:
 * ```
 * { success: true, data: T[], meta: { page, page_size, total, total_pages } }
 * ```
 *
 * ⚠️ `meta` **tuỳ chọn** trong `ApiResponse`. Endpoint dùng `ok()` (không phân trang)
 * không có nó → ném lỗi rõ ràng, vì gọi hàm này lên một endpoint không phân trang là
 * **lỗi lập trình**, không phải trạng thái dữ liệu.
 */
export async function apiFetchPaged<T>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T[]; meta: PaginationMeta }> {
  const payload = await apiRequest<T[]>(path, options)
  if (!payload.meta) {
    throw new ApiError(
      WEB_ERROR_CODE.MALFORMED,
      `Endpoint không trả \`meta\` phân trang: ${path}`,
      0,
    )
  }
  return { data: payload.data, meta: payload.meta }
}

/**
 * Một lượt gọi backend, trả về **nguyên payload thành công** (`data` + `meta`).
 *
 * ⚪ Tách ra để `apiFetch` và `apiFetchPaged` dùng **chung một** đường request — không
 * nhân bản phần chuyển tiếp cookie, bắt lỗi mạng, và kiểm shape.
 *
 * ⛔ **Không** cache `meta` vào biến ở tầng module để `apiFetch` "trả kèm": biến tầng
 * module dùng chung giữa các request **đồng thời của những người dùng khác nhau** — đó
 * là đường rò dữ liệu người này sang người kia. (Bản nháp đầu của `apiFetchPaged` đã
 * suýt làm vậy.)
 */
async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T; meta?: PaginationMeta }> {
  const { method = 'GET', body } = options
  const url = `${baseUrl()}${path.startsWith('/') ? path : `/${path}`}`

  let res: Response
  try {
    res = await fetch(url, {
      method,
      cache: 'no-store',
      headers: await forwardedHeaders(body !== undefined),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch (cause) {
    if (isNextControlFlowError(cause)) throw cause
    throw new ApiError(WEB_ERROR_CODE.NETWORK, `Không gọi được backend: ${method} ${url}`, 0, cause)
  }

  let parsed: unknown
  try {
    parsed = await res.json()
  } catch {
    // Có status nhưng body không phải JSON — thường là trang lỗi HTML của
    // proxy/gateway. Giữ status thật để nơi gọi phân biệt được 401 vs 500.
    throw new ApiError(
      WEB_ERROR_CODE.MALFORMED,
      `Response không phải JSON: ${method} ${url} (HTTP ${res.status})`,
      res.status,
    )
  }

  if (typeof parsed !== 'object' || parsed === null || !('success' in parsed)) {
    throw new ApiError(
      WEB_ERROR_CODE.MALFORMED,
      `Response không đúng shape ApiResponse: ${method} ${url} (HTTP ${res.status})`,
      res.status,
    )
  }

  const payload = parsed as ApiResponse<T>
  if (!payload.success) {
    throw new ApiError(payload.error.code, payload.error.message, res.status, payload.error.details)
  }

  return { data: payload.data, meta: payload.meta }
}
