# Conventions

## Component pattern

File phẳng, không folder-per-component: `Name.tsx` + `Name.module.css`
cạnh nhau, không `Name/index.tsx`. Ví dụ thật (`src/components/T.tsx`):

```tsx
import { createElement, type CSSProperties, type ReactNode } from 'react'

type Tag = 'span' | 'p' | 'li' | 'td' | 'th' | 'b' | 'h3' | 'h4' | 'div'

interface TProps {
  vi: ReactNode
  en: ReactNode
  as?: Tag
  className?: string
  style?: CSSProperties
}

export function T({ vi, en, as = 'span', className, style }: TProps) {
  return (
    <>
      {createElement(as, { 'data-lang': 'vi', className, style, key: 'vi' }, vi)}
      {createElement(as, { 'data-lang': 'en', className, style, key: 'en' }, en)}
    </>
  )
}
```

Quy tắc rút ra từ đây, áp dụng cho mọi component mới:

- **Named export**, không `export default` (trừ `page.tsx`/`layout.tsx` —
  Next.js App Router yêu cầu default export cho các file đặc biệt đó).
- **Props interface** khai báo ngay trên component, tên `<ComponentName>Props`.
- **Server Component theo mặc định** — không có `'use client'` trừ khi
  thật cần (xem dưới).

## Server vs Client Component — quy tắc chọn

- Không `useState`/`useEffect`, không đọc browser API, không event handler
  cần chạy trong browser → **Server Component** (không đánh dấu gì —
  đây là default của mọi file trong `src/app/` và `src/components/`).
- Cần 1 trong các thứ trên → `'use client'` ở dòng đầu file, và ghi rõ
  *lý do cụ thể* (không phải "vì nó là interactive chung chung"). 3 ví dụ
  thật trong repo:
  - `ThemeToggle.tsx` — `onClick` gọi `localStorage`/`document.documentElement`.
  - `BackToTop.tsx` — `useEffect` gắn `window.addEventListener('scroll', ...)`.
  - `DocShell.tsx` — `useState` (mở/đóng drawer mục lục) + `useEffect`
    (`IntersectionObserver` để highlight mục đang xem) dùng chung giữa nút
    trên topbar và mục lục bên dưới, nên phải là 1 component thay vì 2.
- `'use client'` không lan lên cây cha nếu tránh được — tách phần cần
  interactivity ra component con nhỏ nhất có thể (`ThemeToggle`,
  `LangToggle`, `BackToTop` đều là component riêng, không đánh dấu cả
  `layout.tsx`/`page.tsx` chứa chúng).

## Song ngữ vi/en

**Luôn** qua `<T vi="..." en="..." />`, không bao giờ
`{lang === 'vi' ? '...' : '...'}`. Lý do: `<T>` render cả 2 bản vào DOM
cùng lúc và để CSS (`[data-lang]` ở `globals.css`) ẩn bản không khớp
`class="lang-vi|lang-en"` trên `<html>` — nhờ vậy trang vẫn prerender tĩnh
100%, đổi ngôn ngữ không cần re-render React, không có bản dịch nào bị
tính vào bundle JS riêng.

- `as` phải khớp ngữ cảnh HTML hợp lệ: `as="td"` trong `<table>`,
  `as="li"` trong `<ul>`, `as="p"` cho đoạn văn, mặc định `as="span"` cho
  text inline.
- Nội dung có markup (bold, link) truyền JSX trực tiếp vào `vi`/`en`:
  `vi={<>Xem thêm ở <Link href="/privacy">...</Link></>}`.

## CSS Modules

- Style riêng 1 component → `Name.module.css` cạnh `Name.tsx`.
- Style dùng chung ≥2 component không liên quan cây component trực tiếp
  (khối nội dung tài liệu dài, layout trang chủ) → `src/styles/<tên>.module.css`.
- Token (màu, khoảng cách, breakpoint) là biến CSS ở `globals.css`
  (`var(--brand)`, `var(--text-muted)`, `var(--maxw)`, `var(--radius)`) —
  không hardcode giá trị mới trùng ý nghĩa với token đã có.
- 1 ngoại lệ đã dùng: khi cần CSS Module selector thắng 1 class global
  cùng tên (`.pillbtn`, `.icon` khai ở `globals.css`), thêm tên thẻ vào
  trước class trong module (`button.menuToggle` không phải `.menuToggle`)
  thay vì `!important` — xem `TopBar.module.css`.

## Naming

- Component file: `PascalCase.tsx` (`TopBar.tsx`, `DocShell.tsx`).
- Non-component TS file (`src/lib/`): `camelCase.ts` (`prefs.ts`, `nav.ts`).
- CSS Module file: cùng tên file component/khu vực,
  `PascalCase.module.css` hoặc `camelCase.module.css` khớp file `.ts(x)`
  cạnh nó.
- CSS class trong module: `camelCase` (`s.linkcardIcon`, không
  `s.linkcard-icon` — tránh nhầm với global class kebab-case cũ đã xoá).

## Khi nào colocate vào `src/app/<route>/` thay vì `src/components/`

Component/hook chỉ 1 route dùng → colocate ngay trong folder route đó
(Next.js loại trừ folder bắt đầu bằng `_` khỏi routing nếu cần tách file
không phải page/layout, ví dụ `src/app/privacy/_sections.tsx` — chưa có
trường hợp này trong repo, dùng khi 1 trang quá dài nên tách). Chuyển sang
`src/components/` **chỉ khi** có route thứ 2 thật sự cần dùng lại — không
chuyển trước "để sẵn".
