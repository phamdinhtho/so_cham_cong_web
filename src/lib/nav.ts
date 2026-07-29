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

export const CONTACT_EMAIL = 'phamdinhtho.0105@gmail.com'
