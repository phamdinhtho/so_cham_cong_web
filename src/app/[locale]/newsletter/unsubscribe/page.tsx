import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Suspense } from 'react'
import { Footer } from '@/components/Footer'
import { NewsletterTokenResult } from '@/components/NewsletterTokenResult'
import { TopBar } from '@/components/TopBar'
import s from '@/components/NewsletterTokenResult.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'newsletter' })
  return {
    title: t('unsubscribe.metaTitle'),
    // ⚠️ Xem ghi chú ở `../confirm/page.tsx` — URL mang token, layout gốc cho
    // index mọi trang, nên phải ghi đè tại đây.
    robots: { index: false, follow: false },
  }
}

/**
 * ⚠️ Giữ `dynamic = 'error'` — `● SSG` cả 2 locale, token đọc ở client.
 *
 * Ở luồng huỷ nhận, lý do này còn trực tiếp hơn trang confirm: một trang tự gọi
 * `POST /unsubscribe` lúc render sẽ **gỡ người dùng khỏi danh sách khi con quét
 * thư nạp link**, tức họ bị huỷ nhận mà chưa bấm gì và không ai lần ra được vì
 * sao danh sách teo dần. Con quét nạp HTML; nó không chạy JS.
 */
export const dynamic = 'error'

export default async function NewsletterUnsubscribePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'newsletter' })

  return (
    <>
      <TopBar />

      <main className={s.wrap}>
        <Suspense fallback={<p className={s.pending}>{t('unsubscribe.pending')}</p>}>
          <NewsletterTokenResult mode="unsubscribe" />
        </Suspense>
      </main>

      <Footer />
    </>
  )
}
