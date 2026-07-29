'use client'

import { useTranslations } from 'next-intl'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Link } from '@/i18n/navigation'
import { apiErrorCode } from '@/lib/api-errors'
import { http } from '@/lib/http'
import { IconCheckCircle, IconInfo } from './icons'
import s from './NewsletterTokenResult.module.css'

type Mode = 'confirm' | 'unsubscribe'

type State =
  | { kind: 'pending' }
  | { kind: 'success'; email: string | null }
  | { kind: 'invalid' }
  | { kind: 'expired' }
  | { kind: 'missingToken' }

/**
 * Kết quả xác nhận / huỷ nhận tin. Dùng cho **cả 2** trang
 * (`/newsletter/confirm` và `/newsletter/unsubscribe`) — khác biệt duy nhất giữa
 * 2 luồng là endpoint, bộ copy và việc có ca `410` hay không.
 *
 * Contract: `../../../specs/newsletter/design.web.md`.
 *
 * ⚠️ `useSearchParams()` khiến component này **bắt buộc** nằm trong `<Suspense>`
 * ở page. Thiếu nó thì `next build` báo lỗi, hoặc tệ hơn: Next âm thầm hạ trang
 * xuống dynamic và ta mất `● SSG` mà không ai đọc kỹ output build.
 *
 * ⚠️ Token được đọc và gửi **ở client** có chủ đích, không phải vì tiện. Đọc
 * `searchParams` phía server là bước đầu để trang tự gọi API lúc render, và lúc
 * đó **mọi lượt nạp trang đều đổi dữ liệu** — mà máy chủ thư và phần mềm bảo mật
 * tự nạp trước mọi link trong thư để quét. Con quét nạp HTML; nó không chạy JS.
 */
export function NewsletterTokenResult({ mode }: { mode: Mode }) {
  const t = useTranslations('newsletter')
  const token = useSearchParams().get('token')
  const [state, setState] = useState<State>(token ? { kind: 'pending' } : { kind: 'missingToken' })
  /**
   * 🔴 Chặn lượt gọi thứ hai của React StrictMode (dev gọi `useEffect` 2 lần).
   *
   * Với `unsubscribe` thì vô hại (endpoint idempotent). Với `confirm` thì **vỡ
   * nhìn thấy được**: lần 1 xác nhận thành công và backend set `confirm_token`
   * về `null`, lần 2 không tìm thấy token → 404 → giao diện hiện "link không
   * hợp lệ" **cho một lượt xác nhận vừa thành công**. Vì vậy cờ này phải chặn
   * từ lúc GỌI, không phải chỉ bỏ qua kết quả của lượt thứ hai.
   */
  const requested = useRef(false)

  useEffect(() => {
    // Không có token thì KHÔNG gọi API: gọi với `token = ''` chỉ để nhận 400 là
    // đốt một suất hạn mức IP cho một ca đã biết chắc kết quả.
    if (!token || requested.current) return
    requested.current = true

    async function run() {
      try {
        const res = await http.post(`/newsletter/${mode}`, { token })
        setState({ kind: 'success', email: (res.data?.data?.email as string) ?? null })
      } catch (error) {
        const code = apiErrorCode(error)
        // `NEWSLETTER_002` (410) chỉ có ở luồng confirm. `VALIDATION_001` là
        // token sai độ dài (`@Length(64,64)` phía backend) — với người dùng thì
        // không khác gì link hỏng, nên dùng chung copy `invalid`.
        if (code === 'NEWSLETTER_002') setState({ kind: 'expired' })
        else setState({ kind: 'invalid' })
      }
    }

    void run()
  }, [mode, token])

  if (state.kind === 'pending') {
    return (
      <p className={s.pending} role="status">
        {t(`${mode}.pending`)}
      </p>
    )
  }

  if (state.kind === 'success') {
    return (
      <div className={s.block} role="status">
        <IconCheckCircle className={s.icon} />
        <h2 className={s.title}>{t(`${mode}.successTitle`)}</h2>
        <p className={s.body}>
          {mode === 'confirm'
            ? t('confirm.successBody', { email: state.email ?? '' })
            : t('unsubscribe.successBody')}
        </p>
        {/* Huỷ nhận xong vẫn cho lối quay lại: ca bấm nhầm là ca thường gặp
            nhất ở trang này. */}
        {mode === 'unsubscribe' ? (
          <Link className={s.link} href="/#newsletter">
            {t('resubscribe')}
          </Link>
        ) : null}
      </div>
    )
  }

  // 3 ca hỏng còn lại đều kèm lối đăng ký lại — hết hạn thì không gia hạn được
  // (REQ-2.1), và người bấm lại link cũ trong thư sẽ rơi vào ca `invalid`.
  const title = state.kind === 'expired' ? t('confirm.expiredTitle') : t(`${mode}.invalidTitle`)
  const body =
    state.kind === 'expired'
      ? t('confirm.expiredBody')
      : state.kind === 'missingToken'
        ? t('missingToken')
        : t(`${mode}.invalidBody`)

  return (
    <div className={s.block} role="status">
      <IconInfo className={`${s.icon} ${s.iconMuted}`} />
      <h2 className={s.title}>{title}</h2>
      <p className={s.body}>{body}</p>
      <Link className={s.link} href="/#newsletter">
        {t('resubscribe')}
      </Link>
    </div>
  )
}
