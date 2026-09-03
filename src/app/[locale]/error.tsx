'use client'

import { ErrorView } from '@/components/ErrorView'
import { TopBar } from '@/components/TopBar'

/**
 * Lưới an toàn cho mọi lỗi chưa bắt được trong cây `[locale]` — trang công
 * khai, 4 trang auth, và mọi thứ dưới `(app)` không có boundary gần hơn.
 *
 * Trước file này, một `throw` lọt ra ngoài rơi vào error boundary MẶC ĐỊNH của
 * Next: bản dev hiện overlay stack trace, bản production hiện màn trắng
 * "Application error" không có nút nào để đi tiếp. Đó là lý do 10 file
 * `actions.ts` trong `(app)` đều trả `{ ok }` thay vì throw — nhưng chúng chỉ
 * che được đường Server Action, không che được lỗi lúc render.
 *
 * Ba ràng buộc của Next, đều là ràng buộc chứ không phải lựa chọn:
 *
 * 1. **Bắt buộc `'use client'`.** Error boundary của React chỉ tồn tại phía
 *    client. Hệ quả kéo theo là ràng buộc 2.
 * 2. **KHÔNG có `Footer`.** `Footer` là Server Component (không có
 *    `'use client'`), mà Client Component không render được Server Component
 *    trừ khi nhận qua props — `error.tsx` thì không nhận `children`. `TopBar`
 *    dùng được vì nó vốn là Client Component, và nó cũng chính là đường ra:
 *    logo về trang chủ + đổi ngôn ngữ/theme.
 * 3. **Không bắt được lỗi của `[locale]/layout.tsx`.** Boundary nằm BÊN TRONG
 *    layout cùng cấp, nên layout hỏng thì rơi tiếp lên `app/global-error.tsx`.
 *
 * Nhờ ràng buộc 3 mà chữ ở đây lấy được từ next-intl như mọi màn khác:
 * `NextIntlClientProvider` do `[locale]/layout.tsx` dựng, và layout đó đã chạy
 * xong trước khi boundary này render.
 */
export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <>
      <TopBar />
      <ErrorView error={error} reset={reset} />
    </>
  )
}
