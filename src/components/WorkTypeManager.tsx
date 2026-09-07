'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import {
  createWorkType,
  deleteWorkType,
  updateWorkType,
  type ActionResult,
} from '@/app/[locale]/(app)/work-types/actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor } from '@/lib/entity-colors'
import type { WorkType } from '@/lib/models'
import { WorkTypeBadge } from './WorkTypeBadge'
import { WorkTypeForm, type WorkTypeFormValues } from './WorkTypeForm'
import s from './WorkTypeManager.module.css'

/**
 * Quản lý loại công: danh sách + form tạo/sửa.
 *
 * `items` LUÔN lấy từ props (Server Component truyền xuống), không copy vào
 * state: sau mỗi Server Action, `revalidatePath` làm Server Component render
 * lại và props tự cập nhật. Copy vào state là tự tạo ra 2 nguồn sự thật rồi
 * lệch nhau.
 */
export function WorkTypeManager({ items }: { items: WorkType[] }) {
  const t = useTranslations('workTypes')
  const tList = useTranslations('workTypes.list')
  const tErrors = useTranslations('errors')

  // `null` = không mở form; `'new'` = tạo mới; còn lại = id đang sửa.
  const [editing, setEditing] = useState<'new' | string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Nút vừa bấm — để vòng quay chỉ hiện ở đúng nút đó, không hiện trên cả danh sách. */
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function handleResult(result: ActionResult) {
    if (result.ok) {
      setEditing(null)
      setError(null)
      return
    }
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function submit(values: WorkTypeFormValues & { color_value: number; icon_code_point: number }) {
    setBusyKey('save')
    startTransition(async () => {
      const result =
        editing && editing !== 'new'
          ? await updateWorkType(editing, values)
          : await createWorkType(values)
      handleResult(result)
    })
  }

  function remove(id: string) {
    if (!window.confirm(tList('confirmDelete'))) return
    setBusyKey(`delete:${id}`)
    startTransition(async () => {
      handleResult(await deleteWorkType(id))
    })
  }

  const editingItem = editing && editing !== 'new' ? items.find((i) => i.id === editing) : undefined

  return (
    <div className={s.wrap}>
      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {editing === null ? (
        <button type="button" className={s.addButton} onClick={() => setEditing('new')}>
          {t('addNew')}
        </button>
      ) : (
        <div className={s.formCard}>
          <WorkTypeForm
            // `key` buộc form remount khi đổi đối tượng đang sửa — nếu không,
            // React giữ lại state cũ và hiện dữ liệu của loại công trước đó.
            key={editing}
            existing={editingItem}
            onSubmit={submit}
            onCancel={() => {
              setEditing(null)
              setError(null)
            }}
            submitting={pending}
            saving={pending && busyKey === 'save'}
          />
        </div>
      )}

      {items.length === 0 ? (
        <p className={s.empty}>{t('empty')}</p>
      ) : (
        <ul className={s.list}>
          {items.map((item) => (
            <li key={item.id} className={s.item}>
              <WorkTypeBadge
                colorValue={item.color_value}
                iconCodePoint={item.icon_code_point}
                size={36}
              />
              <div className={s.itemBody}>
                <span className={s.itemName} style={{ color: cssColor(item.color_value) }}>
                  {item.name}
                </span>
                <span className={s.itemMeta}>
                  {tList('coefficient')}: {item.coefficient} · {tList('unitRate')}:{' '}
                  {item.unit_rate.toLocaleString()} · {tList('standardHours')}:{' '}
                  {item.standard_hours}
                </span>
              </div>
              <div className={s.itemActions}>
                <button
                  type="button"
                  className="pillbtn"
                  onClick={() => setEditing(item.id)}
                  disabled={pending}
                >
                  {tList('edit')}
                </button>
                <button
                  type="button"
                  className="pillbtn"
                  onClick={() => remove(item.id)}
                  disabled={pending}
                  aria-busy={pending && busyKey === `delete:${item.id}`}
                >
                  {pending && busyKey === `delete:${item.id}` ? <ButtonSpinner /> : null}
                  {tList('delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
