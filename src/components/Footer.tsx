import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { CONTACT_EMAIL, NAV } from '@/lib/nav'
import s from './Footer.module.css'

interface FooterProps {
  /**
   * Hiện hàng link 4 trang pháp lý. Trang chủ tắt đi vì đã có dải link pháp lý
   * riêng ngay trên footer — để cả 2 là cùng một bộ link hai lần trong một
   * màn hình.
   */
  nav?: boolean
  /** Hiện email liên hệ. Trang chủ bật để có chỗ liên hệ mà không cần thêm trang. */
  contact?: boolean
}

export function Footer({ nav = true, contact = false }: FooterProps) {
  const t = useTranslations('common')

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
