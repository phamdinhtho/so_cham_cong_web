import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { DocShell, type TocItem } from '@/components/DocShell'
import { Hero } from '@/components/Hero'
import { IconTrash } from '@/components/icons'
import { Link } from '@/i18n/navigation'
import { CONTACT_EMAIL } from '@/lib/nav'
import { publicPageMetadata } from '@/lib/seo'
import s from '@/styles/doc.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'deleteAccount' })
  const common = await getTranslations({ locale, namespace: 'common' })
  // canonical + hreflang + Open Graph — xem `src/lib/seo.ts` để biết vì sao
  // khối này phải sinh ở từng trang chứ không đặt một lần ở `layout.tsx`.
  return publicPageMetadata({
    locale,
    path: '/delete-account',
    title: t('metaTitle'),
    description: t('metaDescription'),
    siteName: common('brand'),
  })
}

export const dynamic = 'error'

const MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  'Yêu cầu xoá tài khoản Sổ Chấm Công',
)}`

const b = (chunks: ReactNode) => <b>{chunks}</b>

export default async function DeleteAccountPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)

  const t = await getTranslations({ locale, namespace: 'deleteAccount' })
  const tocT = await getTranslations({ locale, namespace: 'deleteAccount.toc' })
  const s2 = await getTranslations({ locale, namespace: 'deleteAccount.sections' })
  const toc: TocItem[] = [
    { id: 'ap-dung-cho-ai', label: tocT('apDungChoAi') },
    { id: 'trong-ung-dung', label: tocT('trongUngDung') },
    { id: 'khong-can-app', label: tocT('khongCanApp') },
    { id: 'du-lieu-xoa', label: tocT('duLieuXoa') },
    { id: 'thoi-gian', label: tocT('thoiGian') },
  ]

  return (
    <DocShell
      current="deleteAccount"
      subtitle={t('title')}
      toc={toc}
      hero={
        <Hero
          badge={{ icon: <IconTrash />, label: t('badge') }}
          title={t('title')}
          lead={t('lead')}
        />
      }
    >
      <section className={s.sec} id="ap-dung-cho-ai">
        <h2>
          <span className={s.num}>1</span>
          {s2('apDungChoAi.heading')}
        </h2>
        <p>{s2.rich('apDungChoAi.body', { b })}</p>
      </section>

      <section className={s.sec} id="trong-ung-dung">
        <h2>
          <span className={s.num}>2</span>
          {s2('trongUngDung.heading')}
        </h2>
        <ol className={s.steps}>
          <li>
            <b>{s2('trongUngDung.step1Title')}</b>
            <br />
            <span className={s.muted}>{s2('trongUngDung.step1Desc')}</span>
          </li>
          <li>
            <b>{s2('trongUngDung.step2Title')}</b>
            <br />
            <span className={s.muted}>{s2('trongUngDung.step2Desc')}</span>
          </li>
          <li>
            <b>{s2('trongUngDung.step3Title')}</b>
            <br />
            <span className={s.muted}>{s2('trongUngDung.step3Desc')}</span>
          </li>
        </ol>
      </section>

      <section className={s.sec} id="khong-can-app">
        <h2>
          <span className={s.num}>3</span>
          {s2('khongCanApp.heading')}
        </h2>
        <p>{s2('khongCanApp.intro')}</p>
        <div className={s.contactCard}>
          <div>
            <h3>{s2('khongCanApp.contactTitle')}</h3>
            <p>{s2('khongCanApp.contactDesc')}</p>
          </div>
          <a className={s.btn} href={MAILTO}>
            {CONTACT_EMAIL}
          </a>
        </div>
      </section>

      <section className={s.sec} id="du-lieu-xoa">
        <h2>
          <span className={s.num}>4</span>
          {s2('duLieuXoa.heading')}
        </h2>
        <ul>
          {/*
            🔴 Thứ tự CÓ NGHĨA — `specs/deletion_data_lifecycle/` REQ-6.
            `before` đứng đầu vì nó là điều kiện: đọc ba gạch kia trước rồi mới
            biết mình còn chưa xoá được là đọc ngược.
          */}
          <li>{s2.rich('duLieuXoa.before', { b })}</li>
          <li>{s2.rich('duLieuXoa.server', { b })}</li>
          <li>{s2.rich('duLieuXoa.org', { b })}</li>
          <li>{s2.rich('duLieuXoa.device', { b })}</li>
        </ul>
      </section>

      <section className={s.sec} id="thoi-gian">
        <h2>
          <span className={s.num}>5</span>
          {s2('thoiGian.heading')}
        </h2>
        <p>{s2('thoiGian.body')}</p>
        <p className={s.muted}>
          {s2.rich('thoiGian.note', {
            privacyLink: (chunks: ReactNode) => <Link href="/privacy#luu-giu">{chunks}</Link>,
          })}
        </p>
      </section>
    </DocShell>
  )
}
