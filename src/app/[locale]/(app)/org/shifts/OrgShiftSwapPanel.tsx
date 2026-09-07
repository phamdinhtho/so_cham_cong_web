'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { ShiftSwap } from '@/lib/org-shifts'
import {
  approveSwap,
  cancelSwap,
  claimSwap,
  rejectSwap,
  unclaimSwap,
  type ShiftActionResult,
} from './shift-actions'
import s from './OrgShiftSwapPanel.module.css'

/**
 * Danh sách đề nghị đổi ca của tuần đang xem — O7 mở rộng
 * (`../../specs/org_shift_swap/` REQ-1 → 3), đặt DƯỚI ma trận (gắn vào bề mặt
 * sẵn có, nguyên tắc `entry_dispute`).
 *
 * Nút chỉ là PHẢN CHIẾU (`can_claim` server tính; `canWrite` cho Duyệt/Từ
 * chối) — server chặn thật, kể cả scope O12 lúc duyệt. Nút Từ chối hiện cả
 * trên đề nghị ĐANG MỞ: backend cố ý nhận (Quản lý dẹp được đề nghị treo).
 */
export function OrgShiftSwapPanel({
  swaps,
  workTypes,
  myMemberId,
  canWrite,
}: {
  /** Chỉ đề nghị còn sống (open/claimed) — page đã lọc qua `activeSwaps`. */
  swaps: ShiftSwap[]
  workTypes: OrgWorkType[]
  myMemberId: string | null
  canWrite: boolean
}) {
  const t = useTranslations('orgShifts')
  const tErrors = useTranslations('errors')
  const locale = useLocale()

  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  /** Nút vừa bấm — `busyId` chỉ thu hẹp tới HÀNG, một hàng có nhiều nút. */
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const workTypesById = new Map(workTypes.map((w) => [w.id, w]))
  const open = swaps.filter((sw) => sw.status === 'open')
  const claimed = swaps.filter((sw) => sw.status === 'claimed')

  function run(swapId: string, action: () => Promise<ShiftActionResult>, key: string) {
    setErrorKey(null)
    setBusyId(swapId)
    setBusyKey(key)
    startTransition(async () => {
      const result = await action()
      setBusyId(null)
      if (!result.ok) setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  const dateLabel = (iso: string) =>
    new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${iso}T00:00:00Z`))

  const shiftLabel = (sw: ShiftSwap) =>
    `${dateLabel(sw.date)} · ${workTypesById.get(sw.work_type_id)?.name ?? '?'}`

  return (
    <section className={s.panel} aria-label={t('swapPanelTitle')}>
      <h2 className={s.panelTitle}>{t('swapPanelTitle')}</h2>

      {swaps.length === 0 && <p className={s.empty}>{t('swapEmpty')}</p>}

      {open.length > 0 && (
        <>
          <p className={s.groupTitle}>{t('swapOpenGroup')}</p>
          {open.map((sw) => {
            const busy = busyId === sw.id
            const mine = myMemberId !== null && sw.from_member_id === myMemberId
            return (
              <div key={sw.id} className={s.row}>
                <span>{shiftLabel(sw)}</span>
                <span className={s.who}>{sw.from_display_name}</span>
                <span className={s.spacer} />
                {mine && (
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnDanger}`}
                    disabled={busy}
                    aria-busy={busy && busyKey === 'cancel'}
                    onClick={() => run(sw.id, () => cancelSwap(sw.id), 'cancel')}
                  >
                    {busy && busyKey === 'cancel' ? <ButtonSpinner /> : null}
                    {t('cancelSwapBtn')}
                  </button>
                )}
                {sw.can_claim && (
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnPrimary}`}
                    disabled={busy}
                    aria-busy={busy && busyKey === 'claim'}
                    onClick={() => run(sw.id, () => claimSwap(sw.id), 'claim')}
                  >
                    {busy && busyKey === 'claim' ? <ButtonSpinner /> : null}
                    {t('claimBtn')}
                  </button>
                )}
                {canWrite && !mine && (
                  <button
                    type="button"
                    className={s.btn}
                    disabled={busy}
                    aria-busy={busy && busyKey === 'reject'}
                    onClick={() => run(sw.id, () => rejectSwap(sw.id), 'reject')}
                  >
                    {busy && busyKey === 'reject' ? <ButtonSpinner /> : null}
                    {t('rejectBtn')}
                  </button>
                )}
              </div>
            )
          })}
        </>
      )}

      {claimed.length > 0 && (
        <>
          <p className={s.groupTitle}>{t('swapClaimedGroup')}</p>
          {claimed.map((sw) => {
            const busy = busyId === sw.id
            const mine = myMemberId !== null && sw.from_member_id === myMemberId
            const claimer = myMemberId !== null && sw.to_member_id === myMemberId
            return (
              <div key={sw.id} className={s.row}>
                <span>{shiftLabel(sw)}</span>
                <span className={s.who}>
                  {sw.from_display_name} → {sw.to_display_name ?? '—'}
                </span>
                <span className={s.spacer} />
                {claimer && (
                  <button
                    type="button"
                    className={s.btn}
                    disabled={busy}
                    aria-busy={busy && busyKey === 'unclaim'}
                    onClick={() => run(sw.id, () => unclaimSwap(sw.id), 'unclaim')}
                  >
                    {busy && busyKey === 'unclaim' ? <ButtonSpinner /> : null}
                    {t('unclaimBtn')}
                  </button>
                )}
                {mine && (
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnDanger}`}
                    disabled={busy}
                    aria-busy={busy && busyKey === 'cancel'}
                    onClick={() => run(sw.id, () => cancelSwap(sw.id), 'cancel')}
                  >
                    {busy && busyKey === 'cancel' ? <ButtonSpinner /> : null}
                    {t('cancelSwapBtn')}
                  </button>
                )}
                {canWrite && (
                  <>
                    <button
                      type="button"
                      className={`${s.btn} ${s.btnPrimary}`}
                      disabled={busy}
                      aria-busy={busy && busyKey === 'approve'}
                      onClick={() => run(sw.id, () => approveSwap(sw.id), 'approve')}
                    >
                      {busy && busyKey === 'approve' ? <ButtonSpinner /> : null}
                      {t('approveBtn')}
                    </button>
                    <button
                      type="button"
                      className={s.btn}
                      disabled={busy}
                      aria-busy={busy && busyKey === 'reject'}
                      onClick={() => run(sw.id, () => rejectSwap(sw.id), 'reject')}
                    >
                      {busy && busyKey === 'reject' ? <ButtonSpinner /> : null}
                      {t('rejectBtn')}
                    </button>
                  </>
                )}
              </div>
            )
          })}
        </>
      )}

      {errorKey && (
        <p className={s.error} role="alert">
          {tErrors(errorKey)}
        </p>
      )}
    </section>
  )
}
