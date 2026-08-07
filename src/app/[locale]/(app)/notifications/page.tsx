import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import { requireSession } from '@/lib/require-session'
import { renderable, type AppNotification } from '@/lib/org-notifications'
import { NotificationList } from './NotificationList'
import s from './notifications.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'org' })
  return { title: t('notifTitle') }
}

/**
 * **Trung tâm thông báo** (O10) — spec `../../../../../specs/org_notification/`.
 *
 * 🔴 **KHÔNG** `export const dynamic = 'error'`: trang đọc cookie session, và
 * `'error'` là luật cho các trang **tĩnh** (CLAUDE.md Rule 7) — cả nhóm `(app)`
 * là ngoại lệ, layout của nó đã ghi rõ. Đặt nhầm thì `next build` vẫn **xanh**
 * và trang chỉ vỡ **lúc chạy** ("A server error occurred"). Đã vấp đúng một lần
 * ở đây 2026-08-07, Playwright bắt được.
 *
 * ⚠️ **Chỉ chế độ Tổ chức** (REQ-5): Cá nhân chỉ có nhắc nhở cục bộ hằng ngày
 * (P6), không có server nào đẩy gì. Người ở chế độ Cá nhân thấy một câu giải
 * thích, không phải danh sách rỗng — danh sách rỗng trông như lỗi.
 *
 * ⚠️ **Không rẽ theo vai.** Mọi vai đều có thông báo của riêng mình, kể cả Kế
 * toán. Đây là khối tổ chức đầu tiên không có nhánh quyền nào — đừng thêm một
 * cái cho "giống các khối khác".
 */
export default async function NotificationsPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'org' })

  const mode = await resolveAppMode()
  if (mode !== 'org') {
    return (
      <section className={s.wrap}>
        <h1 className={s.title}>{t('notifTitle')}</h1>
        <p className={s.empty}>{t('notifPersonalOnly')}</p>
      </section>
    )
  }

  /*
   * `.catch(() => [])` — backend chưa deploy O10 trả 404, và một trang thông báo
   * vỡ vì thiếu endpoint là đánh đổi sai. Cùng lối đã dùng cho `/period-locks`.
   */
  const raw = await requireSession(locale, () =>
    apiFetch<AppNotification[]>('/notifications?scope=org').catch(() => []),
  )

  return (
    <section className={s.wrap}>
      <h1 className={s.title}>{t('notifTitle')}</h1>
      <p className={s.lead}>{t('notifLead')}</p>
      {/* Lọc loại web chưa biết dựng câu NGAY Ở ĐÂY — client không phải đoán. */}
      <NotificationList items={renderable(raw)} />
    </section>
  )
}
