'use client'

import { useState, useTransition } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgEntryStatus } from '@/lib/org-timesheet'
import { dayKindLabelKey } from '@/lib/org-calendar'
import { blockSummary, hasBreakdown, type TimeBlockJson } from '@/lib/org-rate-scheme'
import { workTypesForBranch, type OrgWorkplace } from '@/lib/org-workplaces'
import { createOrgEntry, deleteOrgEntry, updateOrgEntry } from './org-entry-actions'
import { OrgReasonPrompt, reasonMissing } from './OrgReasonPrompt'
import { combineClock, hhmmFromIso, isNextDay } from '@/lib/org-shift'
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
  workplaces = [],
  branchLabelKey = 'labelNeutral',
  entry,
  isOwner,
  autoFocusHint,
}: {
  memberId: string
  /** `yyyy-MM-dd` — ngày đang chấm, do trang quyết định. */
  date: string
  /** Danh mục loại công **cấp tổ chức** (`/work-types?scope=org`). */
  workTypes: OrgWorkType[]
  /**
   * Công trình cấp tổ chức (O12). Mặc định `[]` — tổ chức chưa khai công trình nào thì
   * ô chọn **không render**, đúng REQ-4: màn hình phải trông giống hệt hôm nay.
   */
  workplaces?: OrgWorkplace[]
  /**
   * `org_branches` REQ-1 — khoá i18n của chữ gọi thực thể địa điểm, theo loại hình
   * kinh doanh (O32). Trang truyền xuống qua `OrgDayEntries`.
   *
   * ⚠️ Có mặc định nên **đứt tầng không làm build đỏ** — nhãn chỉ âm thầm quay về
   * "Nơi làm việc". Cùng bẫy ba tầng đã đứt một lần với `workplaces` (02/08).
   */
  branchLabelKey?: string
  /** `undefined` = đang **tạo mới**. Có giá trị = đang **sửa**. */
  entry?: {
    id: string
    work_type_id: string
    hours: number
    note: string | null
    status: OrgEntryStatus
    /** org_work_calendar REQ-3 — server đóng dấu; chỉ để hiện nhãn. */
    day_kind?: string
    /** org_time_blocks — khối giờ server sinh; chỉ để hiện dòng bóc tách (OQ-2: mọi vai). */
    blocks?: TimeBlockJson[]
    workplace_id?: string | null
    /** O23 — cặp mốc vào–ra (ISO). Bản ghi kiểu tick không có. */
    clock_in?: string | null
    clock_out?: string | null
  }
  /** Chủ → lý do **bắt buộc** (REQ-9.1). Quản lý → tuỳ chọn (REQ-9.2). */
  isOwner: boolean
  autoFocusHint?: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const locale = useLocale()
  // Tên khác `t`/`tErrors` — `check-messages.mjs` dò cặp biến ↔ namespace bằng regex.
  const tWorkplace = useTranslations('orgWorkplace')
  const tClock = useTranslations('orgClock')
  const [pending, startTransition] = useTransition()
  const [errorCode, setErrorCode] = useState<string | null>(null)
  // 0.6 / REQ-4 — ghi chú (không phải lỗi) khi công vừa tạo trùng ngày nghỉ đã duyệt.
  const [notice, setNotice] = useState<string | null>(null)
  /** Nút vừa bấm — Lưu và Xoá hiện cùng lúc và dùng chung `pending`. */
  const [busyKey, setBusyKey] = useState<'save' | 'delete' | null>(null)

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

  /*
   * Công trình chọn được — cùng luật với loại công ngay trên:
   *
   * - Bản ghi **mới** → chỉ công trình đang hoạt động (`activeOrgWorkplaces`).
   * - Bản ghi **cũ** đang trỏ tới công trình đã lưu trữ → **vẫn phải** có nó, nếu không
   *   `<select>` tự nhảy sang mục khác và một lần Lưu bình thường sẽ **âm thầm đổi
   *   công trình** của bản ghi.
   */
  const selectableWorkplaces = workplaces.filter(
    (wp) => !wp.is_archived || wp.id === entry?.workplace_id,
  )
  /**
   * 🔴 `''` là giá trị của mục **"không gán công trình"** trong `<select>` — DOM không
   * mang được `null`. Đổi ngược về `null` ngay lúc gửi, không để `''` lọt xuống API:
   * `''` không phải một `workplace_id` hợp lệ và backend sẽ trả 404.
   */
  const [workplaceId, setWorkplaceId] = useState(entry?.workplace_id ?? '')

  /*
   * `org_branches` REQ-4.1 — chỉ đưa ra ca đã áp cho chi nhánh đang chọn.
   *
   * Tính SAU `workplaceId` vì nó phụ thuộc giá trị đó; `selectable` ở trên vẫn là
   * danh sách đầy đủ và vẫn là thứ khởi tạo `workTypeId` — đổi chỗ hai cái là đổi luôn
   * hành vi khởi tạo.
   *
   * 🔴 LUÔN giữ `workTypeId` hiện tại trong danh sách, cùng luật với ca đã lưu trữ ở
   * trên: nếu nó rơi ra thì `<select>` tự nhảy sang mục khác và một lần Lưu bình thường
   * sẽ **âm thầm đổi loại công** của bản ghi.
   *
   * `workTypesForBranch` tự bỏ lọc khi chi nhánh chưa cấu hình (REQ-4.2) hoặc khi lọc
   * ra rỗng — cấu hình sai không được chặn ghi công.
   */
  const branch = selectableWorkplaces.find((wp) => wp.id === workplaceId) ?? null
  const branchWorkTypes = workTypesForBranch(selectable, branch)
  const selectableForBranch = branchWorkTypes.some((wt) => wt.id === workTypeId)
    ? branchWorkTypes
    : [...branchWorkTypes, ...selectable.filter((wt) => wt.id === workTypeId)]
  /*
   * 🔴 O23 — làm tròn hiển thị khi bản ghi CÓ cặp mốc: `hours` lúc đó = phút/60
   * nên một ca 1 phút ra `0.016666666666666666` và ô nhập hiện 18 ký tự không
   * đọc được (phát hiện khi verify W13 trên trình duyệt thật).
   *
   * An toàn vì ô này **bị khoá và KHÔNG được gửi** khi có cặp mốc (xem
   * `hasClockPair`): giá trị làm tròn không bao giờ đi ngược lên server. Với
   * bản ghi kiểu tick thì `hours` do người dùng nhập nên vốn đã đẹp — giữ
   * nguyên `String()` để không đổi hành vi đang chạy.
   */
  const [hours, setHours] = useState(
    entry?.clock_in && entry?.clock_out
      ? String(Math.round((entry.hours ?? 0) * 100) / 100)
      : String(entry?.hours ?? 8),
  )
  const [note, setNote] = useState(entry?.note ?? '')
  const [reason, setReason] = useState('')

  /*
   * O23 — cặp mốc vào–ra (W7). State là 'HH:mm' giờ VN (khớp `<input
   * type="time">`), ghép thành ISO bằng `combineClock` lúc gửi.
   *
   * Đây là đường NHẬP HỘ + đường xử lý "thiếu giờ ra" (REQ-2, REQ-5.1) —
   * và cũng là đường DUY NHẤT đóng một ca đã mở quá 16 giờ (nút Tan ca ở
   * `OrgClockCard` bị server từ chối bằng ORG_014 khi quá trần).
   */
  const [clockInHm, setClockInHm] = useState(hhmmFromIso(entry?.clock_in))
  const [clockOutHm, setClockOutHm] = useState(hhmmFromIso(entry?.clock_out))
  const [outNextDay, setOutNextDay] = useState(isNextDay(date, entry?.clock_out))

  /*
   * 🔴 Không gửi `PUT` khi người dùng **chưa đổi gì**.
   *
   * `assert_reason_when_owner_edits` chạy **trước** `compute_changes` ở server, nên
   * Chủ bấm Lưu mà không sửa gì sẽ nhận **400** dù cuối cùng chẳng có dòng nhật ký
   * nào được ghi. Server không biết "người dùng có chạm ô nào không" — chỗ duy nhất
   * biết là đây.
   */
  /*
   * O23 — cặp mốc là "cả hai hoặc không cái nào" (server enforce, UI chặn
   * TRƯỚC — cùng triết lý với `reason`). `hasClockPair` quyết định luôn việc
   * ô giờ bị khoá: có cặp mốc thì `hours` do server tính, sửa tay là gửi một
   * con số sẽ bị bỏ qua.
   */
  const hasClockPair = clockInHm !== '' && clockOutHm !== ''
  const clockPairBad = (clockInHm === '') !== (clockOutHm === '')
  const clockDirty =
    editing &&
    (clockInHm !== hhmmFromIso(entry.clock_in) ||
      clockOutHm !== hhmmFromIso(entry.clock_out) ||
      outNextDay !== isNextDay(date, entry.clock_out))

  const dirty =
    editing &&
    (workTypeId !== entry.work_type_id ||
      Number(hours) !== entry.hours ||
      (note.trim() || null) !== (entry.note?.trim() || null) ||
      clockDirty ||
      // Chuẩn hoá cả hai vế về `null` trước khi so: state dùng `''` cho "không gán",
      // còn bản ghi dùng `null`. Thiếu dòng này thì đổi mỗi công trình sẽ **không**
      // làm nút Lưu bật lên — người dùng đổi xong bấm không được và không hiểu vì sao.
      (workplaceId === '' ? null : workplaceId) !== (entry.workplace_id ?? null))

  const reasonBad = editing && dirty && reasonMissing(reason, isOwner)
  const hoursNum = Number(hours)
  const hoursBad = !hasClockPair && (!Number.isFinite(hoursNum) || hoursNum < 0)
  const blocked =
    pending || !workTypeId || hoursBad || clockPairBad || reasonBad || (editing && !dirty)

  /** Cặp mốc ISO gửi lên — chỉ khi đủ cả hai VÀ (tạo mới, hoặc có đổi). */
  const clockPayload = () =>
    hasClockPair && (!editing || clockDirty)
      ? {
          clock_in: combineClock(date, clockInHm),
          clock_out: combineClock(date, clockOutHm, outNextDay),
        }
      : {}

  function run(
    action: () => Promise<{
      ok: boolean
      errorCode?: string
      leaveConflict?: { start_date: string; end_date: string } | null
    }>,
  ) {
    setErrorCode(null)
    setNotice(null)
    startTransition(async () => {
      const result = await action()
      if (result.ok && result.leaveConflict) {
        setNotice(
          t('entryLeaveConflictNotice', {
            from: result.leaveConflict.start_date,
            to: result.leaveConflict.end_date,
          }),
        )
      }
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
        {selectableForBranch.map((wt) => (
          <option key={wt.id} value={wt.id}>
            {wt.name}
            {wt.is_archived ? ` (${t('attendanceArchived')})` : ''}
          </option>
        ))}
      </select>

      {/*
        Ô chọn công trình — **chỉ render khi tổ chức đã khai ít nhất một** (REQ-4).
        Tổ chức một chỗ làm không phải thấy thêm một ô chọn luôn chỉ có một lựa chọn.

        🔴 Mục đầu là **"không gán công trình"**, `value=''`. Với OQ-3 đã chốt (không
        bắt buộc chọn), đây là lựa chọn **hợp lệ và mặc định** — không phải placeholder
        kiểu "hãy chọn gì đó".
      */}
      {selectableWorkplaces.length > 0 && (
        <select
          className={s.field}
          aria-label={tWorkplace('filterLabel', { label: tWorkplace(branchLabelKey) })}
          value={workplaceId}
          onChange={(e) => setWorkplaceId(e.target.value)}
          disabled={pending}
        >
          <option value="">{tWorkplace('pickerNone')}</option>
          {selectableWorkplaces.map((wp) => (
            <option key={wp.id} value={wp.id}>
              {wp.name}
              {wp.is_archived ? ` (${tWorkplace('archived')})` : ''}
            </option>
          ))}
        </select>
      )}

      <input
        className={s.fieldNarrow}
        aria-label={t('attendanceHours')}
        type="number"
        min={0}
        step={0.5}
        value={hours}
        onChange={(e) => setHours(e.target.value)}
        // O23: có cặp mốc thì giờ do server tính từ mốc — khoá ô để không mời
        // người dùng gõ một con số sẽ bị bỏ qua.
        disabled={pending || hasClockPair}
      />

      {/*
        O23 — cặp ô giờ vào–ra (W7). Để trống cả hai = bản ghi kiểu tick,
        không đổi gì so với trước feature (REQ-2.2). Cờ "sang ngày kế" cho ca
        đêm (REQ-1.4) chỉ hiện khi đã có giờ ra.
      */}
      <input
        className={s.fieldNarrow}
        aria-label={tClock('clockInLabel')}
        title={tClock('clockInLabel')}
        type="time"
        value={clockInHm}
        onChange={(e) => setClockInHm(e.target.value)}
        disabled={pending}
      />
      <input
        className={s.fieldNarrow}
        aria-label={tClock('clockOutLabel')}
        title={tClock('clockOutLabel')}
        type="time"
        value={clockOutHm}
        onChange={(e) => setClockOutHm(e.target.value)}
        disabled={pending}
      />
      {clockOutHm !== '' ? (
        <label className={s.statusChip}>
          <input
            type="checkbox"
            checked={outNextDay}
            onChange={(e) => setOutNextDay(e.target.checked)}
            disabled={pending}
          />{' '}
          {tClock('nextDay')}
        </label>
      ) : null}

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
      {/* org_work_calendar — nhãn loại ngày (Lễ / Nghỉ tuần); ngày thường không hiện gì. */}
      {dayKindLabelKey(entry?.day_kind) ? (
        <span className={s.statusChip}>{t(dayKindLabelKey(entry?.day_kind)!)}</span>
      ) : null}
      {/* org_time_blocks OQ-2 — bóc tách khối cho MỌI vai; `flat` một khối ×1 ⇒ không hiện gì. */}
      {hasBreakdown(entry?.blocks) ? (
        <span className={s.blockLine}>{blockSummary(entry!.blocks!, (k) => t(k), locale)}</span>
      ) : null}
      {notice ? (
        <span className={s.statusChip} role="status">
          {notice}
        </span>
      ) : null}

      <div className={s.rowActions}>
        <button
          className={s.saveBtn}
          type="button"
          disabled={blocked}
          aria-busy={pending && busyKey === 'save'}
          onClick={() => {
            setBusyKey('save')
            run(() =>
              editing
                ? updateOrgEntry(entry.id, {
                    work_type_id: workTypeId,
                    // Có cặp mốc thì KHÔNG gửi `hours` — server tính từ mốc.
                    ...(hasClockPair ? {} : { hours: hoursNum }),
                    note,
                    // `''` (mục "không gán") → `null`. Để `''` lọt xuống API là gửi
                    // một `workplace_id` không hợp lệ và nhận 404.
                    workplace_id: workplaceId === '' ? null : workplaceId,
                    reason,
                    ...clockPayload(),
                  })
                : createOrgEntry({
                    member_id: memberId,
                    work_type_id: workTypeId,
                    date,
                    hours: hoursNum,
                    note,
                    workplace_id: workplaceId === '' ? null : workplaceId,
                    ...clockPayload(),
                  }),
            )
          }}
        >
          {pending && busyKey === 'save' ? <ButtonSpinner /> : null}
          {pending && busyKey === 'save'
            ? t('attendanceSaving')
            : editing
              ? t('attendanceEdit')
              : t('attendanceSave')}
        </button>

        {editing ? (
          <button
            className={s.deleteBtn}
            type="button"
            disabled={pending || reasonMissing(reason, isOwner)}
            aria-busy={pending && busyKey === 'delete'}
            onClick={() => {
              // Xác nhận trước khi xoá (REQ-4). `confirm` là đủ ở đây: đây là xoá
              // **mềm** và có nhật ký, nên hối lại được — không cần một hộp thoại
              // dựng riêng.
              if (!window.confirm(t('attendanceDeleteConfirm'))) return
              setBusyKey('delete')
              run(() => deleteOrgEntry(entry.id, reason))
            }}
          >
            {pending && busyKey === 'delete' ? <ButtonSpinner /> : null}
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
