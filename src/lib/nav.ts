export type NavKey = 'home' | 'privacy' | 'terms' | 'deleteAccount'

export interface NavItem {
  /** Khớp key con dưới `common.nav` trong src/messages/*.json. */
  key: NavKey
  href: string
}

export const NAV: NavItem[] = [
  { key: 'home', href: '/' },
  { key: 'privacy', href: '/privacy' },
  { key: 'terms', href: '/terms' },
  { key: 'deleteAccount', href: '/delete-account' },
]

export type AppNavKey = 'entries' | 'workTypes' | 'stats'

export interface AppNavItem {
  /** Khớp key con dưới `common.nav` trong src/messages/*.json. */
  key: AppNavKey
  href: string
}

/**
 * Nav của người đã đăng nhập (`AppShell`) — TÁCH RIÊNG khỏi `NAV` ở trên.
 * `NAV` là nav công khai cho 4 trang pháp lý; gộp 2 cái là hiện link pháp lý
 * trong app và hiện link chấm công cho người chưa đăng nhập.
 */
export const APP_NAV: AppNavItem[] = [
  { key: 'entries', href: '/entries' },
  { key: 'workTypes', href: '/work-types' },
  { key: 'stats', href: '/stats' },
]

export const CONTACT_EMAIL = 'support.attendance@gmail.com'
