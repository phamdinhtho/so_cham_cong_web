import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { LangToggle } from './LangToggle'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'
import s from './AuthShell.module.css'

/**
 * Khung cho 4 trang auth công khai (`(auth)/*`): logo + card giữa trang.
 *
 * Tách riêng khỏi `TopBar` (nav 4 trang pháp lý) và `AppShell` (nav của người
 * đã đăng nhập): ở đây người dùng chưa đăng nhập và chỉ nên có 1 việc để làm,
 * nên cố ý KHÔNG có nav — chỉ đổi ngôn ngữ/theme.
 */
export async function AuthShell({
  locale,
  title,
  lead,
  children,
  footer,
}: {
  locale: string
  title: string
  lead?: string
  children: ReactNode
  /** Link phụ dưới card (quên mật khẩu, chuyển đăng nhập/đăng ký). */
  footer?: ReactNode
}) {
  const common = await getTranslations({ locale, namespace: 'common' })

  return (
    <div className={s.page}>
      <div className={s.topbar}>
        <Link className={s.brand} href="/">
          <Logo />
          <span>{common('brand')}</span>
        </Link>
        <div className={s.actions}>
          <LangToggle />
          <ThemeToggle />
        </div>
      </div>

      <main className={s.card}>
        <h1 className={s.title}>{title}</h1>
        {lead ? <p className={s.lead}>{lead}</p> : null}
        {children}
      </main>

      {footer ? <div className={s.footer}>{footer}</div> : null}
    </div>
  )
}
