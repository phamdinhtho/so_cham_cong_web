# Architecture

## Route tree

```text
src/app/
├── layout.tsx              # root layout — <html>, font, PREFS_SCRIPT (theme/lang trước paint), metadata mặc định
├── globals.css             # design token (biến CSS) + base style + .icon/.pillbtn global
├── icon.svg                # favicon (= logo, cũng là <Logo /> component)
├── page.tsx                 # "/" — portal, 3 link card sang 3 trang dưới
├── privacy/page.tsx         # "/privacy" — Chính sách quyền riêng tư, 13 section
├── terms/page.tsx           # "/terms" — Điều khoản sử dụng, 11 section
└── delete-account/page.tsx  # "/delete-account" — hướng dẫn xoá tài khoản, 5 section
```

Redirect/rewrite giữ tương thích URL cũ (khai báo ở `next.config.ts`, không
phải trong `app/`):

- `/privacy-policy` → `/privacy` (rewrite — URL cũ có thể đã được index/dùng
  ở Play Console)
- `/index.html`, `/privacy.html`, `/terms.html`, `/delete-account.html` →
  route mới tương ứng (redirect 308 — bản tĩnh cũ dùng đuôi `.html`)

## Rendering strategy

Cả 4 route hiện tại là **Server Component, 100% static** — `next build`
prerender thành HTML tĩnh (`○ (Static)`, xem output của `npm run build`).
Không có route nào `force-dynamic`, không có route nào fetch dữ liệu — nội
dung song ngữ nằm sẵn trong HTML (cả vi+en), CSS ẩn bản không dùng theo
`class` trên `<html>` (xem [conventions.md](conventions.md) "Song ngữ").
Theme sáng/tối tương tự: script inline trong `<head>` (chạy trước paint,
không phải React) đọc `localStorage` và set `data-theme` — không có
hydration mismatch vì phần render ban đầu từ server luôn là mặc định
(`lang-vi`, không `data-theme`) và script chỉ *thêm* attribute, không đổi
nội dung cây React.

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

| Khu vực | Nơi ở |
|---|---|
| Layout dùng chung mọi trang (topbar, footer, nút quay-lên-đầu) | `src/components/TopBar.tsx`, `Footer.tsx`, `BackToTop.tsx` |
| Khung trang dài có mục lục (3 trang pháp lý) | `src/components/DocShell.tsx` + `src/styles/doc.module.css` |
| Trang chủ / portal | `src/app/page.tsx` + `src/styles/home.module.css` |
| Song ngữ vi/en | `src/components/T.tsx` + `globals.css` (`[data-lang]`) |
| Theme sáng/tối + lưu lựa chọn | `src/lib/prefs.ts` + `src/components/ThemeToggle.tsx` |
| Danh mục điều hướng (4 route + label song ngữ) | `src/lib/nav.ts` |
| Icon | `src/components/icons.tsx` |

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

Không có tầng cache/state client (TanStack Query, Redux, ...) ở giữa cho
tới khi có nhu cầu cụ thể — xem [state.md](state.md).
