'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Link } from '@/i18n/navigation'
import { NAV, type NavKey } from '@/lib/nav'
import { IconMenu } from './icons'
import { LangToggle } from './LangToggle'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'
import s from './TopBar.module.css'

interface TopBarProps {
  current: NavKey
  /** Dòng phụ dưới tên brand — đã được resolve (t()/t.rich()) bởi trang gọi. */
  subtitle: ReactNode
  /** Chỉ trang có mục lục mới truyền — hiện nút mở drawer ở mobile. */
  onMenuClick?: () => void
}

export function TopBar({ current, subtitle, onMenuClick }: TopBarProps) {
  const t = useTranslations('common')

  return (
    <div className={s.topbar}>
      <div className={s.inner}>
        {onMenuClick ? (
          <button
            type="button"
            className={`pillbtn ${s.menuToggle}`}
            aria-label={t('menuToggleLabel')}
            onClick={onMenuClick}
          >
            <IconMenu />
          </button>
        ) : null}

        <Link className={s.brand} href="/">
          <Logo />
          <span>
            {t('brand')}
            <small>{subtitle}</small>
          </span>
        </Link>

        <div className={s.doclinks}>
          {NAV.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={item.key === current ? s.current : undefined}
              aria-current={item.key === current ? 'page' : undefined}
            >
              {t(`nav.${item.key}`)}
            </Link>
          ))}
        </div>

        <div className={s.actions}>
          <LangToggle />
          <ThemeToggle />
        </div>
      </div>
    </div>
  )
}
