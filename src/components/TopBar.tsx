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
  /**
   * Trang đang mở, để tô sáng link tương ứng. Bỏ trống → **không** hiện hàng
   * link pháp lý: trang chủ là trang giới thiệu sản phẩm, đặt 4 link tài liệu
   * ở chỗ dễ bấm nhất là mời người ta đi đọc điều khoản thay vì dùng thử. Ở
   * đó link pháp lý nằm ở dải cuối trang.
   */
  current?: NavKey
  /** Dòng phụ dưới tên brand — đã được resolve (t()/t.rich()) bởi trang gọi. */
  subtitle?: ReactNode
  /** Chỉ trang có mục lục mới truyền — hiện nút mở drawer ở mobile. */
  onMenuClick?: () => void
  /**
   * Nút hành động bên phải (vd. Đăng nhập / Tạo tài khoản ở trang chủ).
   *
   * ⚠️ Tự ẩn ở ≤720px, lý do đo được chứ không phải thẩm mỹ: brand + 2 toggle
   * + 2 nút này rộng 336px, không vừa 430px, mà `.inner` KHÔNG wrap → topbar
   * đẩy rộng hơn viewport và cắt phải MỌI section bên dưới
   * (`doc.scrollWidth` 511 > 430). Nơi truyền `cta` phải tự lo đường đi khác
   * ở mobile — trang chủ có sẵn đúng 2 nút đó trong hero.
   */
  cta?: ReactNode
}

export function TopBar({ current, subtitle, onMenuClick, cta }: TopBarProps) {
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
            {subtitle ? <small>{subtitle}</small> : null}
          </span>
        </Link>

        {current ? (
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
        ) : null}

        <div className={s.actions}>
          <LangToggle />
          <ThemeToggle />
          {cta ? <div className={s.cta}>{cta}</div> : null}
        </div>
      </div>
    </div>
  )
}
