# Shared components

Inventory `src/components/` — mọi thứ ở đây dùng ở ≥2 route (hoặc dự kiến
sẽ). Không component nào ở đây gọi API/đọc DB — chỉ nhận props hoặc tự lấy
theme (`src/lib/prefs.ts`)/locale (`next-intl`) từ context/localStorage.
Component gọi backend (giai đoạn 2) sẽ có rule riêng, xem
[api-integration.md](api-integration.md) khi nó xuất hiện.

| Component                                                                                                                                                                 | Vai trò                                                                                                                                                                                                                     | Client?                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `Logo`                                                                                                                                                                    | SVG logo (giống favicon `app/icon.svg`)                                                                                                                                                                                     | Không                                                                                                                                   |
| `icons.tsx` (`IconLock`, `IconDoc`, `IconTrash`, `IconArrowRight`, `IconArrowUp`, `IconMenu`, `IconSun`, `IconMoon`, `IconInfo`, `IconClock`, `IconCloud`, `IconXCircle`) | Icon 24x24 stroke, dùng class `.icon` global                                                                                                                                                                                | Không                                                                                                                                   |
| `ThemeToggle`                                                                                                                                                             | Nút đổi sáng/tối — cả 2 icon nằm trong DOM, CSS chọn theo `data-theme`                                                                                                                                                      | Có — `onClick` gọi `localStorage`                                                                                                       |
| `LangToggle`                                                                                                                                                              | Nút đổi vi/en — nhãn là locale sẽ chuyển sang, `onClick` gọi `router.replace(pathname, {locale})` (từ `@/i18n/navigation`)                                                                                                  | Có — `useLocale`/`usePathname`/`useRouter`                                                                                              |
| `TopBar`                                                                                                                                                                  | Thanh trên: logo, danh mục điều hướng (`src/lib/nav.ts` + `common.nav.*`), `LangToggle`, `ThemeToggle`, nút mở mục lục (mobile, chỉ trang có `DocShell`)                                                                    | Có — nhận callback `onMenuClick`, phải là Client Component để children (`ThemeToggle`/`LangToggle`) hoạt động trong cùng cây tương tác* |
| `Footer`                                                                                                                                                                  | Chân trang: copyright + link 4 route                                                                                                                                                                                        | Không                                                                                                                                   |
| `BackToTop`                                                                                                                                                               | Nút cuộn lên đầu, hiện khi `scrollY > 500`                                                                                                                                                                                  | Có — `useEffect` + `window.scrollY`                                                                                                     |
| `Hero`                                                                                                                                                                    | Khối đầu trang: badge + title + lead + meta (ngày hiệu lực...) — nhận `ReactNode` đã resolve (page gọi `t()`/`t.rich()` trước khi truyền vào, Hero không tự dịch)                                                           | Không                                                                                                                                   |
| `DocShell`                                                                                                                                                                | Khung trang dài: `TopBar` + mục lục dính/drawer + `card` bọc nội dung + `Footer` + `BackToTop`. Mục lục highlight mục đang xem bằng `IntersectionObserver`. `TocItem` là `{id, label}` — `label` đã resolve, không phải key | Có — state mở/đóng drawer + observer                                                                                                    |

| `OrgBulkImport` | **O15** — nhập nhân sự hàng loạt: ô dán nhiều dòng → bảng xem trước (cảnh báo trùng tên) → tạo tuần tự. State mở/đóng do `OrgPanel` giữ; luật tách dòng ở `lib/org-import.ts` | Có — state ô dán + `useTransition` |
| `OrgTimesheetMatrix` | **O3/REQ-9** — bảng công **người × ngày** của kỳ, ở `/overview`. Ẩn cột tiền với Quản lý qua `canSeeMoney` (⛔ **không** `?? 0`). Logic ở `lib/org-timesheet.ts`. Cuộn ngang **trong khối**, cột tên `sticky left` | Không — chỉ đọc |
| `OrgMyEntriesList` | **O3/REQ-10** — bản ghi công của **chính nhân sự**, dạng danh sách theo ngày (không dùng ma trận: một người là một hàng thì trục "người" thành trang trí). Nhân sự **được** xem tiền của mình — `MEMBER` có trong `ROLES_THAT_SEE_MONEY` | Không — chỉ đọc |
| `PersonalScopeNotice` | Dải băng cảnh báo *"đang xem dữ liệu cá nhân, không phải của tổ chức"* — **chỉ còn `/reconcile`** (đã rút khỏi `/entries` 2026-07-31, vì route đó giờ có màn chấm công đội thật). Tự đọc `resolveAppMode()`, **trả `null` ở chế độ Cá nhân** nên nơi gọi không cần điều kiện gì. 📌 Khi `/reconcile` có bản tổ chức thì component này **hết lý do tồn tại** — xoá, đừng giữ | Không — Server Component |

\* `TopBar` tự nó không dùng state/effect, nhưng nhận `onMenuClick` (hàm) từ
`DocShell` — Next.js cho phép Server Component nhận callback prop từ Client
Component cha, nhưng không ngược lại; ở đây `TopBar` được đánh dấu
`'use client'` vì nó render trực tiếp `<button onClick={onMenuClick}>` và
chứa `ThemeToggle`/`LangToggle` (đã là client) — giữ ranh giới rõ ràng thay
vì để Next tự suy luận.

## Không còn `<T>`

Component song ngữ tự viết (`T.tsx`) đã xoá — thay bằng next-intl
(`useTranslations`/`getTranslations`, xem [conventions.md](conventions.md)
"Song ngữ vi/en" và [adr/003-i18n-next-intl.md](adr/003-i18n-next-intl.md)).
Các component ở bảng trên không tự chứa text song ngữ nữa — nhận
`ReactNode` đã dịch qua props (`Hero`, `DocShell`) hoặc tự gọi
`useTranslations` nếu đứng độc lập (`TopBar`, `Footer`).

## Không phải component — nhưng cùng thư mục `src/lib/`

`redux/` (store rỗng + typed hooks), `query-client.ts`, `http.ts` (axios) —
đã cài, chưa có consumer thật. Xem
[adr/002-redux-axios-rhf-query.md](adr/002-redux-axios-rhf-query.md) và
[state.md](state.md) trước khi dùng thật.
