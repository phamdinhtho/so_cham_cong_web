'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { OrgMember } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgWorkplace } from '@/lib/org-workplaces'
import {
  addDays,
  isoWeekday,
  isRepeating,
  needsScopeChoice,
  shiftHoursCreatePayload,
  type Shift,
  type ShiftApplyTo,
  type ShiftAssignment,
} from '@/lib/org-shifts'
import {
  addShiftMember,
  createShift,
  deleteShift,
  removeShiftMember,
  updateShift,
  type ShiftInput,
} from './shift-actions'
import s from './ShiftDialog.module.css'

/** Thứ Hai bất kỳ — chỉ để in tên 7 thứ theo locale, không phải dữ liệu. */
const REFERENCE_MONDAY = '2026-09-21'

type ActionResult = { ok: boolean; errorCode?: string }

/**
 * Tạo / sửa **buổi ca** (O7 vòng 3 — `../../specs/org_shift_schedule/design.web.md`).
 *
 * 🔴 Ô "Lặp lại hàng tuần" mặc định KHÔNG tick (REQ-10); không tick thì không gửi
 * `repeat`. Buổi thuộc chuỗi thì sửa/xoá/thêm-gỡ người hỏi "chỉ buổi này / các buổi
 * sau" (REQ-11, 12) — riêng bật/tắt lặp và đổi thứ trong tuần vốn là "từ buổi này".
 */
export function ShiftDialog({
  date,
  shift,
  workTypes,
  workplaces,
  showBranches,
  members,
  assignments,
  canSetHours,
  onClose,
  onNotice,
}: {
  date: string
  /** `null` = tạo mới. */
  shift: Shift | null
  workTypes: OrgWorkType[]
  workplaces: OrgWorkplace[]
  showBranches: boolean
  /** Nhân sự đang hoạt động. */
  members: OrgMember[]
  /** Ca xếp của tuần — lọc theo `shift_id` để ra người trong buổi. */
  assignments: ShiftAssignment[]
  /** O23 VĐ-1 — Chủ luôn được; Quản lý tuỳ công tắc của tổ chức. */
  canSetHours: boolean
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const t = useTranslations('orgShifts')
  const tErrors = useTranslations('errors')
  const locale = useLocale()
  const formId = useId()
  const [pending, startTransition] = useTransition()

  const activeWorkTypes = workTypes.filter((w) => !w.is_archived || w.id === shift?.work_type_id)
  const [workTypeId, setWorkTypeId] = useState(shift?.work_type_id ?? activeWorkTypes[0]?.id ?? '')
  const [shiftDate, setShiftDate] = useState(shift?.date ?? date)
  const [workplaceId, setWorkplaceId] = useState(shift?.workplace_id ?? '')
  const [capacity, setCapacity] = useState(shift?.capacity != null ? String(shift.capacity) : '')
  const [open, setOpen] = useState(shift?.open_for_registration ?? false)
  const [repeatOn, setRepeatOn] = useState(shift ? isRepeating(shift) : false)
  const [weekdays, setWeekdays] = useState<number[]>(shift?.repeat?.weekdays ?? [isoWeekday(shift?.date ?? date)])
  const [endDate, setEndDate] = useState(shift?.repeat?.end_date ?? '')
  const [note, setNote] = useState(shift?.note ?? '')
  const [startTime, setStartTime] = useState(shift?.start_time ?? '')
  const [endTime, setEndTime] = useState(shift?.end_time ?? '')
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [errorKey, setErrorKey] = useState<string | null>(null)
  /** Thao tác đang chờ người dùng chọn phạm vi. */
  const [askScope, setAskScope] = useState<((applyTo: ShiftApplyTo) => void) | null>(null)

  const capacityNumber = capacity.trim() === '' ? null : Number.parseInt(capacity, 10)
  // O7 vòng 4 — hai ô giờ đi cùng nhau; bỏ trống cả hai = theo khung giờ mẫu ca.
  const hoursHalfFilled = (startTime === '') !== (endTime === '')
  const currentWorkType = workTypes.find((w) => w.id === workTypeId)
  const capacityInvalid = capacityNumber !== null && (!Number.isInteger(capacityNumber) || capacityNumber < 1)
  const inShift = shift ? assignments.filter((a) => a.shift_id === shift.id) : []
  const inShiftIds = new Set(inShift.map((a) => a.member_id))
  const membersById = new Map(members.map((m) => [m.id, m]))

  const weekdayName = (iso: number) =>
    new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(`${addDays(REFERENCE_MONDAY, iso - 1)}T00:00:00Z`),
    )

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    setErrorKey(null)
    startTransition(async () => {
      const result = await action()
      if (!result.ok) {
        setErrorKey(errorMessageKeyForCode(result.errorCode))
        return
      }
      after?.()
    })
  }

  /** Buổi lặp thì hỏi phạm vi trước; buổi thường thì chạy ngay với `this`. */
  function withScope(action: (applyTo: ShiftApplyTo) => void) {
    if (needsScopeChoice(shift)) setAskScope(() => action)
    else action('this')
  }

  function toggleWeekday(day: number) {
    setWeekdays((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort((a, b) => a - b),
    )
  }

  function repeatPayload() {
    return { weekdays, end_date: endDate || null }
  }

  function save() {
    if (hoursHalfFilled) {
      setErrorKey(errorMessageKeyForCode('WEB_SHIFT_HOURS_PAIR'))
      return
    }
    if (!workTypeId) {
      setErrorKey(errorMessageKeyForCode('WEB_SHIFT_WORK_TYPE_REQUIRED'))
      return
    }
    if (capacityInvalid) {
      setErrorKey(errorMessageKeyForCode('WEB_SHIFT_CAPACITY_INVALID'))
      return
    }
    if (repeatOn && weekdays.length === 0) {
      setErrorKey(errorMessageKeyForCode('WEB_SHIFT_REPEAT_NO_DAY'))
      return
    }
    const openValue = open && capacityNumber !== null

    if (!shift) {
      const input: ShiftInput = {
        work_type_id: workTypeId,
        date: shiftDate,
        workplace_id: workplaceId || null,
        capacity: capacityNumber,
        open_for_registration: openValue,
        note: note.trim() || null,
        // Hai ô đi cùng nhau — `hoursHalfFilled` đã chặn nửa vời ở trên.
        ...shiftHoursCreatePayload(startTime, endTime),
        member_ids: memberIds,
        ...(repeatOn && { repeat: repeatPayload() }),
      }
      run(
        async () => {
          const result = await createShift(input)
          if (result.ok && repeatOn) {
            onNotice(
              [
                t('createdCount', { count: result.created ?? 0 }),
                result.skipped ? t('createdSkipped', { count: result.skipped }) : '',
              ]
                .filter(Boolean)
                .join(' '),
            )
          }
          return result
        },
        onClose,
      )
      return
    }

    const fields = {
      ...(workTypeId !== shift.work_type_id && { work_type_id: workTypeId }),
      ...((workplaceId || null) !== shift.workplace_id && { workplace_id: workplaceId || null }),
      ...(capacityNumber !== shift.capacity && { capacity: capacityNumber }),
      ...(openValue !== shift.open_for_registration && { open_for_registration: openValue }),
      ...((note.trim() || null) !== shift.note && { note: note.trim() || null }),
      ...((startTime || null) !== shift.start_time && { start_time: startTime || null }),
      ...((endTime || null) !== shift.end_time && { end_time: endTime || null }),
    }
    const wasRepeating = isRepeating(shift)

    if (wasRepeating && !repeatOn) {
      // Tắt lặp vốn là "từ buổi này" — không hỏi phạm vi, chỉ nói rõ hệ quả.
      const shown = `${shift.date.slice(8, 10)}/${shift.date.slice(5, 7)}/${shift.date.slice(0, 4)}`
      if (!window.confirm(t('repeatOffConfirm', { date: shown }))) return
      run(() => updateShift(shift.id, { apply_to: 'following', repeat: null, ...fields }), onClose)
      return
    }
    if (repeatOn) {
      const before = shift.repeat
      const patternChanged =
        !wasRepeating ||
        JSON.stringify(before?.weekdays ?? []) !== JSON.stringify(weekdays) ||
        (before?.end_date ?? '') !== endDate
      if (patternChanged) {
        run(() => updateShift(shift.id, { apply_to: 'following', repeat: repeatPayload(), ...fields }), onClose)
        return
      }
    }
    if (Object.keys(fields).length === 0) {
      onClose()
      return
    }
    withScope((applyTo) => run(() => updateShift(shift.id, { apply_to: applyTo, ...fields }), onClose))
  }

  function remove() {
    if (!shift) return
    if (!needsScopeChoice(shift) && !window.confirm(t('deleteConfirm'))) return
    withScope((applyTo) => run(() => deleteShift(shift.id, applyTo), onClose))
  }

  function addPerson(memberId: string) {
    if (!shift || !memberId) return
    withScope((applyTo) => run(() => addShiftMember(shift.id, memberId, applyTo)))
  }

  function removePerson(memberId: string) {
    if (!shift) return
    withScope((applyTo) => run(() => removeShiftMember(shift.id, memberId, applyTo)))
  }

  const title = shift ? t('editShift') : t('createShift')

  return (
    <div className={s.backdrop} role="presentation" onClick={pending ? undefined : onClose}>
      <div
        className={s.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${formId}-title`}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={`${formId}-title`} className={s.title}>
          {title}
        </h2>

        {askScope ? (
          <div className={s.scope}>
            <p className={s.scopeTitle}>{t('scopeTitle')}</p>
            <div className={s.actions}>
              <button
                type="button"
                className={s.primary}
                disabled={pending}
                onClick={() => {
                  const action = askScope
                  setAskScope(null)
                  action('this')
                }}
              >
                {t('scopeThis')}
              </button>
              <button
                type="button"
                className={s.secondary}
                disabled={pending}
                onClick={() => {
                  const action = askScope
                  setAskScope(null)
                  action('following')
                }}
              >
                {t('scopeFollowing')}
              </button>
              <button type="button" className={s.ghost} onClick={() => setAskScope(null)}>
                {t('cancel')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className={s.grid}>
              <label htmlFor={`${formId}-wt`}>{t('fieldShift')}</label>
              <select id={`${formId}-wt`} value={workTypeId} onChange={(e) => setWorkTypeId(e.target.value)}>
                {activeWorkTypes.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>

              <label htmlFor={`${formId}-date`}>{t('fieldDate')}</label>
              <input
                id={`${formId}-date`}
                type="date"
                value={shiftDate}
                disabled={Boolean(shift)}
                onChange={(e) => {
                  setShiftDate(e.target.value)
                  if (!repeatOn && e.target.value) setWeekdays([isoWeekday(e.target.value)])
                }}
              />

              {showBranches && (
                <>
                  <label htmlFor={`${formId}-wp`}>{t('fieldBranch')}</label>
                  <select id={`${formId}-wp`} value={workplaceId} onChange={(e) => setWorkplaceId(e.target.value)}>
                    <option value="">{t('branchNone')}</option>
                    {workplaces
                      .filter((w) => !w.is_archived)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                  </select>
                </>
              )}

              <label htmlFor={`${formId}-cap`}>{t('fieldCapacity')}</label>
              <input
                id={`${formId}-cap`}
                type="number"
                min={1}
                inputMode="numeric"
                placeholder={t('capacityHint')}
                value={capacity}
                aria-invalid={capacityInvalid || undefined}
                onChange={(e) => setCapacity(e.target.value)}
              />

              <label htmlFor={`${formId}-start`}>{t('fieldStartTime')}</label>
              <input
                id={`${formId}-start`}
                type="time"
                value={startTime}
                readOnly={!canSetHours}
                aria-invalid={hoursHalfFilled || undefined}
                onChange={(e) => setStartTime(e.target.value)}
              />

              <label htmlFor={`${formId}-end`}>{t('fieldEndTime')}</label>
              <input
                id={`${formId}-end`}
                type="time"
                value={endTime}
                readOnly={!canSetHours}
                aria-invalid={hoursHalfFilled || undefined}
                onChange={(e) => setEndTime(e.target.value)}
              />

              <label htmlFor={`${formId}-note`}>{t('fieldNote')}</label>
              <input
                id={`${formId}-note`}
                type="text"
                maxLength={255}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <label className={s.check}>
              <input
                type="checkbox"
                checked={open && capacityNumber !== null}
                disabled={capacityNumber === null}
                onChange={(e) => setOpen(e.target.checked)}
              />
              {t('fieldOpen')}
            </label>
            {capacityNumber === null && <p className={s.hint}>{t('openNeedsCapacity')}</p>}
            <p className={s.hint}>
              {!canSetHours
                ? t('hoursLocked')
                : currentWorkType?.shift_start && currentWorkType?.shift_end
                  ? t('hoursFromWorkType', {
                      start: currentWorkType.shift_start,
                      end: currentWorkType.shift_end,
                    })
                  : t('hoursEmptyNoWorkTypeWindow')}
            </p>

            <label className={s.check}>
              <input type="checkbox" checked={repeatOn} onChange={(e) => setRepeatOn(e.target.checked)} />
              {t('repeatWeekly')}
            </label>
            {repeatOn && (
              <div className={s.repeat}>
                <div className={s.weekdays} role="group" aria-label={t('repeatDays')}>
                  {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={weekdays.includes(day)}
                      className={weekdays.includes(day) ? s.dayOn : s.day}
                      onClick={() => toggleWeekday(day)}
                    >
                      {weekdayName(day)}
                    </button>
                  ))}
                </div>
                <label htmlFor={`${formId}-end`}>{t('repeatEnd')}</label>
                <input
                  id={`${formId}-end`}
                  type="date"
                  min={shiftDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
                <p className={s.hint}>{t('repeatEndHint')}</p>
              </div>
            )}

            <fieldset className={s.people}>
              <legend>{t('fieldPeople')}</legend>
              <p className={s.hint}>{t('peopleOptional')}</p>
              {shift ? (
                <>
                  <ul className={s.peopleList}>
                    {inShift.map((a) => (
                      <li key={a.id}>
                        {membersById.get(a.member_id)?.display_name ?? '?'}
                        <button
                          type="button"
                          aria-label={t('remove')}
                          disabled={pending}
                          onClick={() => removePerson(a.member_id)}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                  <select
                    value=""
                    disabled={pending}
                    aria-label={t('addPerson')}
                    onChange={(e) => addPerson(e.target.value)}
                  >
                    <option value="">{t('addPerson')}</option>
                    {members
                      .filter((m) => !inShiftIds.has(m.id))
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.display_name}
                        </option>
                      ))}
                  </select>
                </>
              ) : (
                <div className={s.memberChecks}>
                  {members.map((m) => (
                    <label key={m.id} className={s.check}>
                      <input
                        type="checkbox"
                        checked={memberIds.includes(m.id)}
                        onChange={(e) =>
                          setMemberIds((current) =>
                            e.target.checked ? [...current, m.id] : current.filter((id) => id !== m.id),
                          )
                        }
                      />
                      {m.display_name}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            {errorKey && (
              <p className={s.error} role="alert">
                {tErrors(errorKey)}
              </p>
            )}

            <div className={s.actions}>
              <button type="button" className={s.primary} disabled={pending} aria-busy={pending} onClick={save}>
                {pending ? <ButtonSpinner /> : null}
                {t('save')}
              </button>
              <button type="button" className={s.ghost} disabled={pending} onClick={onClose}>
                {t('cancel')}
              </button>
              {shift && (
                <button type="button" className={s.danger} disabled={pending} onClick={remove}>
                  {t('deleteShift')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Hỏi phạm vi cho một thao tác trên buổi thuộc chuỗi lặp, đứng riêng — dùng từ chip ✕
 * trên bảng tuần. "Chỉ buổi này" là nút chính (VĐ-3).
 */
export function ScopeChoiceDialog({
  onChoose,
  onCancel,
}: {
  onChoose: (applyTo: ShiftApplyTo) => void
  onCancel: () => void
}) {
  const t = useTranslations('orgShifts')
  const titleId = useId()
  return (
    <div className={s.backdrop} role="presentation" onClick={onCancel}>
      <div
        className={s.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <p id={titleId} className={s.scopeTitle}>
          {t('scopeTitle')}
        </p>
        <div className={s.actions}>
          <button type="button" className={s.primary} onClick={() => onChoose('this')}>
            {t('scopeThis')}
          </button>
          <button type="button" className={s.secondary} onClick={() => onChoose('following')}>
            {t('scopeFollowing')}
          </button>
          <button type="button" className={s.ghost} onClick={onCancel}>
            {t('cancel')}
          </button>
        </div>
      </div>
    </div>
  )
}
