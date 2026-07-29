import type { ReactNode } from 'react'
import s from './Hero.module.css'

interface HeroProps {
  badge: { icon: ReactNode; label: ReactNode }
  title: ReactNode
  lead: ReactNode
  /** Hàng "Có hiệu lực từ / Cập nhật lần cuối / Phiên bản áp dụng", đã resolve. */
  meta?: ReactNode[]
}

export function Hero({ badge, title, lead, meta }: HeroProps) {
  return (
    <div className={s.hero}>
      <span className={s.badge}>
        {badge.icon} {badge.label}
      </span>
      <h1>{title}</h1>
      <p className={s.lead}>{lead}</p>
      {meta?.length ? (
        <div className={s.meta}>
          {meta.map((item, i) => (
            <span key={i}>{item}</span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
