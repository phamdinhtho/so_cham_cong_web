'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import {
  createInviteForMember,
  updateMemberDates,
  updateMemberRestDays,
  updateMemberRole,
  updateMemberStatus,
  type ActionResult,
} from '../actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { offerOwnerTransfer } from '../lifecycle-actions'
import { resetTrustedDevice, setKioskPin } from '../kiosk-actions'
import {
  assignableRoles,
  canManageMembers,
  isOwner,
  type MemberStatus,
  type OrgMember,
  type OrgRole,
} from '@/lib/org'
import { todayLocalIso } from '@/lib/stats'
import { ISO_WEEKDAYS, normalizeRestDays, weekdayShortKey } from '@/lib/org-calendar'
import s from './profile.module.css'

/**
 * Phần **tương tác** của khối Thao tác — REQ-7, REQ-7.1.
 *
 * ## 🔴 Chỉ dùng namespace `org` + `errors`, KHÔNG `orgMemberProfile`
 *
 * `[locale]/layout.tsx` cố ý chỉ gửi một **allowlist** namespace sang client, và
 * `design.web.md` chốt **không** thêm `orgMemberProfile` vào đó. Nên chữ của khối này
 * lấy từ `org` — thứ `OrgPanel` đang dùng cho **đúng những thao tác này**, tức hai chỗ
 * chắc chắn gọi cùng một tên cho cùng một nút.
 *
 * Vỏ khối (`<h2>`, các câu giải thích) nằm ở `MemberActions.tsx` — Server Component, nên
 * nó dùng được `orgMemberProfile`. Đó là lý do khối này bị chẻ làm hai file.
 *
 * ## ⛔ KHÔNG viết Server Action mới, và KHÔNG có nút gỡ khỏi tổ chức
 *
 * Bốn action dưới đây **đã tồn tại** ở `org/actions.ts` và đã enforce allowlist vai trò
 * (kiểm tra ở action + backend chặn lần nữa — `assertV2` đã bị xoá cùng cờ 2026-08-03).
 * Viết bản thứ hai ở đây là nhân đôi allowlist, và bản thứ hai sẽ là bản nới lỏng hơn.
 *
 * Gỡ khỏi tổ chức thì **cố ý vắng** (chốt OQ-3): `/org` đã có, và nhân đôi một thao tác
 * **không hoàn tác được** ra hai nơi là nhân đôi cơ hội bấm nhầm. Ở đây chỉ có thao tác
 * **đảo ngược được**.
 */
export function MemberActionControls({
  member,
  role,
}: {
  member: OrgMember
  /** Vai của **người đang xem**. */
  role: OrgRole
}) {
  const t = useTranslations('org')
  const tKiosk = useTranslations('kiosk')
  const tErrors = useTranslations('errors')

  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  /** Nút vừa bấm — để vòng quay chỉ hiện ở đúng nút đó, không hiện trên cả khối. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  /*
   * Ô ngày là **state có kiểm soát**, khởi tạo từ prop.
   *
   * ⚠️ `member.joined_at` có thể là `undefined` (backend chưa deploy `v2`) hoặc `null`
   * (chưa đặt) — cả hai vào ô rỗng, và đó **đúng** ở đây: đây là ô nhập, không phải chỗ
   * hiển thị. Chỗ phân biệt ba trạng thái là `MemberIdentityCard`.
   */
  const [joinedAt, setJoinedAt] = useState(member.joined_at ?? '')
  const [leftAt, setLeftAt] = useState(member.left_at ?? '')
  // 5.8 (2026-09-05) — hàng inline hỏi ngày nghỉ, thay `window.prompt`.
  const [resignOpen, setResignOpen] = useState(false)
  const [resignDate, setResignDate] = useState('')
  // org_work_calendar REQ-1.1 — ngày nghỉ tuần riêng (7 ô inline).
  const [restOpen, setRestOpen] = useState(false)
  const [restDraft, setRestDraft] = useState<number[]>(member.weekly_rest_days ?? [])
  // O24 — PIN đang gõ (không bao giờ hiển thị PIN cũ — chỉ có hash trên server).
  const [pinDraft, setPinDraft] = useState('')

  /*
   * ⚠️ Dùng **đúng hai hàm** của `lib/org.ts`, không viết lại điều kiện vai trò ở đây —
   * chúng là gương của `organization.permission.ts` phía backend và đã bị `org.test.ts`
   * khoá lại. Một bản sao viết tay ở đây sẽ lệch mà không có test nào đỏ.
   */
  const owner = isOwner(role)
  const canManage = canManageMembers(role)
  const isOwnerRow = member.role === 'OWNER'

  function run(
    action: () => Promise<ActionResult>,
    onDone?: (result: ActionResult) => void,
    key?: string,
  ) {
    setError(null)
    setNotice(null)
    setBusyKey(key ?? null)
    startTransition(async () => {
      const result = await action()
      if (!result.ok) setError(errorMessageKeyForCode(result.errorCode))
      else onDone?.(result)
    })
  }

  return (
    <div className={s.actions}>
      {/*
          Vai trò: **chỉ Chủ** đổi được, và **không** đổi được dòng của chính Chủ tổ chức
          — nâng người lên Chủ phải qua `POST /organizations/transfer-ownership` (nó đổi
          **hai** hàng trong **một** giao dịch). `assignableRoles()` vì thế không chứa
          `OWNER`, và thao tác chuyển quyền cố ý không có ở trang này.
        */}
      {owner && !isOwnerRow ? (
        <label className={s.actionField}>
          {t('colRole')}
          <select
            value={member.role}
            disabled={pending}
            onChange={(e) => run(() => updateMemberRole(member.id, e.target.value as OrgRole))}
          >
            {assignableRoles().map((r) => (
              <option key={r} value={r}>
                {/*
                    ⚠️ Template literal ở đây là **cố ý và an toàn**: `<option>` phải sinh
                    theo `assignableRoles()`, và `check-messages` có **kiểm tra 3** riêng
                    cho đúng kiểu này ở nav. Bốn khoá `role.*` đều được
                    `MemberIdentityCard` gọi dạng literal, nên chúng vẫn có người canh.
                  */}
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {/*
          O29 T28 — GỬI LỜI ĐỀ NGHỊ chuyển quyền (không phải "chuyển quyền": thao tác
          này không đổi vai trò ai — quyền chỉ đổi khi người này chấp nhận, REQ-6).
          Cùng nhãn `makeOwner` + cùng câu `transferWarn` với nút ở `/org` — hai chỗ
          gọi cùng một tên cho cùng một việc.

          Điều kiện = `eligibleSuccessors()` cho MỘT người: tài khoản thật, đang hoạt
          động, không phải Chủ. Đã có lời đề nghị chờ thì backend trả 409 `ORG_034`
          (copy tự giải thích) — trang này không tải lời đề nghị nên không ẩn trước được.
        */}
      {owner && !isOwnerRow && member.has_account && member.status === 'ACTIVE' ? (
        <button
          type="button"
          className={s.actionBtn}
          disabled={pending}
          aria-busy={pending && busyKey === 'transfer'}
          onClick={() => {
            if (window.confirm(t('transferWarn', { name: member.display_name }))) {
              run(() => offerOwnerTransfer(member.id), undefined, 'transfer')
            }
          }}
        >
          {pending && busyKey === 'transfer' ? <ButtonSpinner /> : null}
          {t('makeOwner')}
        </button>
      ) : null}

      {/*
        Trạng thái: Chủ + Quản lý. Dòng của Chủ tổ chức không ngưng được.

        🔴 SỬA 2026-09-05 (T32) — bộ chọn BA mức, gương của `OrgPanel`. Bản trước là
        nút lật `ACTIVE ⇄ INACTIVE`: người đã nghỉ hẳn (`RESIGNED`) hiện thành "Đã
        ngưng", và MỘT cú bấm đưa họ thẳng về `ACTIVE` — bỏ qua cả xác nhận lẫn ngày
        nghỉ. Đúng lỗi `OrgPanel` đã sửa ở danh sách, còn hồ sơ thì bị bỏ quên.

        Chọn "đã nghỉ" hỏi ngày, mặc định HÔM NAY theo giờ máy — không `toISOString()`
        (UTC lệch một ngày từ 0h–7h giờ VN). Chiều ngược lại không gửi `left_at`,
        server tự xoá mốc.
      */}
      {canManage && !isOwnerRow ? (
        <label className={s.actionField}>
          {t('colStatus')}
          <select
            disabled={pending}
            value={resignOpen ? 'RESIGNED' : member.status}
            onChange={(e) => {
              const next = e.target.value as MemberStatus
              if (next === member.status) return
              if (next === 'RESIGNED') {
                // 5.8 (2026-09-05): hàng inline thay `window.prompt` (gõ sai định dạng là
                // im lặng quay về). Mặc định hôm nay theo giờ máy, không `toISOString()`.
                setResignDate(todayLocalIso())
                setResignOpen(true)
                return
              }
              run(() => updateMemberStatus(member.id, next))
            }}
          >
            <option value="ACTIVE">{t('status.ACTIVE')}</option>
            <option value="INACTIVE">{t('status.INACTIVE')}</option>
            <option value="RESIGNED">{t('status.RESIGNED')}</option>
          </select>
        </label>
      ) : null}

      {canManage && !isOwnerRow && resignOpen ? (
        <div className={s.actions}>
          <label className={s.actionField}>
            {t('resignDatePrompt')}
            <input type="date" value={resignDate} onChange={(e) => setResignDate(e.target.value)} />
          </label>
          <button
            type="button"
            className={s.actionPrimary}
            disabled={pending || !/^\d{4}-\d{2}-\d{2}$/.test(resignDate)}
            aria-busy={pending && busyKey === 'resign'}
            onClick={() =>
              run(
                () => updateMemberStatus(member.id, 'RESIGNED', resignDate),
                (r) => {
                  setResignOpen(false)
                  // F-065 residual — mốc lùi quá khứ đè lên công đã có thì nói ra.
                  setNotice(
                    r.entriesAfterLeftAt
                      ? t('resignEntriesAfterNotice', { count: r.entriesAfterLeftAt })
                      : null,
                  )
                },
                'resign',
              )
            }
          >
            {pending && busyKey === 'resign' ? <ButtonSpinner /> : null}
            {t('resignConfirm')}
          </button>
          <button
            type="button"
            className={s.actionBtn}
            disabled={pending}
            onClick={() => setResignOpen(false)}
          >
            {t('cancel')}
          </button>
        </div>
      ) : null}

      {/*
        org_work_calendar REQ-1.1 — ngày nghỉ tuần RIÊNG của người này; `null` = theo tổ
        chức. Chỉ Chủ. Áp từ lần chấm tiếp theo (REQ-3.1). Ẩn khi backend cũ chưa trả field.
      */}
      {owner && member.weekly_rest_days !== undefined ? (
        <div className={s.actions}>
          <span className={s.actionField}>
            {t('memberRestDaysLabel')}
            <strong>
              {member.weekly_rest_days && member.weekly_rest_days.length > 0
                ? t('memberRestDaysOwn', {
                    days: member.weekly_rest_days.map((d) => t(weekdayShortKey(d))).join(', '),
                  })
                : t('memberRestDaysFollowOrg')}
            </strong>
          </span>
          {!restOpen ? (
            <button
              type="button"
              className={s.actionBtn}
              disabled={pending}
              onClick={() => {
                setRestDraft(member.weekly_rest_days ?? [])
                setRestOpen(true)
              }}
            >
              {t('memberRestDaysEdit')}
            </button>
          ) : (
            <>
              <span className={s.restDays}>
                {ISO_WEEKDAYS.map((d) => (
                  <label key={d} className={s.restDay}>
                    <input
                      type="checkbox"
                      checked={restDraft.includes(d)}
                      disabled={pending}
                      onChange={(e) =>
                        setRestDraft(e.target.checked ? [...restDraft, d] : restDraft.filter((x) => x !== d))
                      }
                    />
                    {t(weekdayShortKey(d))}
                  </label>
                ))}
              </span>
              <button
                type="button"
                className={s.actionPrimary}
                disabled={pending || restDraft.length === 0 || restDraft.length === 7}
                aria-busy={pending && busyKey === 'restSave'}
                onClick={() =>
                  run(
                    () => updateMemberRestDays(member.id, normalizeRestDays(restDraft)),
                    () => setRestOpen(false),
                    'restSave',
                  )
                }
              >
                {pending && busyKey === 'restSave' ? <ButtonSpinner /> : null}
                {t('save')}
              </button>
              <button
                type="button"
                className={s.actionBtn}
                disabled={pending}
                aria-busy={pending && busyKey === 'restOrg'}
                onClick={() =>
                  run(
                    () => updateMemberRestDays(member.id, null),
                    () => setRestOpen(false),
                    'restOrg',
                  )
                }
              >
                {pending && busyKey === 'restOrg' ? <ButtonSpinner /> : null}
                {t('memberRestDaysUseOrg')}
              </button>
              <button type="button" className={s.actionBtn} disabled={pending} onClick={() => setRestOpen(false)}>
                {t('cancel')}
              </button>
            </>
          )}
        </div>
      ) : null}

      {/* Mốc ngày: **chỉ Chủ**, và chỉ khi backend đang chạy đã có `PATCH .../dates`. */}
      {owner ? (
        <>
          <label className={s.actionField}>
            {t('fieldJoinedAt')}
            <input
              type="date"
              value={joinedAt}
              disabled={pending}
              onChange={(e) => setJoinedAt(e.target.value)}
            />
          </label>
          <label className={s.actionField}>
            {t('fieldLeftAt')}
            <input
              type="date"
              value={leftAt}
              disabled={pending}
              onChange={(e) => setLeftAt(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={`${s.actionBtn} ${s.actionPrimary}`}
            disabled={pending}
            aria-busy={pending && busyKey === 'dates'}
            onClick={() =>
              run(() =>
                updateMemberDates(member.id, {
                  /*
                   * Ô rỗng = **xoá mốc** (`null`), không phải "không đổi" (`undefined`).
                   * Người dùng xoá nội dung ô là đang cố ý bỏ mốc — gửi `undefined` ở
                   * đây biến hành động đó thành không-làm-gì, tức mốc không xoá được.
                   */
                  joined_at: joinedAt || null,
                  left_at: leftAt || null,
                }),
                undefined,
                'dates',
              )
            }
          >
            {pending && busyKey === 'dates' ? <ButtonSpinner /> : null}
            {t('save')}
          </button>
        </>
      ) : null}

      {/* O24 REQ-4 — PIN kiosk: chỉ Chủ. Đặt 4 số hoặc xoá; kiosk chỉ hỏi
          PIN với người CÓ PIN. */}
      {owner ? (
        <label className={s.actionField}>
          {tKiosk('pinLabel')}
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder={member.has_kiosk_pin ? '••••' : tKiosk('pinEmpty')}
            value={pinDraft}
            disabled={pending}
            onChange={(e) => setPinDraft(e.target.value.replace(/D/g, ''))}
          />
          <button
            type="button"
            className={s.actionBtn}
            disabled={pending || pinDraft.length !== 4}
            aria-busy={pending && busyKey === 'pinSet'}
            onClick={() =>
              run(
                () => setKioskPin(member.id, pinDraft).then((r) => { setPinDraft(''); return r }),
                undefined,
                'pinSet',
              )
            }
          >
            {pending && busyKey === 'pinSet' ? <ButtonSpinner /> : null}
            {tKiosk('pinSet')}
          </button>
          {member.has_kiosk_pin ? (
            <button
              type="button"
              className={s.actionBtn}
              disabled={pending}
              aria-busy={pending && busyKey === 'pinClear'}
              onClick={() => run(() => setKioskPin(member.id, null), undefined, 'pinClear')}
            >
              {pending && busyKey === 'pinClear' ? <ButtonSpinner /> : null}
              {tKiosk('pinClear')}
            </button>
          ) : null}
        </label>
      ) : null}

      {/* O6b REQ-2 — thiết bị tin cậy: chỉ Chủ; chỉ hiện khi đã gắn. Reset →
          lần tự chấm sau của người đó gắn máy mới (TOFU). */}
      {owner && member.has_trusted_device ? (
        <label className={s.actionField}>
          {tKiosk('deviceLabel')}
          <button
            type="button"
            className={s.actionBtn}
            disabled={pending}
            aria-busy={pending && busyKey === 'deviceReset'}
            onClick={() => run(() => resetTrustedDevice(member.id), undefined, 'deviceReset')}
          >
            {pending && busyKey === 'deviceReset' ? <ButtonSpinner /> : null}
            {tKiosk('deviceReset')}
          </button>
        </label>
      ) : null}

      {/*
          Mời: chỉ khi người này **chưa có tài khoản**.

          🔴 Dùng `createInviteForMember` (mã **gắn vào nhân sự có sẵn**), ⛔ không
          `createStandaloneInvite` — mã độc lập tạo ra **hàng mới** khi được dùng, tức
          cùng một con người sẽ có hai hàng và lịch sử công bị chẻ đôi.
        */}
      {canManage && !member.has_account ? (
        <button
          type="button"
          className={s.actionBtn}
          disabled={pending}
          aria-busy={pending && busyKey === 'invite'}
          onClick={() => run(() => createInviteForMember(member.id), undefined, 'invite')}
        >
          {pending && busyKey === 'invite' ? <ButtonSpinner /> : null}
          {t('createInvite')}
        </button>
      ) : null}

      {notice ? <p className={s.note}>{notice}</p> : null}
      {error ? <p className={s.error}>{tErrors(error)}</p> : null}
    </div>
  )
}
