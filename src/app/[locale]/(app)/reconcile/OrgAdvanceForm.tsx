'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import {
  createOrgAdvance,
  deleteOrgAdvance,
  updateOrgAdvance,
  type OrgAdvanceInput,
} from './org-advance-actions'
import s from './OrgReconcile.module.css'

/**
 * Một **khoản tạm ứng / khoản trừ** — đang tạo mới cho một nhân sự, hoặc đang sửa một
 * khoản đã có. **O9** REQ-1, REQ-2.
 *
 * Một component cho cả hai luồng, cùng lý do như `OrgEntryRowForm`: hai luồng dùng
 * **cùng** ô nhập và **cùng** luật. Tách đôi thì mỗi lần đổi luật phải sửa hai chỗ, và
 * chỗ bị bỏ sót sẽ là chỗ ít người bấm hơn.
 *
 * ⚪ Chỉ render cho **Chủ** và **Kế toán** — nơi gọi quyết định, xem `OrgReconcile`.
 */
export function OrgAdvanceForm({
  memberId,
  members,
  defaultDate,
  row,
}: {
  /** Cố định khi sửa; khi tạo mới thì `undefined` và người dùng tự chọn. */
  memberId?: string
  /** Danh sách để chọn người khi tạo mới. Rỗng khi đang sửa. */
  members: { id: string; display_name: string }[]
  /**
   * ⚪ KHONG nhan `locale`: day la Client Component nen no dung `useTranslations`,
   * lay locale tu context. Truyen them mot prop `locale` la tao ra hai nguon su that
   * cho cung mot thu.
   */
  defaultDate: string
  /** `undefined` = tạo mới. */
  row?: {
    id: string
    date: string
    amount: number
    type: 'advance' | 'deduction'
    note: string | null
  }
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const [pending, startTransition] = useTransition()
  const [errorCode, setErrorCode] = useState<string | null>(null)
  /** Nút vừa bấm — Lưu và Xoá dùng chung `pending`, không có nó thì cả hai cùng quay. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const editing = row !== undefined

  const [member, setMember] = useState(memberId ?? members[0]?.id ?? '')
  const [date, setDate] = useState(row?.date ?? defaultDate)
  const [amount, setAmount] = useState(row ? String(row.amount) : '')
  const [type, setType] = useState<OrgAdvanceInput['type']>(row?.type ?? 'advance')
  const [note, setNote] = useState(row?.note ?? '')

  const amountNum = Number(amount)
  /*
   * `> 0` chứ không `>= 0`: server khai `@IsPositive()`, nên một khoản `0` sẽ bị trả
   * **400**. Chặn ở đây để người dùng không bấm Lưu rồi mới biết.
   *
   * ⚪ Và `0` cũng không có nghĩa nghiệp vụ: "đã ứng 0 đồng" chính là *"chưa ứng"*, tức
   * là **đừng ghi dòng nào cả**.
   */
  const amountBad = !Number.isFinite(amountNum) || amountNum <= 0

  const dirty =
    editing &&
    (date !== row.date ||
      amountNum !== row.amount ||
      type !== row.type ||
      (note.trim() || null) !== (row.note?.trim() || null))

  const blocked = pending || amountBad || !date || (!editing && !member) || (editing && !dirty)

  function run(action: () => Promise<{ ok: boolean; errorCode?: string }>, key: string) {
    setErrorCode(null)
    setBusyKey(key)
    startTransition(async () => {
      const result = await action()
      // Lỗi hiện **tại dòng này** — khi ghi cho nhiều người mà một dòng lỗi, một thông
      // báo chung là vô dụng.
      if (!result.ok) setErrorCode(result.errorCode ?? 'UNKNOWN')
      else if (!editing) {
        // Tạo xong thì trả ô về mặc định để ghi tiếp, nhưng **giữ** người và loại: ghi
        // nhiều khoản cho cùng một người là việc thường gặp cuối kỳ.
        setAmount('')
        setNote('')
      }
    })
  }

  return (
    <div className={s.advRow}>
      {!editing && members.length > 0 ? (
        <select
          className={s.field}
          aria-label={t('advancePickMember')}
          value={member}
          onChange={(e) => setMember(e.target.value)}
          disabled={pending}
        >
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.display_name}
            </option>
          ))}
        </select>
      ) : null}

      <input
        className={s.fieldDate}
        aria-label={t('advanceDate')}
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        disabled={pending}
      />

      <select
        className={s.fieldNarrow}
        aria-label={t('advanceType')}
        value={type}
        onChange={(e) => setType(e.target.value as OrgAdvanceInput['type'])}
        disabled={pending}
      >
        {/*
          Hai loại phân biệt bằng **chữ**, không chỉ bằng màu — đây là con số tiền, và
          màu một mình thì người mù màu không đọc được.
        */}
        <option value="advance">{t('advanceTypeAdvance')}</option>
        <option value="deduction">{t('advanceTypeDeduction')}</option>
      </select>

      <input
        className={s.fieldAmount}
        aria-label={t('advanceAmount')}
        type="number"
        min={1}
        step={1000}
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        disabled={pending}
      />

      <input
        className={s.field}
        aria-label={t('advanceNote')}
        type="text"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        disabled={pending}
      />

      <div className={s.advActions}>
        <button
          className={s.saveBtn}
          type="button"
          disabled={blocked}
          aria-busy={pending && busyKey === 'save'}
          onClick={() =>
            run(
              () =>
                editing
                  ? updateOrgAdvance(row.id, { date, amount: amountNum, type, note })
                  : createOrgAdvance({
                      member_id: member,
                      date,
                      amount: amountNum,
                      type,
                      note,
                    }),
              'save',
            )
          }
        >
          {pending && busyKey === 'save' ? <ButtonSpinner /> : null}
          {pending && busyKey === 'save'
            ? t('advanceSaving')
            : editing
              ? t('advanceEdit')
              : t('advanceSave')}
        </button>

        {editing ? (
          <button
            className={s.deleteBtn}
            type="button"
            disabled={pending}
            aria-busy={pending && busyKey === 'delete'}
            onClick={() => {
              /*
               * Xác nhận trước khi xoá. `confirm` là đủ: server xoá **mềm**, nên hồi
               * lại được — nhưng vẫn phải hỏi, vì đây là **tiền**, và người bị ảnh
               * hưởng không phải người đang bấm.
               */
              if (!window.confirm(t('advanceDeleteConfirm'))) return
              run(() => deleteOrgAdvance(row.id), 'delete')
            }}
          >
            {pending && busyKey === 'delete' ? <ButtonSpinner /> : null}
            {t('advanceDelete')}
          </button>
        ) : null}
      </div>

      {errorCode ? (
        <p className={s.rowError}>{tErrors(errorMessageKeyForCode(errorCode))}</p>
      ) : null}
    </div>
  )
}
