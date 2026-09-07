'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ButtonSpinner } from '@/components/Spinner'
import { useRouter } from '@/i18n/navigation'
import { apiErrorMessageKey } from '@/lib/api-errors'
import { http } from '@/lib/http'
import s from '@/styles/form.module.css'

interface RegisterValues {
  user_name: string
  email: string
  phone_number: string
  password: string
  confirm_password: string
}

export function RegisterForm() {
  const t = useTranslations('auth.register')
  const shared = useTranslations('auth.shared')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    defaultValues: {
      user_name: '',
      email: '',
      phone_number: '',
      password: '',
      confirm_password: '',
    },
  })

  async function onSubmit(values: RegisterValues) {
    setFormError(null)
    try {
      // `phone_number` là optional ở DTO backend — gửi chuỗi rỗng sẽ vào nhánh
      // kiểm trùng số điện thoại và có thể 409 vô lý, nên bỏ hẳn field khi trống.
      const payload = {
        user_name: values.user_name,
        email: values.email,
        password: values.password,
        confirm_password: values.confirm_password,
        ...(values.phone_number.trim() ? { phone_number: values.phone_number.trim() } : {}),
      }
      await http.post('/auth/register', payload)
      // Backend cấp cookie session ngay khi đăng ký (không chặn bởi xác minh
      // email — REQ-1), nên vào thẳng trang chấm công.
      router.push('/overview')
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
        <label className={s.label} htmlFor="user_name">
          {t('userNameLabel')}
        </label>
        <input
          id="user_name"
          className={s.input}
          type="text"
          autoComplete="username"
          aria-invalid={errors.user_name ? 'true' : undefined}
          {...register('user_name', { required: shared('required') })}
        />
        {errors.user_name ? <p className={s.fieldError}>{errors.user_name.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="email">
          {t('emailLabel')}
        </label>
        <input
          id="email"
          className={s.input}
          type="email"
          autoComplete="email"
          aria-invalid={errors.email ? 'true' : undefined}
          {...register('email', {
            required: shared('required'),
            // Khớp `@IsEmail()` của DTO backend ở mức đủ dùng — không cố tái
            // hiện toàn bộ luật email, server vẫn là nơi kiểm cuối.
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: shared('emailInvalid') },
          })}
        />
        {errors.email ? <p className={s.fieldError}>{errors.email.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="phone_number">
          {t('phoneLabel')}
        </label>
        <input
          id="phone_number"
          className={s.input}
          type="tel"
          autoComplete="tel"
          {...register('phone_number')}
        />
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="password">
          {t('passwordLabel')}
        </label>
        <input
          id="password"
          className={s.input}
          type="password"
          autoComplete="new-password"
          aria-invalid={errors.password ? 'true' : undefined}
          {...register('password', {
            required: shared('required'),
            minLength: { value: 8, message: shared('passwordMin') },
          })}
        />
        {errors.password ? <p className={s.fieldError}>{errors.password.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="confirm_password">
          {t('confirmPasswordLabel')}
        </label>
        <input
          id="confirm_password"
          className={s.input}
          type="password"
          autoComplete="new-password"
          aria-invalid={errors.confirm_password ? 'true' : undefined}
          {...register('confirm_password', {
            required: shared('required'),
            // Tham số thứ 2 (`formValues`) thay vì `watch()`: `watch` là hàm
            // không memo được nên gọi trong `validate` là sai pattern (ESLint
            // `react-hooks/incompatible-library` chặn đúng).
            validate: (value, formValues) =>
              value === formValues.password || shared('passwordMismatch'),
          })}
        />
        {errors.confirm_password ? (
          <p className={s.fieldError}>{errors.confirm_password.message}</p>
        ) : null}
      </div>

      <button className={s.submit} type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? <ButtonSpinner /> : null}
        {isSubmitting ? shared('submitting') : t('submit')}
      </button>
    </form>
  )
}
