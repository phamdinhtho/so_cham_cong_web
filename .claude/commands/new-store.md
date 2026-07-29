---
description: Decide whether new state actually needs a Redux slice (usually not yet)
---

Redux Toolkit + TanStack Query đã cài (`src/lib/redux/`,
`src/lib/query-client.ts`, Provider ở `src/app/providers.tsx`) nhưng
**chưa có slice/query nào thật** — xem
[docs/adr/002-redux-axios-rhf-query.md](../../docs/adr/002-redux-axios-rhf-query.md)
và [docs/state.md](../../docs/state.md). Trước khi thêm slice mới, đi qua
cây quyết định này theo thứ tự — dừng ở bước đầu tiên áp dụng được:

## 1. Dữ liệu từ backend?

→ Không phải "store" theo nghĩa client state. Server Component fetch trực
tiếp là mặc định; chỉ dùng TanStack Query (đã cài) khi có
revalidate/optimistic UI thật sự cần — xem
[docs/api-integration.md](../../docs/api-integration.md) và
[docs/state.md](../../docs/state.md) "Khi nào dùng TanStack Query".

## 2. Cần chia sẻ giữa URL/reload (filter, tab đang chọn, trang hiện tại)?

→ URL search params (`useSearchParams`/`Link href` với query), không phải
store. Cho phép back/forward, share link đúng trạng thái.

## 3. Chỉ 1 component cần, không có con cháu nào đọc?

→ `useState` cục bộ trong component đó. Đây là trường hợp phổ biến nhất.

## 4. Nhiều component không cùng cây cha gần cần đọc/ghi cùng 1 giá trị,

và prop drilling qua ≥3 cấp mới tới?

→ `React.Context` + 1 custom hook đọc nó (ví dụ tương tự
`src/lib/prefs.ts` nhưng cho state cần re-render, không phải side-effect
DOM thuần như theme hiện tại — theme KHÔNG dùng Context vì chỉ cần
side-effect lên `<html>`, không cần re-render React tree, xem
[docs/state.md](../../docs/state.md)).

## 5. Vẫn không đủ (nhiều nguồn ghi, cần derive/select phức tạp, hoặc

Context re-render toàn cây quá rộng)?

→ Thêm 1 slice vào Redux store đã có (`src/lib/redux/store.ts` — xoá
`placeholder` khi có slice thật đầu tiên), dùng qua
`useAppDispatch`/`useAppSelector` (`src/lib/redux/hooks.ts`). Không cần
ADR mới cho MỖI slice — Redux Toolkit là quyết định đã ghi ở ADR 002, chỉ
cần ADR mới nếu cân nhắc đổi library (vd. RTK Query cho server-state) hay
lệch khỏi pattern này.

## Checklist trước khi thêm slice

- [ ] Đã loại từng bước 1–4 ở trên, có lý do cụ thể tại sao không đủ
- [ ] Không trộn server state (dữ liệu từ backend) vào cùng slice với
      client-only UI state — xem [docs/state.md](../../docs/state.md)
- [ ] Xoá `placeholder` reducer trong `store.ts` nếu đây là slice thật đầu
      tiên (xem comment trong file đó)
