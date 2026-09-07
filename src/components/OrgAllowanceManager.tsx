'use client'

import { useTranslations } from 'next-intl'
import { useId, useMemo, useState, useTransition } from 'react'
import {
  createOrgAllowance,
  deleteOrgAllowance,
  updateOrgAllowance,
  type OrgAllowanceActionResult,
} from '@/app/[locale]/(app)/settings/org-allowance-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { AllowanceFrequency } from '@/lib/models'
import type { OrgMember, OrgRole } from '@/lib/org'
import {
  canReadOrgAllowances,
  canWriteOrgAllowances,
  orgAllowanceAmount,
  orgAllowanceDailyRate,
  resolveOrgAllowanceTarget,
  sortOrgAllowances,
  type OrgAllowance,
} from '@/lib/org-allowances'
import s from './OrgAllowanceManager.module.css'

const FREQUENCIES: readonly AllowanceFrequency[] = ['hour', 'day', 'week', 'month']

/**
 * **Phụ cấp theo nhân sự** — khối cấp tổ chức của `/settings` (O2, `org_work_types`
 * REQ-7 · REQ-2.2 · REQ-3).
 *
 * Khuôn lấy từ `AllowanceManager` (bản cá nhân): danh sách + form cùng file, `items`
 * luôn từ props và **không** copy vào state — sau mỗi Server Action,
 * `revalidatePath` render lại và props tự cập nhật. Copy vào state là tự tạo hai
 * nguồn sự thật rồi để chúng lệch nhau.
 *
 * Khác bản cá nhân đúng ba chỗ, và cả ba đều có lý do nghiệp vụ:
 *
 * 1. **Mỗi khoản gán cho một nhân sự** (`member_id`) → form có thêm ô chọn người.
 * 2. **Quyền theo vai trò**: Manager không thấy khối này, Kế toán/Nhân sự chỉ đọc.
 * 3. **Không có tổng "quy đổi mỗi ngày" cho cả bảng** — xem ghi chú ở phần danh sách.
 */
export function OrgAllowanceManager({
  locale,
  role,
  items,
  members,
}: {
  locale: string
  /** Vai trò của **người đang xem** trong tổ chức. Quyết định đọc/ghi/ẩn khối. */
  role: OrgRole
  /**
   * `GET /allowances?scope=org`.
   *
   * ⚠️ Với vai trò `MEMBER`, backend **đã lọc theo hàng**
   * (`member_id = <tôi> OR member_id IS NULL`). Component **không** dựng tầng lọc
   * thứ hai: lọc lần nữa ở đây chỉ tạo ra một luật thứ hai để trôi lệch, mà lại
   * không thêm chút an toàn nào (mọi thứ chạy trên máy người dùng đều sửa được).
   */
  items: OrgAllowance[]
  /** `GET /organizations/members` — để đổi `member_id` thành tên người. */
  members: OrgMember[]
}) {
  const t = useTranslations('orgCatalog')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [editing, setEditing] = useState<'new' | string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  // `pending` dùng chung cho form và mọi hàng — khoá này nói ĐANG chạy việc nào.
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState<AllowanceFrequency>('month')
  const [memberId, setMemberId] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const money = new Intl.NumberFormat(locale)
  const perDay = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })

  const rows = useMemo(() => sortOrgAllowances(items), [items])
  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => a.display_name.localeCompare(b.display_name, locale)),
    [members, locale],
  )

  /*
   * ⛔ MANAGER: ẩn CẢ KHỐI, không phải ẩn cột tiền — `GET /allowances?scope=org` trả
   * **403** cho vai trò này (`can_see_money`). Strip `amount` rồi vẫn hiển thị danh
   * sách là vô nghĩa: một hàng phụ cấp gần như chỉ gồm *tên người* + *một con số
   * tiền*, nên phần còn lại (*"ai được nhận phụ cấp gì"*) **bản thân nó đã là thông
   * tin về tiền** (REQ-2).
   *
   * ⚠️ Đây là lớp CUỐI, không phải lớp duy nhất: nơi gọi cũng phải **bỏ luôn** lời
   * gọi API cho Manager, vì 403 sẽ làm cả trang `/settings` lỗi chứ không chỉ để
   * khối này trống.
   *
   * 📌 Quyền suy từ **vai trò**, tuyệt đối không suy từ `hidden_field_count` — con
   * số đó chỉ để hiển thị (`allowance.dto.ts` quy tắc 12).
   */
  if (!canReadOrgAllowances(role)) return null

  const readOnly = !canWriteOrgAllowances(role)
  const editingItem = editing && editing !== 'new' ? rows.find((i) => i.id === editing) : undefined

  /**
   * 🔴 Hàng "áp cho mọi nhân sự" (`member_id === null`) sửa được **nhưng không đổi
   * được người nhận** từ màn này.
   *
   * Nếu form bắt chọn một nhân sự cho hàng đó thì mỗi lần Owner sửa một chữ trong
   * tên sẽ **âm thầm** biến khoản chung thành khoản của một người — cả tổ chức mất
   * phụ cấp, không có thông báo nào. Nên với hàng này ô chọn người biến thành chữ
   * cố định, và `updateOrgAllowance` **bỏ hẳn** `member_id` (backend hiểu "không
   * gửi" = "không đổi").
   */
  const editingEveryone = editingItem?.member_id === null

  /**
   * Hàng của một nhân sự **đã bị gỡ** cũng khoá ô chọn người, và đó là để **tránh
   * một lỗi chắc chắn xảy ra**, không phải để cho gọn:
   *
   * `assert_member_in_org` phía backend đòi `deleted_at IS NULL`, nên gửi lại đúng
   * `member_id` cũ của người đã bị gỡ sẽ bị từ chối bằng `ORG_006` ("nhân sự không
   * thuộc tổ chức này") — tức Owner **không sửa nổi** số tiền của hàng đó, chỉ xoá
   * được, mà thông báo lỗi lại nói về một chuyện khác. Bỏ hẳn `member_id` giữ hàng
   * nguyên người nhận và cho sửa tên/số tiền/tần suất bình thường.
   */
  const editingOrphan =
    editingItem !== undefined &&
    editingItem.member_id !== null &&
    !members.some((m) => m.id === editingItem.member_id)

  /** Cả hai trường hợp trên đều **giữ nguyên** người nhận khi lưu. */
  const targetLocked = editingEveryone || editingOrphan

  function openForm(item?: OrgAllowance) {
    setName(item?.name ?? '')
    const parsed = item ? orgAllowanceAmount(item) : null
    setAmount(parsed === null ? '' : String(parsed))
    setFrequency(item?.frequency ?? 'month')
    // `?? ''` gộp hai thứ khác nghĩa (`null` = mọi người, `undefined` = hàng mới)
    // thành cùng một ô rỗng — an toàn ở đây **chỉ vì** `editingEveryone` xử lý
    // trường hợp `null` riêng và ô này không được gửi lên khi đó.
    setMemberId(item?.member_id ?? '')
    setLocalError(null)
    setError(null)
    setEditing(item ? item.id : 'new')
  }

  function handleResult(result: OrgAllowanceActionResult) {
    if (result.ok) {
      setEditing(null)
      setError(null)
      return
    }
    // Không hiển thị `message` của backend (text kỹ thuật, một ngôn ngữ) — luôn qua
    // bảng mã lỗi. Ghi/đọc sai quyền ở đây về `ORG_004`, `member_id` lạ về `ORG_006`.
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()

    const trimmed = name.trim()
    if (trimmed === '') {
      setLocalError(t('allowanceNameInvalid'))
      return
    }
    // `Number('')` = 0 nên phải chặn chuỗi rỗng TRƯỚC: để lọt thì ô để trống sẽ
    // thành "phụ cấp 0 đ" — mà `0` là giá trị HỢP LỆ (REQ-4.1), nên không có cách
    // nào phân biệt sau đó.
    const parsedAmount = amount.trim() === '' ? NaN : Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setLocalError(t('allowanceAmountInvalid'))
      return
    }
    // Bắt buộc chọn người khi TẠO, và khi sửa một hàng đang gán cho một nhân sự còn
    // trong tổ chức. Hai trường hợp `targetLocked` đi nhánh dưới, không gửi trường này.
    if (!targetLocked && memberId === '') {
      setLocalError(t('allowanceMemberInvalid'))
      return
    }
    setLocalError(null)

    setBusyKey('save')
    startTransition(async () => {
      handleResult(
        editing && editing !== 'new'
          ? await updateOrgAllowance(editing, {
              name: trimmed,
              amount: parsedAmount,
              frequency,
              // `undefined` = "không đổi người nhận"; gửi `null` sẽ đổi hàng thành
              // "áp cho mọi nhân sự". Xem `UpdateOrgAllowanceInput`.
              ...(targetLocked ? {} : { member_id: memberId }),
            })
          : await createOrgAllowance({
              name: trimmed,
              amount: parsedAmount,
              frequency,
              member_id: memberId,
            }),
      )
    })
  }

  function remove(id: string) {
    // Xoá **cứng** ở backend (bảng này không có xoá mềm) — không có đường hoàn tác,
    // nên phải hỏi.
    if (!window.confirm(t('allowanceDeleteConfirm'))) return
    setBusyKey(`delete:${id}`)
    startTransition(async () => {
      handleResult(await deleteOrgAllowance(id))
    })
  }

  /** Nhãn "khoản này áp cho ai" — ba trạng thái, xem `resolveOrgAllowanceTarget`. */
  function targetLabel(item: OrgAllowance): string {
    const target = resolveOrgAllowanceTarget(item, members)
    if (target.kind === 'everyone') return t('allowanceTargetEveryone')
    if (target.kind === 'member') return target.member.display_name
    // Có `member_id` nhưng không có trong danh sách nhân sự: `DELETE /members/:id` là
    // xoá mềm và KHÔNG dọn bảng `allowances`. Nói thẳng thay vì để ô trống — ô trống
    // đọc thành "khoản này không của ai", trong khi sự thật là "của một người đã bị
    // gỡ", và đó mới là thứ Owner cần biết để đi xoá.
    return t('allowanceTargetOrphan')
  }

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('allowanceLead')}</p>

      {/* Kế toán (REQ-2.3) và Nhân sự (REQ-3): thấy đủ số tiền, không ghi được. Nói
          ra thay vì chỉ ẩn nút — người dùng đi tìm nút "Thêm" sẽ tưởng trang lỗi. */}
      {readOnly ? <p className={s.readOnly}>{t('allowanceReadOnlyHint')}</p> : null}

      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {!readOnly && editing ? (
        <form className={s.form} onSubmit={submit}>
          <label className={s.field} htmlFor={`${uid}-name`}>
            <span className={s.label}>{t('allowanceFieldName')}</span>
            <input
              id={`${uid}-name`}
              className={s.input}
              type="text"
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>

          <div className={s.row}>
            <label className={s.field} htmlFor={`${uid}-amount`}>
              <span className={s.label}>{t('allowanceFieldAmount')}</span>
              <input
                id={`${uid}-amount`}
                className={s.input}
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>

            <label className={s.field} htmlFor={`${uid}-frequency`}>
              <span className={s.label}>{t('allowanceFieldFrequency')}</span>
              <select
                id={`${uid}-frequency`}
                className={s.input}
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as AllowanceFrequency)}
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {t(`allowanceFrequency.${f}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {targetLocked ? (
            /* Không render ô chọn người cho hàng "áp cho mọi nhân sự" (một ô select ở
               đây là một cú bấm cách khoản chung với việc bị gán cho một người) cũng
               như cho hàng của nhân sự đã bị gỡ (gửi lại id đó là `ORG_006` chắc
               chắn — xem `editingOrphan`). */
            <div className={s.field}>
              <span className={s.label}>{t('allowanceFieldMember')}</span>
              <p className={s.fixedTarget}>
                {editingEveryone ? t('allowanceEveryoneLocked') : t('allowanceOrphanLocked')}
              </p>
            </div>
          ) : (
            <label className={s.field} htmlFor={`${uid}-member`}>
              <span className={s.label}>{t('allowanceFieldMember')}</span>
              <select
                id={`${uid}-member`}
                className={s.input}
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                required
              >
                <option value="">{t('allowanceMemberPlaceholder')}</option>
                {/*
                  ⚠️ KHÔNG có tuỳ chọn "áp cho mọi nhân sự" — cố ý. Backend nhận
                  `member_id: null` với nghĩa đó (OQ-2) và màn này ĐỌC được các hàng
                  như vậy, nhưng đường TẠO chưa mở: nó là quyết định về chi phí của
                  cả tổ chức, và một tuỳ chọn nằm ngay cạnh tên người trong cùng một
                  select thì chọn nhầm là nhân khoản tiền lên bằng số nhân sự. Khi
                  cần, thêm một lựa chọn TÁCH BIỆT + có xác nhận.
                */}
                {sortedMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.display_name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {localError ? (
            <p className={s.formError} role="alert">
              {localError}
            </p>
          ) : null}

          <div className={s.actions}>
            <button
              className={s.submit}
              type="submit"
              disabled={pending}
              aria-busy={pending && busyKey === 'save'}
            >
              {pending && busyKey === 'save' ? <ButtonSpinner /> : null}
              {t('allowanceSave')}
            </button>
            <button
              className={s.cancel}
              type="button"
              onClick={() => setEditing(null)}
              disabled={pending}
            >
              {t('allowanceCancel')}
            </button>
          </div>
        </form>
      ) : null}

      {!readOnly && !editing ? (
        members.length === 0 ? (
          /* Không có nhân sự thì không có gì để gán vào: hiện nút "Thêm" sẽ dẫn tới
             một select rỗng và một lỗi 400 không giải thích được nguyên nhân thật. */
          <p className={s.empty}>{t('allowanceNoMembers')}</p>
        ) : (
          <button className={s.addButton} type="button" onClick={() => openForm()}>
            {t('allowanceAddNew')}
          </button>
        )
      ) : null}

      {/*
        📌 Cố ý KHÔNG có dòng tổng "quy đổi mỗi ngày" cho cả bảng như bản cá nhân.
        Ở bản cá nhân mọi khoản đều của **một** người nên tổng là một con số có
        nghĩa. Ở đây thì không: một hàng `member_id === null` áp cho **mọi** nhân sự,
        nên chi phí thật của nó là `mức/ngày × số nhân sự` — cộng thẳng vào tổng là
        nói một con số thấp hơn thực tế, mà lại trông như một con số chắc chắn. Thêm
        nữa, với người xem là Nhân sự, backend chỉ trả **một phần** bảng, nên "tổng"
        của họ là tổng của một tập đã bị lọc. Tổng chi phụ cấp toàn tổ chức thuộc
        O13/O17 (kỳ lương), nơi có đủ số nhân sự theo từng kỳ để tính đúng.
      */}
      {rows.length === 0 ? (
        <p className={s.empty}>{t('allowanceEmpty')}</p>
      ) : (
        <ul className={s.list}>
          {rows.map((item) => {
            const value = orgAllowanceAmount(item)
            const hidden = item.hidden_field_count ?? 0
            return (
              <li key={item.id} className={s.item}>
                <div className={s.itemBody}>
                  <span className={s.itemName}>{item.name}</span>
                  {/* Nhãn người nhận là thứ phân biệt hai hàng cùng tên cùng số
                      tiền, nên nó đứng ngay dưới tên chứ không lẫn vào dòng meta. */}
                  <span
                    className={item.member_id === null ? s.targetEveryone : s.target}
                    data-orphan={
                      item.member_id !== null && !members.some((m) => m.id === item.member_id)
                        ? 'true'
                        : undefined
                    }
                  >
                    {targetLabel(item)}
                  </span>
                  <span className={s.itemMeta}>
                    {/* `value === null` = backend trả một `amount` không đọc được
                        (hoặc đã bị strip). Vẽ "—" thay vì `NaN`, và tuyệt đối không
                        vẽ `0`: `0` là một khoản phụ cấp hợp lệ (REQ-4.1). */}
                    {value === null ? t('allowanceAmountUnknown') : money.format(Math.round(value))}
                    {' · '}
                    {t(`allowanceFrequency.${item.frequency}`)}
                    {' · '}
                    {/*
                      Mức quy đổi theo ngày, đặt cạnh số gốc để so được các khoản
                      khác tần suất: `hour` × 8 và `month` ÷ 30 là những phép đổi
                      người dùng KHÔNG đoán được. Công thức nằm ở
                      `orgAllowanceDailyRate` và PHẢI khớp `allowanceDailyRate` của
                      `src/lib/stats.ts` — lệch là web nói hai con số khác nhau cho
                      cùng một khoản.
                    */}
                    {t('allowancePerDay', { value: perDay.format(orgAllowanceDailyRate(item)) })}
                    {hidden > 0 ? ` · ${t('allowanceHiddenFields', { count: hidden })}` : ''}
                  </span>
                </div>
                {readOnly ? null : (
                  <div className={s.itemActions}>
                    <button
                      className={s.ghostBtn}
                      type="button"
                      onClick={() => openForm(item)}
                      disabled={pending}
                    >
                      {t('allowanceEdit')}
                    </button>
                    <button
                      className={s.ghostBtn}
                      type="button"
                      onClick={() => remove(item.id)}
                      disabled={pending}
                      aria-busy={pending && busyKey === `delete:${item.id}`}
                    >
                      {pending && busyKey === `delete:${item.id}` ? <ButtonSpinner /> : null}
                      {t('allowanceDelete')}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
