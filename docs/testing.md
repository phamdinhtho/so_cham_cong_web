# Testing

## Hiện trạng: không có test runner (nhưng đã có lint/typecheck)

Không `vitest`/`jest`, không `playwright`/`cypress`, không Storybook trong
`package.json`. Verify hiện tại: `npm run typecheck` (`tsc --noEmit`),
`npm run lint` (ESLint), `npm run build` (Next tự chạy typecheck + prerender
toàn bộ route — build fail nếu 1 route lỗi runtime khi render, và fail nếu
1 page dùng dynamic API không cẩn thận nhờ `export const dynamic = 'error'`
ở cả 4 page, xem [adr/003-i18n-next-intl.md](adr/003-i18n-next-intl.md)).
Việc thiếu test runner không phải "chưa làm tới" một cách tình cờ — 2 repo
khác trong workspace cũng ở mức tương tự lúc này: `so_cham_cong_backend`'s
root CLAUDE.md ghi rõ "no test/lint script configured yet";
`so_cham_cong_app` có test nhưng chỉ từ khi cần (widget test theo từng
feature, không coverage target cố định). Không tự thêm tooling nặng hơn mặt
bằng chung của workspace mà không có nhu cầu cụ thể.

## Khi giai đoạn 2 bắt đầu (gọi backend, có logic thật cần test)

Đề xuất, xác nhận lại ở `docs/adr/001-tech-stack.md` hoặc 1 ADR mới trước
khi cài:

- **Vitest** + **React Testing Library** cho unit/integration — chạy
  nhanh hơn Jest với Turbopack/Vite-based tooling của Next, không cần
  babel config riêng.
- **Playwright** cho E2E nếu/khi có luồng đủ quan trọng để test end-to-end
  (đăng nhập → chấm công) — chưa cần cho 4 trang tĩnh hiện tại.
- Không Storybook — không component nào trong repo đủ phức tạp để cần
  catalog riêng; nếu `so_cham_cong_design_system` một ngày được consume
  thật (hiện tại chỉ là JSX tham khảo, xem `../CLAUDE.md`), đánh giá lại.
- Coverage target: không đặt số cố định — khớp cách 2 repo backend/app còn
  lại trong workspace vận hành (test theo nhu cầu, không ép %).

## Test component có gọi API (khi đó xảy ra)

Mock ở tầng network (MSW, xem [api-integration.md](api-integration.md)
"Mock cho dev/test") — không mock module `src/lib/api.ts` bằng
`vi.mock`/`jest.mock`, để test còn bắt được lỗi thật trong cách gọi
`fetch` (URL sai, thiếu `credentials: 'include'`, parse response sai
shape).

## Accessibility testing

ESLint đã cấu hình (`eslint.config.mjs`, `eslint-config-next/core-web-vitals`

- `eslint-config-next/typescript`) — `eslint-config-next` đã tự bao gồm
  `eslint-plugin-jsx-a11y` (không cần cài/khai báo riêng), chạy qua
  `npm run lint`. Checklist a11y thủ công bổ sung (không tự động hoá được)
  vẫn ở `.claude/commands/review.md`.

## 🔴 Có một lớp kiểm TỰ ĐỘNG cho trang — thêm 2026-07-31

`npm run smoke:org-pages` (`scripts/smoke-org-pages.mjs`) — **tải HTML thật** của các
trang chế độ Tổ chức rồi kiểm nội dung. **52 ca**, chạy trong ~5 giây.

⚠️ **Đừng pipe output qua `head`/`sed`** — SIGPIPE giết tiến trình giữa chừng, `finally`
không chạy, và tổ chức bị **kẹt ở vai vừa đổi** (đã xảy ra 2026-08-01: Owner bị bỏ lại
ở `MANAGER`). Ghi ra file rồi đọc file.

### Vì sao nó tồn tại

Ba feature (`org_entries` → `org_attendance_entry` → `org_activity_log`) đã ship với
bước verify cuối ghi *"web không có test runner nên chỉ chủ dự án kiểm được"*. Câu đó
**đúng một nửa**, và nửa sai của nó tốn một lỗi thật:

> `/activity` **trả 500** ngay lần tải đầu tiên. `typecheck` ✅ `build` ✅ `lint` ✅
> `check:messages` ✅ — **cả bốn đều xanh**. Nguyên nhân: shape của `paginated()` bị
> **đoán** từ chữ ký hàm thay vì đọc thân hàm, nên `apiFetch` trả về một mảng còn code
> đọc `.data.length`.

Một kiểu TypeScript là **lời khai**, không phải sự thật về JSON chạy tới. Chỉ có tải
trang thật mới bắt được.

### Nó kiểm được gì

Lỗi 500 · con số sai (đơn giá riêng 420k, dấu gạch vs `0`) · chữ sai · **nút/ô hiện sai
vai** (Kế toán không có ô nhập, Quản lý không có nút Xuất, Nhân sự không có ô lọc) ·
hai câu rỗng có bị gộp không · bản `en` có lẫn tiếng Việt không.

### 🔴 Hai bẫy đã tự sập vào mặt mình — đọc trước khi thêm ca mới

1. **Ca kiểm hết hạn theo lịch.** Khối `/slip` + `/reconcile` lúc đầu neo vào **hôm
   nay**, trong khi dữ liệu demo nằm ở tháng 7. Sang 1/8 chúng bắt đầu chạy trên trang
   **rỗng** — và **vẫn xanh**, vì phần lớn là assert *phủ định* (`!includes('3.037.500')`);
   trang trắng cũng thoả. Bây giờ kỳ được neo theo `max(date)` của bản ghi công tổ chức.
   → **Mỗi assert phủ định phải đi kèm một assert khẳng định** ("trang có số tiền"), nếu
   không nó chỉ là một dòng chữ xanh.
2. **Đừng phụ thuộc vào dữ liệu người khác gieo.** Ca "phiếu có dòng Tạm ứng" đỏ vì bảng
   `advance_deductions` trống, chứ không phải vì sản phẩm sai. Giờ script **tự tạo** khoản
   đó qua API thật rồi xoá trong `finally` — và nhờ gọi API thật, nó chứng minh luôn đường
   ghi chạy được end-to-end.

### Nó KHÔNG kiểm được — vẫn cần mắt người

Bố cục · tràn chữ · `@media print` (phiếu công in ra giấy) · chế độ sáng/tối · Excel mở
CSV có lỗi font tiếng Việt không.

### Đăng nhập bằng cách nào

**Không dùng mật khẩu.** Tài khoản Owner trên UAT là tài khoản thật của chủ dự án. Script
**ký một access token** bằng đúng `create_access_token` của backend (khuôn
`so_cham_cong_backend/scripts/smoke-org-scope.js`) rồi gắn vào cookie `access_token`;
`scc_mode=org` để ép chế độ Tổ chức.

Đổi vai bằng SQL — vai tổ chức đọc **live** từ DB mỗi request, không nằm trong JWT, nên
một token dùng được cho cả 4 vai. `finally` **luôn** trả vai gốc.

### Cần gì để chạy

**Cả hai server**: web `:3000` và backend `:3002`. Và dữ liệu:

```bash
cd ../so_cham_cong_backend
node scripts/seed-o19-demo.js             # 3 loại công · 4 nhân sự · 35 bản ghi
node scripts/seed-o19-demo.js --activity  # sinh dòng nhật ký bằng API thật
```
