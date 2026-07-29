/**
 * Logo của nhà cung cấp đăng nhập nhanh (Google / Zalo / Facebook).
 *
 * Cố ý KHÔNG nằm trong `icons.tsx` dù CLAUDE.md Rule 3 nói icon mới vào đó:
 * `icons.tsx` là icon giao diện theo 1 khuôn duy nhất (`viewBox` 24x24, vẽ bằng
 * `stroke: currentColor` qua class `.icon`). Logo hãng ngược lại là tài sản
 * thương hiệu — nhiều màu cố định, không đổi màu theo ngữ cảnh, không được vẽ
 * lại theo style của mình. Nhồi vào `icons.tsx` sẽ phải phá khuôn `.icon` cho
 * riêng 3 file này.
 *
 * `specs/social_login/requirements.md` REQ-8.2 chốt rõ điểm này: *"Icon SHALL
 * dùng ảnh thật, KHÔNG tô một màu lên icon vector. Logo Google có 4 màu — tô một
 * màu là vẽ sai logo, và cả 3 nhà cung cấp đều có quy định về việc dùng đúng
 * logo của họ."*
 *
 * Google và Facebook là path SVG chính thức. Zalo là **ảnh thật** do chủ dự án
 * cấp (`public/assets/img/zalo-icon.webp`, nguồn:
 * `so_cham_cong_design_system/assets/zalo-icon-512x512.webp`) — logo Zalo là
 * wordmark trong bong bóng chat, không vẽ lại được bằng path đơn giản mà vẫn
 * đúng nhận diện.
 *
 * ⚠️ Ảnh Zalo là WebP **lossy không có alpha** (đã kiểm chunk: chỉ có `VP8 `,
 * không `VP8X`/`ALPH`) → nền trắng đục. Vì vậy nó luôn được đặt trên ô bo góc
 * trắng ở CẢ 2 theme, để ở theme tối trông như một app icon có chủ đích chứ
 * không phải ô trắng lòi ra vì thiếu nền trong suốt.
 */

import Image from 'next/image'

type MarkProps = { className?: string }

export function GoogleMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

export function ZaloMark({ className }: MarkProps) {
  return (
    <Image
      src="/assets/img/zalo-icon.webp"
      alt=""
      width={20}
      height={20}
      className={className}
      // Icon nhỏ, cùng kích thước ở mọi breakpoint và nằm above-the-fold của
      // trang đăng nhập — không cần lazy, tải luôn cho khỏi nhảy layout.
      priority
      unoptimized
    />
  )
}

/**
 * Logo Google Play — 4 mảnh tam giác gặp nhau ở cạnh trái.
 *
 * ⚠️ Đây là **bản vẽ gần đúng**, không phải badge chính thức. Google có quy định
 * riêng về badge "Get it on Google Play" (phải tải asset từ trang brand
 * resource của họ, có kích thước tối thiểu và khoảng trống bắt buộc, không được
 * tự đổi màu). Thay bằng asset thật trước khi ship ra production.
 */
export function GooglePlayMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      <path
        fill="#00A0FF"
        d="M3.6 1.81C3.23 2.18 3 2.69 3 3.25v17.5c0 .56.23 1.07.6 1.44L13.79 12 3.6 1.81z"
      />
      <path fill="#00E676" d="M3.6 1.81L17.6 8.31 13.79 12 3.6 1.81z" />
      <path
        fill="#FFCE00"
        d="M17.6 8.31l3.95 2.16c.87.48.87 2.58 0 3.06L17.6 15.69 13.79 12l3.81-3.69z"
      />
      <path fill="#FF3A44" d="M17.6 15.69L3.6 22.19 13.79 12l3.81 3.69z" />
    </svg>
  )
}

/**
 * Logo Apple. ⚠️ Cùng lưu ý như `GooglePlayMark` — Apple quy định badge
 * "Download on the App Store" phải dùng asset chính thức của họ.
 */
export function AppStoreMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M16.36 12.78c.01-2.05 1.67-3.03 1.74-3.08-.95-1.39-2.43-1.58-2.95-1.6-1.26-.13-2.46.74-3.1.74-.65 0-1.63-.72-2.68-.7-1.38.02-2.65.8-3.36 2.03-1.43 2.49-.37 6.17 1.03 8.19.68.99 1.5 2.09 2.57 2.05 1.03-.04 1.42-.67 2.66-.67 1.24 0 1.59.67 2.68.65 1.11-.02 1.82-1.01 2.5-2 .78-1.14 1.1-2.24 1.12-2.3-.02-.01-2.15-.83-2.21-3.31zM14.3 6.4c.56-.68.94-1.62.83-2.56-.81.03-1.79.54-2.37 1.22-.52.6-.97 1.56-.85 2.48.9.07 1.83-.46 2.39-1.14z"
      />
    </svg>
  )
}

export function FacebookMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      <path
        fill="#1877F2"
        d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.95h-1.51c-1.5 0-1.96.93-1.96 1.89v2.27h3.32l-.53 3.49h-2.79V24C19.61 23.1 24 18.1 24 12.07z"
      />
    </svg>
  )
}
