import type { MetadataRoute } from 'next'
import { routing } from '@/i18n/routing'
import { NAV } from '@/lib/nav'
import { absoluteUrl } from '@/lib/site'

/**
 * `/sitemap.xml` — sinh từ `NAV` của `src/lib/nav.ts`, KHÔNG phải danh sách viết
 * tay thứ hai.
 *
 * 🔴 Lý do đọc `NAV`: đó đã là nguồn sự thật của "trang công khai nào tồn tại"
 * (nav trên đầu 4 trang tài liệu + hàng link chân trang). Một mảng route riêng ở
 * đây sẽ mục ngay lần thêm trang tiếp theo — và sitemap mục thì hỏng **im lặng**:
 * XML vẫn hợp lệ, Google vẫn đọc, chỉ là trang mới không bao giờ được nộp.
 *
 * ⚠️ **Chỉ trang công khai.** Route trong `(app)`/`(auth)` cố ý vắng mặt: chúng
 * cần đăng nhập nên với Google chỉ là trang trắng hoặc trang chuyển hướng. Đó
 * cũng là lý do `robots.ts` cạnh file này `Disallow` chúng.
 *
 * 🔴 **Mỗi URL mang `alternates.languages`** — bản sitemap của hreflang. Google
 * đọc hreflang từ **hoặc** thẻ `<link>` trong `<head>` **hoặc** sitemap; khai cả
 * hai là cách tự kiểm nhau (nếu một bên lệch thì Search Console báo "hreflang
 * không trỏ lại"). Thẻ `<link>` do `publicPageMetadata()` sinh ra.
 *
 * ⚠️ Cố ý KHÔNG có `lastModified`: giá trị đúng duy nhất là ngày commit sửa nội
 * dung trang đó, mà ở đây không truy được. `new Date()` thì mỗi lần build ra một
 * mốc mới, tức nói với Google là **mọi** trang vừa đổi mỗi lần deploy — khai sai
 * đều đặn còn tệ hơn không khai, vì Google sẽ học cách bỏ qua trường này.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return NAV.map((item) => {
    const languages: Record<string, string> = {}
    for (const locale of routing.locales) languages[locale] = absoluteUrl(locale, item.href)

    return {
      url: absoluteUrl(routing.defaultLocale, item.href),
      alternates: { languages },
      // Trang chủ là trang đích thật; 4 trang còn lại là tài liệu pháp lý/liên hệ.
      priority: item.href === '/' ? 1 : 0.5,
    }
  })
}
