/**
 * Địa chỉ gốc thật của site — nền của MỌI URL tuyệt đối (canonical, hreflang,
 * `og:url`, `og:image`, sitemap).
 *
 * 🔴 **Vì sao phải có hằng này thay vì URL tương đối**: `canonical`, `hreflang`
 * và `og:image` bắt buộc là URL **tuyệt đối** theo spec — Facebook/Zalo không
 * resolve đường dẫn tương đối, và Google coi canonical tương đối là không có
 * canonical. Next resolve chúng qua `metadataBase`, mà `metadataBase` không tự
 * biết domain production.
 *
 * Thứ tự ưu tiên, cố ý theo 3 bậc:
 *
 * 1. `NEXT_PUBLIC_SITE_URL` — cửa để chủ dự án **ghim** domain thật (ví dụ tên
 *    miền riêng đã trỏ về Vercel). Đặt ở Vercel dashboard, scope Production.
 *    📌 Env var của bản deploy KHÔNG nằm trong `vercel.json` (xem Rule 6 của
 *    CLAUDE.md) — đừng đi tìm ở đó.
 * 2. `VERCEL_PROJECT_PRODUCTION_URL` — Vercel tự đặt sẵn, luôn trỏ domain
 *    **production** của project (`*.vercel.app`), KHÔNG phải URL của bản
 *    preview. Đây là điểm quan trọng: dùng `VERCEL_URL` thay vào đây là mỗi
 *    bản preview sinh ra một canonical khác nhau, và Google sẽ index URL
 *    preview. Vercel cấp biến này **không kèm** scheme nên phải tự thêm
 *    `https://`.
 * 3. `localhost:3000` — chỉ cho máy dev. Nếu con số này lọt lên production thì
 *    canonical trỏ localhost, nên bậc 2 ở trên phải luôn đúng trên Vercel.
 *
 * ⚠️ Không có dấu `/` ở cuối: mọi chỗ dùng đều nối tiếp `/${path}`.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (explicit) return explicit.replace(/\/+$/, '')

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`

  return 'http://localhost:3000'
}

export const SITE_URL = resolveSiteUrl()

/**
 * URL tuyệt đối của một route theo locale, khớp ĐÚNG `localePrefix: 'as-needed'`
 * của `src/i18n/routing.ts`: `vi` không có tiền tố, `en` thì có.
 *
 * 🔴 Đây là chỗ duy nhất được biết luật đó. Tự nối `/${locale}${path}` ở nơi
 * khác là sinh ra `/vi/privacy` — URL đó **tồn tại** (middleware phục vụ được)
 * nhưng nó là bản trùng của `/privacy`, tức đúng thứ canonical ra đời để dập.
 */
export function absoluteUrl(locale: string, path = '/'): string {
  const clean = path === '/' ? '' : `/${path.replace(/^\/+|\/+$/g, '')}`
  const prefix = locale === 'vi' ? '' : `/${locale}`
  return `${SITE_URL}${prefix}${clean}` || SITE_URL
}
