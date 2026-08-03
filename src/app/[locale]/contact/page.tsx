import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { ContactChannels } from '@/components/ContactChannels'
import { ContactForm } from '@/components/ContactForm'
import { Footer } from '@/components/Footer'
import { Hero } from '@/components/Hero'
import { IconChevronRight, IconDoc, IconInfo, IconMail, IconTrash } from '@/components/icons'
import { TopBar } from '@/components/TopBar'
import { Link } from '@/i18n/navigation'
import { publicPageMetadata } from '@/lib/seo'
import s from './contact.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'contact' })
  const common = await getTranslations({ locale, namespace: 'common' })
  // canonical + hreflang + Open Graph — xem `src/lib/seo.ts` để biết vì sao
  // khối này phải sinh ở từng trang chứ không đặt một lần ở `layout.tsx`.
  return publicPageMetadata({
    locale,
    path: '/contact',
    title: t('metaTitle'),
    description: t('metaDescription'),
    siteName: common('brand'),
  })
}

/**
 * ⚠️ Giữ `dynamic = 'error'` — trang PHẢI prerender tĩnh (`● SSG`) cả 2 locale.
 *
 * Nghĩa là trang **không** được gọi `GET /auth/me` phía server để biết người xem
 * đã đăng nhập chưa. Việc điền sẵn email (REQ-7) chạy phía client trong
 * `ContactForm`. Đây là đánh đổi có chủ đích: đây là trang công khai được link từ
 * header/nav/footer ở mọi trang khác, tức phần lớn lượt xem là của người CHƯA
 * đăng nhập — tĩnh cho tất cả, cá nhân hoá bằng 1 request nhỏ cho người đã đăng
 * nhập. Đọc cookie ở server là biến mọi lượt xem thành `ƒ Dynamic`.
 */
export const dynamic = 'error'

/** 3 lối tự tra (REQ-9) — câu đã có sẵn đáp án thì không phải đi qua hộp thư. */
const SELF_HELP = [
  { key: 'faq', href: '/#faq', icon: <IconInfo /> },
  { key: 'deleteAccount', href: '/delete-account', icon: <IconTrash /> },
  { key: 'privacy', href: '/privacy', icon: <IconDoc /> },
] as const

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'contact' })

  return (
    <>
      <TopBar current="contact" />

      <main className={s.wrap}>
        <Hero
          badge={{ icon: <IconMail />, label: t('badge') }}
          title={t('title')}
          lead={t('lead')}
        />

        <div className={s.layout}>
          <section className={s.formCol}>
            <h2 className={s.formHeading}>{t('form.heading')}</h2>
            <ContactForm locale={locale} />
          </section>

          <div className={s.sideCol}>
            <ContactChannels locale={locale} />

            <section className={s.selfHelp}>
              <h2 className={s.selfHelpHeading}>{t('selfHelp.heading')}</h2>
              <p className={s.selfHelpLead}>{t('selfHelp.lead')}</p>
              <ul className={s.selfHelpList}>
                {SELF_HELP.map((item) => (
                  <li key={item.key}>
                    <Link className={s.selfHelpLink} href={item.href}>
                      {item.icon}
                      <span>{t(`selfHelp.${item.key}`)}</span>
                      <IconChevronRight className={s.selfHelpGo} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </>
  )
}
