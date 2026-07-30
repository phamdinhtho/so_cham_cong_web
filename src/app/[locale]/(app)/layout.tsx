import { setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { AppShell } from '@/components/AppShell'
import { redirect } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import type { AuthUser } from '@/lib/models'

/**
 * Cổng gác cho mọi trang cần đăng nhập (REQ-7).
 *
 * Mọi route trong `(app)` đều đọc cookie session nên **không** prerender tĩnh
 * được — cố ý KHÔNG đặt `export const dynamic = 'error'` ở đây (khác 4 trang
 * pháp lý và 4 trang auth, xem CLAUDE.md Rule 7).
 */

/**
 * `force-dynamic` là BẮT BUỘC, không phải tuỳ chọn: `[locale]/layout.tsx` có
 * `generateStaticParams`, nên Next mặc định thử prerender cả các route con —
 * và chúng gọi `headers()` để forward cookie, khiến build fail. Khai ở layout
 * thì áp cho toàn bộ `(app)/*`, không phải nhắc lại ở từng trang.
 */
export const dynamic = 'force-dynamic'
export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)

  let user: AuthUser | null = null
  try {
    user = await apiFetch<AuthUser>('/auth/me')
  } catch {
    // Mọi lỗi (401 hết session, backend chết, lỗi mạng) đều xử lý như "chưa
    // đăng nhập" — an toàn hơn là hiện app rỗng rồi lỗi ở từng trang con.
    user = null
  }

  // `redirect()` PHẢI gọi ngoài try/catch: nó hoạt động bằng cách throw 1 error
  // đặc biệt cho Next.js bắt, đặt trong `catch` ở trên là chính khối đó nuốt
  // mất và trang treo thay vì chuyển hướng.
  //
  // `return` dù `redirect()` có kiểu `never`: TypeScript không tự thu hẹp
  // `user` sau lời gọi này vì `redirect` là biến destructure từ
  // `createNavigation()`, không phải hàm có annotation tường minh (giới hạn của
  // control-flow analysis). `return` làm TS thấy nhánh này kết thúc.
  if (!user) return redirect({ href: '/login', locale })

  return (
    <AppShell
      userName={user.full_name ?? user.user_name}
      email={user.email}
      avatarUrl={user.avatar}
    >
      {children}
    </AppShell>
  )
}
