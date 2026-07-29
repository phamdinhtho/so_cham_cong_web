# ADR 002 — Redux Toolkit, Axios, React Hook Form, TanStack Query

- **Ngày**: 2026-07-29
- **Trạng thái**: Accepted

## Ngữ cảnh

ADR 001 cố ý để trống state management/HTTP client/form library/server-state
cache ở giai đoạn 1, với lý do "quyết định thật sự thuộc feature đầu tiên
cần chúng". Trước khi feature đó (web app cá nhân, giai đoạn 2) có spec,
đã quyết định cài đặt trước 4 tiện ích này để sẵn sàng. Đây là quyết định
tường minh của người yêu cầu, ghi đè lên đề xuất mặc định trong
`docs/state.md`/`.claude/commands/new-store.md` (Zustand) và
`docs/api-integration.md` (fetch thuần).

## Các lựa chọn đã xét

**Client state**: Zustand (đề xuất cũ trong `new-store.md`) vs. Redux
Toolkit.

- Zustand: nhỏ hơn, không cần Provider, khớp phong cách plain-provider của
  `so_cham_cong_app`.
- Redux Toolkit: quen thuộc hơn với đa số dev React, DevTools mạnh, ecosystem
  lớn (RTK Query nếu sau này muốn hợp nhất cả server-state).
- **Chọn Redux Toolkit** — quyết định tường minh của người yêu cầu, không
  phải kết quả của decision tree trong `new-store.md` (cây đó vẫn đúng cho
  câu hỏi "có cần store không", chỉ riêng "nếu cần, chọn library nào" bị
  ghi đè).

**HTTP client**: fetch thuần (đề xuất cũ) vs. Axios.

- fetch thuần: không thêm dependency, đủ cho REST đơn giản.
- Axios: interceptor tiện cho case cần chung 1 chỗ (vd. tự thêm header,
  log lỗi tập trung), API quen thuộc hơn với nhiều dev.
- **Chọn Axios cho phía Client Component** gọi `/bff/auth/*` (xem
  `src/lib/http.ts`) — **không đổi** phần Route
  Handler/Server Component/Server Action gọi `so_cham_cong_backend`, vẫn
  dùng `fetch()` gốc của Next: axios không có lợi ích gì thêm ở đó (không
  cần interceptor phía server, cookie relay đã viết sẵn bằng
  `Headers.getSetCookie()`/`headers().get('cookie')` — đổi sang axios chỉ
  thêm phức tạp không lý do). Xem `docs/api-integration.md`.

**Server state cache**: chưa cần (đề xuất cũ) vs. TanStack Query ngay từ
đầu.

- Cài trước TanStack Query không sai (không có nhược điểm rõ ràng ngoài 1
  dependency chưa dùng tới), nhưng theo đúng lý do gốc ở `docs/state.md`
  ("chỉ thêm khi có nhu cầu cụ thể: poll, optimistic update, nhiều component
  không cùng cây cần cùng dữ liệu") thì **chưa có feature nào cần nó hôm
  nay** — quyết định cài là chủ động đi trước nhu cầu, không phải phát
  sinh từ 1 ràng buộc thật như 2 mục trên.
- **Chọn cài trước** theo yêu cầu; `QueryClientProvider` đã wire ở
  `src/app/providers.tsx`, nhưng **chưa có `useQuery`/`useMutation` nào
  trong repo** — viết khi feature đầu tiên thật sự fetch dữ liệu phía
  client cần nó (đọc lại `docs/state.md` mục "Server state" để quyết định
  Server Component fetch trực tiếp hay TanStack Query cho đúng use case).

**Form library**: chưa cần (đề xuất cũ) vs. React Hook Form ngay từ đầu.

- Tương tự TanStack Query — cài trước, chưa có form nào trong repo dùng nó
  (form đăng nhập/đăng ký chưa được viết).

## Quyết định

Cài `@reduxjs/toolkit` + `react-redux`, `axios`, `react-hook-form`,
`@tanstack/react-query`. Wiring tối thiểu đã có:

- `src/lib/redux/store.ts` — `configureStore({ reducer: {} })`, chưa có
  slice nào.
- `src/lib/redux/hooks.ts` — `useAppDispatch`/`useAppSelector` đã gắn type.
- `src/lib/query-client.ts` + `src/app/providers.tsx` — `QueryClientProvider`
  bọc quanh `ReduxProvider`, wire vào `src/app/layout.tsx`.
- `src/lib/http.ts` — axios instance `baseURL: '/bff'`, chỉ dùng phía
  Client Component gọi Route Handler auth.

## Hệ quả

- **Đảo ngược đề xuất Zustand** trong `docs/state.md` và
  `.claude/commands/new-store.md` — 2 file đó cần sửa lại để không còn nói
  sai (nói "chưa cài" hoặc đề xuất Zustand) trong khi Redux Toolkit đã có
  trong `package.json` và có Provider thật trong `layout.tsx`.
- Store hiện là **vỏ rỗng** (`reducer: {}`) và **không có** `useQuery`/
  form nào dùng RHF — 3 trong 4 tiện ích mới cài chưa có consumer thật.
  Bất kỳ ai đọc thấy các package này trong `package.json` cần biết: chúng
  có mặt do quyết định chủ động đi trước, không phải vì đã có feature dùng
  chúng — đọc `docs/state.md` để biết khi nào/cách nào bắt đầu dùng thật
  (thêm slice, thêm `useQuery`, thêm form) thay vì tự suy ra từ việc "đã
  cài rồi thì dùng".
- `so_cham_cong_app` dùng plain Riverpod (không Redux-style), nên **không
  còn cùng phong cách state management giữa web và mobile** — chấp nhận
  được vì đây là 2 codebase độc lập, nhưng đừng giả định pattern của 1 bên
  áp dụng được cho bên kia khi viết `design.md` xuyên platform.
