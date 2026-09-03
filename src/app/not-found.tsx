import { getTranslations } from 'next-intl/server'
// Ngoại lệ với Rule 2 (link nội bộ dùng `Link` của `@/i18n/navigation`): bản
// đó gọi `useLocale()`, mà màn này chạy ngoài `NextIntlClientProvider` nên sẽ
// nổ. `next/link` chỉ cần router của App Router — luôn có. Đích là `/`, không
// có prefix locale để mà giữ, nên không mất gì.
import Link from 'next/link'
import { IconCompass, IconHome } from '@/components/icons'
import { Logo } from '@/components/Logo'
import { PREFS_SCRIPT } from '@/lib/prefs'
import s from '@/styles/notFound.module.css'
import './globals.css'

/**
 * Lưới an toàn cho URL nằm NGOÀI cây `[locale]` — những path mà proxy của
 * next-intl bỏ qua (`/bff/*`, `/api/*`, file có phần mở rộng; xem matcher ở
 * `src/proxy.ts`) và không khớp route nào. Mọi URL sai bình thường của người
 * dùng đi qua `[locale]/[...rest]/page.tsx` → `[locale]/not-found.tsx`.
 *
 * Bản design: `so_cham_cong_design_system/ui_kits/web/not-found.html`
 * (tab "404 toàn cục").
 *
 * Ba ràng buộc, đều bắt buộc chứ không phải lựa chọn thẩm mỹ:
 *
 * 1. **Không TopBar/Footer/`Link` của next-intl.** Tất cả đều gọi
 *    `useTranslations`/`useLocale` nên nổ ngay khi render ngoài provider.
 * 2. **Song ngữ vi+en xếp chồng.** Ở đây không có locale nào để mà chọn —
 *    URL không đi qua `[locale]`. Chọn một thứ tiếng là bỏ rơi nửa còn lại.
 *    Chữ vẫn lấy từ `src/messages/*.json` qua `getTranslations({locale})` với
 *    locale khai tường minh, nên không vi phạm Rule 2.
 * 3. **KHÔNG tự dựng `<html>`/`<body>`.** Đo thật trên bản build: Next đã cấp
 *    sẵn document cho route `/_not-found`, tự dựng thêm là lồng
 *    `<html>` trong `<html>` → HTML hỏng. Hệ quả: thẻ `<html>` của màn này
 *    không có `lang`, nên đặt `lang` ở từng khối. Muốn có `lang` thật thì
 *    phải bật `experimental.globalNotFound` (Next 16) — kèm ADR theo Rule 1.
 *
 * Font rơi về `system-ui` vì biến `--font-roboto` do `next/font` đặt ở
 * `[locale]/layout.tsx`, không với tới đây. Chấp nhận được: màn hình hiếm và
 * cụt đường, giữ đúng màu + token quan trọng hơn giữ font.
 *
 * ⚠️ Chỗ dự phòng đó chỉ đúng TỪ 2026-09-03. Trước đó `globals.css` viết
 * `var(--font-roboto)` không kèm giá trị dự phòng, mà một `var()` không xác định
 * làm hỏng **cả** khai báo `font-family` — nên màn này thật ra đang hiện **Times
 * New Roman**, không phải Segoe UI như bản đầu của comment này ghi. Đo trên bản
 * production rồi sửa ở `globals.css`; đừng bỏ `system-ui` trong `var()` đó.
 */
export default async function GlobalNotFound() {
  const vi = await getTranslations({ locale: 'vi', namespace: 'notFound' })
  const en = await getTranslations({ locale: 'en', namespace: 'notFound' })

  return (
    <>
      {/* Cùng script với `[locale]/layout.tsx` để màn này cũng tôn trọng theme
          đã lưu. React 19 tự nâng thẻ <script> này lên <head>. */}
      <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />

      <main className={s.block} lang="vi">
        <Link className={s.standaloneBrand} href="/">
          <Logo />
          <span>Sổ Chấm Công</span>
        </Link>

        <div className={s.icon}>
          <IconCompass />
        </div>
        <span className={s.code}>{vi('code')}</span>
        <h1 className={s.title}>{vi('title')}</h1>
        <p className={s.lead}>{vi('lead')}</p>
        <div className={s.ctaRow}>
          <Link className={s.btnPrimary} href="/">
            <IconHome /> {vi('backHome')}
          </Link>
        </div>

        <div className={s.alt} lang="en">
          <h2 className={s.altTitle}>{en('title')}</h2>
          <p className={s.altLead}>{en('lead')}</p>
          <div className={s.ctaRow}>
            <Link className={s.btnSecondary} href="/">
              <IconHome /> {en('backHome')}
            </Link>
          </div>
        </div>
      </main>
    </>
  )
}
