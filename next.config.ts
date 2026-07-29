import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

/** Giữ nguyên bộ header bảo mật đã có trong vercel.json trước khi chuyển sang Next. */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'geolocation=(), camera=(), microphone=()' },
]

const nextConfig: NextConfig = {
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
