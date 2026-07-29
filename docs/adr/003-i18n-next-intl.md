# ADR 003 — Chuyển song ngữ từ `<T>` tự viết sang next-intl

- **Ngày**: 2026-07-29
- **Trạng thái**: Accepted

## Ngữ cảnh

Giai đoạn 1 dùng cơ chế tự viết (`<T vi=... en=... />`, xem lịch sử file đã
xoá `src/components/T.tsx`): render cả 2 ngôn ngữ vào DOM, CSS ẩn bản không
khớp `class="lang-vi|lang-en"` trên `<html>`. Quyết định ban đầu (không ghi
thành ADR riêng, chỉ ghi trong `CLAUDE.md`/`docs/conventions.md`) là "không
i18n route-based" — giữ URL `/privacy` không đổi bất kể ngôn ngữ, ưu tiên
100% static prerender.

Người yêu cầu chủ động muốn thay thế bằng 1 thư viện i18n thật, **áp dụng
luôn cho 4 trang pháp lý hiện có** (không chỉ để dành cho giai đoạn 2) —
chấp nhận đánh đổi rework để có: message file thật (không hand-duplicate
vi/en trong từng JSX), type-safety, khả năng mở rộng khi giai đoạn 2 có
hàng trăm chuỗi UI.

## Các lựa chọn đã xét

**Thư viện**: `next-intl` (chọn) vs `react-i18next`/`next-i18next` (không
tối ưu cho App Router, hướng Pages Router cũ hơn) vs tự viết codegen. Chọn
`next-intl` vì tích hợp native với App Router (Server Component, Route
Handler, middleware), là lựa chọn phổ biến nhất cho case này hiện tại.

**Chiến lược URL locale** (field `localePrefix` của `next-intl/routing`):

1. **Không route-based, chỉ cookie** (giữ nguyên `/privacy` cho mọi ngôn
   ngữ, chọn ngôn ngữ qua cookie `NEXT_LOCALE`) — **loại**: buộc phải biết
   locale từ cookie/header tại request time, không thể xác định lúc build
   → mất hoàn toàn static prerendering. Đây chính là đánh đổi đã từng nêu
   khi thảo luận (đã ghi nhận nhưng cuối cùng không chọn).
2. **`localePrefix: 'always'`** (`/vi/privacy`, `/en/privacy`, không có
   URL "trần") — giữ được static rendering, nhưng đổi URL mặc định, phá
   link cũ (`/privacy`) đã index ở Play Console/Search Console.
3. **`localePrefix: 'as-needed'`** (chọn) — locale mặc định (`vi`) không
   có prefix (`/privacy` y hệt URL cũ), chỉ `en` có prefix (`/en/privacy`).
   Giữ được cả 2 thứ: URL cũ không đổi **và** static rendering (xem "Phát
   hiện kỹ thuật" dưới — không tự động, phải cấu hình đúng cách).

## Phát hiện kỹ thuật quan trọng — static rendering không tự động có

Chọn `as-needed` (hay kể cả `always`) **không tự động** giữ được static
prerendering — đã đo được điều này (build ra toàn bộ route `ƒ Dynamic`)
trước khi tìm đúng nguyên nhân. 2 lỗi thật đã gặp và fix:

1. **`src/i18n/request.ts` bỏ qua tham số `locale` tường minh.**
   `getRequestConfig(async ({ requestLocale, locale }) => ...)` — khi
   `getTranslations({ locale, namespace })` (trong `generateMetadata`)
   được gọi với `locale` tường minh, next-intl vẫn truyền cả `requestLocale`
   (1 Promise) song song; code ban đầu chỉ `await requestLocale` mà bỏ qua
   `locale` — Promise đó fallback về đọc `headers()` khi cache
   (`setRequestLocale`) chưa có, và bản thân việc gọi `headers()` khiến
   Next.js đánh dấu route là dynamic. Fix: ưu tiên `locale` tường minh
   trước (`explicitLocale ?? (await requestLocale)`), chỉ dùng
   `requestLocale` khi không có.
2. **Phải gọi `setRequestLocale(locale)` + dùng `getTranslations` (async)
   ở TỪNG page component, không chỉ ở layout.** Gọi `setRequestLocale` một
   lần trong `[locale]/layout.tsx` là không đủ — mỗi `generateMetadata` và
   mỗi page component (khi cần đọc bản dịch) phải tự nhận `params`, tự gọi
   lại `setRequestLocale(locale)` và tự truyền `locale` tường minh vào
   `getTranslations({ locale, namespace })`. Hệ quả kèm theo: page
   component dùng `getTranslations` (async) thì bản thân nó phải là
   `async function`, và **Server Component async không được gọi
   `useTranslations`** (hook đồng bộ) — next-intl báo lỗi rõ ràng
   ("`useTranslations` is not callable within an async component") nếu
   làm sai, không silent fail.

Xác minh bằng cách thêm tạm `export const dynamic = 'error'` vào từng
page — Next.js build sẽ throw đúng tên API động (ở đây luôn là
`headers()`) thay vì chỉ âm thầm đổi route sang `ƒ`. **Giữ lại
`dynamic = 'error'` vĩnh viễn** ở cả 4 page — đây là cách duy nhất để 1
thay đổi sau này (thêm `cookies()`/`headers()` không cẩn thận) làm build
fail ngay thay vì âm thầm mất static rendering không ai nhận ra.

Kết quả sau khi sửa: `next build` in ra cả 4 route dạng `● (SSG)`, prerender
tĩnh cho cả `/vi` và `/en`, đúng mục tiêu ban đầu.

## `localePrefix: 'as-needed'` + rewrite URL cũ — 1 xung đột thứ 2

`/privacy-policy` (rewrite cũ trong `next.config.ts` cho URL Play
Console/Search Console đã index) từng trả 404 sau khi thêm next-intl.
Nguyên nhân: middleware (`src/proxy.ts`, đổi tên từ `middleware.ts` theo
convention mới của Next 16) chạy **trước** `next.config.ts`'s `rewrites()`,
và tự thêm prefix locale vào path chưa xác định locale (`/privacy-policy`
→ `/vi/privacy-policy`, path không tồn tại) — `rewrites()` sau đó khớp
`/vi/privacy-policy`, không phải `/privacy-policy` gốc, nên rule cũ không
còn tác dụng. Fix: thêm `privacy-policy` vào phần loại trừ trong
`matcher` của `proxy.ts` (giống cách các file có đuôi `.` đã được loại trừ
sẵn), để middleware bỏ qua path này hoàn toàn, và sửa `destination` của
rewrite trỏ thẳng `/vi/privacy` (path nội bộ đã có locale) thay vì
`/privacy` (không còn tồn tại ở cấp đó nữa).

## Quyết định

`next-intl` v4, `localePrefix: 'as-needed'`, messages ở
`src/messages/{vi,en}.json`, cấu trúc route chuyển vào
`src/app/[locale]/`, `src/i18n/{routing,navigation,request}.ts`,
`src/proxy.ts` (middleware). Xoá `T.tsx`, phần `[data-lang]` trong
`globals.css`, phần lang trong `prefs.ts` (chỉ còn theme).

## Hệ quả

- **URL đổi thật**: `/en/privacy` v.v. giờ tồn tại (trước đây mọi ngôn ngữ
  dùng chung `/privacy`). `/privacy` (mặc định, vi) giữ nguyên. Không có
  link cũ nào khác bị phá ngoài việc thêm URL mới.
- **Mỗi section trong 3 trang dài có 2 chuỗi riêng biệt cho heading (h2)
  và mục lục (toc)** dù phần lớn trùng nhau — vài section (vd.
  `terms.sections.mienTru.heading` khác `terms.toc.mienTru`,
  `deleteAccount.sections.khongCanApp.heading` khác
  `deleteAccount.toc.khongCanApp`, và 5 section trong `privacy`) có text
  **khác nhau thật** giữa 2 chỗ — đã phát hiện khi đối chiếu lại nội dung
  gốc, đừng "dọn cho gọn" bằng cách gộp 2 key này làm 1, sẽ làm sai nội
  dung đã publish.
- Mọi page/generateMetadata mới trong 3 trang dài phải theo đúng pattern:
  `async function`, nhận `params: Promise<{locale}>`, `await params`,
  `setRequestLocale(locale)`, `await getTranslations({locale, namespace})`
  — copy sai 1 bước (quên `setRequestLocale`, dùng `useTranslations` thay
  vì `getTranslations` trong async component, quên truyền `locale` tường
  minh) sẽ mất static rendering hoặc build fail ngay (nhờ
  `dynamic = 'error'`) — xem ví dụ thật trong 1 trong 4
  `src/app/[locale]/*/page.tsx`.
- `docs/conventions.md`, `CLAUDE.md` Rule 2, `docs/architecture.md`,
  `docs/components.md` đã cập nhật lại theo kiến trúc mới — không còn nhắc
  `<T>`.
