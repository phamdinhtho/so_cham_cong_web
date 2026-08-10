import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { DocShell, type TocItem } from '@/components/DocShell'
import { Hero } from '@/components/Hero'
import { IconClock, IconCloud, IconInfo, IconLock, IconXCircle } from '@/components/icons'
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
  const t = await getTranslations({ locale, namespace: 'privacy' })
  const common = await getTranslations({ locale, namespace: 'common' })
  // canonical + hreflang + Open Graph — xem `src/lib/seo.ts` để biết vì sao
  // khối này phải sinh ở từng trang chứ không đặt một lần ở `layout.tsx`.
  return publicPageMetadata({
    locale,
    path: '/privacy',
    title: t('metaTitle'),
    description: t('metaDescription'),
    siteName: common('brand'),
  })
}

export const dynamic = 'error'

const b = (chunks: ReactNode) => <b>{chunks}</b>
const richTags = { b, code: (chunks: ReactNode) => <code>{chunks}</code> }

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  const t = await getTranslations({ locale, namespace: 'privacy' })
  const toc = await getTranslations({ locale, namespace: 'privacy.toc' })
  const s2 = await getTranslations({ locale, namespace: 'privacy.sections' })

  const TOC: TocItem[] = [
    { id: 'gioi-thieu', label: toc('gioiThieu') },
    { id: 'hai-che-do', label: toc('haiCheDo') },
    { id: 'thu-thap', label: toc('thuThap') },
    { id: 'khong-thu-thap', label: toc('khongThuThap') },
    { id: 'su-dung', label: toc('suDung') },
    { id: 'bao-mat', label: toc('baoMat') },
    { id: 'chia-se', label: toc('chiaSe') },
    { id: 'dang-nhap-xa-hoi', label: toc('dangNhapXaHoi') },
    { id: 'quyen-hen', label: toc('quyenHen') },
    { id: 'quyen-cua-ban', label: toc('quyenCuaBan') },
    { id: 'luu-giu', label: toc('luuGiu') },
    { id: 'tre-em', label: toc('treEm') },
    { id: 'thay-doi', label: toc('thayDoi') },
    { id: 'nhan-tin', label: toc('nhanTin') },
    { id: 'lien-he', label: toc('lienHe') },
  ]

  return (
    <DocShell
      current="privacy"
      subtitle={t('title')}
      toc={TOC}
      hero={
        <Hero
          badge={{ icon: <IconLock />, label: t('badge') }}
          title={t('title')}
          lead={t.rich('lead', { b })}
          meta={[
            t.rich('meta.effectiveDate', { b }),
            t.rich('meta.lastUpdated', { b }),
            t.rich('meta.version', { b }),
          ]}
        />
      }
    >
      <section className={s.sec} id="gioi-thieu">
        <h2>
          <span className={s.num}>1</span>
          {s2('gioiThieu.heading')}
        </h2>
        <p>{s2.rich('gioiThieu.intro', { b })}</p>
        <p className={s.muted}>{s2('gioiThieu.consent')}</p>
      </section>

      <section className={s.sec} id="hai-che-do">
        <h2>
          <span className={s.num}>2</span>
          {s2('haiCheDo.heading')}
        </h2>
        <p>{s2('haiCheDo.intro')}</p>
        <div className={s.grid2}>
          <div className={`${s.minicard} ${s.ok}`}>
            <h4>
              <IconLock /> {s2('haiCheDo.personalTitle')}
            </h4>
            <p className={s.muted} style={{ margin: 0 }}>
              {s2.rich('haiCheDo.personalBody', { b })}
            </p>
          </div>
          <div className={s.minicard}>
            <h4>
              <IconCloud /> {s2('haiCheDo.orgTitle')}
            </h4>
            <p className={s.muted} style={{ margin: 0 }}>
              {s2.rich('haiCheDo.orgBody', { b })}
            </p>
          </div>
        </div>
        <p className={s.muted}>{s2('haiCheDo.footnote')}</p>
      </section>

      <section className={s.sec} id="thu-thap">
        <h2>
          <span className={s.num}>3</span>
          {s2('thuThap.heading')}
        </h2>

        <h3>{s2('thuThap.h1')}</h3>
        <table className={s.data}>
          <tbody>
            <tr>
              <th>{s2('thuThap.table1Data')}</th>
              <th>{s2('thuThap.table1Purpose')}</th>
            </tr>
            <tr>
              <td>{s2('thuThap.table1Row1Data')}</td>
              <td>{s2('thuThap.table1Row1Purpose')}</td>
            </tr>
            <tr>
              <td>{s2('thuThap.table1Row2Data')}</td>
              <td>{s2('thuThap.table1Row2Purpose')}</td>
            </tr>
            <tr>
              <td>{s2('thuThap.table1Row3Data')}</td>
              <td>{s2('thuThap.table1Row3Purpose')}</td>
            </tr>
            <tr>
              <td>{s2('thuThap.table1Row4Data')}</td>
              <td>{s2('thuThap.table1Row4Purpose')}</td>
            </tr>
          </tbody>
        </table>

        <h3>{s2('thuThap.h2')}</h3>
        <ul>
          <li>{s2.rich('thuThap.list1', { b })}</li>
          <li>{s2.rich('thuThap.list2', { b })}</li>
          <li>{s2.rich('thuThap.list3', { b })}</li>
          {/* v1.1.0: tam ung/khoan tru, ngay nghi, noi lam viec */}
          <li>{s2.rich('thuThap.list5', { b })}</li>
          <li>{s2.rich('thuThap.list6', { b })}</li>
          <li>{s2.rich('thuThap.list7', { b })}</li>
          <li>{s2.rich('thuThap.list4', { b })}</li>
        </ul>

        <div className={s.callout}>
          <span>
            <IconInfo />
          </span>
          <span>{s2.rich('thuThap.callout', { b })}</span>
        </div>
      </section>

      <section className={s.sec} id="khong-thu-thap">
        <h2>
          <span className={s.num}>4</span>
          {s2('khongThuThap.heading')}
        </h2>
        <p>{s2('khongThuThap.intro')}</p>
        <div className={s.grid2}>
          <div className={`${s.minicard} ${s.no}`}>
            <h4>
              <IconXCircle /> {s2('khongThuThap.item1')}
            </h4>
          </div>
          <div className={`${s.minicard} ${s.no}`}>
            <h4>
              <IconXCircle /> {s2('khongThuThap.item2')}
            </h4>
          </div>
          <div className={`${s.minicard} ${s.no}`}>
            <h4>
              <IconXCircle /> {s2('khongThuThap.item3')}
            </h4>
          </div>
          <div className={`${s.minicard} ${s.no}`}>
            <h4>
              <IconXCircle /> {s2('khongThuThap.item4')}
            </h4>
          </div>
        </div>
      </section>

      <section className={s.sec} id="su-dung">
        <h2>
          <span className={s.num}>5</span>
          {s2('suDung.heading')}
        </h2>
        <ul>
          <li>{s2('suDung.item1')}</li>
          <li>{s2('suDung.item2')}</li>
          <li>{s2('suDung.item3')}</li>
          <li>{s2('suDung.item4')}</li>
        </ul>
        <p className={s.muted}>{s2('suDung.muted')}</p>
      </section>

      <section className={s.sec} id="bao-mat">
        <h2>
          <span className={s.num}>6</span>
          {s2('baoMat.heading')}
        </h2>
        <ul>
          <li>{s2.rich('baoMat.item1', { b })}</li>
          <li>{s2.rich('baoMat.item2', richTags)}</li>
          <li>{s2.rich('baoMat.item3', { b })}</li>
          <li>{s2.rich('baoMat.item4', { b })}</li>
        </ul>
      </section>

      <section className={s.sec} id="chia-se">
        <h2>
          <span className={s.num}>7</span>
          {s2('chiaSe.heading')}
        </h2>
        <p>{s2.rich('chiaSe.body', { b })}</p>
        <div className={s.callout}>
          <span>
            <IconClock />
          </span>
          <span>{s2.rich('chiaSe.callout', { b })}</span>
        </div>
        <p className={s.muted}>{s2('chiaSe.muted')}</p>
      </section>

      {/* Đặt ngay sau "Chia sẻ dữ liệu": đăng nhập Google/Zalo CHÍNH LÀ một
          trường hợp bên thứ ba nhận dữ liệu, nên đọc liền mạch ở đây.
          Thêm 2026-07-29 theo specs/social_login REQ-10 + docs/adr/004. */}
      <section className={s.sec} id="dang-nhap-xa-hoi">
        <h2>
          <span className={s.num}>8</span>
          {s2('dangNhapXaHoi.heading')}
        </h2>
        <p>{s2.rich('dangNhapXaHoi.intro', { b })}</p>
        <p className={s.muted}>{s2.rich('dangNhapXaHoi.note', { b })}</p>
      </section>

      <section className={s.sec} id="quyen-hen">
        <h2>
          <span className={s.num}>9</span>
          {s2('quyenHen.heading')}
        </h2>
        <table className={s.data}>
          <tbody>
            <tr>
              <th>{s2('quyenHen.permission')}</th>
              <th>{s2('quyenHen.why')}</th>
            </tr>
            <tr>
              <td>{s2('quyenHen.row1Permission')}</td>
              <td>{s2('quyenHen.row1Why')}</td>
            </tr>
            <tr>
              <td>{s2('quyenHen.row2Permission')}</td>
              <td>{s2('quyenHen.row2Why')}</td>
            </tr>
          </tbody>
        </table>
        <p className={s.muted}>{s2('quyenHen.muted')}</p>
      </section>

      <section className={s.sec} id="quyen-cua-ban">
        <h2>
          <span className={s.num}>10</span>
          {s2('quyenCuaBan.heading')}
        </h2>
        <ul>
          <li>{s2.rich('quyenCuaBan.item1', { b })}</li>
          <li>{s2.rich('quyenCuaBan.item2', { b })}</li>
          <li>
            {s2.rich('quyenCuaBan.item3', {
              b,
              deleteLink: (chunks: ReactNode) => <Link href="/delete-account">{chunks}</Link>,
            })}
          </li>
          <li>{s2.rich('quyenCuaBan.item4', { b })}</li>
        </ul>
      </section>

      <section className={s.sec} id="luu-giu">
        <h2>
          <span className={s.num}>11</span>
          {s2('luuGiu.heading')}
        </h2>
        <p>{s2('luuGiu.body')}</p>
      </section>

      <section className={s.sec} id="tre-em">
        <h2>
          <span className={s.num}>12</span>
          {s2('treEm.heading')}
        </h2>
        <p>{s2('treEm.body')}</p>
      </section>

      <section className={s.sec} id="thay-doi">
        <h2>
          <span className={s.num}>13</span>
          {s2('thayDoi.heading')}
        </h2>
        <p>{s2('thayDoi.body')}</p>
      </section>

      {/* Danh sách nhận tin (specs/newsletter REQ-6). Đặt ngay trước "Liên hệ"
          vì mục withdraw dẫn thẳng xuống đó, và vì chèn ở đây chỉ phải đánh số
          lại 1 mục thay vì 6.
          ⚠️ Bảng `newsletter_subscriptions` KHÔNG có cột IP/user-agent — đừng
          thêm câu "chúng tôi lưu IP của bạn" vào đây cho giống mục liên hệ. */}
      <section className={s.sec} id="nhan-tin">
        <h2>
          <span className={s.num}>14</span>
          {s2('nhanTin.heading')}
        </h2>
        <p>{s2.rich('nhanTin.intro', { b })}</p>
        <p>{s2.rich('nhanTin.purpose', { b })}</p>
        <p>{s2.rich('nhanTin.doubleOptIn', { b })}</p>
        <p>{s2.rich('nhanTin.sender', { b })}</p>
        <p>{s2.rich('nhanTin.withdraw', { b })}</p>
      </section>

      <section className={s.sec} id="lien-he">
        <h2>
          <span className={s.num}>15</span>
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
