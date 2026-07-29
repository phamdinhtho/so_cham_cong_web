import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Link } from '@/i18n/navigation'
import { CONTACT_EMAIL, NAV } from '@/lib/nav'
import { Logo } from './Logo'
import s from './Footer.module.css'

interface FooterProps {
  /**
   * Hiện hàng link 4 trang pháp lý (bố cục 1 dòng, dùng ở các trang tài liệu).
   * Trang chủ tắt đi vì đã có dải link pháp lý riêng ngay trên footer — để cả 2
   * là cùng một bộ link hai lần trong một màn hình.
   */
  nav?: boolean
  /** Hiện email liên hệ. */
  contact?: boolean
  /**
   * Bố cục 4 cột (thương hiệu / sản phẩm / tài liệu / liên hệ). Chỉ trang chủ
   * bật: trang đó dài và cần chỗ gom link, còn 4 trang pháp lý thì footer 1
   * dòng là đủ — nhồi 4 cột vào đó chỉ làm nặng chân trang mà không ai bấm.
   *
   * Khi bật, `nav`/`contact` bị bỏ qua (các cột đã bao gồm hết).
   */
  columns?: ReactNode
}

export function Footer({ nav = true, contact = false, columns }: FooterProps) {
  const t = useTranslations('common')

  if (columns) {
    return (
      <footer className={s.site}>
        {columns}
        <div className={s.bottom}>
          <span>{t('footer.copyright')}</span>
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>
      </footer>
    )
  }

  return (
    <footer className={s.footer}>
      <span>{t('footer.copyright')}</span>
      {nav ? (
        <span className={s.footlinks}>
          {NAV.map((item) => (
            <Link key={item.key} href={item.href}>
              {t(`nav.${item.key}`)}
            </Link>
          ))}
        </span>
      ) : null}
      {contact ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : null}
    </footer>
  )
}

/**
 * Khối 4 cột truyền vào `Footer columns=`. Tách ra khỏi `Footer` để `Footer`
 * không phải biết nội dung riêng của trang chủ (nhãn "Sản phẩm", "Tài liệu"…
 * nằm ở namespace `home`, không phải `common`).
 */
export function FooterColumns({
  about,
  productHeading,
  productLinks,
  docsHeading,
  docsLinks,
  contactHeading,
  contactLinks,
  brand,
}: {
  about: string
  productHeading: string
  productLinks: ReactNode
  docsHeading: string
  docsLinks: ReactNode
  contactHeading: string
  contactLinks: ReactNode
  brand: string
}) {
  return (
    <div className={s.grid}>
      <div>
        <Link className={s.brand} href="/">
          <Logo className={s.brandLogo} />
          <span>{brand}</span>
        </Link>
        <p className={s.about}>{about}</p>
      </div>

      <div className={s.col}>
        <h2 className={s.colHeading}>{productHeading}</h2>
        <ul className={s.colList}>{productLinks}</ul>
      </div>

      <div className={s.col}>
        <h2 className={s.colHeading}>{docsHeading}</h2>
        <ul className={s.colList}>{docsLinks}</ul>
      </div>

      <div className={s.col}>
        <h2 className={s.colHeading}>{contactHeading}</h2>
        <ul className={s.colList}>{contactLinks}</ul>
      </div>
    </div>
  )
}
