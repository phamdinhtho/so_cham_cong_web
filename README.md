# Sổ Chấm Công — Web

Web front-end của "Sổ Chấm Công": trang giới thiệu/pháp lý công khai + web app
chấm công (chế độ Cá nhân và Doanh nghiệp), gọi API từ
[`so_cham_cong_backend`](../so_cham_cong_backend). Đây là 1 trong 4 repo độc
lập của workspace — xem [`../AGENTS.md`](../AGENTS.md) và
[`../docs/workspace.md`](../docs/workspace.md) cho bức tranh toàn workspace.

> Trạng thái tính năng chi tiết (xong chưa, code ở đâu) không nằm ở đây —
> xem [`docs/feature-status.md`](docs/feature-status.md) (nguồn động, cập
> nhật theo mã Px/Ox/Sx của [`../docs/business_specs/`](../docs/business_specs/)).
> File này chỉ mô tả cách chạy/phát triển repo.

## Stack

- **Next.js 16** (App Router) + **React 19** + TypeScript
- **next-intl** — song ngữ `vi` (mặc định, không prefix URL) / `en` (`/en/...`)
- CSS Modules (không dùng Tailwind)
- **Redux Toolkit** + **TanStack Query** (đã wire Provider, dùng dần theo feature)
- **Vitest** (unit) + **Playwright** (e2e)
- Deploy: **Vercel**, Production Branch = `main`

## Bắt đầu

```bash
npm install
cp .env.example .env.local   # điền API_BASE_URL trỏ tới so_cham_cong_backend đang chạy
npm run dev                  # http://localhost:3000
```

Web gọi `so_cham_cong_backend` qua biến `API_BASE_URL` (server-side only, không
`NEXT_PUBLIC_`) — cần backend chạy ở `:3002` (`npm run dev` trong
`so_cham_cong_backend/`) để dùng được các trang cần đăng nhập/API. Chi tiết
từng biến env: đọc chú thích trong [`.env.example`](.env.example).

## Lệnh hay dùng

| Lệnh | Việc gì |
| --- | --- |
| `npm run dev` | Chạy dev server |
| `npm run build` | Build production |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest — unit test hàm thuần trong `src/lib/` |
| `npm run test:e2e` | Playwright — cần cả web (`:3000`) và backend (`:3002`) đang chạy |
| `npm run check:messages` | 🔴 **Bắt buộc trước khi coi build là xanh** — kiểm khoá dịch thiếu/thừa/placeholder giữa `vi.json`/`en.json`; lỗi loại này next-intl chỉ phát hiện **lúc chạy**, `build` không bắt được |
| `npm run smoke:org-pages` | Gọi trang thật qua HTTP, cần web + backend + dữ liệu seed |
| `npm run format` / `format:check` | Prettier |

Chạy đủ trước khi coi là xong một thay đổi:
`npm run typecheck && npm run build && npm run lint && npm run check:messages && npm test`.

## Cấu trúc thư mục

```text
src/
├── proxy.ts              # middleware next-intl (locale negotiation)
├── i18n/                 # routing/navigation/request config cho next-intl
├── messages/{vi,en}.json # nguồn duy nhất cho text hiển thị
├── lib/                  # hàm thuần (tính tiền, luật vai trò...) + redux/, http.ts, query-client.ts
├── components/           # component dùng chung + theo feature
└── app/[locale]/
    ├── (auth)/           # login, register, forgot-password, verify-device
    └── (app)/            # entries, work-types, stats, org, settings, slip, reconcile...
```

Bản đồ đầy đủ + quyết định kiến trúc: [`docs/architecture.md`](docs/architecture.md),
[`docs/adr/`](docs/adr/). Quy ước code: [`docs/conventions.md`](docs/conventions.md).
Cách gọi backend (BFF, cookie session): [`docs/api-integration.md`](docs/api-integration.md).
State (Redux/TanStack Query): [`docs/state.md`](docs/state.md).

## Testing

4 lớp kiểm, mỗi lớp bắt một nhóm lỗi khác nhau (typecheck/build/lint không
thay được unit test, unit test không thay được e2e) — chi tiết và lý do:
[`docs/testing.md`](docs/testing.md).

## Ghi chú vận hành

- Nhánh làm việc là `main`; Vercel **Production Branch = `main`** — **push**
  lên `origin/main` là deploy production (commit thì chưa). Quyết định push
  là của chủ dự án. Chi tiết: [`../AGENTS.md`](../AGENTS.md) mục "Branch policy".
- Không tự promote production, không push/merge thay chủ dự án.
- Tài khoản test dùng chung workspace: [`../docs/test-accounts/`](../docs/test-accounts/).
