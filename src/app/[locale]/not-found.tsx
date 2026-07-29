import { Footer } from '@/components/Footer'
import { TopBar } from '@/components/TopBar'
import { NotFoundView } from './NotFoundView'

/**
 * 404 cho mọi URL nằm trong cây `[locale]` — chạy khi `notFound()` được gọi ở
 * bất kỳ route con nào, và cho mọi đường dẫn không khớp route nào (qua
 * `[locale]/[...rest]/page.tsx`).
 *
 * Bản design: `so_cham_cong_design_system/ui_kits/web/not-found.html`
 * (tab "404 công khai").
 *
 * Giữ nguyên vỏ marketing (TopBar + Footer): người tới đây đang bị chặn giữa
 * đường, bỏ nav đi là lấy nốt đường ra cuối cùng của họ.
 *
 * KHÔNG nhận `params` — Next không truyền params cho `not-found.tsx`, nên ở
 * đây không gọi được `setRequestLocale()` như Rule 7 yêu cầu với page. Locale
 * do `getRequestConfig` tự resolve từ request (xem `src/i18n/request.ts`).
 */
export default function LocaleNotFound() {
  return (
    <>
      <TopBar />
      <NotFoundView />
      <Footer nav contact />
    </>
  )
}
