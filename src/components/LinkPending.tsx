'use client'

import { useLinkStatus } from 'next/link'
import type { ReactNode } from 'react'
import { Spinner } from './Spinner'
import s from './LinkPending.module.css'

/**
 * Vòng quay hiện trên đúng link vừa bấm, suốt lúc Next tải trang mới.
 *
 * Phải là component riêng: `useLinkStatus()` chỉ đọc được trạng thái của
 * `<Link>` đang bọc nó, không có đường lấy từ bên ngoài.
 *
 * Dùng được với `Link` của next-intl vì nó render thẳng `next/link` bên dưới và
 * truyền children qua — context vẫn tới đây. Đã kiểm bằng trình duyệt thật
 * 07/09/2026, không phải suy từ tài liệu.
 *
 * ⚠️ Import `next/link` ở đây KHÔNG phạm Rule 2 của CLAUDE.md ("link nội bộ dùng
 * `@/i18n/navigation`"): ta lấy **hook**, không lấy component `Link`. `@/i18n/navigation`
 * không export `useLinkStatus`, nên đổi sang đó là làm hỏng file này.
 */
export function LinkPending() {
  const { pending } = useLinkStatus()
  if (!pending) return null
  return <Spinner className={s.spinner} />
}

/**
 * Như `LinkPending` nhưng **che** nội dung link bằng vòng quay.
 *
 * Dùng cho nút chỉ có một ký hiệu (mũi tên chuyển kỳ): nhồi thêm vòng quay cạnh
 * mũi tên trong một pill hẹp thì chật.
 *
 * 🔴 Mũi tên vẫn **nằm trong DOM**, chỉ `visibility: hidden`. Bỏ nó ra thì ô co
 * theo cỡ vòng quay và cả thanh kỳ nhảy một nhịp — đúng thứ khung chờ này sinh
 * ra để tránh.
 */
export function LinkPendingSwap({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus()
  if (!pending) return <>{children}</>

  return (
    <span className={s.swap}>
      <span className={s.ghost} aria-hidden>
        {children}
      </span>
      <Spinner className={s.swapSpinner} />
    </span>
  )
}
