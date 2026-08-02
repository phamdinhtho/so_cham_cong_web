'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  updateMemberSalary,
  updateStandardWorkDays,
} from '@/app/[locale]/(app)/settings/org-salary-actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { canSeeMoney, type OrgMember, type OrgRole, type SalaryModel } from '@/lib/org'
import s from './OrgSalaryModelPanel.module.css'

/**
 * Mô hình lương của từng nhân sự + số ngày công chuẩn — O17 REQ-1, REQ-5, REQ-7.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 HAI CỘT, HAI LUẬT HIỂN THỊ KHÁC NHAU — đừng gộp thành một điều kiện
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * **Mô hình lương**: mọi vai đều thấy. Nó không phải trường tiền, và Quản lý **cần** nó
 * để đọc đúng bảng công — với họ, ô *"0 công"* của một kế toán nghĩa là **đủ lương**,
 * không phải **không có thu nhập**. Giấu nó khỏi Quản lý là bắt họ đọc sai bảng.
 *
 * **Lương cơ bản**: là tiền. Quản lý không thấy (`canSeeMoney` cố ý vắng `MANAGER`), và
 * backend đã **xoá hẳn key** khỏi payload nên ở đây chỉ là bố cục, không phải bảo mật.
 */
export function OrgSalaryModelPanel({
  members,
  role,
  standardWorkDays,
  canEdit,
  /** Cờ triển khai — 4 endpoint của O17 đều nằm sau `orgV2Enabled()`. */
  v2,
  locale,
}: {
  members: OrgMember[]
  role: OrgRole
  standardWorkDays: number
  canEdit: boolean
  v2: boolean
  locale: string
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const [days, setDays] = useState(standardWorkDays)

  const editable = canEdit && v2
  const withMoney = canSeeMoney(role)
  const money = new Intl.NumberFormat(locale)

  /*
   * REQ-5.3 — ô "số ngày công chuẩn" **chỉ xuất hiện khi có ≥1 nhân sự lương tháng**.
   *
   * Không đẩy một ô cấu hình vào mặt tổ chức chỉ dùng lương khoán: với họ nó là một con
   * số không ảnh hưởng gì, và một ô cài đặt không ảnh hưởng gì là một ô gây phân vân.
   */
  const hasMonthly = members.some((m) => m.salary_model === 'MONTHLY')

  function saveModel(member: OrgMember, next: SalaryModel, base?: number) {
    setMessage(null)
    startTransition(async () => {
      const r = await updateMemberSalary(member.id, next, base)
      setMessage(r.ok ? t('salarySaved') : tErrors(errorMessageKeyForCode(r.errorCode)))
    })
  }

  function saveDays(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const r = await updateStandardWorkDays(days)
      setMessage(r.ok ? t('salarySaved') : tErrors(errorMessageKeyForCode(r.errorCode)))
    })
  }

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('salaryModelLead')}</p>
      {!canEdit ? <p className={s.hint}>{t('salaryOwnerOnlyHint')}</p> : null}

      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">{t('advancePickMember')}</th>
              <th scope="col">{t('salaryModelColumn')}</th>
              {withMoney && <th scope="col">{t('salaryBaseLabel')}</th>}
              {withMoney && hasMonthly && <th scope="col">{t('salaryPerDay')}</th>}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <SalaryRow
                key={m.id}
                member={m}
                editable={editable}
                pending={pending}
                withMoney={withMoney}
                showPerDay={withMoney && hasMonthly}
                standardWorkDays={days}
                money={money}
                onSave={saveModel}
              />
            ))}
          </tbody>
        </table>
      </div>

      {hasMonthly ? (
        <form className={s.daysForm} onSubmit={saveDays}>
          <label className={s.field} htmlFor={`${uid}-days`}>
            <span className={s.label}>{t('salaryStandardDaysLabel')}</span>
            <input
              id={`${uid}-days`}
              className={s.input}
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              step="1"
              value={days}
              disabled={!editable || pending}
              onChange={(e) => setDays(Number.parseInt(e.target.value, 10))}
            />
            <span className={s.hint}>{t('salaryStandardDaysHint')}</span>
          </label>
          {editable ? (
            <button className={s.submit} type="submit" disabled={pending || days === standardWorkDays}>
              {pending ? t('salarySaving') : t('salarySave')}
            </button>
          ) : null}
        </form>
      ) : null}

      {message ? <p className={s.note}>{message}</p> : null}
    </div>
  )
}

/** Một hàng — tách ra vì mỗi hàng giữ **state riêng** của ô lương đang gõ dở. */
function SalaryRow({
  member,
  editable,
  pending,
  withMoney,
  showPerDay,
  standardWorkDays,
  money,
  onSave,
}: {
  member: OrgMember
  editable: boolean
  pending: boolean
  withMoney: boolean
  showPerDay: boolean
  standardWorkDays: number
  money: Intl.NumberFormat
  onSave: (m: OrgMember, next: SalaryModel, base?: number) => void
}) {
  const t = useTranslations('org')
  const model: SalaryModel = member.salary_model === 'MONTHLY' ? 'MONTHLY' : 'PIECE_RATE'
  const [base, setBase] = useState(member.base_salary ?? 0)

  const isMonthly = model === 'MONTHLY'
  /*
   * ⚠️ `base_salary` có thể **vắng key** (Quản lý) chứ không phải bằng 0. Chỉ tính lương
   * ngày khi thật sự có số — nếu không sẽ hiện "0 đ/ngày" như một sự thật đã đo được.
   */
  const perDay =
    isMonthly && typeof member.base_salary === 'number' && standardWorkDays > 0
      ? member.base_salary / standardWorkDays
      : null

  return (
    <tr>
      <td>{member.display_name}</td>
      <td>
        <select
          className={s.select}
          value={model}
          disabled={!editable || pending}
          aria-label={`${t('salaryModelColumn')} — ${member.display_name}`}
          onChange={(e) => {
            const next = e.target.value as SalaryModel
            onSave(member, next, next === 'MONTHLY' ? base : undefined)
          }}
        >
          <option value="PIECE_RATE">{t('salaryModelPieceRate')}</option>
          <option value="MONTHLY">{t('salaryModelMonthly')}</option>
        </select>
      </td>
      {withMoney && (
        <td>
          {isMonthly ? (
            <input
              className={s.input}
              type="number"
              inputMode="numeric"
              min="1"
              step="1000"
              value={base}
              disabled={!editable || pending}
              aria-label={`${t('salaryBaseLabel')} — ${member.display_name}`}
              onChange={(e) => setBase(Number.parseInt(e.target.value, 10) || 0)}
              onBlur={() => {
                if (base > 0 && base !== member.base_salary) onSave(member, 'MONTHLY', base)
              }}
            />
          ) : (
            /* Dấu gạch, KHÔNG `0`: người hưởng khoán không có lương cơ bản, và `0`
               ở ô này đọc thành "lương cơ bản của họ là 0 đồng". */
            <span className={s.dash}>—</span>
          )}
        </td>
      )}
      {showPerDay && (
        <td className={s.num}>{perDay === null ? <span className={s.dash}>—</span> : money.format(Math.round(perDay))}</td>
      )}
    </tr>
  )
}
