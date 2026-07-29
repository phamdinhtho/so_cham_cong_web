import { getRequestConfig } from 'next-intl/server'
import { routing } from './routing'

function isAppLocale(locale: string | undefined): locale is (typeof routing.locales)[number] {
  return locale !== undefined && (routing.locales as readonly string[]).includes(locale)
}

export default getRequestConfig(async ({ requestLocale, locale: explicitLocale }) => {
  // `explicitLocale` có sẵn khi caller (generateMetadata gọi getTranslations({locale, ...}))
  // đã biết chắc locale — dùng ngay, KHÔNG await `requestLocale`. `requestLocale` fallback
  // về headers()/cookie khi chưa có locale nào được cache (setRequestLocale), và bản thân
  // việc gọi headers() khiến Next.js đánh dấu route là dynamic — generateMetadata chạy
  // trước khi layout kịp gọi setRequestLocale nên luôn rơi vào nhánh này nếu không tránh.
  const requested = explicitLocale ?? (await requestLocale)
  const locale = isAppLocale(requested) ? requested : routing.defaultLocale

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  }
})
