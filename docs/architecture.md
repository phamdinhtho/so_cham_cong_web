# Architecture

## Route tree

```text
src/
├── proxy.ts                        # middleware (next-intl) — locale negotiation, tên file theo convention Next 16
├── i18n/
│   ├── routing.ts                  # locales ['vi','en'], defaultLocale 'vi', localePrefix 'as-needed'
│   ├── navigation.ts               # Link/redirect/usePathname/useRouter locale-aware (dùng thay next/link, next/navigation)
│   └── request.ts                  # getRequestConfig — nạp messages/{locale}.json cho request hiện tại
├── messages/
│   ├── vi.json                     # nguồn duy nhất cho text tiếng Việt (mặc định, không prefix URL)
│   └── en.json                     # nguồn duy nhất cho text tiếng Anh (prefix /en)
└── app/
    ├── globals.css                 # design token (biến CSS) + base style + .icon/.pillbtn global — không gắn locale
    ├── icon.svg                    # favicon (= logo, cũng là <Logo /> component) — nằm ngoài [locale], không phải route
    ├── providers.tsx                # Redux Provider + QueryClientProvider
    └── [locale]/
        ├── layout.tsx               # ROOT layout thật (có <html lang={locale}>) — generateStaticParams 2 locale, PREFS_SCRIPT (theme trước paint), NextIntlClientProvider
        ├── page.tsx                 # "/" (vi) | "/en" — portal, 3 link card
        ├── privacy/page.tsx         # "/privacy" | "/en/privacy" — 13 section
        ├── terms/page.tsx           # "/terms" | "/en/terms" — 11 section
        └── delete-account/page.tsx  # "/delete-account" | "/en/delete-account" — 5 section
```

Redirect/rewrite giữ tương thích URL cũ (khai báo ở `next.config.ts`, không
phải trong `app/`):

- `/privacy-policy` → rewrite thẳng tới `/vi/privacy` (path nội bộ đã có
  locale — xem "Ràng buộc" dưới, KHÔNG dùng `/privacy` làm destination)
- `/index.html`, `/privacy.html`, `/terms.html`, `/delete-account.html` →
  route mới tương ứng (redirect 308 — bản tĩnh cũ dùng đuôi `.html`)

### Ràng buộc: middleware chạy trước rewrites(), và loại trừ 1 path đặc biệt

`src/proxy.ts`'s `matcher` loại trừ `privacy-policy` tường minh (ngoài
`.` — file tĩnh — và `api`/`_next`) — nếu không, middleware tự thêm prefix
locale vào path CHƯA từng thêm (`/privacy-policy` → `/vi/privacy-policy`,
path không tồn tại) trước khi `next.config.ts`'s `rewrites()` kịp chạy,
gây 404. Xem chi tiết ở
[docs/adr/003-i18n-next-intl.md](adr/003-i18n-next-intl.md).

## Rendering strategy

Cả 4 route hiện tại là **Server Component, 100% static** — `next build`
prerender thành HTML tĩnh cho **cả 2 locale** (`● (SSG)`, xem output của
`npm run build`: mỗi route ra 2 file, `/vi/...` và `/en/...`, locale mặc
định phục vụ không-prefix nhờ `localePrefix: 'as-needed'`). Đạt được static
rendering với next-intl **không tự động** — mỗi page/`generateMetadata`
phải tự `await params`, gọi `setRequestLocale(locale)`, và dùng
`getTranslations({locale, ...})` (không phải `useTranslations` — hook đó
fail trong async component); thiếu 1 bước sẽ khiến route âm thầm rơi về
`ƒ Dynamic` (không lỗi) trừ khi có `export const dynamic = 'error'` ở đầu
file (đã thêm ở cả 4 page — build fail rõ ràng nếu ai đó vô tình đưa
`headers()`/`cookies()` vào). Chi tiết root cause 2 lỗi đã gặp khi làm việc
này: [docs/adr/003-i18n-next-intl.md](adr/003-i18n-next-intl.md).

Theme sáng/tối (không qua next-intl, xem `src/lib/prefs.ts`): script inline
trong `<head>` (chạy trước paint, không phải React) đọc `localStorage` và
set `data-theme` — không có hydration mismatch vì phần render ban đầu từ
server không có `data-theme` (theo `prefers-color-scheme`) và script chỉ
_thêm_ attribute, không đổi nội dung cây React.

**Giai đoạn 2** (web app cá nhân, gọi `so_cham_cong_backend`) sẽ cần route
động — ít nhất:

- Trang cần biết đã đăng nhập chưa → đọc cookie session
  (`next/headers` `cookies()`) → không thể prerender tĩnh lúc build, phải
  render per-request (`force-dynamic` hoặc fetch không cache).
- Form/mutation (tạo entry, đổi loại công...) → Server Action hoặc route
  handler gọi `so_cham_cong_backend`, xem
  [api-integration.md](api-integration.md).

Quyết định cụ thể (Server Action vs route handler, cache theo route nào)
thuộc về `design.web.md` của feature đó khi `/spec-design` chạy — không
quyết trước ở đây.

## Feature areas → nơi ở

| Khu vực                                                        | Nơi ở                                                       |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| Layout dùng chung mọi trang (topbar, footer, nút quay-lên-đầu) | `src/components/TopBar.tsx`, `Footer.tsx`, `BackToTop.tsx`  |
| Khung trang dài có mục lục (3 trang pháp lý)                   | `src/components/DocShell.tsx` + `src/styles/doc.module.css` |
| Trang chủ / portal                                             | `src/app/[locale]/page.tsx` + `src/styles/home.module.css`  |
| Song ngữ vi/en (next-intl)                                     | `src/messages/{vi,en}.json` + `src/i18n/`                   |
| Theme sáng/tối + lưu lựa chọn                                  | `src/lib/prefs.ts` + `src/components/ThemeToggle.tsx`       |
| Danh mục điều hướng (4 route, label lấy từ `common.nav.*`)     | `src/lib/nav.ts`                                            |
| Icon                                                           | `src/components/icons.tsx`                                  |
| Redux store (rỗng, chưa có slice) + Provider                   | `src/lib/redux/`, `src/app/providers.tsx`                   |
| TanStack Query client + Provider                               | `src/lib/query-client.ts`, `src/app/providers.tsx`          |
| Axios instance (chỉ Client Component gọi `/api/auth/*`)        | `src/lib/http.ts`                                           |

## Data flow (khi giai đoạn 2 có API)

Chưa có code thật — hình dạng dự kiến, xác nhận lại ở `design.api.md` của
feature đầu tiên cần nó:

```
user action → Server Component (fetch trực tiếp, có cookie session)
              hoặc Client Component gọi Server Action
   → fetch tới so_cham_cong_backend (credentials/cookie, xem api-integration.md)
   → ApiResponse (success/error, shape thật của backend)
   → render lại Server Component / cập nhật UI qua Server Action result
```

Redux/TanStack Query đã cài + wire Provider (`src/app/providers.tsx`)
nhưng chưa có slice/query nào — chưa có tầng cache/state client nào thật
sự tham gia data flow ở trên cho tới khi feature đầu tiên thêm chúng, xem
[state.md](state.md).
