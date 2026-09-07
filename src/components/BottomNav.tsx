'use client'

import { useTranslations } from 'next-intl'
import { Link, usePathname } from '@/i18n/navigation'
import { APP_NAV, type AppNavKey } from '@/lib/nav'
import {
  IconCalendarCheck,
  IconChart,
  IconPayments,
  IconSettings,
  IconUsers,
} from './icons'
import { LinkPendingSwap } from './LinkPending'
import s from './BottomNav.module.css'

/**
 * Thanh tab dưới đáy — điều hướng chính trên điện thoại.
 *
 * ## Vì sao có nó (đo được, không phải sở thích)
 *
 * Bản trước chỉ có nav ở header, và nav đó `flex-wrap: wrap` (cố ý — xem
 * `AppShell.module.css`, cuộn ngang là giấu bớt mục). Hệ quả trên khổ 390px: 5
 * pill xuống **2 hàng**, hàng nút (chuông/EN/theme/avatar) rớt xuống **hàng thứ
 * ba** ⇒ **~185px trong 844px (22% màn hình)** là chrome, trước khi tới nội dung.
 *
 * Thanh đáy trả lại chỗ đó, và còn nằm trong tầm ngón cái — nav ở đỉnh màn hình
 * là chỗ khó với nhất trên điện thoại một tay.
 *
 * 📌 Cùng khuôn với app Flutter (`BottomNav` của design system), nên người dùng
 * đã quen: đa số người dùng chế độ Cá nhân đến từ bản mobile.
 *
 * ## Hai điều đừng bỏ khi sửa
 *
 * - `env(safe-area-inset-bottom)`: thiếu nó thì trên iPhone có gạch home, hàng
 *   nhãn nằm **dưới** vùng bấm được.
 * - `AppShell` phải chừa `padding-bottom` cho `<main>` bằng chiều cao thanh này,
 *   nếu không nội dung cuối trang bị thanh che vĩnh viễn.
 */
const ICONS: Record<AppNavKey, (p: { className?: string }) => React.ReactElement> = {
  overview: IconChart,
  org: IconUsers,
  entries: IconCalendarCheck,
  reconcile: IconPayments,
  settings: IconSettings,
}

export function BottomNav() {
  const t = useTranslations('common')
  const pathname = usePathname()

  return (
    <nav className={s.bar} aria-label={t('brand')}>
      {APP_NAV.map((item) => {
        const Icon = ICONS[item.key]
        const current = pathname === item.href
        return (
          <Link
            key={item.key}
            href={item.href}
            className={current ? `${s.item} ${s.current}` : s.item}
            aria-current={current ? 'page' : undefined}
          >
            {/*
              Vòng quay THAY icon (không nhồi thêm): mục này xếp dọc icon-trên-nhãn
              nên thêm phần tử là đẩy nhãn xuống và cả thanh cao lên.
            */}
            <span className={s.icon}>
              <LinkPendingSwap>
                <Icon />
              </LinkPendingSwap>
            </span>
            <span className={s.label}>{t(`nav.${item.key}`)}</span>
          </Link>
        )
      })}
    </nav>
  )
}
