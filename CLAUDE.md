# Sổ Chấm Công — Web

Web front-end của "Sổ Chấm Công", repo độc lập trong workspace 4-repo (xem
`../CLAUDE.md` + `../docs/workspace.md`). Hai giai đoạn:

- **Giai đoạn 1 — xong**: 4 trang pháp lý tĩnh (`/`, `/privacy`, `/terms`,
  `/delete-account`) — hoàn toàn prerender, không gọi backend.
- **Giai đoạn 2 — sắp tới**: web app thật, đăng nhập + tự chấm công (mirror
  "Cá nhân" của app Flutter, gọi `so_cham_cong_backend`), sau đó (giai đoạn
  3) dashboard tổ chức cho Owner/Manager. **Chưa có spec** — mọi thay đổi
  gọi API mới/đổi contract phải qua `../specs/<feature>/` ở root (xuyên
  repo web+backend), không code thẳng. Xem "Specs-Driven Workflow" ở dưới.

## Tech stack

- Next.js 16.2.12, App Router, React 19, TypeScript (biên dịch bằng
  TypeScript 6.x — Next 16 chưa hỗ trợ compiler API của TS 7, xem
  [docs/adr/001-tech-stack.md](docs/adr/001-tech-stack.md))
- Styling: **CSS Modules** + `src/app/globals.css` cho design token (biến
  CSS `--brand`, `--bg`, ... khớp `so_cham_cong_design_system`) —
  **không Tailwind, không component library**. Icon tự vẽ SVG
  (`src/components/icons.tsx`), không cài icon package.
- Song ngữ vi/en: cả 2 bản luôn render trong DOM, CSS ẩn bản không khớp
  `class="lang-vi|lang-en"` trên `<html>` (component `<T vi=... en=... />`,
  `src/components/T.tsx`) — **không dùng i18n router-based** (không có
  `/en/` prefix), để trang vẫn 100% static/prerender được. Theme sáng/tối
  tương tự: `data-theme` attribute + `prefers-color-scheme`. Cả 2 lựa chọn
  lưu `localStorage`, áp dụng bằng script inline trong `<head>`
  (`src/lib/prefs.ts` → `PREFS_SCRIPT`) chạy trước paint đầu tiên để không
  nháy sai ngôn ngữ/theme.
- Chưa có: HTTP client, server-state cache (TanStack Query/SWR), client
  state store (Zustand/Redux), form library, test runner, ESLint/Prettier,
  git hooks, CI — xem [docs/state.md](docs/state.md) và
  [docs/api-integration.md](docs/api-integration.md) cho định hướng khi
  giai đoạn 2 thực sự bắt đầu; đây là quyết định của `/spec-design` cho
  feature đầu tiên cần chúng, không tự thêm trước.

## Cấu trúc thư mục

```text
src/
├── app/              # App Router — 1 route = 1 folder, page.tsx (+ layout.tsx gốc, globals.css, icon.svg)
├── components/       # Component dùng chung ≥2 route — file phẳng, PascalCase.tsx cạnh PascalCase.module.css
├── lib/               # Thuần TS, không JSX: prefs.ts (theme/lang), nav.ts (danh mục điều hướng + email liên hệ)
└── styles/           # CSS Modules dùng chung ≥2 route nhưng không gắn 1 component cụ thể (doc.module.css, home.module.css)
public/               # Static asset phục vụ nguyên trạng qua domain root (assets/img/logo.png, robots.txt)
```

Xem [docs/architecture.md](docs/architecture.md) cho route tree + data flow,
[docs/conventions.md](docs/conventions.md) cho pattern component/CSS Module.

## Commands

```bash
npm run dev         # next dev, Turbopack, mặc định http://localhost:3000
npm run build        # next build — chạy trước khi coi 1 thay đổi là xong
npm run start         # next start, serve bản build production
npm run typecheck     # tsc --noEmit
```

Không có `lint`/`test` script — chưa cấu hình ESLint/test runner (xem
[docs/testing.md](docs/testing.md)).

## Rules

1. Không thêm Tailwind/component library/icon package mà không đổi quyết
   định này ở [docs/adr/001-tech-stack.md](docs/adr/001-tech-stack.md) trước
   — xem ADR để biết lý do đã chọn CSS Modules + icon tự vẽ.
2. Nội dung song ngữ luôn qua `<T vi=... en=... />`, không viết
   `{lang === 'vi' ? a : b}` — cách đó re-render mất phần static/prerender
   và không khớp cơ chế ẩn-bằng-CSS đã chọn.
3. Icon mới thêm vào `src/components/icons.tsx` theo pattern `Svg` sẵn có
   (viewBox 24x24, stroke, dùng class `.icon` global) — không import icon
   package.
4. Component dùng ≥2 route → `src/components/`; dùng ở đúng 1 route →
   colocate ngay trong `src/app/<route>/` (xem
   [docs/conventions.md](docs/conventions.md)). Không tạo file rồi để trống
   "phòng khi cần sau".
5. Trước khi coi 1 đổi là xong: `npm run typecheck && npm run build` phải
   sạch — Next 16 chạy typecheck riêng trong `next build`, không chỉ dựa
   vào `tsc --noEmit`.
6. Header bảo mật (`X-Content-Type-Options`, `X-Frame-Options`, ...) khai
   báo ở `next.config.ts` — không xoá khi sửa config, đây là kế thừa từ
   `vercel.json` cũ (đã xoá) qua migrate sang Next.

## Specs-Driven Workflow

Repo này **không có `specs/` riêng** như `so_cham_cong_app`/
`so_cham_cong_backend` — theo `../CLAUDE.md`, root `specs/<feature>/` là nơi
duy nhất, dùng cho feature xuyên ≥2 repo. Vì mọi việc giai đoạn 2 trở đi đều
gọi `so_cham_cong_backend`, hầu hết thay đổi ở đây sẽ đi qua root:

```
/spec-new <feature>  →  /spec-design <feature> web  →  /spec-tasks <feature>  →  /spec-implement <feature>
```

chạy từ thư mục root (`so_cham_cong/`), không phải từ trong
`so_cham_cong_web/` — đọc `../docs/workspace.md` về footgun tên lệnh trùng.
Đọc `../specs/<feature>/requirements.md` + `design.web.md` +
`design.api.md` trước khi code. Thay đổi chỉ-web, không gọi API mới/khác
(sửa copy, layout tĩnh, thêm 1 trang pháp lý) thì code thẳng, không cần
spec.

## Docs

- [docs/architecture.md](docs/architecture.md) — route tree, rendering
  strategy, data-flow (khi có gọi API)
- [docs/conventions.md](docs/conventions.md) — pattern component/CSS
  Module, naming, khi nào colocate vs `src/components/`
- [docs/components.md](docs/components.md) — inventory component dùng
  chung hiện có
- [docs/state.md](docs/state.md) — vì sao chưa cần state library, decision
  tree cho khi cần
- [docs/api-integration.md](docs/api-integration.md) — shape thật của
  `so_cham_cong_backend` (`ApiResponse`, cookie session, CORS) + kế hoạch
  fetch wrapper cho giai đoạn 2
- [docs/testing.md](docs/testing.md) — vì sao chưa có test runner, đề xuất
  khi cần
- [docs/adr/](docs/adr/) — quyết định kiến trúc

## Sprint hiện tại

Vừa xong: hạ tầng Next.js (App Router, CSS Modules, song ngữ, theme) + 4
trang pháp lý migrate 1:1 từ HTML tĩnh cũ. Tiếp theo: `/spec-new` ở root cho
web app cá nhân (giai đoạn 2) — chưa bắt đầu.
