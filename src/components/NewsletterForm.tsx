'use client'

import { useState } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { apiErrorCode } from '@/lib/api-errors'
import { http } from '@/lib/http'
import s from './NewsletterForm.module.css'

/** Khớp `SubscribeResult` ở `so_cham_cong_backend/.../newsletter.service.ts`. */
type SubscribeResult = 'confirmation_sent' | 'already_subscribed' | 'confirmation_recently_sent'

interface NewsletterFormProps {
  locale: string
  placeholder: string
  submitLabel: string
  /** Nhãn nút trong lúc đang gửi. */
  submittingLabel: string
  /** Dòng ghi chú mặc định dưới ô nhập. */
  note: string
  /** Thông báo khi email sai định dạng. */
  invalidMessage: string
  /**
   * `confirmation_sent`. **Còn nguyên placeholder `{email}`** — địa chỉ chỉ tồn
   * tại ở phía client (người dùng vừa gõ), mà component này không gọi được
   * `useTranslations` để tự interpolate (xem ghi chú ở đầu file). Trang chủ
   * resolve chuỗi và cố tình truyền `{email}` xuống nguyên vẹn.
   */
  sentMessageTemplate: string
  /** `already_subscribed` (REQ-1.1). */
  alreadyMessage: string
  /** `confirmation_recently_sent` (REQ-1.1.1). */
  recentlySentMessage: string
  /** HTTP 429 (REQ-5). */
  rateLimitedMessage: string
  /** Lỗi mạng / 5xx — đã interpolate sẵn địa chỉ hỗ trợ. */
  errorMessage: string
}

/**
 * Ô đăng ký nhận tin ở cuối trang chủ. Contract:
 * `../../../specs/newsletter/design.web.md`.
 *
 * `'use client'` vì cần `useState` cho thông báo + `onSubmit`.
 *
 * **Nhận chuỗi qua props, KHÔNG gọi `useTranslations`** — dù đây là Client
 * Component: namespace `home` cố tình không nằm trong `clientMessages` của
 * `[locale]/layout.tsx` (nó dài, và mọi chỗ khác dùng nó đều là Server
 * Component). Gọi `useTranslations('home.…')` ở đây sẽ lỗi "message not found"
 * lúc chạy; thêm `home` vào `clientMessages` thì đẩy thêm payload vào MỌI trang
 * chỉ vì một cái form.
 *
 * ⚠️ **REQ-7 được làm bằng cách KHÔNG LÀM GÌ**: form này không gọi
 * `/bff/auth/me`, không đọc cookie, không điền sẵn email tài khoản. Đây là điểm
 * **ngược** với `ContactForm` (nó cố tình prefill theo REQ-7 của `contact` —
 * hai spec dùng cùng số REQ cho hai ý trái nhau). Danh sách nhận tin tách hẳn
 * khỏi tài khoản; biết người đăng ký là user nào là bước đầu để gắn `user_id`
 * vào bản ghi, và lúc đó xoá tài khoản lại kéo theo câu hỏi có xoá đăng ký hay
 * không.
 */
export function NewsletterForm({
  locale,
  placeholder,
  submitLabel,
  submittingLabel,
  note,
  invalidMessage,
  sentMessageTemplate,
  alreadyMessage,
  recentlySentMessage,
  rateLimitedMessage,
  errorMessage,
}: NewsletterFormProps) {
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  /** Chỉ `confirmation_sent` mới thay form — xem ghi chú ở nhánh render. */
  const [done, setDone] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const value = email.trim()
    // Kiểm ở client cho phản hồi tức thì và để không đốt một suất trong hạn mức
    // 5/giờ/IP cho một ca đã biết chắc là 400. Backend vẫn kiểm lại
    // (`@IsEmail()`) — đây không phải tầng bảo vệ.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setNotice(invalidMessage)
      return
    }

    setSubmitting(true)
    setNotice(null)
    try {
      const res = await http.post('/newsletter/subscribe', { email: value, locale })
      const result = res.data?.data?.result as SubscribeResult | undefined

      if (result === 'already_subscribed') setNotice(alreadyMessage)
      else if (result === 'confirmation_recently_sent') setNotice(recentlySentMessage)
      else {
        // `confirmation_sent` — ca duy nhất thay form bằng thông báo.
        setNotice(sentMessageTemplate.replace('{email}', value))
        setDone(true)
      }
    } catch (error) {
      // ⚠️ `AUTH_007` xử lý TẠI CHỖ, không qua `apiErrorMessageKey()`: copy sẵn
      // của mã đó trong `messages.errors` mang nghĩa "đăng nhập sai quá nhiều
      // lần" — hiển thị câu đó cho người vừa bấm Đăng ký nhận tin vừa sai ngữ
      // cảnh vừa nghe như tài khoản họ đang có vấn đề. Bẫy này đã gặp ở
      // `contact`.
      setNotice(apiErrorCode(error) === 'AUTH_007' ? rateLimitedMessage : errorMessage)
      // ⚠️ KHÔNG xoá `email`. Cả 3 nhánh không-thành-công đều có khả năng là
      // người dùng gõ nhầm địa chỉ (có khi là của người khác) và cần sửa ngay
      // tại chỗ — bắt họ gõ lại từ đầu để sửa một ký tự là cách chắc nhất để họ
      // bỏ cuộc.
    } finally {
      setSubmitting(false)
    }
  }

  // Chỉ ca `confirmation_sent` mới thay form: 3 ca còn lại người dùng vẫn có
  // việc để làm ngay tại đây (sửa địa chỉ, thử lại), nên form phải còn đó.
  if (done) {
    return (
      <p className={s.note} role="status">
        {notice}
      </p>
    )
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
        {/* Khoá nút khi đang gửi: một cú bấm đúp tạo 2 request — cái thứ hai
            không tạo bản ghi thứ hai (UNIQUE trên `email`) nhưng đốt một suất
            hạn mức và có thể trả `confirmation_recently_sent`, tức người dùng
            thấy "đã gửi trước đó rồi" cho chính lần đăng ký ĐẦU TIÊN của mình. */}
        <button className={s.submit} type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting ? <ButtonSpinner /> : null}
          {submitting ? submittingLabel : submitLabel}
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
