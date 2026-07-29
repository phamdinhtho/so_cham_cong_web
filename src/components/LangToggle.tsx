'use client'

import { useLocale } from 'next-intl'
import { getPathname, usePathname } from '@/i18n/navigation'

/**
 * Nhãn nút là locale sẽ chuyển sang — bấm để chuyển ngôn ngữ ngay tại trang
 * đang xem. Cố tình dùng `window.location.href` (hard navigation) thay vì
 * `router.replace` (soft, client-side): `[locale]/layout.tsx` chứa
 * `<Script strategy="beforeInteractive">` set theme trước paint — soft
 * navigation re-render layout đó trên client mà không chạy lại script,
 * khiến theme bị reset về mặc định + React báo lỗi "script tag while
 * rendering". Hard navigation nạp lại trang thật, script chạy lại đúng như
 * lần đầu vào trang — không mất theme, không lỗi.
 */
export function LangToggle() {
  const locale = useLocale()
  const pathname = usePathname()
  const target = locale === 'vi' ? 'en' : 'vi'

  return (
    <button
      type="button"
      className="pillbtn"
      onClick={() => {
        window.location.href = getPathname({ href: pathname, locale: target })
      }}
    >
      {target.toUpperCase()}
    </button>
  )
}
