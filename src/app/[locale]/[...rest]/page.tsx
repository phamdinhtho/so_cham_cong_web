import { notFound } from 'next/navigation'

/**
 * Bắt mọi đường dẫn không khớp route nào trong cây `[locale]` rồi ném sang
 * `[locale]/not-found.tsx`.
 *
 * Cần thiết, không phải thừa: `app/not-found.tsx` (404 toàn cục) chỉ chạy cho
 * URL nằm NGOÀI cây locale. Mà proxy của next-intl luôn viết lại `/gi-do` →
 * `/vi/gi-do`, tức mọi 404 thật của người dùng đều rơi vào trong cây này —
 * không có catch-all thì chúng dùng trang 404 mặc định của Next (chữ Anh,
 * không brand, không theo theme) thay vì trang của ta.
 *
 * Cố ý KHÔNG có `export const dynamic = 'error'` (Rule 7): route này không có
 * `generateStaticParams` và không thể có — tập đường dẫn sai là vô hạn. Để
 * `'error'` ở đây là build fail ngay.
 *
 * ⚠️ Đánh đổi đã đo, đừng "sửa" mà không đọc: vì URL sai khớp vào một route
 * ĐỘNG rồi mới throw, Next đi đường error-shell — HTML server trả về là
 * `<html id="__next_error__">` với `<body>` rỗng, nội dung 404 nằm trong
 * payload RSC và chỉ hiện sau khi JS chạy. Bỏ file này đi thì Next phục vụ
 * `app/not-found.tsx` dạng prerender tĩnh (HTML thật, chạy cả khi tắt JS)
 * nhưng mất TopBar/Footer và mất luôn bản dịch theo URL. Đã chọn có chủ đích:
 * trang 404 có brand + nav + đúng ngôn ngữ đáng giá hơn việc chạy được khi
 * tắt JS. Status HTTP vẫn đúng 404 ở cả hai hướng.
 */
export default function CatchAllPage() {
  notFound()
}
