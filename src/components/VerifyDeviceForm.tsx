'use client'

import { useTranslations } from 'next-intl'
import { useState, useSyncExternalStore } from 'react'
import { useForm } from 'react-hook-form'
import { ButtonSpinner } from '@/components/Spinner'
import { useRouter } from '@/i18n/navigation'
import { apiErrorMessageKey } from '@/lib/api-errors'
import {
  clearDeviceVerificationHandoff,
  getDeviceVerificationSnapshot,
  getServerDeviceVerificationSnapshot,
  subscribeDeviceVerification,
} from '@/lib/auth-session'
import { http } from '@/lib/http'
import { IconInfo } from './icons'
import s from '@/styles/form.module.css'

interface VerifyDeviceValues {
  otp: string
  trust_device: boolean
}

/**
 * `trustDeviceOverride` — khi form nay render **ben trong** man cho duyet
 * (`LoginApprovalWait`, REQ-1.2), o "Tin cay thiet bi nay" da co o khoi cho.
 *
 * 🔴 Hien hai o giong nhau tren cung mot man vua gay nham vua cho phep chung LECH gia
 * tri — duong nao xong truoc lai dung o cua rieng no. Truyen gia tri xuong de chi con
 * MOT nguon su that. Thay bang mat tren trinh duyet 2026-09-07.
 */
export function VerifyDeviceForm({ trustDeviceOverride }: { trustDeviceOverride?: boolean } = {}) {
  const t = useTranslations('auth.verifyDevice')
  const shared = useTranslations('auth.shared')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)

  // Đọc `sessionStorage` qua useSyncExternalStore, không phải useState+useEffect:
  // sessionStorage không tồn tại lúc SSR nên đọc trong render sẽ vỡ, còn
  // setState trong effect thì gây cascading render (ESLint
  // `react-hooks/set-state-in-effect` chặn đúng). Hook này có
  // `getServerSnapshot` riêng → SSR/hydrate dùng `null`, sau đó React tự
  // re-render bằng giá trị thật phía client.
  const handoff = useSyncExternalStore(
    subscribeDeviceVerification,
    getDeviceVerificationSnapshot,
    getServerDeviceVerificationSnapshot,
  )

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    /*
     * REQ-10 (`../../../specs/login_approval_via_app/`) — `trust_device` mặc định **true**.
     *
     * 🔴 Đây là SỬA LỖI: web đang mặc định `false` trong khi app mặc định `true`, nên
     * người dùng web không để ý ô này bị hỏi xác minh **mỗi lần** đăng nhập. Chủ dự án:
     * *"đã trust rồi thì coi như thiết bị đó đã xác thực"*.
     */
  } = useForm<VerifyDeviceValues>({ defaultValues: { otp: '', trust_device: true } })

  async function onSubmit(values: VerifyDeviceValues) {
    if (!handoff) return
    setFormError(null)
    try {
      await http.post('/auth/verify-device', {
        temp_token: handoff.temp_token,
        otp: values.otp,
        // Man cho duyet la nguon su that khi no truyen xuong (xem docblock dau file).
        trust_device: trustDeviceOverride ?? values.trust_device,
      })
      clearDeviceVerificationHandoff()
      router.push('/overview')
      router.refresh()
    } catch (error) {
      setFormError(tErrors(apiErrorMessageKey(error)))
    }
  }

  // Vào trực tiếp `/verify-device` mà không qua `/login` thì không có
  // temp_token — không có gì để xác minh, nên nói rõ thay vì hiện form chắc
  // chắn thất bại. (Lượt SSR/hydrate đầu cũng vào nhánh này vì
  // `getServerSnapshot` trả `null`, rồi React re-render nếu client có handoff.)
  if (handoff === null) {
    return (
      <p className={s.formError} role="alert">
        {t('missingSession')}
      </p>
    )
  }

  return (
    <form className={s.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {formError ? (
        <p className={s.formError} role="alert">
          {formError}
        </p>
      ) : null}

      {/* Câu hướng dẫn của RIÊNG nhánh OTP — `AuthShell` chỉ giữ câu trung tính vì trang
          là SSG, không biết lượt này đi đường nào (REQ-1.1, đổi 2026-09-07). */}
      <p className={s.hint}>{t('leadOtp')}</p>

      {/* Địa chỉ đã che là thông tin quan trọng nhất ở màn này — nó trả lời
          "mã đang ở đâu mà tìm". Trước đây nó là 1 dòng xám nhỏ lẫn vào form. */}
      {handoff.masked_email ? (
        <p className={s.infoBanner}>
          <IconInfo />
          <span>{t('otpSentTo', { target: handoff.masked_email })}</span>
        </p>
      ) : null}

      <div className={s.field}>
        <label className={s.label} htmlFor="otp">
          {t('otpLabel')}
        </label>
        <input
          id="otp"
          className={`${s.input} ${s.otpInput}`}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={errors.otp ? 'true' : undefined}
          {...register('otp', { required: shared('required') })}
        />
        {errors.otp ? <p className={s.fieldError}>{errors.otp.message}</p> : null}
      </div>

      {/* An khi khoi cho da co o nay (REQ-1.2) — tranh hai o giong nhau lech gia tri. */}
      {trustDeviceOverride === undefined ? (
        <label className={s.checkboxField}>
          <input className={s.checkbox} type="checkbox" {...register('trust_device')} />
          {t('trustDeviceLabel')}
        </label>
      ) : null}

      <button className={s.submit} type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? <ButtonSpinner /> : null}
        {isSubmitting ? shared('submitting') : t('submit')}
      </button>
    </form>
  )
}
