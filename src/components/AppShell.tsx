'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Link, usePathname } from '@/i18n/navigation'
import type { AppMode } from '@/lib/mode'
import { APP_NAV } from '@/lib/nav'
import type { OrgMembershipSummary } from '@/lib/org'
import { AccountMenu } from './AccountMenu'
import { BottomNav } from './BottomNav'
import { IconBell } from './icons'
import { LangToggle } from './LangToggle'
import { QrScanButton } from './QrScanButton'
import { LinkPending } from './LinkPending'
import { Logo } from './Logo'
import { APP_NAV_ICONS } from './nav-icons'
import { ThemeToggle } from './ThemeToggle'
import s from './AppShell.module.css'

/**
 * Khung cho `(app)/*` — người dùng đã đăng nhập.
 *
 * KHÔNG dùng lại `TopBar`: khác hẳn đối tượng và nav (Chấm công / Đối soát /
 * Thiết lập, không có 4 link pháp lý). Tái dùng `LangToggle`/`ThemeToggle`
 * nguyên trạng.
 *
 * Là Client Component vì `usePathname()` (đánh dấu mục nav đang mở) là hook —
 * phần dữ liệu user do Server Component (`(app)/layout.tsx`) đọc rồi truyền vào
 * qua props.
 *
 * 🔴 Sửa 2026-07-30: doc cũ ghi nav là "Chấm công/Loại công/Thống kê" và ghi lý do
 * là-Client là "nút đăng xuất cần onClick". Cả hai đã lỗi thời — nav gộp còn 3 mục,
 * và đăng xuất đã chuyển vào `AccountMenu`.
 */
export function AppShell({
  userName,
  email,
  avatarUrl,
  mode,
  orgName,
  memberships = [],
  selectedOrgId = null,
  unreadCount = 0,
  children,
}: {
  /** Tên hiển thị; layout truyền `full_name ?? user_name`. */
  userName: string
  email: string
  avatarUrl: string | null
  /** Chế độ Cá nhân / Tổ chức — chỉ chuyển tiếp xuống `AccountMenu`. */
  mode: AppMode
  /** Tên tổ chức, `null` nếu chưa thuộc tổ chức nào (hoặc đang ở chế độ Cá nhân). */
  orgName: string | null
  /**
   * rbac_tenant REQ-4.1 — công ty của tài khoản, chỉ chuyển tiếp xuống
   * `AccountMenu`. Mặc định rỗng: chế độ Cá nhân không gọi endpoint này.
   */
  memberships?: OrgMembershipSummary[]
  /** Cookie `scc_org_id`; chỉ chuyển tiếp xuống `AccountMenu`. */
  selectedOrgId?: string | null
  /**
   * O10 — số thông báo chưa đọc. `0` ⇒ chuông không có huy hiệu.
   *
   * 📌 Chuông nằm ở **header**, KHÔNG phải mục nav thứ sáu. `lib/nav.ts` giữ 5
   * mục theo yêu cầu *"ít màn hình"* của chủ dự án, và một biểu tượng có huy
   * hiệu là chỗ người dùng đã quen tìm thông báo. Thay đổi so với
   * `design.web.md` bản đầu — xem Changelog của file đó.
   */
  unreadCount?: number
  children: ReactNode
}) {
  const t = useTranslations('common')
  const pathname = usePathname()

  return (
    <div className={s.page}>
      <header className={s.topbar}>
        <div className={s.inner}>
          <div className={s.brandGroup}>
            <Link className={s.brand} href="/overview">
              <Logo />
              <span>{t('brand')}</span>
            </Link>
            <Link
              href={mode === 'org' ? '/org?tab=settings' : '/org'}
              className={`${s.modeBadge} ${s.modeBadgeLink} ${mode === 'org' ? s.modeOrg : s.modePersonal}`}
              title={
                mode === 'org'
                  ? t('modeBadgeOrgTitle', { name: orgName ?? '' })
                  : t('modeBadgePersonalTitle')
              }
              aria-label={mode === 'org' ? t('modeOrgLabel') : t('modePersonalLabel')}
            >
              <span className={s.modeDot} aria-hidden />
              <span className={s.modeText}>
                {mode === 'org' ? (orgName ? orgName : t('modeOrg')) : t('modePersonal')}
              </span>
            </Link>
          </div>

          <nav className={s.nav} aria-label={t('brand')}>
            {APP_NAV.map((item) => {
              const Icon = APP_NAV_ICONS[item.key]
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={pathname === item.href ? s.current : undefined}
                  aria-current={pathname === item.href ? 'page' : undefined}
                >
                  <Icon />
                  {t(`nav.${item.key}`)}
                  <LinkPending />
                </Link>
              )
            })}
          </nav>

          <div className={s.actions}>
            {/*
              Quét mã QR (đăng nhập web / mã mời) — CẢ hai chế độ, đặt trước chuông.
              `specs/login_approval_via_app/` REQ-18.1. `memberships` không rỗng ⇒ đã thuộc tổ chức.
            */}
            <QrScanButton hasOrg={memberships.length > 0} />
            {/* O10 — chỉ chế độ Tổ chức có thông báo (REQ-5). */}
            {mode === 'org' && (
              <Link
                href="/notifications"
                className={s.bell}
                aria-label={
                  unreadCount > 0
                    ? t('notifBellUnread', { count: unreadCount })
                    : t('notifBell')
                }
              >
                <IconBell />
                {unreadCount > 0 && (
                  <span className={s.badge}>{unreadCount > 99 ? '99+' : unreadCount}</span>
                )}
              </Link>
            )}
            <LangToggle />
            <ThemeToggle />
            {/*
              Tên + avatar + mọi tiện ích bảo mật gom vào menu Tài khoản (yêu cầu
              2026-07-30). Trước đó header có tên trần + nút Đăng xuất rời, còn hồ
              sơ / đổi mật khẩu / xoá tài khoản thì web KHÔNG có đường nào.
            */}
            <AccountMenu
              userName={userName}
              email={email}
              avatarUrl={avatarUrl}
              mode={mode}
              orgName={orgName}
              memberships={memberships}
              selectedOrgId={selectedOrgId}
            />
          </div>
        </div>
      </header>

      <main className={s.main}>{children}</main>

      {/*
        Điều hướng chính trên điện thoại. Nav ở header bị ẩn dưới 720px (xem
        `AppShell.module.css`) — hai thanh nav cùng hiện là hai chỗ nói cùng một
        điều, và trên khổ 390px thì đó là 22% màn hình.
      */}
      <BottomNav />
    </div>
  )
}
