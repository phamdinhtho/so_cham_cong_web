'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { NavKey } from '@/lib/nav'
import doc from '@/styles/doc.module.css'
import { BackToTop } from './BackToTop'
import { Footer } from './Footer'
import { T } from './T'
import { TopBar } from './TopBar'
import s from './DocShell.module.css'

export interface TocItem {
  /** Phải khớp `id` của <section> tương ứng trong nội dung trang. */
  id: string
  vi: string
  en: string
}

interface DocShellProps {
  current: NavKey
  subtitle: { vi: string; en: string }
  hero: ReactNode
  toc: TocItem[]
  children: ReactNode
}

/**
 * Khung chung của 3 trang dài (privacy / terms / delete-account): topbar, mục
 * lục dính bên trái (drawer ở mobile), và card chứa nội dung.
 *
 * Là client component vì nút mở drawer nằm trên topbar nhưng điều khiển mục
 * lục ở dưới — cả 2 phải dùng chung một state. Nội dung trang vẫn do server
 * render và truyền vào qua `children`.
 */
export function DocShell({ current, subtitle, hero, toc, children }: DocShellProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const ids = toc.map((item) => item.id).join('|')

  useEffect(() => {
    const sections = ids
      .split('|')
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (sections.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id)
        }
      },
      { rootMargin: '-20% 0px -70% 0px' },
    )
    for (const section of sections) observer.observe(section)
    return () => observer.disconnect()
  }, [ids])

  return (
    <>
      <TopBar current={current} subtitle={subtitle} onMenuClick={() => setOpen(true)} />

      <div
        className={`${s.scrim}${open ? ` ${s.show}` : ''}`}
        aria-hidden
        onClick={() => setOpen(false)}
      />

      <div id="top" />
      {hero}

      <div className={s.layout}>
        <nav className={`${s.toc}${open ? ` ${s.open}` : ''}`} aria-label="Mục lục">
          <T as="h4" vi="Mục lục" en="Contents" />
          <ol>
            {toc.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className={active === item.id ? s.active : undefined}
                  onClick={() => setOpen(false)}
                >
                  <T vi={item.vi} en={item.en} />
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <main className={s.doc}>
          <div className={doc.card}>{children}</div>
        </main>
      </div>

      <Footer />
      <BackToTop />
    </>
  )
}
