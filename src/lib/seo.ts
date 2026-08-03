import type { Metadata } from 'next'
import { routing } from '@/i18n/routing'
import { absoluteUrl } from '@/lib/site'

/** `og:locale` đúng dạng `language_TERRITORY` mà Open Graph đòi — không phải mã 2 chữ. */
const OG_LOCALE: Record<string, string> = { vi: 'vi_VN', en: 'en_US' }

export interface PublicPageSeo {
  /** Locale đang render (`vi` | `en`). */
  locale: string
  /** Đường dẫn KHÔNG tiền tố locale (`/`, `/privacy`) — cùng dạng với `NAV`. */
  path: string
  /** Tiêu đề đã resolve qua next-intl. Dùng cho cả `<title>` lẫn `og:title`. */
  title: string
  description: string
  /** Tên site (`common.brand`), cho `og:site_name`. */
  siteName: string
}

/**
 * Metadata đầy đủ cho MỘT trang công khai: canonical + hreflang + Open Graph +
 * Twitter card.
 *
 * 🔴 **Vì sao trả về cả khối `openGraph` chứ không chỉ `url`**: metadata của Next
 * merge **nông**. `openGraph` khai ở page **thay thế trọn** `openGraph` của
 * layout, không trộn field — nên một page chỉ khai `openGraph: { url }` sẽ mất
 * sạch `siteName`/`type`/`locale` mà layout đã đặt, im lặng, và thẻ OG lên
 * Facebook thiếu tên site. Vì vậy mọi giá trị OG của trang phải sinh ở ĐÚNG một
 * chỗ — hàm này.
 *
 * ⚠️ Cố ý KHÔNG khai `openGraph.images` ở đây: ảnh đến từ file
 * `src/app/[locale]/opengraph-image.tsx` (file convention của Next). Khai tay
 * thêm ở đây là có **hai** nguồn ảnh OG và chúng sẽ lệch nhau lúc đổi thiết kế.
 *
 * 🔴 **`canonical` là của từng trang, không được đặt ở `layout.tsx`.** Metadata
 * kế thừa từ layout xuống page, nên canonical đặt ở layout sẽ khiến mọi trang
 * không tự ghi đè tuyên bố canonical **của trang chủ** — Google đọc đúng nghĩa đó
 * là "các trang pháp lý là bản trùng của trang chủ" và loại chúng khỏi kết quả.
 *
 * 🔴 **`hreflang` trỏ chéo cả hai locale + `x-default`.** Site này có cùng nội
 * dung ở `/` (vi) và `/en`; thiếu hreflang thì hai bản là hai trang gần trùng,
 * Google tự chọn một và bản còn lại mất khỏi kết quả ở đúng thị trường của nó.
 * `x-default` trỏ bản `vi` vì đó là `defaultLocale` (`src/i18n/routing.ts`).
 */
export function publicPageMetadata({
  locale,
  path,
  title,
  description,
  siteName,
}: PublicPageSeo): Metadata {
  const url = absoluteUrl(locale, path)

  const languages: Record<string, string> = {}
  for (const l of routing.locales) languages[l] = absoluteUrl(l, path)
  languages['x-default'] = absoluteUrl(routing.defaultLocale, path)

  return {
    title,
    description,
    alternates: { canonical: url, languages },
    openGraph: {
      type: 'website',
      url,
      siteName,
      title,
      description,
      locale: OG_LOCALE[locale] ?? locale,
      alternateLocale: routing.locales
        .filter((l) => l !== locale)
        .map((l) => OG_LOCALE[l] ?? l),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  }
}

/**
 * `<script type="application/ld+json">` cho dữ liệu có cấu trúc (schema.org).
 *
 * ⚠️ **Dùng `JSON.stringify`, KHÔNG viết chuỗi JSON bằng tay** — copy tiếng Việt
 * có dấu ngoặc kép ("ca 3", "công nhật") và một dấu `"` chưa escape làm cả khối
 * JSON-LD **không parse được**. Nó hỏng IM LẶNG: trang vẫn hiện bình thường, chỉ
 * là Google bỏ qua toàn bộ khối, nên không có gì báo cho tới lúc mở Rich Results
 * Test.
 *
 * `dangerouslySetInnerHTML` là cách Next tài liệu hoá cho JSON-LD; đưa JSON vào
 * dạng text node thường sẽ bị React escape `"` thành `&quot;` và cũng hỏng.
 *
 * Ký tự `<` được escape thành `<`: nếu một chuỗi copy nào đó chứa
 * `</script>` thì thẻ script bị đóng sớm ngay giữa JSON — đây là lỗ XSS kinh
 * điển của JSON-LD, không phải cẩn thận thừa.
 */
export function jsonLdProps(data: unknown) {
  return {
    type: 'application/ld+json',
    dangerouslySetInnerHTML: { __html: JSON.stringify(data).replace(/</g, '\\u003c') },
  } as const
}
