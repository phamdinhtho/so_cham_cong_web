'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  deleteDayOff,
  saveDayOff,
  type ActionResult,
} from '@/app/[locale]/(app)/day-offs/actions'
import { Link } from '@/i18n/navigation'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { DayOff, DayOffReason } from '@/lib/models'
import s from './DayOffManager.module.css'

const REASONS: readonly DayOffReason[] = ['normal', 'sick', 'leave', 'holiday', 'other']

/**
 * Đánh dấu / bỏ đánh dấu ngày nghỉ của kỳ đang xem (P7 — REQ-1, REQ-1.1,
 * REQ-1.2).
 *
 * Chỉ có **một** đường ghi: `saveDayOff` (upsert theo ngày). Không có
 * `updateDayOff` riêng — xem ghi chú ở `day-offs/actions.ts`. Vì vậy "sửa lý do"
 * và "đánh dấu mới" là **cùng một** thao tác, và form không cần biết đang ở chế
 * độ nào.
 */
export function DayOffManager({
  items,
  prevHref,
  nextHref,
  defaultDate,
  periodLabel,
}: {
  items: DayOff[]
  prevHref: string
  nextHref: string
  defaultDate: string
  periodLabel: string
}) {
  const t = useTranslations('dayOffs')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(defaultDate)
  const [reason, setReason] = useState<DayOffReason>('normal')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function handleResult(result: ActionResult) {
    if (result.ok) {
      setOpen(false)
      setNote('')
      setError(null)
      return
    }
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function openFor(item?: DayOff) {
    setDate(item?.date ?? defaultDate)
    setReason(item?.reason ?? 'normal')
    setNote(item?.note ?? '')
    setError(null)
    setOpen(true)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      handleResult(
        await saveDayOff({
          date,
          reason,
          note: note.trim() === '' ? undefined : note.trim(),
        }),
      )
    })
  }

  function remove(id: string) {
    if (!window.confirm(t('deleteConfirm'))) return
    startTransition(async () => {
      handleResult(await deleteDayOff(id))
    })
  }

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('lead')}</p>

      <div className={s.periodBar}>
        <Link className="pillbtn" href={prevHref} aria-label={t('prevPeriod')}>
          ‹
        </Link>
        <span className={s.periodLabel}>{periodLabel}</span>
        <Link className="pillbtn" href={nextHref} aria-label={t('nextPeriod')}>
          ›
        </Link>
      </div>

      <div className={s.total}>
        <span className={s.totalLabel}>{t('totalDays')}</span>
        <span className={s.totalValue}>{items.length}</span>
      </div>

      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {open ? (
        <form className={s.form} onSubmit={submit}>
          <div className={s.row}>
            <label className={s.field} htmlFor={`${uid}-date`}>
              <span className={s.label}>{t('fieldDate')}</span>
              <input
                id={`${uid}-date`}
                className={s.input}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>

            <label className={s.field} htmlFor={`${uid}-reason`}>
              <span className={s.label}>{t('fieldReason')}</span>
              <select
                id={`${uid}-reason`}
                className={s.input}
                value={reason}
                onChange={(e) => setReason(e.target.value as DayOffReason)}
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(`reason.${r}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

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

          {/*
            REQ-1.1: một ngày tối đa một bản ghi, và POST là upsert. Nói trước cho
            người dùng biết chọn lại ngày đã nghỉ sẽ GHI ĐÈ lý do, chứ không tạo
            bản ghi thứ hai — nếu không họ sẽ tưởng thao tác bị mất.
          */}
          <p className={s.hint}>{t('upsertHint')}</p>

          <div className={s.actions}>
            <button className={s.submit} type="submit" disabled={pending}>
              {t('save')}
            </button>
            <button
              className={s.cancel}
              type="button"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              {t('cancel')}
            </button>
          </div>
        </form>
      ) : (
        <button className={s.addButton} type="button" onClick={() => openFor()}>
          {t('add')}
        </button>
      )}

      {items.length === 0 ? (
        <p className={s.empty}>{t('empty')}</p>
      ) : (
        <ul className={s.list}>
          {items.map((item) => (
            <li key={item.id} className={s.item}>
              <span className={s.tag}>{t(`reason.${item.reason}`)}</span>
              <div className={s.itemBody}>
                <span className={s.itemName}>{item.date}</span>
                {item.note ? <span className={s.itemMeta}>{item.note}</span> : null}
              </div>
              <div className={s.itemActions}>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => openFor(item)}
                  disabled={pending}
                >
                  {t('edit')}
                </button>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => remove(item.id)}
                  disabled={pending}
                >
                  {t('delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
