'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { Link, useRouter } from '@/i18n/navigation'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor } from '@/lib/entity-colors'
import type { OrgMember, OrgRole } from '@/lib/org'
import { argbToNumber, type OrgWorkType } from '@/lib/org-catalog'
import {
  addDays,
  isRepeating,
  shiftHours,
  needsScopeChoice,
  shiftStaffing,
  weekDates,
  type ReconcileEntry,
  type Shift,
  type ShiftApplyTo,
  type ShiftAssignment,
  type ShiftOpening,
  type ShiftSwap,
} from '@/lib/org-shifts'
import type { OrgWorkplace } from '@/lib/org-workplaces'
import {
  confirmShift,
  copyWeek,
  createShiftAssignment,
  createShiftOpening,
  deleteShiftAssignment,
  deleteShiftOpening,
  registerShift,
  removeShiftMember,
  requestSwap,
  updateShiftOpening,
} from './shift-actions'
import { ScopeChoiceDialog, ShiftDialog } from './ShiftDialog'
import s from './shifts.module.css'

/**
 * Ma trận **nhân sự × 7 ngày** của một tuần (O7 REQ-1, REQ-2).
 *
 * Ô = chip các ca đã xếp (màu loại công, ✕ xoá — không lý do, REQ-1.2) +
 * select ＋ inline cho vai được ghi. Điều hướng tuần qua `?week=` bằng
 * `Link` — server refetch, không state tuần ở client (một nguồn sự thật).
 *
 * `assignments`/`members` LUÔN từ props (Server Component truyền xuống):
 * sau mỗi action, `revalidatePath` render lại và props tự mới — khuôn
 * `OrgWorkplaceManager`.
 */
export function OrgShiftMatrix({
  weekStart,
  members,
  workTypes,
  assignments,
  openings,
  swaps,
  today,
  canWrite,
  viewerRole,
  myMemberId,
  shifts,
  workplaces,
  showBranches,
  staffingEntries,
  canSetHours,
}: {
  weekStart: string
  /** O23 VĐ-1 — Chủ luôn được đặt giờ ca; Quản lý tuỳ công tắc của tổ chức. */
  canSetHours: boolean
  members: OrgMember[]
  workTypes: OrgWorkType[]
  assignments: ShiftAssignment[]
  /** Vòng 2 (REQ-6 → 8) — suất ca mở của tuần; mọi vai thấy nguyên vẹn. */
  openings: ShiftOpening[]
  /** Vòng 3 — đề nghị đổi ca CÒN SỐNG (page lọc `activeSwaps`), cho viền "đang nhường". */
  swaps: ShiftSwap[]
  /** `yyyy-MM-dd` hôm nay theo server (giờ VN) — nút chip chỉ hiện khi ngày ≥ hôm nay. */
  today: string
  canWrite: boolean
  viewerRole: OrgRole
  /** `organization_members.id` của người xem — cho nút Đăng ký/Rút. */
  myMemberId: string | null
  /**
   * O7 vòng 3 — buổi ca của tuần. `null` = backend chưa có `/shifts` (web lên production
   * trước backend) ⇒ giữ nguyên giao diện vòng 2.
   */
  shifts: Shift[] | null
  workplaces: OrgWorkplace[]
  showBranches: boolean
  /** Bản ghi công của tuần cho "đã chấm / cần" — `null` = vai không đọc được cả đội. */
  staffingEntries: ReconcileEntry[] | null
}) {
  const t = useTranslations('orgShifts')
  const tErrors = useTranslations('errors')
  const locale = useLocale()
  const router = useRouter()

  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  /** Ô đang chờ server — `${memberId}|${date}`, khoá đúng ô đó. */
  const [busyCell, setBusyCell] = useState<string | null>(null)
  /** Ô đang mở select thêm ca. */
  const [adding, setAdding] = useState<string | null>(null)
  const [copying, setCopying] = useState(false)
  /** Vòng 3 — hộp thoại tạo (shift null) / sửa buổi ca. */
  const [editing, setEditing] = useState<{ date: string; shift: Shift | null } | null>(null)
  /** Vòng 3 — người thuộc buổi lặp đang chờ chọn phạm vi trước khi gỡ. */
  const [removingFromSeries, setRemovingFromSeries] = useState<ShiftAssignment | null>(null)
  const [, startTransition] = useTransition()

  const days = weekDates(weekStart)
  const workTypesById = new Map(workTypes.map((w) => [w.id, w]))
  const activeWorkTypes = workTypes.filter((w) => !w.is_archived)

  const byCell = new Map<string, ShiftAssignment[]>()
  for (const a of assignments) {
    const key = `${a.member_id}|${a.date}`
    const list = byCell.get(key)
    if (list) list.push(a)
    else byCell.set(key, [a])
  }

  const openingsByDate = new Map<string, ShiftOpening[]>()
  for (const o of openings) {
    const list = openingsByDate.get(o.date)
    if (list) list.push(o)
    else openingsByDate.set(o.date, [o])
  }

  const shiftsById = new Map((shifts ?? []).map((sh) => [sh.id, sh]))
  const shiftsByDate = new Map<string, Shift[]>()
  for (const sh of shifts ?? []) {
    const list = shiftsByDate.get(sh.date)
    if (list) list.push(sh)
    else shiftsByDate.set(sh.date, [sh])
  }
  const workplaceNames = new Map(workplaces.map((w) => [w.id, w.name]))

  // Vòng 3 — ca đang có đề nghị nhường (partial unique: tối đa 1 đề nghị sống/ca).
  const swappingAssignments = new Set(swaps.map((sw) => sw.shift_assignment_id))

  /** Ca xếp CỦA MÌNH đúng (ca, ngày) — quyết định nút Đăng ký vs Rút. */
  function myAssignmentFor(opening: ShiftOpening): ShiftAssignment | undefined {
    if (!myMemberId) return undefined
    return assignments.find(
      (a) =>
        a.member_id === myMemberId &&
        a.work_type_id === opening.work_type_id &&
        a.date === opening.date,
    )
  }

  function openingAction(run: () => Promise<{ ok: boolean; errorCode?: string }>) {
    setErrorKey(null)
    setNotice(null)
    startTransition(async () => {
      const result = await run()
      if (!result.ok) setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  /** Mở suất cho một ngày: chọn ca qua select, số chỗ qua prompt. */
  function openShift(date: string, workTypeId: string) {
    const raw = window.prompt(t('capacityPrompt'), '2')
    if (raw == null) return
    const capacity = Number.parseInt(raw, 10)
    if (!Number.isInteger(capacity) || capacity < 1) {
      setErrorKey(errorMessageKeyForCode('WEB_SHIFT_CAPACITY_INVALID'))
      return
    }
    openingAction(() => createShiftOpening({ work_type_id: workTypeId, date, capacity }))
  }

  function editOpening(opening: ShiftOpening) {
    const raw = window.prompt(t('capacityPrompt'), String(opening.capacity))
    if (raw == null) return
    const capacity = Number.parseInt(raw, 10)
    if (!Number.isInteger(capacity) || capacity < 1) {
      setErrorKey(errorMessageKeyForCode('WEB_SHIFT_CAPACITY_INVALID'))
      return
    }
    openingAction(() => updateShiftOpening(opening.id, { capacity }))
  }

  // Nhân sự trên web vẫn mở được trang (đọc ca của mình) — nhưng bảng đầy
  // hàng trống của đồng nghiệp thì gây hiểu lầm "không ai được xếp". Thu về
  // các hàng CÓ ca + ghi chú giải thích.
  const visibleMembers =
    viewerRole === 'MEMBER'
      ? members.filter((m) => days.some((d) => byCell.has(`${m.id}|${d}`)))
      : members

  function create(memberId: string, workTypeId: string, date: string) {
    setErrorKey(null)
    setNotice(null)
    setBusyCell(`${memberId}|${date}`)
    startTransition(async () => {
      const result = await createShiftAssignment({
        member_id: memberId,
        work_type_id: workTypeId,
        date,
      })
      setBusyCell(null)
      setAdding(null)
      if (!result.ok) setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  function remove(assignment: ShiftAssignment, applyTo?: ShiftApplyTo) {
    // Vòng 3 — người thuộc buổi lặp: hỏi phạm vi trước (REQ-11).
    const owner = assignment.shift_id ? shiftsById.get(assignment.shift_id) : undefined
    if (owner && needsScopeChoice(owner) && !applyTo) {
      setRemovingFromSeries(assignment)
      return
    }
    setErrorKey(null)
    setNotice(null)
    setBusyCell(`${assignment.member_id}|${assignment.date}`)
    startTransition(async () => {
      const result =
        owner && applyTo
          ? await removeShiftMember(owner.id, assignment.member_id, applyTo)
          : await deleteShiftAssignment(assignment.id)
      setBusyCell(null)
      if (!result.ok) setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  /** Vòng 3 — Xác nhận / Nhường ca trên chip của chính mình, khoá đúng ô đó. */
  function chipAction(cellKey: string, run: () => Promise<{ ok: boolean; errorCode?: string }>) {
    setErrorKey(null)
    setNotice(null)
    setBusyCell(cellKey)
    startTransition(async () => {
      const result = await run()
      setBusyCell(null)
      if (!result.ok) setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  function copyPreviousWeek() {
    if (!window.confirm(t('copyConfirm', { from: addDays(weekStart, -7), to: weekStart })))
      return
    setErrorKey(null)
    setNotice(null)
    setCopying(true)
    startTransition(async () => {
      const result = await copyWeek({
        source_week_start: addDays(weekStart, -7),
        target_week_start: weekStart,
      })
      setCopying(false)
      if (!result.ok) {
        setErrorKey(errorMessageKeyForCode(result.errorCode))
        return
      }
      setNotice(
        [
          t('copyResult', { copied: result.copied ?? 0, skipped: result.skipped ?? 0 }),
          result.skippedRecurring ? t('copySkippedRecurring', { count: result.skippedRecurring }) : '',
        ]
          .filter(Boolean)
          .join(' '),
      )
    })
  }

  /**
   * Vòng 3 — dải "Ca trên lịch" thay hàng "Ca đang mở": buổi ca thuộc về NGÀY, có trước
   * người. Đăng ký/Rút giữ đúng hành vi vòng 2 (buổi mở = suất cũ, cùng id).
   */
  function renderShiftRow() {
    return (
      <tr className={s.openingRow}>
        <td className={s.nameCol}>{t('shiftsRow')}</td>
        {days.map((date) => {
          const dayShifts = shiftsByDate.get(date) ?? []
          return (
            <td key={date} className={s.cell}>
              {dayShifts.map((shift) => {
                const wt = workTypesById.get(shift.work_type_id)
                const mine = myMemberId
                  ? assignments.find((a) => a.shift_id === shift.id && a.member_id === myMemberId)
                  : undefined
                const full = shift.capacity != null && shift.assigned_count >= shift.capacity
                const staffed =
                  staffingEntries && shift.capacity != null && date <= today
                    ? shiftStaffing(
                        {
                          id: shift.id,
                          date: shift.date,
                          workTypeId: shift.work_type_id,
                          workplaceId: shift.workplace_id,
                        },
                        staffingEntries,
                      )
                    : null
                return (
                  <span
                    key={shift.id}
                    className={`${s.chip} ${s.shiftCard}`}
                    style={{ borderColor: wt ? cssColor(argbToNumber(wt.color_value)) : undefined }}
                  >
                    <span className={s.shiftName}>
                      {wt?.name ?? '?'}
                      {isRepeating(shift) && (
                        <span className={s.repeatMark} title={t('repeatTag')} aria-label={t('repeatTag')}>
                          ↻
                        </span>
                      )}
                    </span>
                    <span className={s.shiftMeta}>
                      {shiftHours(shift, workTypesById.get(shift.work_type_id)) &&
                        `${shiftHours(shift, workTypesById.get(shift.work_type_id))} · `}
                      {shift.capacity != null
                        ? `${shift.assigned_count}/${shift.capacity}`
                        : t('peopleCount', { count: shift.assigned_count })}
                      {showBranches && shift.workplace_id && ` · ${workplaceNames.get(shift.workplace_id) ?? ''}`}
                      {staffed != null && ` · ${t('staffing', { worked: staffed, capacity: shift.capacity ?? 0 })}`}
                    </span>
                    {shift.open_for_registration &&
                      (mine ? (
                        <button
                          type="button"
                          className={s.registerBtn}
                          onClick={() => openingAction(() => deleteShiftAssignment(mine.id))}
                        >
                          {t('withdraw')}
                        </button>
                      ) : full ? (
                        <span className={s.fullTag}>{t('full')}</span>
                      ) : (
                        <button
                          type="button"
                          className={s.registerBtn}
                          onClick={() => openingAction(() => registerShift(shift.id))}
                        >
                          {t('register')}
                        </button>
                      ))}
                    {canWrite && (
                      <button
                        type="button"
                        aria-label={t('editShift')}
                        title={t('editShift')}
                        onClick={() => setEditing({ date, shift })}
                      >
                        ✎
                      </button>
                    )}
                  </span>
                )
              })}
              {canWrite && (
                <button
                  type="button"
                  className={s.add}
                  aria-label={t('createShift')}
                  title={t('createShift')}
                  onClick={() => setEditing({ date, shift: null })}
                >
                  ＋
                </button>
              )}
            </td>
          )
        })}
      </tr>
    )
  }

  const weekdayLabel = (iso: string) =>
    new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${iso}T00:00:00Z`))

  return (
    <div>
      <div className={s.toolbar}>
        <nav className={s.weekNav} aria-label={t('weekNav')}>
          <Link href={`/org/shifts?week=${addDays(weekStart, -7)}`}>‹ {t('prevWeek')}</Link>
          <Link href="/org/shifts">{t('thisWeek')}</Link>
          <Link href={`/org/shifts?week=${addDays(weekStart, 7)}`}>{t('nextWeek')} ›</Link>
        </nav>
        {canWrite && (
          <button type="button" onClick={copyPreviousWeek} disabled={copying} aria-busy={copying}>
            {copying ? <ButtonSpinner /> : null}
            {t('copyWeek')}
          </button>
        )}
      </div>

      {errorKey && (
        <p className={s.error} role="alert">
          {tErrors(errorKey)}
        </p>
      )}
      {notice && <p className={s.notice}>{notice}</p>}
      {viewerRole === 'MEMBER' && <p className={s.hint}>{t('memberScopeHint')}</p>}

      <div className={s.tableScroll}>
        <table className={s.table}>
          <thead>
            <tr>
              <th className={s.nameCol}>{t('memberCol')}</th>
              {days.map((d) => (
                <th key={d}>{weekdayLabel(d)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/*
              Vòng 2 (REQ-6 → 8) — hàng "Ca đang mở" TRÊN các hàng nhân sự:
              suất thuộc về NGÀY, không thuộc ai. Mọi vai thấy + Đăng ký/Rút;
              mở/sửa chỗ/đóng chỉ vai được ghi.
            */}
            {shifts !== null ? (
              renderShiftRow()
            ) : (
            <tr className={s.openingRow}>
              <td className={s.nameCol}>{t('openingsRow')}</td>
              {days.map((date) => {
                const dayOpenings = openingsByDate.get(date) ?? []
                const openedIds = new Set(dayOpenings.map((o) => o.work_type_id))
                const openable = activeWorkTypes.filter((w) => !openedIds.has(w.id))
                const addKey = `open|${date}`
                return (
                  <td key={date} className={s.cell}>
                    {dayOpenings.map((opening) => {
                      const wt = workTypesById.get(opening.work_type_id)
                      const mine = myAssignmentFor(opening)
                      const full = opening.registered_count >= opening.capacity
                      return (
                        <span
                          key={opening.id}
                          className={s.chip}
                          style={{
                            borderColor: wt ? cssColor(argbToNumber(wt.color_value)) : undefined,
                          }}
                        >
                          {canWrite ? (
                            <button
                              type="button"
                              className={s.openingLabel}
                              title={t('editCapacity')}
                              onClick={() => editOpening(opening)}
                            >
                              {wt?.name ?? '?'} {opening.registered_count}/{opening.capacity}
                            </button>
                          ) : (
                            <>
                              {wt?.name ?? '?'} {opening.registered_count}/{opening.capacity}
                            </>
                          )}
                          {mine ? (
                            <button
                              type="button"
                              className={s.registerBtn}
                              onClick={() =>
                                openingAction(() => deleteShiftAssignment(mine.id))
                              }
                            >
                              {t('withdraw')}
                            </button>
                          ) : full ? (
                            <span className={s.fullTag}>{t('full')}</span>
                          ) : (
                            <button
                              type="button"
                              className={s.registerBtn}
                              onClick={() => openingAction(() => registerShift(opening.id))}
                            >
                              {t('register')}
                            </button>
                          )}
                          {canWrite && (
                            <button
                              type="button"
                              aria-label={t('closeOpening')}
                              title={t('closeOpening')}
                              onClick={() =>
                                openingAction(() => deleteShiftOpening(opening.id))
                              }
                            >
                              ×
                            </button>
                          )}
                        </span>
                      )
                    })}
                    {canWrite &&
                      openable.length > 0 &&
                      (adding === addKey ? (
                        <select
                          className={s.picker}
                          autoFocus
                          defaultValue=""
                          onBlur={() => setAdding(null)}
                          onChange={(event) => {
                            if (event.target.value) {
                              setAdding(null)
                              openShift(date, event.target.value)
                            }
                          }}
                        >
                          <option value="" disabled>
                            {t('pickShift')}
                          </option>
                          {openable.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <button
                          type="button"
                          className={s.add}
                          aria-label={t('openShift')}
                          title={t('openShift')}
                          onClick={() => setAdding(addKey)}
                        >
                          ＋
                        </button>
                      ))}
                  </td>
                )
              })}
            </tr>
            )}
            {visibleMembers.map((member) => (
              <tr key={member.id}>
                <td className={s.nameCol}>{member.display_name}</td>
                {days.map((date) => {
                  const cellKey = `${member.id}|${date}`
                  const cell = byCell.get(cellKey) ?? []
                  const assignedIds = new Set(cell.map((a) => a.work_type_id))
                  const addable = activeWorkTypes.filter((w) => !assignedIds.has(w.id))
                  const busy = busyCell === cellKey
                  return (
                    <td key={date} className={s.cell}>
                      {cell.map((a) => {
                        const wt = workTypesById.get(a.work_type_id)
                        // Vòng 3 (REQ-4.1) — ký hiệu xác nhận + trạng thái nhường.
                        const swapping = swappingAssignments.has(a.id)
                        const confirmed = Boolean(a.confirmed_at)
                        const own = myMemberId !== null && a.member_id === myMemberId
                        const actionable = own && a.date >= today
                        return (
                          <span
                            key={a.id}
                            className={swapping ? `${s.chip} ${s.chipSwapping}` : s.chip}
                            style={{
                              borderColor: wt ? cssColor(argbToNumber(wt.color_value)) : undefined,
                            }}
                          >
                            {member.has_account && (
                              <span
                                className={confirmed ? s.confirmMark : s.unconfirmedMark}
                                title={t(confirmed ? 'confirmedMark' : 'unconfirmedMark')}
                                aria-label={t(confirmed ? 'confirmedMark' : 'unconfirmedMark')}
                              >
                                {confirmed ? '✓' : '○'}
                              </span>
                            )}
                            {wt?.name ?? '?'}
                            {swapping && <span className={s.swapTag}>{t('swappingTag')}</span>}
                            {actionable && !confirmed && (
                              <button
                                type="button"
                                className={s.chipAction}
                                disabled={busy}
                                onClick={() => chipAction(cellKey, () => confirmShift(a.id))}
                              >
                                {t('confirmBtn')}
                              </button>
                            )}
                            {actionable && !swapping && (
                              <button
                                type="button"
                                className={s.chipAction}
                                disabled={busy}
                                onClick={() => chipAction(cellKey, () => requestSwap(a.id))}
                              >
                                {t('requestSwapBtn')}
                              </button>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                aria-label={t('remove')}
                                disabled={busy}
                                onClick={() => remove(a)}
                              >
                                ×
                              </button>
                            )}
                          </span>
                        )
                      })}
                      {canWrite &&
                        addable.length > 0 &&
                        (adding === cellKey ? (
                          <select
                            className={s.picker}
                            autoFocus
                            disabled={busy}
                            defaultValue=""
                            onBlur={() => setAdding(null)}
                            onChange={(event) => {
                              if (event.target.value) {
                                create(member.id, event.target.value, date)
                              }
                            }}
                          >
                            <option value="" disabled>
                              {t('pickShift')}
                            </option>
                            {addable.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            className={s.add}
                            aria-label={t('assign')}
                            disabled={busy}
                            onClick={() => setAdding(cellKey)}
                          >
                            ＋
                          </button>
                        ))}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {visibleMembers.length === 0 && <p className={s.empty}>{t('empty')}</p>}

      {editing && shifts !== null && (
        <ShiftDialog
          date={editing.date}
          shift={editing.shift}
          canSetHours={canSetHours}
          workTypes={workTypes}
          workplaces={workplaces}
          showBranches={showBranches}
          members={members}
          assignments={assignments}
          onClose={() => setEditing(null)}
          onNotice={setNotice}
        />
      )}
      {removingFromSeries && (
        <ScopeChoiceDialog
          onCancel={() => setRemovingFromSeries(null)}
          onChoose={(applyTo) => {
            const target = removingFromSeries
            setRemovingFromSeries(null)
            remove(target, applyTo)
          }}
        />
      )}

      <button type="button" className={s.refresh} onClick={() => router.refresh()}>
        {t('refresh')}
      </button>
    </div>
  )
}
