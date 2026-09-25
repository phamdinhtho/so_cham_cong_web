'use client'

import { useTranslations } from 'next-intl'
import { Fragment, useState } from 'react'
import { useForm } from 'react-hook-form'
import { ButtonSpinner, Spinner } from '@/components/Spinner'
import { useRouter } from '@/i18n/navigation'
import { apiErrorMessageKey } from '@/lib/api-errors'
import { http } from '@/lib/http'
import { IconCheck, IconChevronRight, IconEye, IconEyeOff, IconInfo } from './icons'
import f from './ForgotPasswordForm.module.css'
import s from '@/styles/form.module.css'

/**
 * 4 bước quên mật khẩu trong 1 trang. Mỗi bước là 1 sub-component có
 * `useForm` riêng — không dồn 4 bước vào 1 `useForm` để tránh validate lẫn
 * field của bước khác, và không gọi hook có điều kiện.
 *
 * Không lưu gì vào storage giữa các bước: `reset_token` chỉ tồn tại trong state
 * của phiên làm việc này. Reload trang là bắt đầu lại từ bước 1 — đúng ý muốn,
 * token đổi mật khẩu không nên sống lâu hơn thao tác đang làm.
 */

/** `data` của `POST /auth/forgot-password/find-account`. */
interface FoundAccount {
  user_id: string
  user_name: string
  masked_email: string | null
  masked_phone: string | null
}

type Step =
  | { name: 'findAccount' }
  | { name: 'sendOtp'; account: FoundAccount }
  | { name: 'verifyOtp'; account: FoundAccount }
  | { name: 'resetPassword'; account: FoundAccount; resetToken: string }
  | { name: 'done' }

/** Thứ tự để vẽ stepper — trùng thứ tự 4 bước của `Step`, trừ `done`. */
const STEP_ORDER = ['findAccount', 'sendOtp', 'verifyOtp', 'resetPassword'] as const

export function ForgotPasswordForm() {
  const [step, setStep] = useState<Step>({ name: 'findAccount' })

  // `done` không phải bước thứ 5 — nó là kết quả, nên stepper ẩn hẳn ở đó thay
  // vì hiện 4/4 (không còn gì để đi tiếp).
  const body = (() => {
    switch (step.name) {
      case 'findAccount':
        return <FindAccountStep onFound={(account) => setStep({ name: 'sendOtp', account })} />
      case 'sendOtp':
        return (
          <SendOtpStep
            account={step.account}
            onSent={() => setStep({ name: 'verifyOtp', account: step.account })}
          />
        )
      case 'verifyOtp':
        return (
          <VerifyOtpStep
            account={step.account}
            onVerified={(resetToken) =>
              setStep({ name: 'resetPassword', account: step.account, resetToken })
            }
          />
        )
      case 'resetPassword':
        return (
          <ResetPasswordStep
            resetToken={step.resetToken}
            onDone={() => setStep({ name: 'done' })}
          />
        )
      case 'done':
        return <DoneStep />
    }
  })()

  return (
    <>
      {step.name === 'done' ? null : <Stepper current={step.name} />}
      {body}
    </>
  )
}

function Stepper({ current }: { current: (typeof STEP_ORDER)[number] }) {
  const t = useTranslations('auth.forgotPassword')
  const index = STEP_ORDER.indexOf(current)

  return (
    <div
      className={f.stepper}
      // Stepper là thông tin trạng thái, không phải danh sách để đọc từng ô —
      // screen reader chỉ cần "Bước 2 trên 4", nên các ô số bị ẩn khỏi cây a11y
      // và câu tóm tắt đi qua aria-label.
      role="group"
      aria-label={t('stepStatus', { current: index + 1, total: STEP_ORDER.length })}
    >
      {STEP_ORDER.map((name, i) => (
        <Fragment key={name}>
          {i > 0 ? (
            <span className={`${f.line} ${i <= index ? f.lineDone : ''}`} aria-hidden />
          ) : null}
          <span
            className={`${f.step} ${i < index ? f.stepDone : ''} ${i === index ? f.stepCurrent : ''}`}
            aria-hidden
          >
            {i < index ? <IconCheck /> : i + 1}
          </span>
        </Fragment>
      ))}
    </div>
  )
}

/** Hook dùng chung: lỗi cấp form + hàm dịch. */
function useStepChrome(namespace: string) {
  return {
    t: useTranslations(namespace),
    shared: useTranslations('auth.shared'),
    tErrors: useTranslations('errors'),
  }
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p className={s.formError} role="alert">
      {message}
    </p>
  )
}

function FindAccountStep({ onFound }: { onFound: (account: FoundAccount) => void }) {
  const { t, shared, tErrors } = useStepChrome('auth.forgotPassword.findAccount')
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ identifier: string }>({ defaultValues: { identifier: '' } })

  async function onSubmit(values: { identifier: string }) {
    setFormError(null)
    try {
      const res = await http.post('/auth/forgot-password/find-account', values)
      onFound(res.data.data as FoundAccount)
    } catch (error) {
      setFormError(tErrors(apiErrorMessageKey(error)))
    }
  }

  return (
    <form className={s.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormError message={formError} />
      <p className={s.hint}>{t('lead')}</p>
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
      <button className={s.submit} type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? <ButtonSpinner /> : null}
        {isSubmitting ? shared('submitting') : shared('submit')}
      </button>
    </form>
  )
}

function SendOtpStep({ account, onSent }: { account: FoundAccount; onSent: () => void }) {
  const { t, shared, tErrors } = useStepChrome('auth.forgotPassword.sendOtp')
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState<'email' | 'sms' | null>(null)

  async function send(method: 'email' | 'sms') {
    setFormError(null)
    setPending(method)
    try {
      await http.post('/auth/forgot-password/send-otp', { user_id: account.user_id, method })
      onSent()
    } catch (error) {
      setFormError(tErrors(apiErrorMessageKey(error)))
    } finally {
      setPending(null)
    }
  }

  // Hàng chọn cách nhận mã là HÀNH ĐỘNG, không phải radio: `send()` gọi API
  // ngay trong onClick, nên vẽ radio + nút "Gửi mã" sẽ hứa một bước xác nhận
  // không tồn tại. Trước đây cả 2 cách là 2 nút xanh chính giống hệt nhau, nhìn
  // như 2 lựa chọn ngang hàng nhau với việc submit form — giờ đích đến đã che
  // nằm ở dòng phụ, và mũi tên nói "bấm là đi".
  const methods = [
    account.masked_email
      ? { key: 'email' as const, title: t('methodEmail'), sub: account.masked_email }
      : null,
    account.masked_phone
      ? { key: 'sms' as const, title: t('methodSms'), sub: account.masked_phone }
      : null,
  ].filter((m): m is { key: 'email' | 'sms'; title: string; sub: string } => m !== null)

  return (
    <div className={s.form}>
      <FormError message={formError} />
      <p className={s.hint}>{t('lead')}</p>

      {/* Chỉ hiện cách nào tài khoản thật sự có. Hiện "gửi SMS" khi profile
          không có số điện thoại là mời người dùng bấm vào việc chắc chắn lỗi. */}
      <div className={f.methods}>
        {methods.map(({ key, title, sub }) => (
          <button
            key={key}
            className={s.actionRow}
            type="button"
            disabled={pending !== null}
            aria-busy={pending === key}
            onClick={() => send(key)}
          >
            {/*
              Vòng quay THAY icon đầu hàng, không chèn thêm: ô icon rộng cố định nên
              đổi chỗ thì hàng không xê, còn nhồi thêm thì cả hàng dịch sang phải.
            */}
            <span className={s.actionRowIcon}>
              {pending === key ? <Spinner /> : <IconInfo />}
            </span>
            <span className={s.actionRowText}>
              <span className={s.actionRowTitle}>{title}</span>
              <span className={s.actionRowSub}>{pending === key ? shared('submitting') : sub}</span>
            </span>
            <IconChevronRight className={s.actionRowGo} />
          </button>
        ))}
      </div>
    </div>
  )
}

function VerifyOtpStep({
  account,
  onVerified,
}: {
  account: FoundAccount
  onVerified: (resetToken: string) => void
}) {
  const { t, shared, tErrors } = useStepChrome('auth.forgotPassword.verifyOtp')
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ otp: string }>({ defaultValues: { otp: '' } })

  async function onSubmit(values: { otp: string }) {
    setFormError(null)
    try {
      const res = await http.post('/auth/forgot-password/verify-otp', {
        user_id: account.user_id,
        otp: values.otp,
      })
      onVerified((res.data.data as { reset_token: string }).reset_token)
    } catch (error) {
      setFormError(tErrors(apiErrorMessageKey(error)))
    }
  }

  return (
    <form className={s.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormError message={formError} />
      <p className={s.hint}>{t('lead')}</p>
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
      <button className={s.submit} type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? <ButtonSpinner /> : null}
        {isSubmitting ? shared('submitting') : shared('submit')}
      </button>
    </form>
  )
}

function ResetPasswordStep({ resetToken, onDone }: { resetToken: string; onDone: () => void }) {
  const { t, shared, tErrors } = useStepChrome('auth.forgotPassword.resetPassword')
  const [formError, setFormError] = useState<string | null>(null)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ new_password: string; confirm_password: string }>({
    defaultValues: { new_password: '', confirm_password: '' },
  })

  async function onSubmit(values: { new_password: string }) {
    setFormError(null)
    try {
      await http.post('/auth/forgot-password/reset-password', {
        reset_token: resetToken,
        new_password: values.new_password,
      })
      onDone()
    } catch (error) {
      setFormError(tErrors(apiErrorMessageKey(error)))
    }
  }

  return (
    <form className={s.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormError message={formError} />
      <p className={s.hint}>{t('lead')}</p>

      <div className={s.field}>
        <label className={s.label} htmlFor="new_password">
          {t('newPasswordLabel')}
        </label>
        <div className={s.passwordWrap}>
          <input
            id="new_password"
            className={`${s.input} ${s.passwordInput}`}
            type={showNewPassword ? 'text' : 'password'}
            autoComplete="new-password"
            aria-invalid={errors.new_password ? 'true' : undefined}
            {...register('new_password', {
              required: shared('required'),
              minLength: { value: 8, message: shared('passwordMin') },
            })}
          />
          <button
            type="button"
            className={s.passwordToggle}
            onClick={() => setShowNewPassword((prev) => !prev)}
            aria-label={showNewPassword ? shared('hidePassword') : shared('showPassword')}
          >
            {showNewPassword ? <IconEyeOff /> : <IconEye />}
          </button>
        </div>
        {errors.new_password ? <p className={s.fieldError}>{errors.new_password.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="confirm_password">
          {t('confirmPasswordLabel')}
        </label>
        <div className={s.passwordWrap}>
          <input
            id="confirm_password"
            className={`${s.input} ${s.passwordInput}`}
            type={showConfirmPassword ? 'text' : 'password'}
            autoComplete="new-password"
            aria-invalid={errors.confirm_password ? 'true' : undefined}
            {...register('confirm_password', {
              required: shared('required'),
              // Tham số thứ 2 (`formValues`) thay vì `watch()` — xem lý do ở
              // RegisterForm.tsx.
              validate: (value, formValues) =>
                value === formValues.new_password || shared('passwordMismatch'),
            })}
          />
          <button
            type="button"
            className={s.passwordToggle}
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={showConfirmPassword ? shared('hidePassword') : shared('showPassword')}
          >
            {showConfirmPassword ? <IconEyeOff /> : <IconEye />}
          </button>
        </div>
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

function DoneStep() {
  const t = useTranslations('auth.forgotPassword')
  const shared = useTranslations('auth.shared')
  const router = useRouter()

  return (
    <div className={s.form}>
      <div className={f.done}>
        <span className={f.doneIcon}>
          <IconCheck />
        </span>
        <p className={f.doneText} role="status">
          {t('done')}
        </p>
      </div>
      <button className={s.submit} type="button" onClick={() => router.push('/login')}>
        {shared('backToLogin')}
      </button>
    </div>
  )
}
