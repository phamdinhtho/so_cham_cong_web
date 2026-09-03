'use client'

import { ErrorView } from '@/components/ErrorView'

/**
 * Trang lỗi riêng cho khu vực đã đăng nhập.
 *
 * Không thừa dù `[locale]/error.tsx` đã tồn tại: boundary luôn render bên
 * trong layout CÙNG CẤP với nó, nên bắt ở đây thì `AppShell` (nav trái + thanh
 * trên, dựng ở `(app)/layout.tsx`) còn nguyên — người dùng mất đúng một màn
 * chứ không mất cả ứng dụng. Nếu để `[locale]/error.tsx` bắt thì boundary nằm
 * ngoài `(app)/layout.tsx`, tức AppShell biến mất và người đang làm dở việc bị
 * ném ra một trang trống có mỗi TopBar marketing.
 *
 * `(app)/layout.tsx` tự nó KHÔNG được file này che (nó ở trên boundary) — lỗi
 * ở đó rơi lên `[locale]/error.tsx`. Chấp nhận được: layout đó đã bắt sẵn mọi
 * lỗi của `/auth/me` và đổi thành chuyển hướng về `/login`.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <ErrorView error={error} reset={reset} exit="app" />
}
