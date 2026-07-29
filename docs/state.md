# State

## Hiện trạng: không có state library

Repo chưa có Zustand/Redux/Jotai (client state) và chưa có TanStack
Query/SWR (server state). Toàn bộ "state" hiện tại là 2 lựa chọn
theme/lang, và chúng **không** đi qua React state — xem dưới.

## Theme sáng/tối + ngôn ngữ — vì sao không phải React state

`src/lib/prefs.ts` đọc/ghi trực tiếp `localStorage` + set attribute
(`data-theme`, `class="lang-*"`) lên `document.documentElement`. Không có
`useState`/Context bọc quanh nó. Lý do:

- Cả 2 giá trị chỉ cần **side-effect DOM** (CSS đọc attribute/class để ẩn
  hiện), không cần bất kỳ component React nào re-render khi đổi — `<T>`
  luôn render cả 2 bản ngôn ngữ, CSS chọn bản hiển thị.
- Áp dụng lựa chọn đã lưu phải chạy **trước paint đầu tiên** (script inline
  trong `<head>`, `PREFS_SCRIPT`) để không nháy sai — một Context Provider
  chỉ chạy được sau khi React hydrate, quá muộn.

Nếu 1 nhu cầu tương lai thật sự cần biết theme/lang hiện tại *trong* logic
React (không chỉ CSS) — ví dụ chọn ảnh minh hoạ khác theo theme — đọc trực
tiếp qua `resolvedTheme()`/`currentLang()` (`prefs.ts`) trong 1 effect, đừng
tự thêm Context cho riêng việc đó trước khi có ≥2 nơi cần.

## Client state (UI-only) — decision tree

Xem `.claude/commands/new-store.md` — tóm tắt: `useState` cục bộ trước,
URL search params nếu cần chia sẻ theo link, Context nếu prop-drilling
sâu, chỉ tính đến 1 store library (đề xuất Zustand) khi cả 3 không đủ và có
ADR ghi lại.

## Server state (dữ liệu từ `so_cham_cong_backend`) — giai đoạn 2

Chưa có dòng code nào gọi backend trong repo này hôm nay. Định hướng khi
feature đầu tiên cần (quyết định thật sự thuộc `/spec-design` của feature
đó, đây chỉ là mặc định nên bắt đầu từ đâu):

1. **Ưu tiên Server Component fetch trực tiếp**, không qua client cache
   library — Next.js App Router tự có `fetch()` cache/revalidate theo
   route. Phù hợp cho phần lớn trang đọc dữ liệu (xem thống kê, xem danh
   sách loại công).
2. **Server Action** cho mutation (tạo/sửa/xoá entry, đổi mật khẩu...) —
   không tự viết route handler riêng trừ khi cần gọi từ ngoài Next (không
   có nhu cầu đó hiện tại).
3. Chỉ thêm **TanStack Query** (không SWR — không có lý do chọn khác,
   TanStack có devtools + mutation API tốt hơn cho case optimistic update)
   khi có 1 trong các nhu cầu cụ thể sau, không phải "chuẩn bị trước":
   - Client Component cần tự refetch/poll (ví dụ auto-refresh trạng thái
     mỗi N giây).
   - Optimistic update (UI cập nhật trước khi backend xác nhận) cho UX
     quan trọng (chấm công nhanh).
   - Nhiều Client Component không cùng cây cần cùng 1 dữ liệu và tránh
     fetch trùng lặp.

Không trộn dữ liệu từ backend vào 1 store client-state chung (nếu sau này
có Zustand) — 2 loại state có lifecycle khác nhau (server data có thể
stale/cần refetch, client UI state không).
