import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { IconCalendarCheck, IconShield, IconSmartphone } from './icons'
import { LangToggle } from './LangToggle'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'
import s from './AuthShell.module.css'

/**
 * Khung cho 4 trang auth công khai (`(auth)/*`).
 *
 * Tách riêng khỏi `TopBar` (nav 4 trang pháp lý) và `AppShell` (nav của người
 * đã đăng nhập): ở đây người dùng chưa đăng nhập và chỉ nên có 1 việc để làm,
 * nên cố ý KHÔNG có nav — chỉ đổi ngôn ngữ/theme.
 *
 * **Bố cục 2 cột từ 900px trở lên**: panel thương hiệu (trái) + form (phải).
 * Trước đây là 1 card 440px giữa trang trống trơn — trên màn hình rộng nó là
 * một hộp nhỏ lơ lửng, và người dùng vừa rời trang chủ là mất hẳn ngữ cảnh sản
 * phẩm. Panel trái giữ ngữ cảnh đó, đồng thời khiến cột phải chỉ còn đúng 1 thứ
 * để nhìn. Dưới 900px panel trái ẩn hoàn toàn (nội dung phụ, không đáng chiếm
 * chiều cao trên điện thoại) và bố cục quay về 1 cột như cũ.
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
  const t = await getTranslations({ locale, namespace: 'auth.shell' })

  const points = [
    { key: 'pointEntry', Icon: IconCalendarCheck },
    { key: 'pointSync', Icon: IconSmartphone },
    { key: 'pointSecurity', Icon: IconShield },
  ] as const

  return (
    <div className={s.page}>
      <aside className={s.brandPanel}>
        <Link className={s.brandMark} href="/">
          <Logo className={s.brandLogo} />
          <span>{common('brand')}</span>
        </Link>

        <div className={s.brandBody}>
          <h2 className={s.brandHeadline}>{t('headline')}</h2>
          <ul className={s.brandPoints}>
            {points.map(({ key, Icon }) => (
              <li key={key} className={s.brandPoint}>
                <span className={s.brandPointIcon}>
                  <Icon />
                </span>
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className={s.brandFoot}>{common('footer.copyright')}</p>
      </aside>

      <div className={s.formPanel}>
        <div className={s.formTopbar}>
          {/* Logo chỉ hiện dưới 900px — trên desktop panel trái đã có logo, hiện
              lần nữa là lặp trong cùng một màn hình. */}
          <Link className={s.mobileMark} href="/">
            <Logo className={s.mobileLogo} />
            <span>{common('brand')}</span>
          </Link>
          <div className={s.actions}>
            <LangToggle />
            <ThemeToggle />
          </div>
        </div>

        <div className={s.formCenter}>
          <main className={s.card}>
            <div className={s.head}>
              <h1 className={s.title}>{title}</h1>
              {lead ? <p className={s.lead}>{lead}</p> : null}
            </div>
            {children}
            {footer ? <div className={s.footer}>{footer}</div> : null}
          </main>
        </div>
      </div>
    </div>
  )
}
