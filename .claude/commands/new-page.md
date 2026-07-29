---
description: Create a new route under the App Router
---

## 1. File cần tạo

`src/app/<route>/page.tsx` — route đơn giản chỉ cần file này. Thêm khi
thật sự cần:

- `layout.tsx` — chỉ khi route (hoặc route-group) cần khung riêng khác
  `src/app/layout.tsx` gốc. Chưa route nào trong repo cần — đừng tạo trước.
- `loading.tsx` / `error.tsx` — chỉ cần khi route có fetch chậm hoặc có thể
  lỗi runtime (mọi route giai đoạn 2 gọi backend nên cân nhắc cả 2; 4 route
  giai đoạn 1 hoàn toàn static nên không có).

## 2. Metadata (SEO)

Export `metadata` (`import type { Metadata } from 'next'`) với ít nhất
`title` + `description` — xem `src/app/privacy/page.tsx` làm mẫu.
`title` không cần lặp lại "— Sổ Chấm Công", `layout.tsx` gốc đã có
`title.template` nối vào. `robots`/`openGraph` chỉ thêm nếu route cần khác
mặc định ở `layout.tsx`.

## 3. Route có gọi backend (giai đoạn 2 trở đi)

Chưa có pattern cố định — đọc [docs/api-integration.md](../../docs/api-integration.md)
trước khi viết route đầu tiên loại này, và **spec ở root `specs/<feature>/`
phải tồn tại trước** (feature này chạm `so_cham_cong_backend`, xem
CLAUDE.md "Specs-Driven Workflow"). Đại khái:

- Ưu tiên fetch trực tiếp trong Server Component (`async function Page()`)
  thay vì client-side fetch + loading state, trừ khi route cần tương tác
  ngay sau khi mount (ví dụ danh sách có filter tại chỗ).
- Route cần biết người dùng đã đăng nhập chưa → đọc cookie session
  (`next/headers` `cookies()`), không tự parse JWT ở client.

## 4. Layout dùng chung có mục lục (trang dài kiểu pháp lý)

Dùng `<DocShell>` (`src/components/DocShell.tsx`) — xem
`src/app/privacy/page.tsx`/`terms/page.tsx`/`delete-account/page.tsx` làm
mẫu: `TocItem[]` id phải khớp `id` của từng `<section>` trong nội dung.

## 5. Checklist

- [ ] `metadata` export với `title` + `description`
- [ ] Nếu có mục lục dài → dùng `<DocShell>`, không viết lại topbar/footer
      thủ công
- [ ] Nếu gọi backend → spec ở root `specs/<feature>/` đã tồn tại và đã
      đọc `design.api.md`
- [ ] `npm run build` render route thành `○ (Static)` hoặc `ƛ (Dynamic)`
      đúng như kỳ vọng (không static nhầm 1 route cần per-request data)
