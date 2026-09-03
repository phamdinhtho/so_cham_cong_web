'use client'

/* eslint-disable @next/next/no-html-link-for-pages --
   Rule này đúng ở mọi màn khác: `<a>` mất điều hướng mềm của App Router. Màn
   này là ngoại lệ CÓ CHỦ ĐÍCH — thứ vừa hỏng là root layout, nên điều hướng
   mềm sẽ dựng lại đúng cái vừa hỏng và người dùng kẹt trong vòng lặp lỗi. Tải
   lại cả document là cách thoát duy nhất. Xem thêm ràng buộc 4 ở docblock. */

import { IconAlertTriangle, IconHome, IconRefresh } from '@/components/icons'
import { Logo } from '@/components/Logo'
import { PREFS_SCRIPT } from '@/lib/prefs'
import copy from '@/messages/global-error.json'
import s from '@/styles/errorPage.module.css'
import './globals.css'

/**
 * Lưới an toàn CUỐI CÙNG: lỗi ném ra từ chính `[locale]/layout.tsx` — root
 * layout thật của app. Ở tầng đó chưa có `<html>`, chưa có
 * `NextIntlClientProvider`, chưa có font, nên `[locale]/error.tsx` không với
 * tới; Next thay trọn cây bằng file này.
 *
 * Hiếm tới mức gần như không gặp, nhưng nó là khác biệt giữa "một trang xin
 * lỗi" và **màn trắng hoàn toàn** — bản production của Next không hiện gì khác
 * ngoài dòng "Application error" khi thiếu file này.
 *
 * Bốn hệ quả của việc chạy ngoài root layout:
 *
 * 1. **Tự dựng `<html>`/`<body>`.** Ngược hẳn với `app/not-found.tsx` (ở đó tự
 *    dựng là hỏng HTML, vì Next đã cấp document cho `/_not-found`). Ở đây Next
 *    KHÔNG cấp — không dựng là không có document.
 * 2. **Chữ không lấy qua next-intl.** Không có provider, mà `getTranslations`
 *    thì chỉ chạy ở Server Component. Đây là ngoại lệ đã cân nhắc với Rule 2:
 *    chữ vẫn nằm ngoài JSX, ở `src/messages/global-error.json` — một file
 *    RIÊNG, nhỏ, thay vì `import vi from '@/messages/vi.json'` (140 KB, và vì
 *    file này là Client Component nó sẽ đi thẳng vào bundle). TypeScript kiểm
 *    khoá lúc biên dịch, nên đổi tên khoá mà quên chỗ dùng là lỗi build —
 *    chặt hơn cả `check:messages` (chạy lúc runtime).
 * 3. **Song ngữ vi+en xếp chồng**, cùng lý do với `app/not-found.tsx`: URL
 *    chưa qua `[locale]` nên không có ngôn ngữ nào để chọn, chọn một là bỏ rơi
 *    nửa còn lại.
 * 4. **Link là `<a>` thường, không phải `Link` của `@/i18n/navigation`.** Bản
 *    đó gọi `useLocale()` — không có provider thì nổ ngay, tức trang lỗi tự
 *    hỏng. Và ở tình huống này tải lại cả document mới đúng: thứ vừa hỏng là
 *    root layout, điều hướng mềm sẽ dựng lại đúng cái vừa hỏng.
 *
 * Font rơi về `system-ui` vì `--font-roboto` do `next/font` đặt ở
 * `[locale]/layout.tsx` — cùng đánh đổi đã chấp nhận ở `app/not-found.tsx`.
 * Chỗ dự phòng đó nằm trong `var()` ở `globals.css` và BẮT BUỘC phải có: thiếu
 * nó thì cả khai báo `font-family` hỏng và màn này hiện chữ serif (đo thật
 * 2026-09-03).
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { vi, en } = copy

  return (
    // suppressHydrationWarning vì PREFS_SCRIPT đặt data-theme trước paint đầu
    // tiên (xem src/lib/prefs.ts).
    <html lang="vi" suppressHydrationWarning>
      <body>
        {/* Cùng script với `[locale]/layout.tsx` để màn này cũng tôn trọng
            theme đã lưu. React 19 tự nâng thẻ <script> này lên <head>. */}
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />

        <main className={s.block}>
          <a className={s.standaloneBrand} href="/">
            <Logo />
            <span>Sổ Chấm Công</span>
          </a>

          <div className={s.icon}>
            <IconAlertTriangle />
          </div>
          <h1 className={s.title}>{vi.title}</h1>
          <p className={s.lead}>{vi.lead}</p>

          {error.digest ? (
            <p className={s.ref}>
              <span>{vi.refLabel}</span>
              <code className={s.refValue}>{error.digest}</code>
            </p>
          ) : null}

          <div className={s.ctaRow}>
            <button type="button" className={s.btnPrimary} onClick={reset}>
              <IconRefresh /> {vi.retry}
            </button>
            <a className={s.btnSecondary} href="/">
              <IconHome /> {vi.backHome}
            </a>
          </div>

          <div className={s.alt} lang="en">
            <h2 className={s.altTitle}>{en.title}</h2>
            <p className={s.altLead}>{en.lead}</p>
            <div className={s.ctaRow}>
              <button type="button" className={s.btnPrimary} onClick={reset}>
                <IconRefresh /> {en.retry}
              </button>
              <a className={s.btnSecondary} href="/">
                <IconHome /> {en.backHome}
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  )
}
