import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

/** Giữ nguyên bộ header bảo mật đã có trong vercel.json trước khi chuyển sang Next. */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  /*
   * `geolocation=(self)` từ 2026-08-06 (O6a `org_gps_clock`): trang tự dùng
   * vị trí ở form công trình ("Dùng vị trí hiện tại") và ô chấm công của ca
   * bật `require_location`. Trước đó là `geolocation=()` — CHÍNH header này
   * chặn geolocation của chính app, Playwright bắt được qua console
   * "Permissions policy violation" trong khi UI chỉ hiện câu "chưa được cấp
   * quyền" rất dễ đổ oan cho người dùng.
   *
   * `camera=(self)` từ 2026-09-28 (`specs/login_approval_via_app/` REQ-19): web có nút **Quét mã QR** ở header
   * (đăng nhập bằng mã QR / mã mời tổ chức). Trước đó là `camera=()` — cùng cái bẫy với geolocation: header chặn
   * camera của CHÍNH trang, `getUserMedia` trả `NotAllowedError` ở MỌI trình duyệt và UI chỉ nói "bạn đã chặn quyền"
   * — người dùng không thể tự mở lại. Playwright bắt được qua console "Permissions policy violation"; test tự động
   * KHÔNG bắt được. Chỉ mở cho `self` (không nhúng bên thứ ba dùng camera). Micro vẫn khoá — web không dùng.
   */
  { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self), microphone=()' },
]

const nextConfig: NextConfig = {
  /*
   * Cho verify/smoke build vào thư mục riêng (vd. `NEXT_DIST_DIR=.next-build`):
   * `next build` xoá sạch distDir, mà `.next` đang được `next dev` (:3000) dùng —
   * build đè lên nó làm dev server sập giữa chừng (đã xảy ra 2026-09-01).
   * Không đặt env ⇒ `.next` như cũ; Vercel không ảnh hưởng.
   *
   * ⚠️ `next build` **tự ghi vào `tsconfig.json`** (thêm `include` cho distDir
   * mới + format lại cả file). Sau một lần build kiểu này, `git checkout
   * tsconfig.json` trước khi commit — thay đổi đó không thuộc về feature nào.
   */
  distDir: process.env.NEXT_DIST_DIR || '.next',

  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders },
      {
        source: '/assets/img/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },

  async rewrites() {
    // URL cũ đã publish ở Play Store / Google Search Console — giữ nguyên đường dẫn.
    // Destination phải trỏ thẳng route đã có locale (`/vi/...`) — khác `redirects()`
    // dưới, rewrite không đi qua middleware lần 2 nên next-intl không tự thêm locale
    // được; thiếu tiền tố này Next không tìm thấy trang (404).
    return [{ source: '/privacy-policy', destination: '/vi/privacy' }]
  },

  async redirects() {
    // Bản tĩnh cũ chạy với vercel.json `cleanUrls: true`; giữ lại đường .html cho chắc.
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/privacy.html', destination: '/privacy', permanent: true },
      { source: '/terms.html', destination: '/terms', permanent: true },
      { source: '/delete-account.html', destination: '/delete-account', permanent: true },
    ]
  },
}

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

export default withNextIntl(nextConfig)
