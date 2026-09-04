import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { AccountPanel } from '@/components/AccountPanel'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import type { AuthUser, UserInfo } from '@/lib/models'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'account' })
  return { title: t('metaTitle') }
}

/**
 * **Tài khoản & bảo mật** — hồ sơ (S7) + đổi mật khẩu + xoá tài khoản (S3).
 *
 * Vào từ menu Tài khoản trên header (`AccountMenu`), không có trong nav chính:
 * đây là việc **thỉnh thoảng** mới làm, còn nav 3 mục là thứ dùng hằng ngày.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 */
export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'account' })

  /*
   * `/auth/me` là bắt buộc (layout đã gác nên chắc chắn có session).
   * Hai lời gọi còn lại **được phép thất bại**: `/user-info` và
   * `/account-deletion/status` không phải điều kiện để xem trang, nên một lỗi ở
   * đó chỉ nên làm mất phần tương ứng chứ không làm trắng cả màn — người dùng
   * vào đây có thể đang cần đúng cái form đổi mật khẩu.
   */
  /*
   * CHỈ lời gọi này được bọc `requireSession`. Hai lời gọi dưới đã có `try/catch`
   * riêng với fallback `null` có chủ đích (mất một khối còn hơn trắng cả màn) — bọc
   * thêm sẽ biến "thiếu hồ sơ" thành "đăng xuất", tức đá người dùng ra khỏi đúng cái
   * form họ vào đây để dùng.
   *
   * `/auth/me` thì khác: 401 ở đây nghĩa là session đã hết thật.
   */
  const user = await requireSession(locale, () => apiFetch<AuthUser>('/auth/me'))

  let info: UserInfo | null = null
  try {
    info = await apiFetch<UserInfo>('/user-info')
  } catch {
    info = null
  }

  let deletionDueAt: string | null = null
  try {
    // 🔴 Field la `scheduled_at`, KHONG phai `due_at` (sua 2026-07-30).
    // `account_deletion.service.ts:25` tra `{ pending, scheduled_at }`. Doc sai ten
    // -> luon `undefined` -> trang hien form "yeu cau xoa" cho ca nguoi DA co yeu
    // cau dang cho, roi POST /request tra 409 ACCOUNT_DELETION_ALREADY_PENDING.
    // TypeScript khong bat duoc: `apiFetch<T>` chi la khai bao ky vong, khong
    // validate shape that.
    const status = await apiFetch<{ pending: boolean; scheduled_at: string | null }>(
      '/account-deletion/status',
    )
    deletionDueAt = status.pending ? status.scheduled_at : null
  } catch {
    deletionDueAt = null
  }

  /*
   * REQ-1.1 (`../../../../../specs/deletion_data_lifecycle/`) — chặn SỚM.
   *
   * Còn thuộc một tổ chức thì server sẽ từ chối (`ACC_DEL_006`). Để người dùng
   * đọc cảnh báo 30 ngày, GÕ MẬT KHẨU rồi mới báo "không được" là bắt họ trả giá
   * cho một câu trả lời mà trang này đã biết trước.
   *
   * ⚠️ Chỉ là lớp **trải nghiệm** — server vẫn là nguồn sự thật và vẫn chặn độc
   * lập. Ẩn form ở đây không thay thế guard nào.
   *
   * `catch {}` trả `null`: không đọc được membership thì **hiện form như cũ** và
   * để server quyết. Ẩn form vì một lỗi mạng là khoá người dùng khỏi một quyền
   * họ có — sai hướng an toàn hơn hẳn việc để họ gặp một 403 rõ ràng.
   */
  let blockingOrgNames: string | null = null
  try {
    const membership = await apiFetch<{ organization: { name: string } } | null>(
      '/organizations/me',
    )
    blockingOrgNames = membership?.organization?.name ?? null
  } catch {
    blockingOrgNames = null
  }

  return (
    <>
      <h1>{t('title')}</h1>
      <AccountPanel
        user={user}
        info={info}
        deletionDueAt={deletionDueAt}
        blockingOrgNames={blockingOrgNames}
      />
    </>
  )
}
