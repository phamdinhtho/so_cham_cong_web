'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { useRouter } from '@/i18n/navigation'
import {
  addHoliday,
  deleteHoliday,
  seedHolidays,
  updateHoliday,
  updateRestDays,
  type ActionResult,
  type SeedResult,
} from '@/app/[locale]/(app)/settings/org-calendar-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import {
  ISO_WEEKDAYS,
  normalizeRestDays,
  weekdayShortKey,
  type OrgCalendar,
  type OrgHoliday,
} from '@/lib/org-calendar'
import s from './OrgCalendarForm.module.css'

/**
 * O33 / `specs/org_work_calendar/` — card *"Lịch làm việc & ngày lễ"* ở `/settings`.
 *
 * Hai khối trong một card: **ngày nghỉ tuần** của tổ chức và **danh sách ngày lễ** của
 * một năm. Lịch do doanh nghiệp tự đặt (Gate 1): thêm ngày riêng, đổi tên, bật/tắt, xoá.
 *
 * ⚠️ Cảnh báo hiện **TRƯỚC** khi lưu nghỉ tuần (khuôn REQ-6 của org_pay_period) — vì
 * REQ-3.1 (công đã chấm giữ loại ngày cũ) đúng là điều người dùng dễ tưởng ngược.
 * Không `confirm()` của trình duyệt: không dịch được.
 *
 * Dữ liệu đến từ Server Component qua props; sau mỗi action trang revalidate và cha đổi
 * `key` ⇒ form nhận bản mới, draft nghỉ tuần reset. Không tự sync state với props.
 */
export function OrgCalendarForm({ initial, canEdit }: { initial: OrgCalendar; canEdit: boolean }) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  // `pending` dùng chung cho mọi nút trong card — khoá này nói ĐANG chạy việc nào.
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [restDays, setRestDays] = useState<number[]>(initial.weekly_rest_days)
  const [newDate, setNewDate] = useState('')
  const [newName, setNewName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const savedRest = normalizeRestDays(initial.weekly_rest_days)
  const draftRest = normalizeRestDays(restDays)
  const restDirty = savedRest.join(',') !== draftRest.join(',')
  const allOff = draftRest.length === 7

  function run(action: () => Promise<ActionResult>, onOk?: (r: ActionResult) => void) {
    setMessage(null)
    startTransition(async () => {
      const r = await action()
      if (!r.ok) setMessage(tErrors(errorMessageKeyForCode(r.errorCode)))
      else onOk?.(r)
    })
  }

  const years = [
    ...new Set([initial.year - 1, initial.year, initial.year + 1, ...initial.years_seedable]),
  ].sort((a, b) => a - b)
  const canSeed = initial.years_seedable.includes(initial.year)

  return (
    <div className={s.form}>
      <p className={s.title}>{t('calendarTitle')}</p>
      <p className={s.help}>{t('calendarHelp')}</p>

      <fieldset className={s.fieldset} disabled={!canEdit || pending}>
        <legend className={s.label}>{t('calendarRestDaysLabel')}</legend>
        <div className={s.days}>
          {ISO_WEEKDAYS.map((d) => (
            <label key={d} className={s.day}>
              <input
                type="checkbox"
                checked={draftRest.includes(d)}
                onChange={(e) =>
                  setRestDays(e.target.checked ? [...draftRest, d] : draftRest.filter((x) => x !== d))
                }
              />
              {t(weekdayShortKey(d))}
            </label>
          ))}
        </div>
      </fieldset>
      {allOff ? (
        <p className={s.warning}>{t('calendarRestDaysAllOff')}</p>
      ) : restDirty ? (
        <p className={s.warning}>{t('calendarRestDaysWarning')}</p>
      ) : null}
      {canEdit ? (
        <div className={s.actions}>
          <button
            type="button"
            className={s.submit}
            disabled={pending || !restDirty || allOff}
            aria-busy={pending && busyKey === 'rest'}
            onClick={() => {
              setBusyKey('rest')
              run(() => updateRestDays(draftRest), () => setMessage(t('calendarSaved')))
            }}
          >
            {pending && busyKey === 'rest' ? <ButtonSpinner /> : null}
            {pending && busyKey === 'rest' ? t('salarySaving') : t('salarySave')}
          </button>
        </div>
      ) : null}

      <div className={s.holidaysHead}>
        <p className={s.title}>{t('calendarHolidaysTitle', { year: initial.year })}</p>
        <label className={s.field} htmlFor={`${uid}-year`}>
          <span className={s.label}>{t('calendarYearLabel')}</span>
          <select
            id={`${uid}-year`}
            className={s.input}
            value={initial.year}
            disabled={pending}
            onChange={(e) => router.replace(`/settings?calendarYear=${e.target.value}`)}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!initial.has_holidays_in_year ? (
        <div className={s.warning}>
          <p className={s.noticeText}>{t('calendarNoHolidays', { year: initial.year })}</p>
          {canEdit ? (
            canSeed ? (
              <button
                type="button"
                className={s.submit}
                disabled={pending}
                aria-busy={pending && busyKey === 'seed'}
                onClick={() => {
                  setBusyKey('seed')
                  run(
                    () => seedHolidays(initial.year),
                    (r) => setMessage(t('calendarSeeded', { count: (r as SeedResult).seeded ?? 0 })),
                  )
                }}
              >
                {pending && busyKey === 'seed' ? <ButtonSpinner /> : null}
                {t('calendarSeed', { year: initial.year })}
              </button>
            ) : (
              <p className={s.noticeText}>{t('calendarSeedUnavailable')}</p>
            )
          ) : null}
        </div>
      ) : null}

      {initial.holidays.length > 0 ? (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{t('calendarColDate')}</th>
                <th scope="col">{t('calendarColName')}</th>
                <th scope="col">{t('calendarColEnabled')}</th>
                {canEdit ? <th scope="col" /> : null}
              </tr>
            </thead>
            <tbody>
              {initial.holidays.map((h) => (
                <tr key={h.id} className={h.enabled ? undefined : s.rowOff}>
                  <td>
                    {h.date}
                    <span className={s.source}>
                      {h.source === 'statutory' ? t('calendarSourceStatutory') : t('calendarSourceCustom')}
                    </span>
                  </td>
                  <td data-label={t('calendarColName')}>
                    {canEdit ? (
                      <HolidayNameInput
                        holiday={h}
                        disabled={pending}
                        onSave={(name) => {
                          setBusyKey(null)
                          run(() => updateHoliday(h.id, { name }))
                        }}
                      />
                    ) : (
                      h.name
                    )}
                  </td>
                  <td data-label={t('calendarColEnabled')}>
                    <input
                      type="checkbox"
                      checked={h.enabled}
                      disabled={!canEdit || pending}
                      aria-label={`${t('calendarColEnabled')} — ${h.name}`}
                      onChange={(e) => {
                        setBusyKey(null)
                        run(() => updateHoliday(h.id, { enabled: e.target.checked }))
                      }}
                    />
                  </td>
                  {canEdit ? (
                    <td>
                      {confirmDelete === h.id ? (
                        <span className={s.inline}>
                          {t('calendarDeleteConfirm')}
                          <button
                            type="button"
                            className={s.danger}
                            disabled={pending}
                            aria-busy={pending && busyKey === `delete:${h.id}`}
                            onClick={() => {
                              setBusyKey(`delete:${h.id}`)
                              run(() => deleteHoliday(h.id), () => setConfirmDelete(null))
                            }}
                          >
                            {pending && busyKey === `delete:${h.id}` ? <ButtonSpinner /> : null}
                            {t('calendarDelete')}
                          </button>
                          <button
                            type="button"
                            className={s.linkish}
                            disabled={pending}
                            onClick={() => setConfirmDelete(null)}
                          >
                            {t('cancel')}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={s.linkish}
                          disabled={pending}
                          onClick={() => setConfirmDelete(h.id)}
                        >
                          {t('calendarDelete')}
                        </button>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {canEdit ? (
        <form
          className={s.addRow}
          onSubmit={(e) => {
            e.preventDefault()
            const name = newName.trim()
            if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !name) return
            setBusyKey('add')
            run(
              () => addHoliday(newDate, name),
              () => {
                setNewDate('')
                setNewName('')
              },
            )
          }}
        >
          <label className={s.field} htmlFor={`${uid}-new-date`}>
            <span className={s.label}>{t('calendarColDate')}</span>
            <input
              id={`${uid}-new-date`}
              type="date"
              className={s.input}
              value={newDate}
              disabled={pending}
              onChange={(e) => setNewDate(e.target.value)}
            />
          </label>
          <label className={s.field} htmlFor={`${uid}-new-name`}>
            <span className={s.label}>{t('calendarAddHolidayName')}</span>
            <input
              id={`${uid}-new-name`}
              type="text"
              className={s.inputWide}
              maxLength={100}
              value={newName}
              disabled={pending}
              onChange={(e) => setNewName(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className={s.submit}
            disabled={pending || !newDate || !newName.trim()}
            aria-busy={pending && busyKey === 'add'}
          >
            {pending && busyKey === 'add' ? <ButtonSpinner /> : null}
            {t('calendarAddHoliday')}
          </button>
        </form>
      ) : null}

      {message ? (
        <p className={s.note} role="status">
          {message}
        </p>
      ) : null}
    </div>
  )
}

/** Tên lưu khi rời ô (blur) — cùng khuôn với dòng lương ở OrgSalaryModelPanel. */
function HolidayNameInput({
  holiday,
  disabled,
  onSave,
}: {
  holiday: OrgHoliday
  disabled: boolean
  onSave: (name: string) => void
}) {
  const [name, setName] = useState(holiday.name)
  return (
    <input
      type="text"
      className={s.inputWide}
      value={name}
      maxLength={100}
      disabled={disabled}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => {
        const v = name.trim()
        if (v && v !== holiday.name) onSave(v)
        else if (!v) setName(holiday.name)
      }}
    />
  )
}
