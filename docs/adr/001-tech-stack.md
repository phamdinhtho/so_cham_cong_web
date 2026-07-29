# ADR 001 — Tech stack cho so_cham_cong_web

- **Ngày**: 2026-07-29
- **Trạng thái**: Accepted (giai đoạn 1); state/HTTP client cho giai đoạn 2
  vẫn **Proposed**, xem "Hệ quả" — sẽ cần 1 ADR riêng khi feature đầu tiên
  gọi backend thật sự bắt đầu.

## Ngữ cảnh

Repo trước đó là site tĩnh (HTML thuần + `assets/js/legal.js`, không build
step). Cần hạ tầng thật để (a) migrate 4 trang pháp lý không đổi hành vi,
và (b) làm nền cho giai đoạn 2 — web app cá nhân gọi
`so_cham_cong_backend`, sau đó giai đoạn 3 — dashboard tổ chức.

## Các lựa chọn đã xét

**Framework**: Next.js App Router vs. React + Vite (SPA) vs. giữ HTML
tĩnh + thêm build step nhẹ (Vite không React).

- Next.js: SSG cho trang tĩnh (giữ nguyên lợi thế site cũ — prerender,
  không cần JS để đọc nội dung) + đường nâng cấp rõ ràng lên Server
  Component/Server Action cho giai đoạn 2 cần auth cookie. Chi phí: nặng
  hơn Vite SPA cho nhu cầu hiện tại.
- Vite SPA: nhẹ hơn, nhưng 4 trang pháp lý cần SEO (index bởi Google/Play
  Console) — SPA cần thêm cấu hình SSG riêng (vd. `vite-plugin-ssr`) để
  không thua site tĩnh cũ, mất lợi thế "nhẹ hơn".
- **Chọn Next.js** — vì giai đoạn 2 chắc chắn cần auth cookie
  server-aware (xem `docs/api-integration.md`), làm lại nền tảng ở giai
  đoạn đó sẽ đắt hơn bắt đầu đúng từ bây giờ.

**Styling**: Tailwind vs. CSS Modules vs. styled-components/Emotion.

- Tailwind: nhanh để viết UI mới, nhưng file HTML cũ đã có 1 hệ token màu
  đầy đủ (`--brand`, `--surface`, ...) khớp `so_cham_cong_design_system` —
  chuyển sang Tailwind nghĩa là viết lại toàn bộ token thành config
  Tailwind, không có lợi ích tương ứng cho quy mô hiện tại (4 trang).
- CSS-in-JS (styled-components/Emotion): thêm runtime cost, không cần cho
  site chủ yếu static.
- **Chọn CSS Modules** + biến CSS thuần ở `globals.css` — giữ được toàn bộ
  token/CSS cũ gần như 1:1, không runtime cost, scoped tự nhiên theo file.

**Component/icon library**: shadcn/ui, MUI, Radix... vs. tự viết.

- 4 trang hiện tại dùng đúng 1 bộ icon outline 24x24 tự vẽ (từ file HTML
  cũ) và không component nào phức tạp (không dropdown, không modal, không
  date picker). Cài 1 library cho nhu cầu này là dependency không cần
  thiết.
- **Chọn tự viết** (`src/components/icons.tsx`), đánh giá lại khi giai
  đoạn 2/3 cần component phức tạp hơn (form phức tạp, data table cho
  dashboard tổ chức) — xem "Hệ quả".

**TypeScript version**: 7.0.2 (mới nhất lúc `npm install` chạy) vs. 6.x.

- Next.js 16.2.12 build fail với TS 7: `"TypeScript 7.0.2 does not provide
the compiler API required by Next.js"` (lỗi thật gặp khi build lần đầu).
- **Chọn TypeScript 6.0.3** — bắt buộc bởi Next, không phải lựa chọn phong
  cách.

## Quyết định

Next.js 16 (App Router) + React 19 + TypeScript 6.x + CSS Modules, không
component/icon library, không i18n route-based (song ngữ qua `<T>` + CSS,
xem `docs/conventions.md`), deploy Vercel (kế thừa từ site tĩnh cũ, xem
`next.config.ts` header/redirect chuyển từ `vercel.json`).

## Hệ quả

- Không có shared component library đồng nghĩa **mỗi component UI mới
  (form, table, modal) phải tự viết** khi giai đoạn 2/3 tới — nếu nhu cầu
  đó lớn hơn dự kiến, cân nhắc 1 ADR mới đánh giá lại (Radix UI primitives
  - CSS Modules là lựa chọn tự nhiên nhất để giữ được cách styling hiện
    tại, tốt hơn kéo cả Tailwind vào chỉ vì 1 library đòi hỏi).
- TypeScript 6.x là ràng buộc từ Next, không tự nâng lên 7.x cho tới khi
  Next hỗ trợ chính thức (`experimental.useTypeScriptCli` nếu cần dùng
  sớm, chưa bật).
- Server state (fetch backend), client state, HTTP client, form library,
  test runner: **cố ý để trống** ở giai đoạn 1 — xem
  [docs/state.md](../state.md), [docs/api-integration.md](../api-integration.md),
  [docs/testing.md](../testing.md). Quyết định thật sự thuộc feature đầu
  tiên cần chúng, ở bước `/spec-design` (root), không quyết trước ở đây để
  tránh chọn sai khi chưa có ràng buộc thật (ví dụ domain production ảnh
  hưởng trực tiếp tới việc cookie session có hoạt động không — xem
  "Ràng buộc hạ tầng" trong `docs/api-integration.md`).
