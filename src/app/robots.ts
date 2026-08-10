import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

/**
 * `/robots.txt` — **thay** `public/robots.txt` (đã xoá cùng lượt này).
 *
 * 🔴 **Vì sao phải là route TS chứ không giữ file tĩnh**: dòng `Sitemap:` bắt
 * buộc là URL **tuyệt đối** theo chuẩn robots.txt, mà file tĩnh trong `public/`
 * không biết domain nào đang phục vụ nó. Viết cứng domain vào file tĩnh là sai
 * ngay trên máy dev và sai lần nữa nếu đổi tên miền. Ở đây `SITE_URL` đọc từ env
 * (xem `src/lib/site.ts`).
 *
 * ⚠️ **Hai nguồn robots.txt không được cùng tồn tại**: `public/robots.txt` phục
 * vụ nguyên trạng qua domain root và sẽ **thắng** route này ở một số bản Next —
 * tức file cũ vẫn được trả về, không lỗi, không cảnh báo, và ta tưởng đã có dòng
 * Sitemap. Đó là lý do phải xoá file cũ, không phải để cho gọn.
 *
 * Bản cũ chỉ có `User-agent: * / Allow: /`. Giữ nguyên tinh thần "cho crawl hết
 * phần công khai", thêm 2 nhóm chặn có lý do thật:
 *
 * - `/bff/` — route BFF gọi backend. Không phải trang, trả JSON, và một số route
 *   trả **401** cho khách. Để Google crawl là nạp Search Console đầy lỗi giả.
 * - Route cần đăng nhập (`(app)`/`(auth)`) — với Google chỉ là trang chuyển
 *   hướng. `/entries`, `/settings`, `/reconcile` **có** link thật ở chân trang
 *   (`Footer`), nên không chặn là chúng sẽ được crawl đều đặn rồi rơi vào nhóm
 *   "trang đã crawl nhưng chưa index", làm loãng ngân sách crawl của 5 trang thật.
 *
 * ⚠️ `Disallow` chặn **crawl**, không chặn **index**: một URL bị chặn mà có link
 * trỏ tới vẫn có thể xuất hiện dạng chỉ-URL. Với `/login`, `/entries` thì chấp
 * nhận được. Nếu sau này cần chặn hẳn khỏi kết quả thì phải dùng
 * `robots: { index: false }` trong `generateMetadata` của trang đó — và khi đó
 * KHÔNG được `Disallow` nó ở đây, vì Google phải crawl được mới đọc được thẻ.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/bff/',
          '/login',
          '/register',
          '/forgot-password',
          '/verify-device',
          '/entries',
          '/overview',
          '/reconcile',
          '/settings',
          '/slip',
          '/org',
          '/activity',
          '/account',
          '/newsletter/',
          // Bản `/en/...` của đúng những route trên — `localePrefix: 'as-needed'`
          // nên chỉ locale không mặc định mới có tiền tố. Dùng `*` thay vì liệt
          // 13 dòng nữa; robots.txt cho phép ký tự đại diện ở giữa mẫu.
          '/en/login',
          '/en/register',
          '/en/forgot-password',
          '/en/verify-device',
          '/en/entries',
          '/en/overview',
          '/en/reconcile',
          '/en/settings',
          '/en/slip',
          '/en/org',
          '/en/activity',
          '/en/account',
          '/en/newsletter/',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
