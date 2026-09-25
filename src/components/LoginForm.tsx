'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ButtonSpinner } from '@/components/Spinner'
import { useRouter } from '@/i18n/navigation'
import { apiErrorMessageKey } from '@/lib/api-errors'
import { http } from '@/lib/http'
import { writeDeviceVerificationHandoff, type LoginApprovalHandoff } from '@/lib/auth-session'
import { IconEye, IconEyeOff } from './icons'
import s from '@/styles/form.module.css'

interface LoginValues {
  identifier: string
  password: string
}

/** Shape `data` của `POST /auth/login` — 1 trong 2 nhánh, xem design.api.md. */
interface LoginData {
  requires_device_verification?: boolean
  temp_token?: string
  masked_email?: string
  /**
   * Nhánh duyệt-qua-app (`specs/login_approval_via_app/` REQ-1). Chỉ xuất hiện khi
   * request có `supports_login_approval: true` **và** tài khoản có app đủ điều kiện.
   */
  approval?: LoginApprovalHandoff | null
}

export function LoginForm() {
  const t = useTranslations('auth.login')
  const shared = useTranslations('auth.shared')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ defaultValues: { identifier: '', password: '' } })

  async function onSubmit(values: LoginValues) {
    setFormError(null)
    try {
      /*
       * `supports_login_approval: true` — web khai rằng nó **hiển thị được** màn chờ
       * duyệt (`specs/login_approval_via_app/` điểm lệch #3).
       *
       * ⚠️ Cờ này CHỈ nói client hiển thị được gì; quyền quyết định "lượt này có phải
       * xác thực không" thuộc server (REQ-1.1a). Đừng bỏ nó đi để "dọn dẹp": thiếu nó
       * là backend rơi về đường OTP email cho mọi lượt.
       */
      const res = await http.post('/auth/login', { ...values, supports_login_approval: true })
      const data = (res.data?.data ?? {}) as LoginData

      // Thiết bị lạ: backend KHÔNG cấp cookie session, chỉ trả temp_token để đổi lấy
      // session sau khi xác nhận trong app hoặc nhập OTP (REQ-2.1).
      if (data.requires_device_verification && data.temp_token) {
        writeDeviceVerificationHandoff({
          temp_token: data.temp_token,
          masked_email: data.masked_email ?? null,
          approval: data.approval ?? null,
        })
        router.push('/verify-device')
        return
      }

      router.push('/overview')
      // Cookie session vừa được set — `router.refresh()` để Server Component
      // của `(app)` đọc lại bằng cookie mới thay vì dùng payload RSC đã cache.
      router.refresh()
    } catch (error) {
      setFormError(tErrors(apiErrorMessageKey(error)))
    }
  }

  return (
    <form className={s.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {formError ? (
        <p className={s.formError} role="alert">
          {formError}
        </p>
      ) : null}

      <div className={s.field}>
        <label className={s.label} htmlFor="identifier">
          {t('identifierLabel')}
        </label>
        <input
          id="identifier"
          className={s.input}
          type="text"
          autoComplete="username"
          aria-invalid={errors.identifier ? 'true' : undefined}
          {...register('identifier', { required: shared('required') })}
        />
        {errors.identifier ? <p className={s.fieldError}>{errors.identifier.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="password">
          {t('passwordLabel')}
        </label>
        <div className={s.passwordWrap}>
          <input
            id="password"
            className={`${s.input} ${s.passwordInput}`}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            aria-invalid={errors.password ? 'true' : undefined}
            {...register('password', { required: shared('required') })}
          />
          <button
            type="button"
            className={s.passwordToggle}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? shared('hidePassword') : shared('showPassword')}
          >
            {showPassword ? <IconEyeOff /> : <IconEye />}
          </button>
        </div>
        {errors.password ? <p className={s.fieldError}>{errors.password.message}</p> : null}
      </div>

      <button className={s.submit} type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? <ButtonSpinner /> : null}
        {isSubmitting ? shared('submitting') : t('submit')}
      </button>
    </form>
  )
}
