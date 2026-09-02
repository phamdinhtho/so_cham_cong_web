import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { DocShell, type TocItem } from '@/components/DocShell'
import { Hero } from '@/components/Hero'
import { IconDoc, IconInfo } from '@/components/icons'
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
  const t = await getTranslations({ locale, namespace: 'terms' })
  const common = await getTranslations({ locale, namespace: 'common' })
  // canonical + hreflang + Open Graph — xem `src/lib/seo.ts` để biết vì sao
  // khối này phải sinh ở từng trang chứ không đặt một lần ở `layout.tsx`.
  return publicPageMetadata({
    locale,
    path: '/terms',
    title: t('metaTitle'),
    description: t('metaDescription'),
    siteName: common('brand'),
  })
}

export const dynamic = 'error'

const b = (chunks: ReactNode) => <b>{chunks}</b>

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  const t = await getTranslations({ locale, namespace: 'terms' })
  const toc = await getTranslations({ locale, namespace: 'terms.toc' })
  const s2 = await getTranslations({ locale, namespace: 'terms.sections' })

  const TOC: TocItem[] = [
    { id: 'gioi-thieu', label: toc('gioiThieu') },
    { id: 'hai-che-do', label: toc('haiCheDo') },
    { id: 'tai-khoan', label: toc('taiKhoan') },
    { id: 'su-dung-hop-le', label: toc('suDungHopLe') },
    { id: 'du-lieu-ban-tao', label: toc('duLieuBanTao') },
    { id: 'nhan-su', label: toc('nhanSu') },
    { id: 'so-huu-tri-tue', label: toc('soHuuTriTue') },
    { id: 'mien-tru', label: toc('mienTru') },
    { id: 'cham-dut', label: toc('chamDut') },
    { id: 'thay-doi', label: toc('thayDoi') },
    { id: 'luat-ap-dung', label: toc('luatApDung') },
    { id: 'lien-he', label: toc('lienHe') },
  ]

  return (
    <DocShell
      current="terms"
      subtitle={t('title')}
      toc={TOC}
      hero={
        <Hero
          badge={{ icon: <IconDoc />, label: t('badge') }}
          title={t('title')}
          lead={t.rich('lead', { b })}
          meta={[t.rich('meta.effectiveDate', { b }), t.rich('meta.version', { b })]}
        />
      }
    >
      <div className={s.callout} style={{ marginTop: 24 }}>
        <span>
          <IconInfo />
        </span>
        <span>{t.rich('draftNotice', { b })}</span>
      </div>

      <section className={s.sec} id="gioi-thieu">
        <h2>
          <span className={s.num}>1</span>
          {s2('gioiThieu.heading')}
        </h2>
        <p>{s2('gioiThieu.body')}</p>
      </section>

      <section className={s.sec} id="hai-che-do">
        <h2>
          <span className={s.num}>2</span>
          {s2('haiCheDo.heading')}
        </h2>
        <p>{s2('haiCheDo.body')}</p>
      </section>

      <section className={s.sec} id="tai-khoan">
        <h2>
          <span className={s.num}>3</span>
          {s2('taiKhoan.heading')}
        </h2>
        <p>{s2('taiKhoan.body')}</p>
      </section>

      <section className={s.sec} id="su-dung-hop-le">
        <h2>
          <span className={s.num}>4</span>
          {s2('suDungHopLe.heading')}
        </h2>
        <p>{s2('suDungHopLe.body')}</p>
      </section>

      <section className={s.sec} id="du-lieu-ban-tao">
        <h2>
          <span className={s.num}>5</span>
          {s2('duLieuBanTao.heading')}
        </h2>
        <p>
          {s2.rich('duLieuBanTao.body', {
            privacyLink: (chunks: ReactNode) => <Link href="/privacy">{chunks}</Link>,
          })}
        </p>
      </section>

      {/*
        Mục 6 — thêm 2026-09-02 cùng đợt mở chế độ Doanh nghiệp.

        🔴 Trước mục này, toàn bộ Điều khoản không nhắc một lần nào các từ
        "nhân viên" / "nhân sự" / "người lao động" — tức không hề phân định
        trách nhiệm cho việc chủ doanh nghiệp nhập dữ liệu VỀ NGƯỜI KHÁC vào
        dịch vụ, kể cả người chưa từng cài ứng dụng.
      */}
      <section className={s.sec} id="nhan-su">
        <h2>
          <span className={s.num}>6</span>
          {s2('nhanSu.heading')}
        </h2>
        <p>{s2.rich('nhanSu.body', { b })}</p>
        <ul>
          <li>{s2.rich('nhanSu.item1', { b })}</li>
          <li>{s2.rich('nhanSu.item2', { b })}</li>
          <li>{s2.rich('nhanSu.item3', { b })}</li>
          <li>{s2.rich('nhanSu.item4', { b })}</li>
        </ul>
        <p className={s.muted}>{s2('nhanSu.muted')}</p>
      </section>

      <section className={s.sec} id="so-huu-tri-tue">
        <h2>
          <span className={s.num}>7</span>
          {s2('soHuuTriTue.heading')}
        </h2>
        <p>{s2('soHuuTriTue.body')}</p>
      </section>

      <section className={s.sec} id="mien-tru">
        <h2>
          <span className={s.num}>8</span>
          {s2('mienTru.heading')}
        </h2>
        <p>{s2('mienTru.body')}</p>
      </section>

      <section className={s.sec} id="cham-dut">
        <h2>
          <span className={s.num}>9</span>
          {s2('chamDut.heading')}
        </h2>
        <p>
          {s2.rich('chamDut.body', {
            deleteLink: (chunks: ReactNode) => <Link href="/delete-account">{chunks}</Link>,
          })}
        </p>
      </section>

      <section className={s.sec} id="thay-doi">
        <h2>
          <span className={s.num}>10</span>
          {s2('thayDoi.heading')}
        </h2>
        <p>{s2('thayDoi.body')}</p>
      </section>

      <section className={s.sec} id="luat-ap-dung">
        <h2>
          <span className={s.num}>11</span>
          {s2('luatApDung.heading')}
        </h2>
        <p>{s2('luatApDung.body')}</p>
      </section>

      <section className={s.sec} id="lien-he">
        <h2>
          <span className={s.num}>12</span>
          {s2('lienHe.heading')}
        </h2>
        <p>{s2('lienHe.intro')}</p>
        <div className={s.contactCard}>
          <div>
            <h3>{s2('lienHe.contactName')}</h3>
            <p>{s2('lienHe.contactNote')}</p>
          </div>
          <a className={s.btn} href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
        </div>
      </section>
    </DocShell>
  )
}
