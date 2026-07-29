---
description: Create a new shared component with the right file layout
---

## 1. Dùng chung hay chỉ 1 route?

- **Dùng ở ≥2 route** (topbar, footer, icon, toggle...) →
  `src/components/<Name>.tsx`.
- **Chỉ dùng ở đúng 1 route** → colocate ngay trong
  `src/app/<route>/` (ví dụ một block chỉ `/delete-account` cần, không đưa
  vào `src/components/`). Không tạo trước "phòng khi cần ở route khác".

Trước khi tạo mới, đọc [docs/components.md](../../docs/components.md) —
component cần có thể đã tồn tại (`T`, `Logo`, icon trong `icons.tsx`,
`ThemeToggle`, `LangToggle`, `TopBar`, `Footer`, `BackToTop`, `Hero`,
`DocShell`).

## 2. File layout

- Không có folder-per-component — file phẳng: `Name.tsx` +
  `Name.module.css` cạnh nhau, không `Name/index.tsx`.
- Server Component theo mặc định (không `'use client'`). Chỉ thêm
  `'use client'` khi component thật sự cần: state (`useState`), effect
  (`useEffect`), event handler tương tác trực tiếp với browser API
  (`localStorage`, `IntersectionObserver`, `window.scrollY`...). Xem
  `ThemeToggle.tsx`/`BackToTop.tsx`/`DocShell.tsx` cho ví dụ — mỗi cái
  `'use client'` vì đúng 1 lý do cụ thể, ghi ở comment đầu file nếu không
  hiển nhiên.

## 3. Style

- Style riêng của component → `Name.module.css`, import `s from
  './Name.module.css'`, dùng `s.foo`.
- Style dùng ở ≥2 component không liên quan trực tiếp (ví dụ style khối nội
  dung tài liệu dài, dùng bởi cả `DocShell` và 3 trang doc) →
  `src/styles/<tên>.module.css`, không lặp lại trong từng
  `Name.module.css`.
- Token màu/spacing lấy từ biến CSS ở `globals.css` (`var(--brand)`,
  `var(--text-muted)`, ...) — không hardcode hex mới. Cần token mới → thêm
  vào `globals.css` (đồng bộ tay với `so_cham_cong_design_system`, xem ADR
  001), không định nghĩa cục bộ trong 1 module.

## 4. Nội dung song ngữ

Text hiển thị cho người dùng luôn qua `<T vi="..." en="..." as="..." />`
(`src/components/T.tsx`), không viết logic if/else theo ngôn ngữ trong
component — xem CLAUDE.md Rule 2.

## 5. Checklist

- [ ] File phẳng đúng vị trí (`src/components/` nếu dùng chung, colocate
      nếu chỉ 1 route)
- [ ] Không có `'use client'` trừ khi thực sự cần state/effect/browser API
- [ ] Không hardcode màu — dùng biến CSS token
- [ ] Text người dùng thấy qua `<T />`, không if/else ngôn ngữ tay
- [ ] `npm run typecheck` sạch
