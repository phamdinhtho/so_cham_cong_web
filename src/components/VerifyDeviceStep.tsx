'use client'

import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'
import {
  getDeviceVerificationSnapshot,
  getServerDeviceVerificationSnapshot,
  subscribeDeviceVerification,
} from '@/lib/auth-session'
import { LoginApprovalWait } from './LoginApprovalWait'
import { VerifyDeviceForm } from './VerifyDeviceForm'
import s from '@/styles/form.module.css'

/**
 * Bước 2 của đăng nhập thiết bị lạ — rẽ nhánh **phía client** theo `handoff.approval`
 * (`../../../specs/login_approval_via_app/design.web.md` điểm #1).
 *
 * Dùng lại route `/verify-device` thay vì tạo route thứ hai: đây vẫn là cùng một lượt
 * đăng nhập, và tách route sẽ phải nhân đôi `AuthShell` + `generateMetadata` +
 * `dynamic = 'error'`, **và** phải trao state qua lại khi người dùng bấm "Gửi mã qua
 * email" (REQ-1.2).
 *
 * Trang là Server Component `dynamic = 'error'` nên **không thể** biết lượt này đi đường
 * nào — state nằm ở `sessionStorage`, chỉ client đọc được. Vì thế câu hướng dẫn của mỗi
 * nhánh do chính nhánh đó render, còn `AuthShell` chỉ giữ câu trung tính.
 */
export function VerifyDeviceStep() {
  const t = useTranslations('auth.verifyDevice')

  /*
   * Đọc `sessionStorage` qua `useSyncExternalStore`, không phải `useState`+`useEffect`:
   * sessionStorage không tồn tại lúc SSR nên đọc trong render sẽ vỡ, còn setState trong
   * effect thì gây cascading render.
   *
   * ⚠️ `subscribe` là **no-op** — store này không thông báo thay đổi được. Đủ cho việc
   * rẽ nhánh MỘT LẦN ở đây, nhưng `LoginApprovalWait` vì thế phải giữ state của riêng nó.
   */
  const handoff = useSyncExternalStore(
    subscribeDeviceVerification,
    getDeviceVerificationSnapshot,
    getServerDeviceVerificationSnapshot,
  )

  // Vào trực tiếp `/verify-device` mà không qua `/login` thì không có gì để xác minh.
  // (Lượt SSR/hydrate đầu cũng vào nhánh này vì `getServerSnapshot` trả `null`.)
  if (handoff === null) {
    return (
      <p className={s.formError} role="alert">
        {t('missingSession')}
      </p>
    )
  }

  if (handoff.approval) {
    return <LoginApprovalWait handoff={handoff} approval={handoff.approval} />
  }

  return <VerifyDeviceForm />
}
