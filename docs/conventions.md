# Conventions

## Component pattern

File phẳng, không folder-per-component: `Name.tsx` + `Name.module.css`
cạnh nhau, không `Name/index.tsx`. Ví dụ thật (`src/components/LangToggle.tsx`):

```tsx
'use client'

import { useLocale } from 'next-intl'
import { usePathname, useRouter } from '@/i18n/navigation'

export function LangToggle() {
  const locale = useLocale()
  const pathname = usePathname()
  const router = useRouter()
  const target = locale === 'vi' ? 'en' : 'vi'

  return (
    <button
      type="button"
      className="pillbtn"
      onClick={() => router.replace(pathname, { locale: target })}
    >
      {target.toUpperCase()}
    </button>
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
  _lý do cụ thể_ (không phải "vì nó là interactive chung chung"). 3 ví dụ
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

## Song ngữ vi/en (next-intl)

Text hiển thị **luôn** lấy từ `src/messages/{vi,en}.json`, không hardcode
chuỗi vi/en trong JSX, không `{locale === 'vi' ? '...' : '...'}` tay. Xem
[docs/adr/003-i18n-next-intl.md](adr/003-i18n-next-intl.md) cho lý do đảo
từ cơ chế `<T>` cũ (đã xoá) sang next-intl.

- **Server Component không async** (phần lớn component dùng chung —
  `TopBar`, `Footer`, ...) hoặc **Client Component** (`'use client'`) →
  `useTranslations('namespace')` (hook đồng bộ).
- **Server Component async** (page, `generateMetadata` — cần `await
params` để lấy `locale`) → **`getTranslations`**, không phải
  `useTranslations` — gọi `useTranslations` trong async component fail
  ngay lúc build. Luôn truyền `locale` tường minh:
  `await getTranslations({ locale, namespace })`, và gọi
  `setRequestLocale(locale)` trước đó — thiếu 1 trong 2 làm mất static
  rendering (route chuyển từ `● SSG` sang `ƒ Dynamic`) mà không có lỗi rõ
  ràng nếu thiếu `dynamic = 'error'` ở đầu file (xem CLAUDE.md Rule 7).
- Text có markup (bold, link) dùng `t.rich('key', { b: (chunks) =>
<b>{chunks}</b>, ... })` — tag trong message JSON viết dạng
  `<b>...</b>`, tên tag khớp key của object truyền vào `.rich()`. 1 message
  có thể dùng lại cùng 1 tag nhiều lần (vd. `<b>...</b> ... <b>...</b>`
  trong cùng chuỗi).
- Link nội bộ trong nội dung dịch dùng `Link` từ `@/i18n/navigation`
  (không phải `next/link`) làm renderer cho tag rich text:
  `t.rich('body', { privacyLink: (chunks) => <Link href="/privacy">{chunks}</Link> })`.
- **Heading (h2) và mục lục (toc) của cùng 1 section không phải lúc nào
  cũng trùng chữ** — vài section có bản đầy đủ hơn ở heading, bản rút gọn
  ở toc (xem `docs/adr/003-i18n-next-intl.md` "Hệ quả"). Luôn có 2 key
  riêng (`sections.<x>.heading` và `toc.<x>`) trong message JSON, không
  gộp lại dù chúng trông giống nhau ở đa số section khác.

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
