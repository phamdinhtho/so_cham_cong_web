'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { ButtonSpinner } from '@/components/Spinner'
import { Link } from '@/i18n/navigation'
import { apiErrorCode } from '@/lib/api-errors'
import { CONTACT_EMAIL } from '@/lib/contact'
import { http } from '@/lib/http'
import { IconCheckCircle } from './icons'
import form from '@/styles/form.module.css'
import s from './ContactForm.module.css'

/** Khớp `CONTACT_TOPICS` ở `so_cham_cong_backend/.../contact.dto.ts`. */
const TOPICS = ['technical', 'account', 'feature', 'privacy', 'other'] as const

/** Khớp `CONTACT_MESSAGE_MIN_LENGTH`/`MAX_LENGTH` phía backend. */
const MESSAGE_MIN = 20
const MESSAGE_MAX = 5000

interface ContactValues {
  name: string
  email: string
  topic: string
  message: string
  /** Honeypot — người thật không bao giờ thấy ô này (REQ-4). */
  website: string
}

/**
 * Form liên hệ. Contract: `specs/contact/design.web.md`.
 *
 * `'use client'` vì cần React Hook Form + trạng thái gửi + đọc `/bff/auth/me`.
 *
 * Namespace `contact` NẰM TRONG `clientMessages` của `[locale]/layout.tsx` —
 * khác `home` (dài, cố ý để ngoài, xem `NewsletterForm`). Namespace này ~49 key
 * nên chi phí payload chấp nhận được; nếu nó phình lên thì đổi sang nhận chuỗi
 * qua props như `NewsletterForm` đang làm.
 */
export function ContactForm({ locale }: { locale: string }) {
  const t = useTranslations('contact')
  const [formError, setFormError] = useState<string | null>(null)
  const [referenceCode, setReferenceCode] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    defaultValues: { name: '', email: '', topic: 'technical', message: '', website: '' },
  })

  // REQ-7 — điền sẵn email nếu đang đăng nhập. Chạy phía CLIENT có chủ đích:
  // đọc cookie phía server sẽ làm trang mất `● SSG` (xem design.web.md), mà đây
  // là trang công khai được link từ mọi chỗ nên phần lớn lượt xem là của người
  // CHƯA đăng nhập.
  useEffect(() => {
    let cancelled = false

    async function prefillEmail() {
      try {
        const res = await http.get('/auth/me')
        const email = res.data?.data?.email as string | undefined
        if (cancelled || !email) return
        // ⚠️ Chỉ điền khi ô còn RỖNG. Người dùng có thể đã bắt đầu gõ (vd. muốn
        // dùng email khác) trước khi `/auth/me` trả về — ghi đè giữa lúc họ đang
        // gõ là hành vi tệ nhất của prefill.
        //
        // Cố ý KHÔNG thêm cờ `touched` bằng `useRef`: `getValues('email')` đã
        // trả đúng giá trị hiện tại nên cờ đó không thêm thông tin gì, mà truyền
        // ref vào closure của `register` thì vi phạm `react-hooks/refs` (ref bị
        // đọc trong lúc render). Ca duy nhất còn hở — gõ rồi xoá sạch đúng trong
        // khoảng chờ request — vô hại: ô đang rỗng thật.
        if (!getValues('email')) setValue('email', email)
      } catch {
        // 401 = chưa đăng nhập → không điền gì (REQ-7.1). Đây là ca bình thường,
        // không phải lỗi cần báo cho người dùng.
      }
    }

    void prefillEmail()
    return () => {
      cancelled = true
    }
  }, [getValues, setValue])

  async function onSubmit(values: ContactValues) {
    setFormError(null)
    try {
      const res = await http.post('/contact', {
        email: values.email.trim(),
        topic: values.topic,
        message: values.message.trim(),
        ...(values.name.trim() ? { name: values.name.trim() } : {}),
        platform: 'web',
        locale,
        website: values.website,
      })
      setReferenceCode((res.data?.data?.reference_code as string) ?? '')
    } catch (error) {
      const code = apiErrorCode(error)
      // ⚠️ `AUTH_007` là mã rate-limit DÙNG CHUNG, copy sẵn của nó trong
      // `messages.errors` là "đăng nhập sai quá nhiều lần" — dùng nguyên câu đó
      // ở đây là hiển thị câu hoàn toàn sai ngữ cảnh cho người vừa gửi form.
      // Nên 2 mã rate-limit được xử lý TẠI CHỖ với copy riêng, không qua
      // `apiErrorMessageKey()`.
      if (code === 'AUTH_007') setFormError(t('rateLimited.ip'))
      else if (code === 'CONTACT_001') setFormError(t('rateLimited.email'))
      else setFormError(t('error.fallbackLead'))
      // ⚠️ KHÔNG `reset()` ở nhánh này. Nội dung người dùng vừa gõ là thứ DUY
      // NHẤT chưa được lưu ở đâu cả — mất nó là cách chắc chắn nhất để họ bỏ
      // luôn ý định liên hệ (REQ-2).
    }
  }

  if (referenceCode !== null) {
    return (
      <div className={s.success} role="status">
        <IconCheckCircle className={s.successIcon} />
        <h2 className={s.successTitle}>{t('success.title')}</h2>
        <p className={s.successBody}>{t('success.body')}</p>
        {referenceCode ? (
          <p className={s.reference}>
            <span className={s.referenceLabel}>{t('success.referenceLabel')}</span>
            <strong className={s.referenceCode}>{referenceCode}</strong>
          </p>
        ) : null}
        <Link className={s.successLink} href="/">
          {t('success.backHome')}
        </Link>
      </div>
    )
  }

  return (
    <form className={form.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {formError ? (
        <div className={form.formError} role="alert">
          <strong className={s.errorTitle}>{t('error.title')}</strong>
          <span>{formError}</span> <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>
      ) : null}

      <div className={form.field}>
        <label className={form.label} htmlFor="contact-name">
          {t('form.nameLabel')}
        </label>
        <input
          id="contact-name"
          className={form.input}
          type="text"
          autoComplete="name"
          placeholder={t('form.namePlaceholder')}
          {...register('name', { maxLength: 120 })}
        />
      </div>

      <div className={form.field}>
        <label className={form.label} htmlFor="contact-email">
          {t('form.emailLabel')}
        </label>
        <input
          id="contact-email"
          className={form.input}
          type="email"
          autoComplete="email"
          placeholder={t('form.emailPlaceholder')}
          aria-invalid={errors.email ? 'true' : undefined}
          {...register('email', {
            required: t('validation.emailRequired'),
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: t('validation.emailInvalid') },
          })}
        />
        {errors.email ? (
          <p className={form.fieldError}>{errors.email.message}</p>
        ) : (
          <p className={form.hint}>{t('form.emailHint')}</p>
        )}
      </div>

      <div className={form.field}>
        <label className={form.label} htmlFor="contact-topic">
          {t('form.topicLabel')}
        </label>
        <select
          id="contact-topic"
          className={`${form.input} ${s.select}`}
          aria-invalid={errors.topic ? 'true' : undefined}
          {...register('topic', { required: t('validation.topicRequired') })}
        >
          {TOPICS.map((topic) => (
            <option key={topic} value={topic}>
              {t(`form.topics.${topic}`)}
            </option>
          ))}
        </select>
        {errors.topic ? <p className={form.fieldError}>{errors.topic.message}</p> : null}
      </div>

      <div className={form.field}>
        <label className={form.label} htmlFor="contact-message">
          {t('form.messageLabel')}
        </label>
        <textarea
          id="contact-message"
          className={`${form.input} ${s.textarea}`}
          rows={7}
          placeholder={t('form.messagePlaceholder')}
          aria-invalid={errors.message ? 'true' : undefined}
          {...register('message', {
            required: t('validation.messageRequired'),
            minLength: { value: MESSAGE_MIN, message: t('validation.messageTooShort') },
            maxLength: { value: MESSAGE_MAX, message: t('validation.messageTooLong') },
          })}
        />
        {errors.message ? <p className={form.fieldError}>{errors.message.message}</p> : null}
      </div>

      {/* Honeypot (REQ-4). Ẩn bằng cách đẩy ra ngoài viewport, KHÔNG
          `display:none` — một số bot bỏ qua ô `display:none` nhưng vẫn điền ô
          bị đẩy đi. `aria-hidden` + `tabIndex={-1}` để người dùng bàn phím và
          trình đọc màn hình không bao giờ gặp nó. */}
      <div className={s.honeypot} aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register('website')}
        />
      </div>

      <p className={s.privacyNote}>
        {t('form.privacyNote')} <Link href="/privacy">{t('form.privacyLink')}</Link>
      </p>

      <button
        className={form.submit}
        type="submit"
        disabled={isSubmitting}
        aria-busy={isSubmitting}
      >
        {isSubmitting ? <ButtonSpinner /> : null}
        {isSubmitting ? t('form.submitting') : t('form.submit')}
      </button>
    </form>
  )
}
