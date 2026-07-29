---
description: Review the pending diff against this project's frontend conventions
---

Review the pending changes against these points, in order. Flag violations
with file:line, don't just approve.

## TypeScript

- Không dùng `any` — nếu shape thật sự chưa rõ, dùng `unknown` + narrow.
- Không có `@ts-ignore`/`@ts-expect-error` không kèm 1 dòng lý do.
- Props/interface export rõ ràng cho mọi component nhận props ngoài
  `children`.

## Server vs Client Component

- Không có `'use client'` "cho chắc" — chỉ khi component dùng
  `useState`/`useEffect`/browser API. Component chỉ render props tĩnh phải
  là Server Component.
- `'use client'` không lan lên quá cao — nếu chỉ 1 nút bấm nhỏ cần
  interactivity, tách nó ra thành component con `'use client'` riêng thay
  vì đánh dấu cả trang.

## Song ngữ & theme (xem CLAUDE.md Rule 2)

- Text người dùng thấy qua `<T vi=... en=... />`, không
  `{lang === 'vi' ? ... : ...}` viết tay.
- Không thêm cơ chế i18n route-based (`/en/...`) — phá vỡ giả định
  prerender tĩnh hiện tại.
- Theme mới (nếu có) đọc/ghi qua `src/lib/prefs.ts`, không tự
  `localStorage.getItem`/`setItem` rải rác nơi khác.

## CSS Modules

- Không hardcode màu/kích thước lặp lại token đã có ở `globals.css`
  (`var(--brand)`, `var(--radius)`, `var(--maxw)`, ...).
- Selector không rò global — class trong `*.module.css` không cần `:global`
  trừ khi thật sự target 1 class ngoài (ví dụ ẩn theo `data-theme` trên
  `<html>`, đã dùng ở `ThemeToggle.module.css`).
- Không Tailwind, không import CSS-in-JS — xem
  [docs/adr/001-tech-stack.md](../../docs/adr/001-tech-stack.md).

## Accessibility

- Nút bấm dùng `<button>`, không `<div onClick>`. Link điều hướng dùng
  `next/link`, không `<a>` trần cho route nội bộ (trừ `mailto:`/anchor
  `#id` trong cùng trang).
- Icon mang ý nghĩa (không chỉ decorative cạnh text) có `aria-label` trên
  nút cha hoặc text cạnh nó — không icon trơ trọi không có ngữ cảnh.
- Ảnh (nếu có `<img>`/`next/image`) có `alt` mô tả, không để trống trừ khi
  thật sự decorative.

## API/data (giai đoạn 2 trở đi)

- Không fetch trực tiếp trong Client Component nếu Server Component fetch
  được — xem [docs/api-integration.md](../../docs/api-integration.md).
- Có xử lý rõ 3 trạng thái loading/error/empty, không chỉ happy path.
- Response lỗi đọc từ `error.code`/`error.message` (shape
  `ApiErrorResponse` thật của backend), không giả định message tiếng Anh
  cố định hiển thị thẳng cho người dùng — map `code` sang copy song ngữ.

## Spec Compliance

Nếu diff chạm 1 route/feature có spec ở root `../specs/<feature>/`:

- Đối chiếu từng `REQ-x` trong `requirements.md` — diff có đáp ứng đúng
  không? Flag `REQ-x` được khai đã xong (theo `tasks.md`) nhưng chưa thực
  sự implement.
- Flag scope creep: hành vi có trong diff nhưng không thuộc `REQ-x` nào và
  không nằm trong "Out of Scope" như một loại trừ có chủ đích.
- Nếu diff gọi 1 endpoint/contract mới mà `design.api.md` chưa mô tả, flag
  — contract phải đến từ backend trước (xem `../docs/workspace.md`).
