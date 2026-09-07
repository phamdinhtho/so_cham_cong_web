'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  updateMemberSalary,
  updateAnnualLeaveDays,
  updateStandardWorkDays,
} from '@/app/[locale]/(app)/settings/org-salary-actions'
import { ButtonSpinner } from '@/components/Spinner'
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
  annualLeaveDays,
  canEdit,
  locale,
}: {
  members: OrgMember[]
  role: OrgRole
  standardWorkDays: number
  /** O8 REQ-1 — mức phép năm mặc định của tổ chức. */
  annualLeaveDays: number
  canEdit: boolean
  locale: string
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()
  const [pending, startTransition] = useTransition()
  /** Việc nào đang chờ server — ba việc ở đây dùng chung `pending`. */
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [days, setDays] = useState(standardWorkDays)
  const [leaveDays, setLeaveDays] = useState(annualLeaveDays)

  // Trước 2026-08-03: `canEdit && v2`. Cờ `orgV2Enabled()` đã bị xoá toàn dự án.
  const editable = canEdit
  const withMoney = canSeeMoney(role)
  const money = new Intl.NumberFormat(locale)

  /*
   * REQ-5.3 — ô "số ngày công chuẩn" **chỉ xuất hiện khi có ≥1 nhân sự lương tháng**.
   *
   * Không đẩy một ô cấu hình vào mặt tổ chức chỉ dùng lương khoán: với họ nó là một con
   * số không ảnh hưởng gì, và một ô cài đặt không ảnh hưởng gì là một ô gây phân vân.
   */
  const hasMonthly = members.some((m) => m.salary_model === 'MONTHLY')
  // F-073 / 5.7 — cảnh báo trước khi lưu nói RÕ bao nhiêu người bị tính lại.
  const monthlyCount = members.filter((m) => m.salary_model === 'MONTHLY').length

  function saveModel(member: OrgMember, next: SalaryModel, base?: number, rate?: number) {
    setMessage(null)
    setBusyKey('model')
    startTransition(async () => {
      const r = await updateMemberSalary(member.id, next, base, rate)
      setMessage(r.ok ? t('salarySaved') : tErrors(errorMessageKeyForCode(r.errorCode)))
    })
  }

  function saveLeaveDays(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    setBusyKey('leaveDays')
    startTransition(async () => {
      const r = await updateAnnualLeaveDays(leaveDays)
      setMessage(r.ok ? t('salarySaved') : tErrors(errorMessageKeyForCode(r.errorCode)))
    })
  }

  function saveDays(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    setBusyKey('days')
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
              {/* Một cột cho CẢ HAI trường tiền: lương cơ bản (tháng) / đơn giá giờ
                  (O22) — mỗi hàng chỉ có một trong hai, thêm cột riêng là một cột
                  toàn dấu gạch. */}
              {withMoney && <th scope="col">{t('salaryMoneyColumn')}</th>}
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
          {days !== standardWorkDays ? (
            <p className={s.warning}>{t('salaryDaysRecomputeWarning', { count: monthlyCount })}</p>
          ) : null}
          {editable ? (
            <button
              className={s.submit}
              type="submit"
              disabled={pending || days === standardWorkDays}
              aria-busy={pending && busyKey === 'days'}
            >
              {pending && busyKey === 'days' ? <ButtonSpinner /> : null}
              {pending ? t('salarySaving') : t('salarySave')}
            </button>
          ) : null}
        </form>
      ) : null}

      {/*
        O8 REQ-1 — số ngày phép năm. KHÔNG gate sau `hasMonthly` như ô trên:
        phép năm áp cho mọi nhân sự, kể cả nhóm khoán (họ vẫn xin nghỉ, vẫn
        được duyệt — chỉ là ngày đó không sinh tiền, xem Out of Scope 1 của spec).
      */}
      <form className={s.daysForm} onSubmit={saveLeaveDays}>
        <label className={s.field} htmlFor={`${uid}-leave-days`}>
          <span className={s.label}>{t('leaveAnnualDaysLabel')}</span>
          <input
            id={`${uid}-leave-days`}
            className={s.input}
            type="number"
            inputMode="numeric"
            min="0"
            max="366"
            step="1"
            value={leaveDays}
            disabled={!editable || pending}
            onChange={(e) => setLeaveDays(Number.parseInt(e.target.value, 10))}
          />
          <span className={s.hint}>{t('leaveAnnualDaysHint')}</span>
        </label>
        {leaveDays !== annualLeaveDays ? (
          <p className={s.warning}>
            {t('salaryLeaveDaysRecomputeWarning', { count: members.length })}
          </p>
        ) : null}
        {editable ? (
          <button
            className={s.submit}
            type="submit"
            disabled={pending || leaveDays === annualLeaveDays}
            aria-busy={pending && busyKey === 'leaveDays'}
          >
            {pending && busyKey === 'leaveDays' ? <ButtonSpinner /> : null}
            {pending ? t('salarySaving') : t('salarySave')}
          </button>
        ) : null}
      </form>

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
  onSave: (m: OrgMember, next: SalaryModel, base?: number, rate?: number) => void
}) {
  const t = useTranslations('org')
  const savedModel: SalaryModel =
    member.salary_model === 'MONTHLY'
      ? 'MONTHLY'
      : member.salary_model === 'HOURLY'
        ? 'HOURLY'
        : 'PIECE_RATE'
  /*
   * 🔴 `model` là LỰA CHỌN ĐANG GÕ DỞ, không phải mô hình đã lưu (`savedModel`).
   *
   * Trước 2026-08-04 select đọc thẳng từ `member.salary_model` — nghĩa là ô tiền chỉ
   * hiện SAU khi đã lưu được mô hình, mà lưu MONTHLY/HOURLY lại đòi số tiền > 0:
   * người dùng không có cách nào nhập tiền cho người đang ở khoán. Chọn xong mô hình
   * thì ô tiền hiện ra ngay, gõ số rồi rời ô là lưu.
   */
  const [model, setModel] = useState<SalaryModel>(savedModel)
  const [base, setBase] = useState(member.base_salary ?? 0)
  // ⚠️ `?? 0` ở đây là STATE Ô NHẬP, không phải hiển thị tiền: ô này chỉ render cho
  // người `canSeeMoney` (cột đã ẩn với Quản lý), nên key vắng nghĩa là "chưa đặt".
  const [rate, setRate] = useState(member.hourly_rate ?? 0)

  const isMonthly = model === 'MONTHLY'
  const isHourly = model === 'HOURLY'
  // F-073 / 5.7 — đang gõ khác giá trị đã lưu: rời ô là lưu, nên nói trước.
  const rowDirty =
    model !== savedModel ||
    (isMonthly && base !== (member.base_salary ?? 0)) ||
    (isHourly && rate !== (member.hourly_rate ?? 0))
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
      <td data-label={t('salaryModelColumn')}>
        <select
          className={s.select}
          value={model}
          disabled={!editable || pending}
          aria-label={`${t('salaryModelColumn')} — ${member.display_name}`}
          onChange={(e) => {
            const next = e.target.value as SalaryModel
            setModel(next)
            /*
             * Chọn mô hình cần tiền mà chưa có số > 0: KHÔNG gửi (server sẽ 400) —
             * ô tiền vừa hiện ra, nhập xong rời ô là lưu. Có sẵn số (đổi qua lại
             * giữa các mô hình) thì lưu ngay.
             */
            if (next === 'MONTHLY' && base <= 0) return
            if (next === 'HOURLY' && rate <= 0) return
            onSave(
              member,
              next,
              next === 'MONTHLY' ? base : undefined,
              next === 'HOURLY' ? rate : undefined,
            )
          }}
        >
          <option value="PIECE_RATE">{t('salaryModelPieceRate')}</option>
          <option value="MONTHLY">{t('salaryModelMonthly')}</option>
          <option value="HOURLY">{t('salaryModelHourly')}</option>
        </select>
        {rowDirty ? <span className={s.rowWarning}>{t('salaryMemberRecomputeWarning')}</span> : null}
      </td>
      {withMoney && (
        <td data-label={t('salaryMoneyColumn')}>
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
                // Lưu cả khi SỐ không đổi nhưng MÔ HÌNH chưa lưu (vừa chuyển từ khoán).
                if (base > 0 && (base !== member.base_salary || savedModel !== 'MONTHLY'))
                  onSave(member, 'MONTHLY', base)
              }}
            />
          ) : isHourly ? (
            <input
              className={s.input}
              type="number"
              inputMode="numeric"
              min="1"
              step="1000"
              value={rate}
              disabled={!editable || pending}
              aria-label={`${t('hourlyRateLabel')} — ${member.display_name}`}
              onChange={(e) => setRate(Number.parseInt(e.target.value, 10) || 0)}
              onBlur={() => {
                if (rate > 0 && (rate !== member.hourly_rate || savedModel !== 'HOURLY'))
                  onSave(member, 'HOURLY', undefined, rate)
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
        <td className={s.num} data-label={t('salaryPerDay')}>
          {perDay === null ? <span className={s.dash}>—</span> : money.format(Math.round(perDay))}
        </td>
      )}
    </tr>
  )
}
