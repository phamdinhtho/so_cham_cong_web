import { defineRouting } from 'next-intl/routing'

// as-needed: locale mặc định (vi) không có prefix (giữ nguyên /privacy như
// site tĩnh cũ, không phải đổi link), locale còn lại có prefix (/en/privacy).
// localeDetection: false — không tự đoán theo header Accept-Language của
// trình duyệt. Không tắt cái này thì 1 người mở trình duyệt tiếng Anh vào
// "/" sẽ bị tự chuyển sang "/en", phá quy tắc "mặc định luôn là tiếng Việt".
// Người dùng vẫn tự đổi được qua LangToggle hoặc gõ thẳng /en.
export const routing = defineRouting({
  locales: ['vi', 'en'],
  defaultLocale: 'vi',
  localePrefix: 'as-needed',
  localeDetection: false,
})

export type AppLocale = (typeof routing.locales)[number]
