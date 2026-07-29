# State

## Hiện trạng: Redux Toolkit + TanStack Query đã cài, chưa có consumer thật

`@reduxjs/toolkit`/`react-redux` và `@tanstack/react-query` đã cài + wire
Provider (`src/app/providers.tsx`), theo quyết định chủ động đi trước nhu
cầu — xem [adr/002-redux-axios-rhf-query.md](adr/002-redux-axios-rhf-query.md).
Store hiện là **vỏ rỗng** (`src/lib/redux/store.ts` — 1 `placeholder`
reducer giữ chỗ, chưa có slice thật), và chưa có `useQuery`/`useMutation`
nào trong repo. Đừng suy ra "đã cài thì cứ dùng" — quyết định DÙNG (thêm
slice/query đầu tiên) vẫn đi theo decision tree dưới, không phải vì có sẵn
trong `package.json`.

## Theme sáng/tối — vì sao không phải React state

`src/lib/prefs.ts` đọc/ghi trực tiếp `localStorage` + set `data-theme` lên
`document.documentElement`. Không có `useState`/Context bọc quanh nó. Lý
do:

- Chỉ cần **side-effect DOM** (CSS đọc attribute để đổi biến màu), không
  cần bất kỳ component React nào re-render khi đổi theme.
- Áp dụng lựa chọn đã lưu phải chạy **trước paint đầu tiên** (script inline
  trong `<head>`, `PREFS_SCRIPT`) để không nháy sai — một Context Provider
  chỉ chạy được sau khi React hydrate, quá muộn.

Nếu 1 nhu cầu tương lai thật sự cần biết theme hiện tại _trong_ logic React
(không chỉ CSS) — ví dụ chọn ảnh minh hoạ khác theo theme — đọc trực tiếp
qua `resolvedTheme()` (`prefs.ts`) trong 1 effect, đừng tự thêm Context cho
riêng việc đó trước khi có ≥2 nơi cần.

Ngôn ngữ (vi/en) **không** thuộc mục này nữa — next-intl quản lý qua
URL/cookie `NEXT_LOCALE`, xem [conventions.md](conventions.md) "Song ngữ
vi/en" và [adr/003-i18n-next-intl.md](adr/003-i18n-next-intl.md).

## Client state (UI-only) — decision tree

Xem `.claude/commands/new-store.md` — tóm tắt: `useState` cục bộ trước,
URL search params nếu cần chia sẻ theo link, Context nếu prop-drilling
sâu, chỉ tính đến Redux Toolkit (đã cài, xem trên) khi cả 3 không đủ.
Thêm slice mới vào `src/lib/redux/store.ts` (xoá `placeholder` khi có slice
thật đầu tiên) + export từ `src/lib/redux/hooks.ts` (`useAppDispatch`/
`useAppSelector` đã gắn type).

## Server state (dữ liệu từ `so_cham_cong_backend`) — giai đoạn 2

Chưa có dòng code nào gọi backend trong repo này hôm nay. Định hướng khi
feature đầu tiên cần (quyết định thật sự thuộc `/spec-design` của feature
đó, đây chỉ là mặc định nên bắt đầu từ đâu):

1. **Ưu tiên Server Component fetch trực tiếp**, không qua TanStack Query
   — Next.js App Router tự có `fetch()` cache/revalidate theo route. Phù
   hợp cho phần lớn trang đọc dữ liệu (xem thống kê, xem danh sách loại
   công).
2. **Server Action** cho mutation (tạo/sửa/xoá entry, đổi mật khẩu...) —
   không tự viết route handler riêng trừ khi cần gọi từ ngoài Next (không
   có nhu cầu đó hiện tại).
3. Chỉ **dùng TanStack Query** (đã cài, `src/lib/query-client.ts` +
   `src/app/providers.tsx`) khi có 1 trong các nhu cầu cụ thể sau, không
   phải vì nó đã có sẵn trong Provider:
   - Client Component cần tự refetch/poll (ví dụ auto-refresh trạng thái
     mỗi N giây).
   - Optimistic update (UI cập nhật trước khi backend xác nhận) cho UX
     quan trọng (chấm công nhanh).
   - Nhiều Client Component không cùng cây cần cùng 1 dữ liệu và tránh
     fetch trùng lặp.

Không trộn dữ liệu từ backend vào Redux store — 2 loại state có lifecycle
khác nhau (server data có thể stale/cần refetch, client UI state không).
Nếu 1 feature thật sự cần cache server-state phía Redux, cân nhắc RTK
Query thay vì tự viết thunk, nhưng đó vẫn là quyết định của
`/spec-design`, không mặc định.
