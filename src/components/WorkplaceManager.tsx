'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import {
  createWorkplace,
  deleteWorkplace,
  updateWorkplace,
  type ActionResult,
} from '@/app/[locale]/(app)/workplaces/actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor, DEFAULT_ENTITY_COLOR, ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import type { Workplace } from '@/lib/models'
import s from './WorkplaceManager.module.css'

/**
 * Quản lý nơi làm việc / chủ thuê (P9 — REQ-2 → REQ-2.3).
 *
 * ⚠️ **Web không có công tắc bật/tắt tính năng như app** (REQ-1). Lý do:
 * `workplaceEnabled` là cờ trong **sqflite cục bộ của app**, KHÔNG nằm trong
 * `/user-settings` (app chỉ đồng bộ `monthly_goal`, `pay_period_end_day`,
 * `last_synced_*`) — nên web không có cách nào đọc được nó. Trên web, **tạo nơi
 * làm việc đầu tiên chính là hành động bật tính năng**: bộ chọn khi chấm công và
 * bóc tách ở Thống kê chỉ xuất hiện khi đã có ≥1 nơi. Xem ghi chú ở
 * `specs/workplace/requirements.md` Platform Matrix.
 */
export function WorkplaceManager({ items }: { items: Workplace[] }) {
  const t = useTranslations('workplaces')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [editing, setEditing] = useState<'new' | string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const [name, setName] = useState('')
  const [colorValue, setColorValue] = useState<number>(DEFAULT_ENTITY_COLOR)
  const [note, setNote] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  /** Nút vừa bấm — để vòng quay chỉ hiện ở đúng nút đó, không hiện trên cả danh sách. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const editingItem = editing && editing !== 'new' ? items.find((i) => i.id === editing) : undefined

  function openForm(item?: Workplace) {
    setName(item?.name ?? '')
    // `Number()`: cùng bug với `WorkTypeForm` — `color_value` từ API là string (cột
    // BIGINT), không ép thì `argb === colorValue` ở bộ chọn màu luôn false và ô màu
    // đang dùng không được đánh dấu khi sửa.
    setColorValue(Number(item?.color_value ?? DEFAULT_ENTITY_COLOR))
    setNote(item?.note ?? '')
    setLocalError(null)
    setError(null)
    setEditing(item ? item.id : 'new')
  }

  function handleResult(result: ActionResult) {
    if (result.ok) {
      setEditing(null)
      setError(null)
      return
    }
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (trimmed === '') {
      setLocalError(t('nameInvalid'))
      return
    }
    // REQ-2.1 — trùng tên (không phân biệt hoa/thường) thì chặn ngay ở client để
    // người dùng thấy lỗi cạnh ô nhập, thay vì sau một vòng gọi mạng.
    const clash = items.some(
      (i) => i.id !== editingItem?.id && i.name.trim().toLowerCase() === trimmed.toLowerCase(),
    )
    if (clash) {
      setLocalError(t('nameDuplicate'))
      return
    }
    setLocalError(null)

    const input = {
      name: trimmed,
      color_value: colorValue,
      ...(note.trim() ? { note: note.trim() } : {}),
      sort_order: editingItem?.sort_order ?? items.length,
    }

    setBusyKey('submit')
    startTransition(async () => {
      handleResult(
        editing && editing !== 'new'
          ? await updateWorkplace(editing, input)
          : await createWorkplace(input),
      )
    })
  }

  /** REQ-2.2 — nơi đã dùng thì lưu trữ, không xoá. */
  function toggleArchive(item: Workplace) {
    setBusyKey(`archive:${item.id}`)
    startTransition(async () => {
      handleResult(await updateWorkplace(item.id, { is_archived: !item.is_archived }))
    })
  }

  function remove(item: Workplace) {
    if (!window.confirm(t('deleteConfirm'))) return
    setBusyKey(`delete:${item.id}`)
    startTransition(async () => {
      handleResult(await deleteWorkplace(item.id))
    })
  }

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('lead')}</p>

      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {editing ? (
        <form className={s.form} onSubmit={submit}>
          <label className={s.field} htmlFor={`${uid}-name`}>
            <span className={s.label}>{t('fieldName')}</span>
            <input
              id={`${uid}-name`}
              className={s.input}
              type="text"
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>

          <fieldset className={s.colors}>
            <legend className={s.label}>{t('fieldColor')}</legend>
            <div className={s.swatches}>
              {ENTITY_COLOR_PALETTE.map((argb) => (
                <label key={argb} className={s.swatchOption}>
                  <input
                    type="radio"
                    name={`${uid}-color`}
                    value={argb}
                    checked={colorValue === argb}
                    onChange={() => setColorValue(argb)}
                  />
                  <span className={s.swatch} style={{ background: cssColor(argb) }} />
                </label>
              ))}
            </div>
          </fieldset>

          <label className={s.field} htmlFor={`${uid}-note`}>
            <span className={s.label}>{t('fieldNote')}</span>
            <input
              id={`${uid}-note`}
              className={s.input}
              type="text"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          {localError ? (
            <p className={s.formError} role="alert">
              {localError}
            </p>
          ) : null}

          <div className={s.actions}>
            <button
              className={s.submit}
              type="submit"
              disabled={pending}
              aria-busy={pending && busyKey === 'submit'}
            >
              {pending && busyKey === 'submit' ? <ButtonSpinner /> : null}
              {t('save')}
            </button>
            <button
              className={s.cancel}
              type="button"
              onClick={() => setEditing(null)}
              disabled={pending}
            >
              {t('cancel')}
            </button>
          </div>
        </form>
      ) : (
        <button className={s.addButton} type="button" onClick={() => openForm()}>
          {t('addNew')}
        </button>
      )}

      {items.length === 0 ? (
        <p className={s.empty}>{t('empty')}</p>
      ) : (
        <ul className={s.list}>
          {items.map((item) => (
            <li key={item.id} className={item.is_archived ? s.itemArchived : s.item}>
              <span className={s.dot} style={{ background: cssColor(item.color_value) }} />
              <div className={s.itemBody}>
                <span className={s.itemName}>
                  {item.name}
                  {item.is_archived ? <span className={s.tag}>{t('archived')}</span> : null}
                </span>
                {item.note ? <span className={s.itemMeta}>{item.note}</span> : null}
              </div>
              <div className={s.itemActions}>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => openForm(item)}
                  disabled={pending}
                >
                  {t('edit')}
                </button>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => toggleArchive(item)}
                  disabled={pending}
                  aria-busy={pending && busyKey === `archive:${item.id}`}
                >
                  {pending && busyKey === `archive:${item.id}` ? <ButtonSpinner /> : null}
                  {item.is_archived ? t('unarchive') : t('archive')}
                </button>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => remove(item)}
                  disabled={pending}
                  aria-busy={pending && busyKey === `delete:${item.id}`}
                >
                  {pending && busyKey === `delete:${item.id}` ? <ButtonSpinner /> : null}
                  {t('delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/*
        REQ-2.2 vs REQ-2.3: nói rõ khác biệt giữa Lưu trữ và Xoá, vì hậu quả khác
        nhau hẳn và người dùng không đoán được từ hai cái nút.
      */}
      <p className={s.hint}>{t('archiveVsDeleteHint')}</p>
    </div>
  )
}
