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
    title: t('confirm.metaTitle'),
    // ⚠️ `noindex` KHÔNG phải tuỳ chọn: URL của trang này mang token trong query,
    // và layout gốc set `robots: { index: true, follow: true }` cho MỌI trang
    // (`public/robots.txt` cũng `Allow: /`). Không ghi đè ở đây là mở đường cho
    // token đi vào kết quả tìm kiếm — vừa vô nghĩa (trang không có nội dung
    // riêng) vừa là một đường rò token ra ngoài.
    robots: { index: false, follow: false },
  }
}

/**
 * ⚠️ Giữ `dynamic = 'error'` — trang PHẢI prerender tĩnh (`● SSG`) cả 2 locale.
 *
 * Trang **không đọc `searchParams` phía server**. Token do
 * `NewsletterTokenResult` đọc ở client rồi `POST` lên BFF. Đọc ở server sẽ mất
 * SSG **và**, nguy hiểm hơn, biến mỗi lượt nạp trang thành một lượt đổi dữ
 * liệu — mà máy chủ thư và phần mềm bảo mật tự nạp trước mọi link trong thư để
 * quét, tức là tự xác nhận thay người dùng và phá luôn double opt-in.
 */
export const dynamic = 'error'

export default async function NewsletterConfirmPage({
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
        {/* `<Suspense>` là BẮT BUỘC quanh component dùng `useSearchParams()`:
            thiếu nó thì `next build` báo lỗi, hoặc Next âm thầm hạ trang xuống
            dynamic và ta mất `● SSG` mà không ai để ý. `fallback` cố tình đúng
            bằng trạng thái "đang xử lý" — đó cũng là thứ người dùng nên thấy. */}
        <Suspense fallback={<p className={s.pending}>{t('confirm.pending')}</p>}>
          <NewsletterTokenResult mode="confirm" />
        </Suspense>
      </main>

      <Footer />
    </>
  )
}
