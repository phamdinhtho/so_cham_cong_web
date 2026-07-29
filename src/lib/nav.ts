export type NavKey = 'home' | 'privacy' | 'terms' | 'delete-account'

export interface NavItem {
  key: NavKey
  href: string
  vi: string
  en: string
}

export const NAV: NavItem[] = [
  { key: 'home', href: '/', vi: 'Trang chủ', en: 'Home' },
  { key: 'privacy', href: '/privacy', vi: 'Quyền riêng tư', en: 'Privacy' },
  { key: 'terms', href: '/terms', vi: 'Điều khoản', en: 'Terms' },
  { key: 'delete-account', href: '/delete-account', vi: 'Xoá tài khoản', en: 'Delete account' },
]

export const CONTACT_EMAIL = 'phamdinhtho.0105@gmail.com'
