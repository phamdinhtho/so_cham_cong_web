import type { Metadata } from 'next'
import { Be_Vietnam_Pro } from 'next/font/google'
import type { ReactNode } from 'react'
import { PREFS_SCRIPT } from '@/lib/prefs'
import './globals.css'

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-be-vietnam-pro',
})

export const metadata: Metadata = {
  title: {
    default: 'Sổ Chấm Công — Pháp lý & quyền riêng tư',
    template: '%s — Sổ Chấm Công',
  },
  description:
    'Trang pháp lý của ứng dụng Sổ Chấm Công — chính sách quyền riêng tư, điều khoản sử dụng và hướng dẫn yêu cầu xoá tài khoản.',
  robots: { index: true, follow: true },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // `lang-vi` là mặc định của bản prerender; PREFS_SCRIPT có thể đổi thành
    // `lang-en` + `data-theme` trước lần paint đầu → cần suppressHydrationWarning.
    <html lang="vi" className={`lang-vi ${beVietnamPro.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
