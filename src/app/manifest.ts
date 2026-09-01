import type { MetadataRoute } from 'next'

/**
 * Web App Manifest — cho phép **cài bản web lên màn hình chính** như một app.
 *
 * Lý do tồn tại (chốt 2026-09-01): **chưa có bản iOS** và chưa biết bao giờ có,
 * nên người dùng iPhone không có đường nào ngoài trình duyệt. Manifest + icon
 * biến bản web thành thứ họ mở bằng một icon trên màn hình chính, chạy toàn
 * màn hình, thay vì phải nhớ gõ địa chỉ mỗi lần.
 *
 * ⚠️ **`display: 'standalone'` chỉ có tác dụng trên Android/Chrome.** Safari iOS
 * KHÔNG đọc manifest để quyết định điều đó — nó đọc thẻ `apple-mobile-web-app-*`
 * (khai trong `[locale]/layout.tsx` qua `metadata.appleWebApp`). Bỏ một trong hai
 * là mất chế độ toàn màn hình trên đúng nền tảng cần nó nhất.
 *
 * 🔴 `start_url: '/'` chứ không phải `/vi` — `localePrefix: 'as-needed'` nên
 * tiếng Việt KHÔNG có tiền tố, và `/vi/...` là bản trùng mà canonical sinh ra
 * để dập (xem `lib/site.ts`).
 *
 * 📌 Không khai `id` — Chrome mặc định lấy `start_url`. Đổi `id` sau này là
 * Chrome coi như **một app khác**, người đã cài sẽ có 2 icon.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Sổ Chấm Công',
    short_name: 'Chấm Công',
    description:
      'Chấm công, tính lương và đối soát cho cá nhân lẫn doanh nghiệp — dùng ngay trên trình duyệt.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    // Khớp token `--brand` / `--bg` của globals.css. `background_color` là màn
    // hình chờ lúc mở app, nên để nền sáng của trang chứ không phải màu thương hiệu.
    theme_color: '#17a566',
    background_color: '#f7faf8',
    lang: 'vi',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      // `maskable` có padding riêng: Android cắt icon theo hình của máy, icon
      // `any` đem cắt sẽ mất viền hoạ tiết.
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
