'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import {
  getMergePreview,
  listMergeCandidates,
  mergeMembers,
  type MergeCandidate,
  type MergeConflictDay,
  type MergePreview,
} from '../actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { isOwner, type OrgMember, type OrgRole } from '@/lib/org'
import s from './profile.module.css'

/**
 * Gộp hai nhân sự là một người — REQ-8, REQ-8b.
 *
 * ## Ba bước, cố ý không gộp một phát
 *
 * 1. Chọn người bị gộp (nạp lười danh sách khi mở).
 * 2. Xem trước: chuyển bao nhiêu, và những ngày nào **va chạm**.
 * 3. Quyết **từng** ngày va chạm. Nút Gộp khoá tới khi quyết đủ.
 *
 * ## 🔴 KHÔNG mặc định sẵn lựa chọn nào cho ngày va chạm
 *
 * Cám dỗ là chọn sẵn "giữ cả hai" cho an toàn. Nhưng *"chấm trùng"* và *"hai ca
 * thật trong ngày"* nhìn **giống hệt nhau** trong dữ liệu — một mặc định là hệ
 * thống đang đoán hộ đúng chỗ nó không biết. Mặc định "giữ cả hai" nhân đôi một
 * ngày công không có thật; mặc định giữ một bên xoá mất một ca công thật. Cả hai
 * đều ra tiền sai, nên bắt người dùng chọn.
 *
 * ## Namespace
 *
 * Client Component ⇒ chỉ `org` + `errors` (allowlist của `[locale]/layout.tsx`).
 * Xem docblock của `MemberIdentityEdit`.
 */
export function MemberMergePanel({ member, role }: { member: OrgMember; role: OrgRole }) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')

  const [open, setOpen] = useState(false)
  const [candidates, setCandidates] = useState<MergeCandidate[] | null>(null)
  const [fromId, setFromId] = useState('')
  const [preview, setPreview] = useState<MergePreview | null>(null)
  const [choices, setChoices] = useState<Record<string, MergeConflictDay['keep']>>({})
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, startTransition] = useTransition()

  // Gộp là thao tác của Chủ; server đã enforce (`ORG_004`), UI chỉ phản chiếu.
  if (!isOwner(role)) return null

  function fail(code?: string) {
    setError(tErrors(errorMessageKeyForCode(code)))
  }

  function openPanel() {
    setOpen(true)
    setError(null)
    if (candidates) return
    startTransition(async () => {
      const r = await listMergeCandidates(member.id)
      if (r.ok) setCandidates(r.members ?? [])
      else fail(r.errorCode)
    })
  }

  function loadPreview(id: string) {
    setFromId(id)
    setPreview(null)
    setChoices({})
    setConfirming(false)
    setError(null)
    if (!id) return
    startTransition(async () => {
      const r = await getMergePreview(member.id, id)
      if (r.ok && r.preview) setPreview(r.preview)
      else fail(r.errorCode)
    })
  }

  /**
   * Áp dụng một lựa chọn cho mọi ngày **chưa quyết**.
   *
   * 🔴 `prev[date] ?? k` — KHÔNG `k` thẳng. Nút này **không được đè** lên ngày
   * người dùng đã cân nhắc và bấm riêng: họ mở từng ngày ra xem chính vì ngày
   * đó khác những ngày kia. Ghi đè âm thầm là xoá đúng phần công họ vừa nghĩ.
   *
   * Vì sao cần nút này: kiểm trên dữ liệu thật 2026-09-11 cho **37 ngày va
   * chạm** — 37 hàng × 3 nút. Bắt quyết từng ngày là đúng về nguyên tắc nhưng
   * ở quy mô đó thì không ai làm nổi, và một tính năng không dùng được đúng
   * lúc cần nhất thì bằng không có.
   */
  function applyToRemaining(k: MergeConflictDay['keep']) {
    setChoices((prev) => {
      const next = { ...prev }
      for (const d of preview?.conflict_days ?? []) next[d] = prev[d] ?? k
      return next
    })
  }

  function submit() {
    setError(null)
    startTransition(async () => {
      const resolutions: MergeConflictDay[] = (preview?.conflict_days ?? []).map((date) => ({
        date,
        keep: choices[date],
      }))
      const r = await mergeMembers(member.id, fromId, resolutions)
      if (r.ok) {
        setDone(true)
        setOpen(false)
      } else {
        fail(r.errorCode)
      }
    })
  }

  /*
   * Vo chung cho ca ba trang thai. Kiem tren trinh duyet 2026-09-11: thieu no
   * thi khoi nay TROI giua hai section khac, khong tieu de, nhin nhu mot nut
   * lac — trong khi day la thao tac khong hoan tac duoc, thu can noi bat nhat.
   */
  const shell = (children: React.ReactNode) => (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>{t('mergeSectionTitle')}</h2>
      <div className={s.actions}>{children}</div>
    </section>
  )

  if (done) return shell(<p className={s.note}>{t('mergeDone')}</p>)

  if (!open) {
    return shell(
      <button type="button" className={s.actionBtn} onClick={openPanel}>
        {t('mergeOpen')}
      </button>,
    )
  }

  const conflicts = preview?.conflict_days ?? []
  const allDecided = conflicts.every((d) => choices[d])
  const blocked = (preview?.blocked_by?.length ?? 0) > 0

  return shell(
    <>
      <p className={s.note}>{t('mergeLead')}</p>

      <label className={s.actionField}>
        <span>{t('mergePick')}</span>
        <select value={fromId} disabled={pending} onChange={(e) => loadPreview(e.target.value)}>
          <option value="">—</option>
          {(candidates ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.display_name}
              {c.phone_number ? ` · ${c.phone_number}` : ''}
            </option>
          ))}
        </select>
      </label>

      {/* Kỳ đã khoá sổ / đã chốt trả: nói ra kỳ nào, và nói việc cần làm tiếp. */}
      {blocked ? (
        <div className={s.scopeWarn}>
          <p>{t('mergeBlockedLead')}</p>
          <ul>
            {preview?.blocked_by.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {preview && !blocked ? (
        <>
          <p className={s.note}>
            {t('mergeMoveCount', { count: preview.move_counts.entries ?? 0 })}
          </p>

          {conflicts.length > 0 ? (
            <div className={s.scopeWarn}>
              <p>{t('mergeConflictLead', { count: conflicts.length })}</p>

              {/*
                Áp dụng hàng loạt. Đặt TRÊN danh sách vì với 37 ngày, người dùng
                phải thấy lối ra trước khi phải cuộn qua 37 hàng mới biết là có.
              */}
              <div className={s.scopeItem}>
                <span>{t('mergeBulkLabel')}</span>
                {(['target', 'source', 'both'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={s.actionBtn}
                    onClick={() => applyToRemaining(k)}
                  >
                    {k === 'target'
                      ? t('mergeKeepTarget')
                      : k === 'source'
                        ? t('mergeKeepSource')
                        : t('mergeKeepBoth')}
                  </button>
                ))}
              </div>

              <p className={s.note}>
                {t('mergeProgress', {
                  done: conflicts.filter((d) => choices[d]).length,
                  total: conflicts.length,
                })}
              </p>

              {conflicts.map((date) => (
                <div key={date} className={s.scopeItem}>
                  <span>{date}</span>
                  {/*
                    Ba nút, KHÔNG cái nào được chọn sẵn — xem docblock đầu file.
                    `target` = giữ bên người đang mở; `source` = giữ bên bị gộp.
                  */}
                  {(['target', 'source', 'both'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={choices[date] === k ? `${s.actionBtn} ${s.actionPrimary}` : s.actionBtn}
                      onClick={() => setChoices((prev) => ({ ...prev, [date]: k }))}
                    >
                      {k === 'target'
                        ? t('mergeKeepTarget')
                        : k === 'source'
                          ? t('mergeKeepSource')
                          : t('mergeKeepBoth')}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : null}

          {confirming ? (
            <div className={s.scopeConfirm}>
              {/* Không hoàn tác được — cùng mức nghiêm trọng với xoá tổ chức. */}
              <p className={s.scopeWarn}>
                {t('mergeConfirmWarn', { name: preview.from_member.display_name })}
              </p>
              <button
                type="button"
                className={`${s.actionBtn} ${s.actionPrimary}`}
                disabled={pending}
                onClick={submit}
              >
                {pending ? <ButtonSpinner /> : null}
                {t('mergeConfirmYes')}
              </button>
              <button
                type="button"
                className={s.actionBtn}
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                {t('cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={`${s.actionBtn} ${s.actionPrimary}`}
              disabled={pending || !allDecided}
              onClick={() => setConfirming(true)}
            >
              {t('mergeSubmit')}
            </button>
          )}

          {!allDecided ? <p className={s.note}>{t('mergeDecideFirst')}</p> : null}
        </>
      ) : null}

      <button type="button" className={s.actionBtn} disabled={pending} onClick={() => setOpen(false)}>
        {t('cancel')}
      </button>

      {error ? <p className={s.error}>{error}</p> : null}
    </>,
  )
}
