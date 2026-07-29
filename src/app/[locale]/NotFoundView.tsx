'use client'

import { useTranslations } from 'next-intl'
import { useSyncExternalStore, type ReactNode } from 'react'
import {
  IconArrowLeft,
  IconCompass,
  IconHome,
  IconLock,
  IconLogIn,
  IconTrash,
  IconUserPlus,
} from '@/components/icons'
import { Link, useRouter } from '@/i18n/navigation'
import { CONTACT_EMAIL } from '@/lib/nav'
import s from '@/styles/notFound.module.css'

/**
 * Ruột của trang 404 trong cây `[locale]`.
 *
 * Bản design: `so_cham_cong_design_system/ui_kits/web/not-found.html`
 * (biến thể "404 công khai"). Vỏ trang (TopBar/Footer) do `not-found.tsx` lo.
 *
 * Là Client Component vì hai chi tiết chỉ biết được ở trình duyệt: đường dẫn
 * người dùng vừa gõ, và có lịch sử để quay lại hay không.
 */

const SUGGESTIONS: { key: string; href: string; icon: ReactNode }[] = [
  { key: 'login', href: '/login', icon: <IconLogIn /> },
  { key: 'register', href: '/register', icon: <IconUserPlus /> },
  { key: 'privacy', href: '/privacy', icon: <IconLock /> },
  { key: 'deleteAccount', href: '/delete-account', icon: <IconTrash /> },
]

/**
 * Hai giá trị chỉ có ở trình duyệt, đọc qua `useSyncExternalStore` chứ không
 * `useState` + `useEffect`.
 *
 * Trang này được prerender lúc build (nó là not-found của một cây route tĩnh),
 * nên `usePathname()` sẽ trả về đường dẫn LÚC BUILD chứ không phải đường dẫn
 * người dùng vừa gõ. Còn đọc thẳng `window.*` khi render thì HTML tĩnh lệch
 * với lần render đầu ở client (hydration mismatch). `useSyncExternalStore` là
 * cách React chỉ định cho đúng tình huống này: server + lần hydrate đầu dùng
 * `*OnServer`, xong React tự render lại bằng giá trị thật của trình duyệt.
 *
 * `subscribeNever` không đăng ký gì vì cả hai giá trị không đổi trong vòng đời
 * của trang 404 — người dùng bấm đi đâu là rời trang, không phải cập nhật nó.
 */
const subscribeNever = () => () => {}
const readPath = () => window.location.pathname
const readPathOnServer = () => null
const readCanGoBack = () => window.history.length > 1
const readCanGoBackOnServer = () => false

export function NotFoundView() {
  const t = useTranslations('notFound')
  const router = useRouter()

  /**
   * Chuỗi này do người dùng kiểm soát nhưng render qua JSX nên React tự escape
   * — KHÔNG được đổi sang `dangerouslySetInnerHTML`, đó là XSS phản chiếu.
   */
  const path = useSyncExternalStore(subscribeNever, readPath, readPathOnServer)

  /**
   * Ước lượng duy nhất mà trình duyệt cho phép: `history.length > 1` nghĩa là
   * tab này đã ở đâu đó trước khi tới đây. Mở 404 từ link ngoài hoặc tab mới
   * thì = 1, lúc đó "Quay lại trang trước" không có chỗ nào để về — ẩn hẳn.
   */
  const canGoBack = useSyncExternalStore(subscribeNever, readCanGoBack, readCanGoBackOnServer)

  return (
    <main className={s.block}>
      <div className={s.icon}>
        <IconCompass />
      </div>
      <span className={s.code}>{t('code')}</span>
      <h1 className={s.title}>{t('title')}</h1>
      <p className={s.lead}>{t('lead')}</p>

      <div className={s.pathSlot}>{path ? <p className={s.path}>{path}</p> : null}</div>

      <div className={s.ctaRow}>
        <Link className={s.btnPrimary} href="/">
          <IconHome /> {t('backHome')}
        </Link>
        {canGoBack ? (
          <button type="button" className={s.btnSecondary} onClick={() => router.back()}>
            <IconArrowLeft /> {t('goBack')}
          </button>
        ) : null}
      </div>

      <div className={s.links}>
        <h2 className={s.linksHeading}>{t('suggestionsHeading')}</h2>
        <div className={s.linkGrid}>
          {SUGGESTIONS.map((item) => (
            <Link key={item.key} className={s.linkCard} href={item.href}>
              <span className={s.linkIcon}>{item.icon}</span>
              <span>
                <span className={s.linkTitle}>{t(`suggestions.${item.key}.title`)}</span>
                <span className={s.linkDesc}>{t(`suggestions.${item.key}.desc`)}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>

      <p className={s.help}>
        {t('help')} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </main>
  )
}
