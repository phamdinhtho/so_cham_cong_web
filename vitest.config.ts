import { defineConfig } from 'vitest/config'

/**
 * Phạm vi của **vitest** — hàm thuần trong `src/`, theo ADR 005.
 *
 * 🔴 File này sinh ra vì `e2e/*.spec.ts` của Playwright lọt vào `vitest run`: mẫu nhận
 * file mặc định của vitest bắt cả `*.spec.ts`, nên `npm test` cố chạy bộ e2e — hai bộ
 * dùng hai runner khác nhau, nên nó đỏ ngay ở `import { test } from '@playwright/test'`.
 *
 * Chốt ranh giới bằng **đuôi tên file**, không bằng danh sách loại trừ: `*.test.ts` là
 * của vitest, `*.spec.ts` là của Playwright. Thêm một bộ e2e nữa mai này cũng không phải
 * quay lại sửa file này.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
