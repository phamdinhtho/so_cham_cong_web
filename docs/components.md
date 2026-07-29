# Shared components

Inventory `src/components/` — mọi thứ ở đây dùng ở ≥2 route (hoặc dự kiến
sẽ). Không component nào ở đây gọi API/đọc DB — chỉ nhận props hoặc tự lấy
theme/lang từ `localStorage` qua `src/lib/prefs.ts`. Component gọi backend
(giai đoạn 2) sẽ có rule riêng, xem [api-integration.md](api-integration.md)
khi nó xuất hiện.

| Component | Vai trò | Client? |
|---|---|---|
| `T` | Render song ngữ vi/en, CSS ẩn bản không dùng | Không |
| `Logo` | SVG logo (giống favicon `app/icon.svg`) | Không |
| `icons.tsx` (`IconLock`, `IconDoc`, `IconTrash`, `IconArrowRight`, `IconArrowUp`, `IconMenu`, `IconSun`, `IconMoon`, `IconInfo`, `IconClock`, `IconCloud`, `IconXCircle`) | Icon 24x24 stroke, dùng class `.icon` global | Không |
| `ThemeToggle` | Nút đổi sáng/tối — cả 2 icon nằm trong DOM, CSS chọn theo `data-theme` | Có — `onClick` gọi `localStorage` |
| `LangToggle` | Nút đổi vi/en | Có — `onClick` gọi `localStorage` |
| `TopBar` | Thanh trên: logo, danh mục điều hướng (`src/lib/nav.ts`), `LangToggle`, `ThemeToggle`, nút mở mục lục (mobile, chỉ trang có `DocShell`) | Có — nhận callback `onMenuClick`, phải là Client Component để children (`ThemeToggle`/`LangToggle`) hoạt động trong cùng cây tương tác* |
| `Footer` | Chân trang: copyright + link 4 route | Không |
| `BackToTop` | Nút cuộn lên đầu, hiện khi `scrollY > 500` | Có — `useEffect` + `window.scrollY` |
| `Hero` | Khối đầu trang: badge + title + lead + meta (ngày hiệu lực...) | Không |
| `DocShell` | Khung trang dài: `TopBar` + mục lục dính/drawer + `card` bọc nội dung + `Footer` + `BackToTop`. Mục lục highlight mục đang xem bằng `IntersectionObserver` | Có — state mở/đóng drawer + observer |

\* `TopBar` tự nó không dùng state/effect, nhưng nhận `onMenuClick` (hàm) từ
`DocShell` — Next.js cho phép Server Component nhận callback prop từ Client
Component cha, nhưng không ngược lại; ở đây `TopBar` được đánh dấu
`'use client'` vì nó render trực tiếp `<button onClick={onMenuClick}>` và
chứa `ThemeToggle`/`LangToggle` (đã là client) — giữ ranh giới rõ ràng thay
vì để Next tự suy luận.

## Rules

- Component ở đây **không** fetch, không đọc `AppDatabase`/backend tương
  đương — chỉ trình bày dữ liệu nhận qua props hoặc theme/lang qua
  `prefs.ts`. Khi giai đoạn 2 cần 1 component "thông minh" (tự fetch), nó
  đi vào feature area riêng (`src/app/<route>/`), không vào đây, cho tới khi
  ≥2 route thật sự cần — xem [conventions.md](conventions.md).
- Icon mới → thêm vào `icons.tsx`, không tạo file `IconX.tsx` riêng và
  không cài package icon.
- Trước khi tạo component mới, tìm ở bảng trên — phần lớn nhu cầu UI của 4
  trang hiện tại đã có sẵn (badge, callout, minicard, table... nằm trong
  `src/styles/doc.module.css` như CSS Module thuần, không phải component
  React riêng — xem file đó nếu cần 1 khối trình bày tương tự).
