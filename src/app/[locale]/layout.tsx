import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { Be_Vietnam_Pro } from 'next/font/google'
import Script from 'next/script'
import type { ReactNode } from 'react'
import { routing, type AppLocale } from '@/i18n/routing'
import { PREFS_SCRIPT } from '@/lib/prefs'
import { Providers } from '../providers'
import '../globals.css'

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-be-vietnam-pro',
})

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}

function isAppLocale(locale: string): locale is AppLocale {
  return (routing.locales as readonly string[]).includes(locale)
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()

  const t = await getTranslations({ locale, namespace: 'home' })
  const common = await getTranslations({ locale, namespace: 'common' })

  return {
    title: {
      default: `${common('brand')} — ${t('subtitle')}`,
      template: `%s — ${common('brand')}`,
    },
    description: t('metaDescription'),
    robots: { index: true, follow: true },
  }
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()

  // Cho phép các trang con render tĩnh (generateStaticParams ở trên) —
  // xem https://next-intl.dev/docs/getting-started/app-router#static-rendering.
  setRequestLocale(locale)

  return (
    // suppressHydrationWarning vì PREFS_SCRIPT có thể set data-theme trước
    // paint đầu tiên (xem src/lib/prefs.ts).
    <html lang={locale} className={beVietnamPro.variable} suppressHydrationWarning>
      <head>
        {/* next/script strategy="beforeInteractive" chỉ chạy đúng 1 lần lúc
            tải trang thật — không phải cơ chế chịu được re-render phía
            client. LangToggle vì vậy cố tình dùng window.location.href (hard
            navigation) khi đổi locale thay vì router.replace mềm, nếu không
            script này không chạy lại → mất data-theme + React báo lỗi
            "script tag while rendering" (xem comment trong LangToggle.tsx). */}
        <Script id="prefs-script" strategy="beforeInteractive">
          {PREFS_SCRIPT}
        </Script>
      </head>
      <body>
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
