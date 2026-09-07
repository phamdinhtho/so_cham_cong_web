'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Spinner } from './Spinner'
import s from './SubmitPending.module.css'

/**
 * Nút submit của **form GET thuần** (không Server Action), có vòng quay.
 *
 * Vì sao không dùng `useFormStatus`: hook đó chỉ báo trạng thái khi form gọi
 * Server Action. Form lọc ở đây submit kiểu trình duyệt — cả tài liệu tải lại,
 * nên React không biết gì để mà báo.
 *
 * 🔴 **Không** `disabled` khi đang chờ: cờ disabled đặt trong `onClick` có thể
 * huỷ luôn lượt submit mặc định của trình duyệt. Bấm hai lần chỉ là điều hướng
 * lại cùng URL — vô hại, nên không đáng đánh đổi.
 *
 * Tắt JS thì đây vẫn là `<button type="submit">` trơn và form chạy như cũ —
 * đúng cam kết "chạy khi JS tắt" của bộ lọc.
 */
export function SubmitPending({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  const [pending, setPending] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  return (
    <button
      className={className}
      type="submit"
      aria-busy={pending}
      onClick={() => {
        setPending(true)
        // Chốt an toàn: nếu trình duyệt không điều hướng (submit bị chặn, mạng
        // chết) thì vòng quay phải tự tắt chứ không quay mãi.
        timer.current = setTimeout(() => setPending(false), 8000)
      }}
    >
      {pending ? <Spinner className={s.spinner} /> : null}
      {children}
    </button>
  )
}
