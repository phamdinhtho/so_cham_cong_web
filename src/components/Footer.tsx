import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { NAV } from '@/lib/nav'
import s from './Footer.module.css'

export function Footer() {
  const t = useTranslations('common')

  return (
    <footer className={s.footer}>
      <span>{t('footer.copyright')}</span>
      <span className={s.footlinks}>
        {NAV.map((item) => (
          <Link key={item.key} href={item.href}>
            {t(`nav.${item.key}`)}
          </Link>
        ))}
      </span>
    </footer>
  )
}
