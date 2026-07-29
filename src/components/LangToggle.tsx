'use client'

import { useLocale } from 'next-intl'
import { usePathname, useRouter } from '@/i18n/navigation'

/** Nhãn nút là locale sẽ chuyển sang — bấm để chuyển ngôn ngữ ngay tại trang đang xem. */
export function LangToggle() {
  const locale = useLocale()
  const pathname = usePathname()
  const router = useRouter()
  const target = locale === 'vi' ? 'en' : 'vi'

  return (
    <button
      type="button"
      className="pillbtn"
      onClick={() => router.replace(pathname, { locale: target })}
    >
      {target.toUpperCase()}
    </button>
  )
}
