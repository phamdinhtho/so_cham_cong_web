import Link from 'next/link'
import { NAV } from '@/lib/nav'
import { T } from './T'
import s from './Footer.module.css'

export function Footer() {
  return (
    <footer className={s.footer}>
      <T
        vi="© 2026 Sổ Chấm Công. Đã đăng ký bản quyền."
        en="© 2026 Sổ Chấm Công. All rights reserved."
      />
      <span className={s.footlinks}>
        {NAV.map((item) => (
          <Link key={item.key} href={item.href}>
            <T vi={item.vi} en={item.en} />
          </Link>
        ))}
      </span>
    </footer>
  )
}
