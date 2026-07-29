import { defineRouting } from 'next-intl/routing'

// as-needed: locale mặc định (vi) không có prefix (giữ nguyên /privacy như
// site tĩnh cũ, không phải đổi link), locale còn lại có prefix (/en/privacy).
export const routing = defineRouting({
  locales: ['vi', 'en'],
  defaultLocale: 'vi',
  localePrefix: 'as-needed',
})

export type AppLocale = (typeof routing.locales)[number]
