---
description: Decide whether new state actually needs a client store (usually not yet)
---

Repo này **chưa có** state library nào (không Zustand/Redux/Jotai, không
TanStack Query/SWR) — xem [docs/state.md](../../docs/state.md) cho lý do.
Trước khi thêm state mới, đi qua cây quyết định này theo thứ tự — dừng ở
bước đầu tiên áp dụng được:

## 1. Dữ liệu từ backend?

→ Không phải "store" theo nghĩa client state. Server Component fetch trực
tiếp là mặc định; chỉ cần client-side cache (TanStack Query) khi có
revalidate/optimistic UI thật sự cần — xem
[docs/api-integration.md](../../docs/api-integration.md) và
[docs/state.md](../../docs/state.md) "Khi nào thêm TanStack Query".

## 2. Cần chia sẻ giữa URL/reload (filter, tab đang chọn, trang hiện tại)?

→ URL search params (`useSearchParams`/`Link href` với query), không phải
store. Cho phép back/forward, share link đúng trạng thái.

## 3. Chỉ 1 component cần, không có con cháu nào đọc?

→ `useState` cục bộ trong component đó. Đây là trường hợp phổ biến nhất.

## 4. Nhiều component không cùng cây cha gần cần đọc/ghi cùng 1 giá trị,
   và prop drilling qua ≥3 cấp mới tới?

→ `React.Context` + 1 custom hook đọc nó (ví dụ tương tự
`src/lib/prefs.ts` nhưng cho state cần re-render, không phải side-effect
DOM thuần như theme/lang hiện tại — theme/lang KHÔNG dùng Context vì chỉ
cần side-effect lên `<html>`, không cần re-render React tree, xem
[docs/state.md](../../docs/state.md)).

## 5. Vẫn không đủ (nhiều nguồn ghi, cần derive/select phức tạp, hoặc

   Context re-render toàn cây quá rộng)?

→ Lúc này mới thật sự cần 1 store library. Đề xuất mặc định: **Zustand**
(nhỏ, không cần Provider, khớp phong cách plain-provider/không-codegen của
`so_cham_cong_app`). Quyết định này phải ghi 1 ADR mới
(`docs/adr/NNN-<tên>.md`, copy `docs/adr/_template.md`) trước khi thêm
dependency — không thêm store "để sẵn đó".

## Checklist trước khi thêm bất kỳ store nào

- [ ] Đã loại từng bước 1–4 ở trên, có lý do cụ thể tại sao không đủ
- [ ] Có ADR mới giải thích lựa chọn + alternative đã xét
- [ ] Không trộn server state (dữ liệu từ backend) vào cùng store với
      client-only UI state — xem [docs/state.md](../../docs/state.md)
