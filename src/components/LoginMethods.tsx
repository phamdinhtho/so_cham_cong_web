'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { http } from '@/lib/http'
import { IconQrCode } from './icons'
import { LoginForm } from './LoginForm'
import { LoginQrPanel } from './LoginQrPanel'
import { QuickLogin } from './QuickLogin'
import m from './LoginMethods.module.css'

/**
 * Chọn cách đăng nhập TRONG trang `/login`: mật khẩu (mặc định) hoặc mã QR —
 * `../../../specs/login_approval_via_app/design.web.md` mục "Đợt QR" (quyết định #1, #3).
 *
 * ## Vì sao không có route `/login/qr`
 *
 * Route riêng phải nhân đôi `AuthShell` + `generateMetadata` + `dynamic = 'error'`, và buộc người đổi ý (QR không tiện →
 * gõ mật khẩu) phải bấm Back thay vì một cái nút. Đổi lại: tải lại trang ở chế độ QR về lại chế độ mật khẩu — chấp nhận,
 * và khớp việc `poll_secret` chỉ sống trong RAM.
 *
 * ## Nút chỉ hiện khi backend báo bật
 *
 * Trang là SSG nên không biết `QR_LOGIN_MODE` lúc build. Hỏi `GET /bff/qr-logins/availability` MỘT lần lúc mount.
 * Lỗi mạng / 404 (web deploy trước backend) / `enabled:false` ⇒ KHÔNG hiện nút — fail-closed cho tính năng phụ: một nút
 * chết tệ hơn không có nút. Đây cũng là cách công tắc khẩn cấp tới được người dùng mà không phải phát hành lại web.
 *
 * ⛔ Không sửa `LoginForm` / `QuickLogin` — chỉ bọc.
 */
export function LoginMethods() {
  const t = useTranslations('auth.login')
  const [mode, setMode] = useState<'password' | 'qr'>('password')
  const [qrEnabled, setQrEnabled] = useState(false)

  useEffect(() => {
    let cancelled = false
    http
      .get('/qr-logins/availability')
      .then((res) => {
        if (!cancelled) setQrEnabled(res.data?.data?.enabled === true)
      })
      .catch(() => {
        // Không hiện nút — trang đăng nhập vẫn như cũ.
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (mode === 'qr') {
    return (
      <>
        <LoginQrPanel />
        <button type="button" className={m.switchBtn} onClick={() => setMode('password')}>
          {t('passwordSwitch')}
        </button>
      </>
    )
  }

  return (
    <>
      <QuickLogin />
      <LoginForm />
      {qrEnabled ? (
        <button type="button" className={m.switchBtn} onClick={() => setMode('qr')}>
          <IconQrCode />
          {t('qrSwitch')}
        </button>
      ) : null}
    </>
  )
}
