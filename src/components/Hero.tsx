import type { ReactNode } from 'react'
import { T } from './T'
import s from './Hero.module.css'

interface HeroProps {
  badge: { icon: ReactNode; vi: string; en: string }
  title: { vi: string; en: string }
  lead: { vi: ReactNode; en: ReactNode }
  /** Hàng "Có hiệu lực từ / Cập nhật lần cuối / Phiên bản áp dụng". */
  meta?: { vi: ReactNode; en: ReactNode }[]
}

export function Hero({ badge, title, lead, meta }: HeroProps) {
  return (
    <div className={s.hero}>
      <span className={s.badge}>
        {badge.icon} <T vi={badge.vi} en={badge.en} />
      </span>
      <h1>
        <T vi={title.vi} en={title.en} />
      </h1>
      <T as="p" className={s.lead} vi={lead.vi} en={lead.en} />
      {meta?.length ? (
        <div className={s.meta}>
          {meta.map((item, i) => (
            <T key={i} vi={item.vi} en={item.en} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
