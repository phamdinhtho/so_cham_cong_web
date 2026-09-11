import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright — lớp kiểm **thứ tư** của repo này (`org_qr_clock` T38 · `org_operating_mode` T12).
 *
 * ## Vì sao thêm lớp này, khi đã có vitest + smoke HTML
 *
 * `docs/testing.md` liệt kê 3 lớp và ranh giới của chúng: vitest phủ **hàm thuần**,
 * `smoke-org-pages.mjs` tải **HTML thật** (bắt được chữ sai, vai sai, 500). Cả hai đều
 * **không chạy JavaScript của trình duyệt** — nên chúng mù với đúng nhóm hành vi mà đợt 2
 * của `org_qr_clock` sinh ra:
 *
 * - `navigator.geolocation` (geofence thiết bị hiện mã, REQ-9)
 * - vòng poll theo `expires_in_seconds`, và việc nó **phải dừng** ở chế độ mã cố định
 * - trạng thái lỗi chỉ xuất hiện sau một lượt fetch phía client
 *
 * 🟢 Playwright **điều khiển được geolocation** (`context.grantPermissions` +
 * `setGeolocation`), nên toàn bộ nhóm geofence của web kiểm **tự động** được — khác hẳn
 * app, nơi cú quét end-to-end vẫn phải làm trên máy thật.
 *
 * ## ⚠️ Bộ này CẦN HAI SERVER ĐANG CHẠY
 *
 * web `:3000` (`npm run dev`) **và** backend `:3002`. Nó cố ý **không** tự khởi động
 * server: backend là repo khác, và một `webServer` tự bật sẽ che mất lỗi "quên chạy
 * backend" thành "test đỏ không rõ lý do".
 *
 * Thiếu server ⇒ báo ngay ở `globalSetup`, không để 20 ca cùng đỏ vì một nguyên nhân.
 */
export default defineConfig({
  testDir: './e2e',
  // Chạy tuần tự: các ca đổi CẤU HÌNH TỔ CHỨC (chế độ mã, công tắc vận hành) dùng
  // chung một tổ chức thật trên DB — chạy song song là chúng giẫm lên nhau.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : [['list']],
  globalSetup: './e2e/global-setup.ts',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_WEB_BASE ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'vi-VN',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
