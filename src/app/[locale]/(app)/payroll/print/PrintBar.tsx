'use client'

import { Link } from '@/i18n/navigation'
import s from './PayrollSlipsDoc.module.css'

/**
 * Thanh tuỳ chọn — KHÔNG bao giờ lên giấy. Nó ẩn bằng `.bar { display: none }`
 * TRONG khối `@media print` của `PayrollSlipsDoc.module.css` (một chỗ, một
 * nguồn — bài học O14), file này không khai luật in nào.
 */
export function PrintBar({
  printLabel,
  backLabel,
  backHref,
  count,
  countLabel,
}: {
  printLabel: string
  backLabel: string
  backHref: string
  count: number
  countLabel: string
}) {
  return (
    <div className={s.bar}>
      <Link href={backHref}>← {backLabel}</Link>
      <span>
        {count} {countLabel}
      </span>
      <button onClick={() => window.print()}>{printLabel}</button>
    </div>
  )
}
