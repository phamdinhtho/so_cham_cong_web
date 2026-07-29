'use client'

import { useState } from 'react'
import { CONTACT_EMAIL } from '@/lib/nav'
import s from './NewsletterForm.module.css'

interface NewsletterFormProps {
  placeholder: string
  submitLabel: string
  /** Dòng ghi chú mặc định dưới ô nhập. */
  note: string
  /** Thông báo khi email sai định dạng. */
  invalidMessage: string
  /** Thông báo sau khi mở thư nháp — đã interpolate sẵn địa chỉ. */
  openedMessage: string
}

/**
 * Ô đăng ký nhận tin ở cuối trang chủ.
 *
 * `'use client'` vì cần `useState` cho thông báo + `onSubmit`.
 *
 * **Nhận chuỗi qua props, KHÔNG gọi `useTranslations`** — dù đây là Client
 * Component: namespace `home` cố tình không nằm trong `clientMessages` của
 * `[locale]/layout.tsx` (nó dài, và mọi chỗ khác dùng nó đều là Server
 * Component). Gọi `useTranslations('home.…')` ở đây sẽ lỗi "message not found"
 * lúc chạy; thêm `home` vào `clientMessages` thì đẩy thêm payload vào MỌI trang
 * chỉ vì một cái form. Trang gọi (Server Component) resolve sẵn rồi truyền vào —
 * cùng cách `TopBar` nhận `cta` và `Hero` nhận `title`/`lead`.
 *
 * ⚠️ **Chưa có endpoint nào ở backend** — đã kiểm toàn bộ
 * `so_cham_cong_backend/src/modules/`: không có module newsletter/subscribe.
 * Nên form này **mở sẵn một thư nháp** có điền email thay vì giả vờ gửi thành
 * công. Chạy được thật hôm nay, không cần backend, và không nói dối người dùng —
 * một form báo "đã đăng ký!" trong khi email bay vào hư không là kiểu hỏng tệ
 * nhất, vì không ai phát hiện ra.
 *
 * Đường đi tới bản thật đã có spec: `specs/newsletter/requirements.md` +
 * `design.api.md` (`POST /newsletter/subscribe`, double opt-in, link huỷ nhận).
 * Khi API xong thì thay `onSubmit` bằng lệnh gọi route BFF.
 */
export function NewsletterForm({
  placeholder,
  submitLabel,
  note,
  invalidMessage,
  openedMessage,
}: NewsletterFormProps) {
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = email.trim()
    // Kiểm ở client cho phản hồi tức thì. Bản có backend vẫn phải kiểm lại ở
    // server — xem design.api.md § Validation Rules.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setNotice(invalidMessage)
      return
    }
    const subject = encodeURIComponent('Đăng ký nhận tin Sổ Chấm Công')
    const body = encodeURIComponent(`Email đăng ký: ${value}`)
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`
    setNotice(openedMessage)
  }

  return (
    <div>
      <form className={s.form} onSubmit={onSubmit} noValidate>
        <label className={s.srOnly} htmlFor="newsletter-email">
          {placeholder}
        </label>
        <input
          id="newsletter-email"
          className={s.input}
          type="email"
          autoComplete="email"
          placeholder={placeholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className={s.submit} type="submit">
          {submitLabel}
        </button>
      </form>
      {/* `role="status"` chỉ khi có thông báo thật — để trên dòng ghi chú tĩnh
          thì trình đọc màn hình sẽ đọc nó ngay lúc tải trang. */}
      <p className={s.note} {...(notice ? { role: 'status' } : {})}>
        {notice ?? note}
      </p>
    </div>
  )
}
