'use client'

import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { Link, usePathname, useRouter } from '@/i18n/navigation'
import { http } from '@/lib/http'
import { APP_NAV } from '@/lib/nav'
import { LangToggle } from './LangToggle'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'
import s from './AppShell.module.css'

/**
 * Khung cho `(app)/*` — người dùng đã đăng nhập.
 *
 * KHÔNG dùng lại `TopBar`: khác hẳn đối tượng và nav (Chấm công/Loại
 * công/Thống kê + đăng xuất, không có 4 link pháp lý). Tái dùng
 * `LangToggle`/`ThemeToggle` nguyên trạng.
 *
 * Là Client Component vì nút đăng xuất cần `onClick` — phần dữ liệu user do
 * Server Component (`(app)/layout.tsx`) đọc rồi truyền vào qua props.
 */
export function AppShell({
  userName,
  children,
}: {
  /** Tên hiển thị; layout truyền `full_name ?? user_name`. */
  userName: string
  children: ReactNode
}) {
  const t = useTranslations('common')
  const router = useRouter()
  const pathname = usePathname()
  const [loggingOut, setLoggingOut] = useState(false)

  async function logout() {
    setLoggingOut(true)
    try {
      await http.post('/auth/logout')
    } catch {
      // Logout lỗi (mạng/backend) vẫn đưa người dùng về trang đăng nhập: cookie
      // có thể đã bị xoá, và giữ họ ở lại trong app là tệ hơn.
    }
    router.push('/login')
    router.refresh()
  }

  return (
    <div className={s.page}>
      <header className={s.topbar}>
        <div className={s.inner}>
          <Link className={s.brand} href="/entries">
            <Logo />
            <span>{t('brand')}</span>
          </Link>

          <nav className={s.nav} aria-label={t('brand')}>
            {APP_NAV.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className={pathname === item.href ? s.current : undefined}
                aria-current={pathname === item.href ? 'page' : undefined}
              >
                {t(`nav.${item.key}`)}
              </Link>
            ))}
          </nav>

          <div className={s.actions}>
            <span className={s.userName}>{userName}</span>
            <button type="button" className="pillbtn" onClick={logout} disabled={loggingOut}>
              {t('logout')}
            </button>
            <LangToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className={s.main}>{children}</main>
    </div>
  )
}
