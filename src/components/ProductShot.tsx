import type { ReactNode } from 'react'
import s from './ProductShot.module.css'

/**
 * Ảnh chụp sản phẩm THẬT trên trang chủ.
 *
 * ## Vì sao là ảnh chụp, không phải mock dựng bằng token
 *
 * Trang chủ đã có hai khối minh hoạ dựng bằng token (thẻ Thống kê ở hero,
 * `PhoneMockup` ở khối Cài đặt) — chúng ở lại, không bị thay. Nhưng mock chỉ
 * chứng minh được *thiết kế*; thứ người xem cần trước khi đăng ký là **sản phẩm
 * thật trông ra sao**, nhất là màn có số tiền.
 *
 * 📌 `readme.md` của design system (dòng 34) cấm imagery ở **NỀN**
 * (*"Backgrounds: flat solid surfaces only… no imagery"*), không cấm ảnh làm nội
 * dung — và trang `/guide` đã dùng 26 ảnh chụp thật với alt mô tả từ 02/09. Đây
 * là cùng một khuôn đó, mang sang trang chủ.
 *
 * ⚠️ Docblock của `PhoneMockup` đọc luật kia theo nghĩa rộng hơn ("cấm imagery"
 * nói chung). Không sửa nó: mock đó vẫn đúng chỗ của nó, và lý do thứ hai của
 * nó — mock không bao giờ lệch khi token đổi — vẫn nguyên giá trị.
 *
 * ## Ba thứ bắt buộc, đừng bỏ khi sửa
 *
 * 1. **`alt` là khoá message**, không phải chuỗi. Đây là chữ hiện cho người dùng
 *    (trình đọc màn hình đọc nó, Google Images đánh chỉ mục nó) nên phải qua
 *    next-intl như mọi copy khác.
 * 2. **`width` + `height` tường minh** + `height: auto` ở CSS. Đó là cách trình
 *    duyệt chừa sẵn đúng ô trước khi ảnh về ⇒ không đẩy nội dung (CLS). CLS là
 *    yếu tố xếp hạng thật, nên đây là phần SEO của ảnh, không phải phần trang trí.
 * 3. **`loading="lazy"`** cho mọi ảnh dưới màn đầu. Tất cả ảnh trên trang chủ
 *    đều dưới màn đầu, nên mặc định là `lazy`; `priority` chỉ để dành nếu sau
 *    này có ảnh nằm trong hero.
 *
 * ## Ảnh đặt ở `public/assets/img/home/`, KHÔNG phải `public/guide/`
 *
 * `next.config.ts` có rule `Cache-Control: max-age=31536000, immutable` cho
 * `/assets/img/:path*`; `public/guide/*` **không có** — mỗi lượt xem lại phải
 * revalidate. Trang chủ là trang được xem nhiều nhất nên chênh lệch này có thật.
 *
 * 🔴 Vì cache là `immutable`, tên file **phải mang số phiên bản**
 * (`home-thong-ke-v2.webp`): giữ tên cũ mà đổi nội dung thì trình duyệt của
 * người đã ghé giữ ảnh cũ **cả năm**. Chụp lại thì đặt tên `-v3`.
 *
 * 📌 Nguồn là bộ ảnh Play Store đã commit ở
 * `so_cham_cong_app/docs/play-store-assets/v2.0.0/` — ảnh đã được duyệt để công
 * khai, tiếng Việt, số tiền hợp lý. Cắt + nén **một lần bằng tay** rồi commit
 * file `.webp`; **đừng** đưa bước đó vào `npm run build`: Vercel chỉ checkout
 * repo web, đường `../so_cham_cong_app/` không tồn tại ở đó.
 */
export function ProductShot({
  src,
  w,
  h,
  alt,
  kind = 'wide',
  caption,
  priority = false,
}: {
/** Đường dẫn đầy đủ tính từ `public/` — ví dụ `/assets/img/home/x-v2.webp`. */
  src: string
  /** Bề rộng/chiều cao THẬT của file. Sai số này là sai tỉ lệ khung chừa sẵn. */
  w: number
  h: number
  /** Đã resolve qua next-intl ở chỗ gọi. */
  alt: string
  /** `phone` bó hẹp bề rộng — ảnh dọc 540×1200 mà trải hết khung thì cao vô lý. */
  kind?: 'wide' | 'phone'
  caption?: ReactNode
  priority?: boolean
}) {
  return (
    <figure className={kind === 'phone' ? `${s.shot} ${s.phone}` : s.shot}>
      {/* eslint-disable-next-line @next/next/no-img-element -- cùng lý do với `/guide`: ảnh tĩnh trong public/ đã là webp, không cần tối ưu runtime; width/height đặt sẵn nên không có layout shift */}
      <img
        className={s.img}
        src={src}
        alt={alt}
        width={w}
        height={h}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
      />
      {caption ? <figcaption className={s.caption}>{caption}</figcaption> : null}
    </figure>
  )
}
