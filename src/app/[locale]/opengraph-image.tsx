import { ImageResponse } from 'next/og'
import { getTranslations } from 'next-intl/server'

/**
 * Ảnh Open Graph — thứ hiện ra khi ai đó dán link trang chủ vào Zalo, Messenger,
 * Facebook hay Slack.
 *
 * 🔴 **Vì sao cần**: không có `og:image`, Zalo/Facebook tự đoán — thường lấy
 * favicon 32px rồi phóng to, hoặc không hiện gì và link thành một dòng chữ xanh
 * trơ. Với sản phẩm được chia sẻ chủ yếu qua Zalo (đúng thị trường của app này)
 * thì đây là bề mặt marketing được xem nhiều nhất mà không ai kiểm.
 *
 * 🔴 **Vì sao sinh bằng `ImageResponse` chứ không chụp ảnh dán vào `public/`**:
 * ảnh chụp là bản đông cứng — đổi tên brand hay đổi tagline thì ảnh vẫn là bản
 * cũ, hỏng im lặng. Ở đây chữ đọc từ `src/messages/*.json` nên **mỗi locale một
 * ảnh** và không bao giờ lệch copy. Cũng khớp readme design system: dựng bằng
 * token, không dùng imagery.
 *
 * ⚠️ Đây là file convention của Next, KHÔNG phải route thường: Next tự thêm
 * `<meta property="og:image">` (kèm `width`/`height`/`type`) vào mọi trang dưới
 * `[locale]/`. Vì vậy `publicPageMetadata()` trong `src/lib/seo.ts` **cố ý không**
 * khai `openGraph.images` — hai nguồn ảnh sẽ lệch nhau lúc đổi thiết kế.
 *
 * ⚠️ Không có `alt` mặc định. `export const alt` dưới đây thành `og:image:alt`.
 */
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Sổ Chấm Công'

/**
 * Màu viết CỨNG, cố ý — đây là điểm duy nhất trong repo được phép làm vậy.
 *
 * Biến CSS (`var(--brand)`) không tồn tại ở đây: ảnh render bằng satori, ngoài
 * trình duyệt, không có cascade và không đọc `globals.css`. Giá trị lấy đúng từ
 * `:root` của `globals.css` (bản light) và từ `Logo.tsx`.
 *
 * 📌 Đổi token thương hiệu thì phải sửa cả file này — không có compiler nào bắt
 * được chỗ lệch. Đó là cái giá của việc có ảnh OG động.
 */
const C = {
  ink: '#08422a',
  inkSoft: '#0b5c3a',
  brand: '#17a566',
  tint: '#d3f3e1',
  white: '#ffffff',
} as const

export default async function OpengraphImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'home' })
  const common = await getTranslations({ locale, namespace: 'common' })

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          // Cùng công thức nền với `.heroBanner` ở home.module.css: gradient chéo
          // + một vệt sáng góc trên-phải. Người bấm vào link phải thấy đúng trang
          // mà họ vừa nhìn thấy trong ảnh.
          backgroundImage: `radial-gradient(900px 420px at 92% -10%, rgba(56,189,128,0.30), transparent 60%), linear-gradient(160deg, ${C.ink}, ${C.inkSoft})`,
          backgroundColor: C.ink,
          color: C.white,
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          {/* Logo dựng lại bằng chính hình khối của `Logo.tsx`. satori hiểu
              `rect`/`path` nên không cần nhúng ảnh base64. */}
          <svg width="76" height="76" viewBox="0 0 512 512">
            <rect width="512" height="512" rx="116" fill={C.brand} />
            <rect x="168" y="96" width="26" height="70" rx="13" fill="#0B5637" />
            <rect x="318" y="96" width="26" height="70" rx="13" fill="#0B5637" />
            <rect x="118" y="140" width="276" height="266" rx="46" fill={C.white} />
            <rect x="118" y="200" width="276" height="6" fill={C.tint} />
            <path
              d="M186 300 L238 352 L342 236"
              stroke={C.brand}
              strokeWidth="40"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: '-0.01em' }}>
              {common('brand')}
            </div>
            <div style={{ fontSize: 24, color: C.tint }}>{t('ogTagline')}</div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          <div
            style={{
              fontSize: 62,
              fontWeight: 700,
              lineHeight: 1.14,
              letterSpacing: '-0.02em',
              // Cắt còn 2 dòng: tiêu đề h1 tiếng Việt dài, để tự tràn 3-4 dòng là
              // đè lên hàng huy hiệu bên dưới.
              maxWidth: 940,
            }}
          >
            {t('title')}
          </div>
          <div style={{ display: 'flex', gap: 14 }}>
            {[t('ogChips.free'), t('ogChips.period'), t('ogChips.team')].map((chip) => (
              <div
                key={chip}
                style={{
                  display: 'flex',
                  fontSize: 26,
                  fontWeight: 600,
                  color: C.tint,
                  border: `2px solid rgba(255,255,255,0.28)`,
                  borderRadius: 999,
                  padding: '10px 26px',
                }}
              >
                {chip}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    size,
  )
}
