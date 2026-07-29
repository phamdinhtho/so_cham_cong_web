'use client'

import Link from 'next/link'
import { NAV, type NavKey } from '@/lib/nav'
import { IconMenu } from './icons'
import { LangToggle } from './LangToggle'
import { Logo } from './Logo'
import { T } from './T'
import { ThemeToggle } from './ThemeToggle'
import s from './TopBar.module.css'

interface TopBarProps {
  current: NavKey
  /** Dòng phụ dưới tên brand — thường là tên trang hiện tại. */
  subtitle: { vi: string; en: string }
  /** Chỉ trang có mục lục mới truyền — hiện nút mở drawer ở mobile. */
  onMenuClick?: () => void
}

export function TopBar({ current, subtitle, onMenuClick }: TopBarProps) {
  return (
    <div className={s.topbar}>
      <div className={s.inner}>
        {onMenuClick ? (
          <button
            type="button"
            className={`pillbtn ${s.menuToggle}`}
            aria-label="Mở mục lục"
            onClick={onMenuClick}
          >
            <IconMenu />
          </button>
        ) : null}

        <Link className={s.brand} href="/">
          <Logo />
          <span>
            Sổ Chấm Công
            <small>
              <T vi={subtitle.vi} en={subtitle.en} />
            </small>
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
              <T vi={item.vi} en={item.en} />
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
