# Testing

## Hiện trạng: không có test runner

Không `vitest`/`jest`, không `playwright`/`cypress`, không Storybook trong
`package.json`. Verify hiện tại là 2 lệnh: `npm run typecheck` (`tsc
--noEmit`) và `npm run build` (Next tự chạy typecheck + prerender toàn bộ
route — build fail nếu 1 route lỗi runtime khi render). Không phải "chưa
làm tới" một cách tình cờ — 2 repo khác trong workspace cũng ở mức tương tự
lúc này: `so_cham_cong_backend`'s root CLAUDE.md ghi rõ "no test/lint script
configured yet"; `so_cham_cong_app` có test nhưng chỉ từ khi cần (widget
test theo từng feature, không coverage target cố định). Không tự thêm
tooling nặng hơn mặt bằng chung của workspace mà không có nhu cầu cụ thể.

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

Chưa có ESLint plugin a11y (`eslint-plugin-jsx-a11y`) vì chưa có ESLint
config nào trong repo — khi thêm ESLint (xem
[adr/001-tech-stack.md](adr/001-tech-stack.md)), bật kèm plugin này ngay từ
đầu thay vì thêm sau; checklist a11y thủ công hiện dùng ở
`.claude/commands/review.md`.
