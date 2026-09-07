'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import {
  createEntry,
  deleteEntry,
  updateEntry,
  type ActionResult,
} from '@/app/[locale]/(app)/entries/actions'
import { deleteDayOff, saveDayOff } from '@/app/[locale]/(app)/day-offs/actions'
import { LinkPendingSwap } from '@/components/LinkPending'
import { ButtonSpinner } from '@/components/Spinner'
import { Link } from '@/i18n/navigation'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor } from '@/lib/entity-colors'
import type { DayOff, DayOffReason, Entry, WorkType, Workplace } from '@/lib/models'
import { EntryForm, type EntryFormValues } from './EntryForm'
import { WorkTypeBadge } from './WorkTypeBadge'
import s from './TimesheetPanel.module.css'

const REASONS: readonly DayOffReason[] = ['normal', 'sick', 'leave', 'holiday', 'other']

/**
 * Màn **Chấm công** — gộp `/entries` + `/day-offs` (yêu cầu 2026-07-30: ít màn
 * hình, mỗi màn thể hiện đầy đủ tính năng + số liệu liên quan).
 *
 * Ba điểm khác bản `/entries` cũ, đều có lý do:
 *
 * 1. **Liệt kê MỌI ngày của kỳ**, không chỉ ngày đã có bản ghi. Bản cũ nhóm theo
 *    ngày có entry, nên một ngày trống là **vô hình** — không có chỗ nào để bấm
 *    "chấm cho ngày này" hay "đánh dấu nghỉ". Người dùng phải mở form rồi tự chọn
 *    ngày, tức phải nhớ mình còn thiếu ngày nào.
 * 2. **Ngày nghỉ nằm ngay trên dòng ngày đó**, đánh dấu/bỏ đánh dấu tại chỗ —
 *    thay vì một trang riêng. Ngày nghỉ và bản ghi công **cùng tồn tại được**
 *    (đi làm bù nửa buổi, `day_off` REQ-5) nên đây là 2 thao tác trên cùng 1 dòng,
 *    không phải 2 nhánh loại trừ nhau.
 * 3. **Có bộ chọn kỳ** như Đối soát, dùng chung `?anchor=` — bản cũ tải toàn bộ
 *    entry của mọi thời điểm, càng dùng lâu càng nặng và càng khó tìm.
 */
export function TimesheetPanel({
  locale,
  days,
  workTypes,
  workplaces,
  prevHref,
  nextHref,
  periodLabel,
  lastUsedWorkplaceId,
}: {
  locale: string
  /** Mọi ngày của kỳ, mới nhất trước — server dựng để client không phải tính kỳ. */
  days: { date: string; entries: Entry[]; dayOff: DayOff | null }[]
  workTypes: WorkType[]
  /** Chỉ nơi còn hoạt động (`day_off`/P9 REQ-2.2 — nơi đã lưu trữ không gán mới). */
  workplaces: Workplace[]
  prevHref: string
  nextHref: string
  periodLabel: string
  lastUsedWorkplaceId: string | null
}) {
  const t = useTranslations('entries')
  const tList = useTranslations('entries.list')
  const tErrors = useTranslations('errors')
  const tDayOffs = useTranslations('dayOffs')
  const tTs = useTranslations('timesheet')

  /** `{date}` = thêm mới cho ngày đó; `{id}` = sửa bản ghi; `null` = đóng. */
  const [entryForm, setEntryForm] = useState<{ date: string } | { id: string } | null>(null)
  /** Ngày đang mở khối đánh dấu nghỉ. */
  const [dayOffFor, setDayOffFor] = useState<string | null>(null)
  const [reason, setReason] = useState<DayOffReason>('normal')
  const [error, setError] = useState<string | null>(null)
  /** Nút vừa bấm — để vòng quay chỉ hiện ở đúng nút đó, không hiện trên cả danh sách. */
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const workTypeById = new Map(workTypes.map((wt) => [wt.id, wt]))
  const workplaceById = new Map(workplaces.map((wp) => [wp.id, wp]))
  const allEntries = days.flatMap((d) => d.entries)

  function handleResult(result: ActionResult) {
    if (result.ok) {
      setEntryForm(null)
      setDayOffFor(null)
      setError(null)
      return
    }
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function submitEntry(values: EntryFormValues) {
    const payload = {
      date: values.date,
      work_type_id: values.work_type_id,
      hours: values.hours,
      ...(values.note.trim() ? { note: values.note.trim() } : {}),
      // Chuỗi rỗng → `null` (bỏ gán), KHÔNG bỏ field: không gửi field = giữ nguyên
      // giá trị cũ ở backend, nên chọn lại "Không gán" sẽ không có tác dụng gì.
      ...(workplaces.length > 0
        ? { workplace_id: values.workplace_id === '' ? null : values.workplace_id }
        : {}),
    }
    const editingId = entryForm && 'id' in entryForm ? entryForm.id : null
    setBusyKey('saveEntry')
    startTransition(async () => {
      handleResult(editingId ? await updateEntry(editingId, payload) : await createEntry(payload))
    })
  }

  function removeEntry(id: string) {
    if (!window.confirm(tList('confirmDelete'))) return
    setBusyKey(`deleteEntry:${id}`)
    startTransition(async () => handleResult(await deleteEntry(id)))
  }

  function markDayOff(date: string) {
    setBusyKey(`markDayOff:${date}`)
    startTransition(async () => handleResult(await saveDayOff({ date, reason })))
  }

  function unmarkDayOff(id: string) {
    if (!window.confirm(tDayOffs('deleteConfirm'))) return
    setBusyKey(`unmarkDayOff:${id}`)
    startTransition(async () => handleResult(await deleteDayOff(id)))
  }

  const editingEntry =
    entryForm && 'id' in entryForm ? allEntries.find((e) => e.id === entryForm.id) : undefined

  // Chưa có loại công thì không chấm được (backend validate `work_type_id`).
  if (workTypes.length === 0) {
    return (
      <div className={s.wrap}>
        <p className={s.empty}>{t('noWorkTypes')}</p>
        <Link className={s.addButton} href="/settings">
          {t('goToWorkTypes')}
        </Link>
      </div>
    )
  }

  const weekday = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { weekday: 'short' })

  return (
    <div className={s.wrap}>
      <header className={s.periodBar}>
        <Link className="pillbtn" href={prevHref} aria-label={tTs('prevPeriod')}>
          <LinkPendingSwap>‹</LinkPendingSwap>
        </Link>
        <span className={s.periodLabel}>{periodLabel}</span>
        <Link className="pillbtn" href={nextHref} aria-label={tTs('nextPeriod')}>
          <LinkPendingSwap>›</LinkPendingSwap>
        </Link>
      </header>

      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {entryForm ? (
        <div className={s.formCard}>
          <EntryForm
            key={'id' in entryForm ? entryForm.id : entryForm.date}
            existing={editingEntry}
            workTypes={workTypes}
            workplaces={workplaces}
            lastUsedWorkplaceId={lastUsedWorkplaceId}
            onSubmit={submitEntry}
            onCancel={() => {
              setEntryForm(null)
              setError(null)
            }}
            submitting={pending}
            saving={pending && busyKey === 'saveEntry'}
          />
        </div>
      ) : null}

      <ul className={s.dayList}>
        {days.map(({ date, entries, dayOff }) => (
          <li
            key={date}
            className={entries.length === 0 && !dayOff ? s.dayRowEmpty : s.dayRow}
          >
            <div className={s.dayHead}>
              <span className={s.dayDate}>
                {date.slice(8, 10)}/{date.slice(5, 7)}
                <span className={s.dayWeekday}>{weekday(date)}</span>
              </span>

              {dayOff ? (
                <button
                  className={s.dayOffTag}
                  type="button"
                  onClick={() => unmarkDayOff(dayOff.id)}
                  disabled={pending}
                  aria-busy={pending && busyKey === `unmarkDayOff:${dayOff.id}`}
                  title={tDayOffs('delete')}
                >
                  {pending && busyKey === `unmarkDayOff:${dayOff.id}` ? <ButtonSpinner /> : null}
                  {tDayOffs(`reason.${dayOff.reason}`)} ✕
                </button>
              ) : null}

              <div className={s.dayActions}>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => setEntryForm({ date })}
                  disabled={pending}
                >
                  {tTs('addEntry')}
                </button>
                {!dayOff ? (
                  <button
                    className={s.ghostBtn}
                    type="button"
                    onClick={() => setDayOffFor(dayOffFor === date ? null : date)}
                    disabled={pending}
                  >
                    {tTs('markDayOff')}
                  </button>
                ) : null}
              </div>
            </div>

            {dayOffFor === date ? (
              <div className={s.dayOffEditor}>
                <select
                  className={s.select}
                  value={reason}
                  onChange={(e) => setReason(e.target.value as DayOffReason)}
                  aria-label={tDayOffs('fieldReason')}
                >
                  {REASONS.map((r) => (
                    <option key={r} value={r}>
                      {tDayOffs(`reason.${r}`)}
                    </option>
                  ))}
                </select>
                <button
                  className={s.submit}
                  type="button"
                  onClick={() => markDayOff(date)}
                  disabled={pending}
                  aria-busy={pending && busyKey === `markDayOff:${date}`}
                >
                  {pending && busyKey === `markDayOff:${date}` ? <ButtonSpinner /> : null}
                  {tDayOffs('save')}
                </button>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => setDayOffFor(null)}
                  disabled={pending}
                >
                  {tDayOffs('cancel')}
                </button>
              </div>
            ) : null}

            {entries.length > 0 ? (
              <ul className={s.entryList}>
                {entries.map((entry) => {
                  const workType = workTypeById.get(entry.work_type_id)
                  const wp = entry.workplace_id ? workplaceById.get(entry.workplace_id) : undefined
                  return (
                    <li key={entry.id} className={s.entryRow}>
                      {workType ? (
                        <WorkTypeBadge
                          colorValue={workType.color_value}
                          iconCodePoint={workType.icon_code_point}
                          size={28}
                        />
                      ) : null}
                      <span
                        className={s.entryName}
                        style={workType ? { color: cssColor(workType.color_value) } : undefined}
                      >
                        {workType ? workType.name : tList('deletedWorkType')}
                      </span>
                      <span className={s.entryMeta}>
                        {entry.hours} {tList('hoursSuffix')}
                        {wp ? ` · ${wp.name}` : ''}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </span>
                      <span className={s.entryActions}>
                        <button
                          className={s.ghostBtn}
                          type="button"
                          onClick={() => setEntryForm({ id: entry.id })}
                          disabled={pending}
                        >
                          {tList('edit')}
                        </button>
                        <button
                          className={s.ghostBtn}
                          type="button"
                          onClick={() => removeEntry(entry.id)}
                          disabled={pending}
                          aria-busy={pending && busyKey === `deleteEntry:${entry.id}`}
                        >
                          {pending && busyKey === `deleteEntry:${entry.id}` ? (
                            <ButtonSpinner />
                          ) : null}
                          {tList('delete')}
                        </button>
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
