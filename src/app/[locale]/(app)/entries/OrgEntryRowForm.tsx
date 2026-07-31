'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgEntryStatus } from '@/lib/org-timesheet'
import { createOrgEntry, deleteOrgEntry, updateOrgEntry } from './org-entry-actions'
import { OrgReasonPrompt, reasonMissing } from './OrgReasonPrompt'
import s from './OrgDayEntries.module.css'

/**
 * Một **bản ghi công** — hoặc đang tạo mới cho một nhân sự, hoặc đang sửa một bản ghi
 * đã có. REQ-2, REQ-4, REQ-9.
 *
 * ## Một component cho cả tạo và sửa
 *
 * Hai luồng dùng **cùng** ô nhập (loại công · giờ · ghi chú) và **cùng** luật loại
 * công. Tách hai component thì mỗi lần đổi luật phải sửa hai chỗ, và chỗ bị bỏ sót sẽ
 * là chỗ ít người bấm hơn.
 *
 * Khác biệt duy nhất giữa hai chế độ: bản ghi **đã có** thì thu **lý do** (REQ-9) và
 * có nút Xoá. Bản ghi mới thì không — `assert_reason_when_owner_edits` chỉ áp cho
 * UPDATE/DELETE; chấm công mới không cần biện minh.
 */
export function OrgEntryRowForm({
  memberId,
  date,
  workTypes,
  entry,
  isOwner,
  autoFocusHint,
}: {
  memberId: string
  /** `yyyy-MM-dd` — ngày đang chấm, do trang quyết định. */
  date: string
  /** Danh mục loại công **cấp tổ chức** (`/work-types?scope=org`). */
  workTypes: OrgWorkType[]
  /** `undefined` = đang **tạo mới**. Có giá trị = đang **sửa**. */
  entry?: {
    id: string
    work_type_id: string
    hours: number
    note: string | null
    status: OrgEntryStatus
  }
  /** Chủ → lý do **bắt buộc** (REQ-9.1). Quản lý → tuỳ chọn (REQ-9.2). */
  isOwner: boolean
  autoFocusHint?: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const [pending, startTransition] = useTransition()
  const [errorCode, setErrorCode] = useState<string | null>(null)

  const editing = entry !== undefined

  /*
   * Loại công chọn được:
   *
   * - Bản ghi **mới** → loại đã lưu trữ **không** chọn được (REQ-2.2). Lưu trữ nghĩa
   *   là "đừng dùng nữa", nên đưa nó vào ô chọn là mời người dùng làm sai.
   * - Bản ghi **cũ** đang trỏ tới loại đã lưu trữ → **vẫn phải** có nó trong danh
   *   sách, nếu không `<select>` sẽ tự nhảy sang loại khác và một lần Lưu bình thường
   *   sẽ **âm thầm đổi loại công** của bản ghi.
   */
  const selectable = workTypes.filter((wt) => !wt.is_archived || wt.id === entry?.work_type_id)

  const [workTypeId, setWorkTypeId] = useState(entry?.work_type_id ?? selectable[0]?.id ?? '')
  const [hours, setHours] = useState(String(entry?.hours ?? 8))
  const [note, setNote] = useState(entry?.note ?? '')
  const [reason, setReason] = useState('')

  /*
   * 🔴 Không gửi `PUT` khi người dùng **chưa đổi gì**.
   *
   * `assert_reason_when_owner_edits` chạy **trước** `compute_changes` ở server, nên
   * Chủ bấm Lưu mà không sửa gì sẽ nhận **400** dù cuối cùng chẳng có dòng nhật ký
   * nào được ghi. Server không biết "người dùng có chạm ô nào không" — chỗ duy nhất
   * biết là đây.
   */
  const dirty =
    editing &&
    (workTypeId !== entry.work_type_id ||
      Number(hours) !== entry.hours ||
      (note.trim() || null) !== (entry.note?.trim() || null))

  const reasonBad = editing && dirty && reasonMissing(reason, isOwner)
  const hoursNum = Number(hours)
  const hoursBad = !Number.isFinite(hoursNum) || hoursNum < 0
  const blocked = pending || !workTypeId || hoursBad || reasonBad || (editing && !dirty)

  function run(action: () => Promise<{ ok: boolean; errorCode?: string }>) {
    setErrorCode(null)
    startTransition(async () => {
      const result = await action()
      // Lỗi hiện **tại hàng này**, không phải một thông báo chung: khi chấm cho 10
      // người mà 1 người lỗi, "có lỗi" là vô dụng (REQ — UI States).
      if (!result.ok) setErrorCode(result.errorCode ?? 'UNKNOWN')
      else if (!editing) {
        // Tạo xong thì trả ô về mặc định để chấm tiếp người sau, nhưng **giữ** loại
        // công: chấm cả đội thường là cùng một loại công.
        setNote('')
        setHours('8')
      } else {
        setReason('')
      }
    })
  }

  return (
    <div className={s.rowForm}>
      <select
        className={s.field}
        aria-label={t('attendanceWorkType')}
        value={workTypeId}
        onChange={(e) => setWorkTypeId(e.target.value)}
        disabled={pending}
        autoFocus={autoFocusHint}
      >
        {selectable.map((wt) => (
          <option key={wt.id} value={wt.id}>
            {wt.name}
            {wt.is_archived ? ` (${t('attendanceArchived')})` : ''}
          </option>
        ))}
      </select>

      <input
        className={s.fieldNarrow}
        aria-label={t('attendanceHours')}
        type="number"
        min={0}
        step={0.5}
        value={hours}
        onChange={(e) => setHours(e.target.value)}
        disabled={pending}
      />

      <input
        className={s.field}
        aria-label={t('attendanceNote')}
        type="text"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        disabled={pending}
      />

      {/*
        Nhãn trạng thái — hiện **cả** `pending` để nhân sự biết công còn chờ duyệt
        (`org_entries` REQ-8). Màu **trung tính**, không đỏ: chờ duyệt là trạng thái
        bình thường, không phải lỗi.
      */}
      {entry?.status === 'pending' ? (
        <span className={s.statusChip}>{t('attendancePending')}</span>
      ) : null}

      <div className={s.rowActions}>
        <button
          className={s.saveBtn}
          type="button"
          disabled={blocked}
          onClick={() =>
            run(() =>
              editing
                ? updateOrgEntry(entry.id, {
                    work_type_id: workTypeId,
                    hours: hoursNum,
                    note,
                    reason,
                  })
                : createOrgEntry({
                    member_id: memberId,
                    work_type_id: workTypeId,
                    date,
                    hours: hoursNum,
                    note,
                  }),
            )
          }
        >
          {pending ? t('attendanceSaving') : editing ? t('attendanceEdit') : t('attendanceSave')}
        </button>

        {editing ? (
          <button
            className={s.deleteBtn}
            type="button"
            disabled={pending || reasonMissing(reason, isOwner)}
            onClick={() => {
              // Xác nhận trước khi xoá (REQ-4). `confirm` là đủ ở đây: đây là xoá
              // **mềm** và có nhật ký, nên hối lại được — không cần một hộp thoại
              // dựng riêng.
              if (!window.confirm(t('attendanceDeleteConfirm'))) return
              run(() => deleteOrgEntry(entry.id, reason))
            }}
          >
            {t('attendanceDelete')}
          </button>
        ) : null}
      </div>

      {/*
        Ô lý do chỉ có ở chế độ **sửa** — bản ghi mới không cần (REQ-9).
        Hiện ngay từ đầu chứ không đợi người dùng đổi gì: nếu chỉ hiện sau khi `dirty`
        thì ô lý do sẽ **nhảy vào** giữa lúc đang gõ, và với nút Xoá thì nó phải có mặt
        cả khi chưa đổi gì.
      */}
      {editing ? (
        <OrgReasonPrompt
          id={`reason-${entry.id}`}
          value={reason}
          onChange={setReason}
          required={isOwner}
        />
      ) : null}

      {errorCode ? (
        <p className={s.rowError}>{tErrors(errorMessageKeyForCode(errorCode))}</p>
      ) : null}
    </div>
  )
}
