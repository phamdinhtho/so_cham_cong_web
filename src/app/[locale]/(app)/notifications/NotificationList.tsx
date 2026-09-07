'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { ButtonSpinner } from '@/components/Spinner'
import { useRouter } from '@/i18n/navigation'
import { markAllRead, markRead } from './actions'
import {
  notificationHref,
  notificationKey,
  unreadOf,
  type AppNotification,
} from '@/lib/org-notifications'
import s from './notifications.module.css'

/**
 * Danh sách thông báo — O10 REQ-3, REQ-3.1.
 *
 * `'use client'` vì cần `useTransition` + điều hướng sau khi đánh dấu đã đọc.
 * Dữ liệu đến từ Server Component dưới dạng phẳng; component này không tự fetch.
 */
export function NotificationList({ items }: { items: AppNotification[] }) {
  const t = useTranslations('org')
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  /** Nút vừa bấm — mọi dòng và nút "đánh dấu tất cả" dùng chung `pending`. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const unread = unreadOf(items)

  if (items.length === 0) {
    return <p className={s.empty}>{t('notifEmpty')}</p>
  }

  const open = (n: AppNotification) => {
    const href = notificationHref(n)
    setBusyKey(`row:${n.id}`)
    startTransition(async () => {
      if (!n.read_at) await markRead(n.id)
      // Loại không nhận ra `target_type` thì chỉ đánh dấu đã đọc — cùng lý lẽ
      // với `notificationKey`: đoán một đích sẽ mở nhầm màn hình.
      if (href) router.push(href)
    })
  }

  return (
    <>
      {unread.length > 0 && (
        <button
          type="button"
          className={s.markAll}
          disabled={pending}
          aria-busy={pending && busyKey === 'markAll'}
          onClick={() => {
            setBusyKey('markAll')
            startTransition(async () => void (await markAllRead()))
          }}
        >
          {pending && busyKey === 'markAll' ? <ButtonSpinner /> : null}
          {t('notifMarkAll')}
        </button>
      )}

      <ul className={s.list}>
        {items.map((n) => {
          // Đã lọc ở Server Component, nhưng giữ lớp chắn thứ hai: một loại lạ
          // KHÔNG được render thành ô trống.
          const key = notificationKey(n.type)
          if (!key) return null
          return (
            <li key={n.id} className={n.read_at ? s.row : `${s.row} ${s.unread}`}>
              <button
                type="button"
                className={s.rowBtn}
                disabled={pending}
                aria-busy={pending && busyKey === `row:${n.id}`}
                onClick={() => open(n)}
              >
                <span className={s.text}>
                  {pending && busyKey === `row:${n.id}` ? <ButtonSpinner /> : null}
                  {t(key, n.params as Record<string, string>)}
                </span>
                <span className={s.time}>{n.created_at.slice(0, 16).replace('T', ' ')}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
