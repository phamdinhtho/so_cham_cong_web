'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { updateOrgPeriod } from '@/app/[locale]/(app)/settings/org-period-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './OrgPeriodSettingsForm.module.css'

/**
 * Ngày chốt công **của cả tổ chức** — O13 (`specs/org_pay_period/`, REQ-1, REQ-6, REQ-7.1).
 *
 * Song song với `PeriodSettingsForm` (kỳ **cá nhân**), và hai cái cố ý đứng **cạnh nhau**
 * ở màn Thiết lập chế độ Tổ chức. Ẩn cái cá nhân đi thì người chỉ dùng chế độ Tổ chức
 * không còn đường nào tìm ra cài đặt cá nhân của chính mình.
 */
export function OrgPeriodSettingsForm({
  initialEndDay,
  canEdit,
  lockedPeriodsNotice = null,
}: {
  initialEndDay: number
  canEdit: boolean
  /**
   * O5b OQ-3 — câu *"tổ chức đang có kỳ đã chốt sổ…"*, hoặc `null` khi không có kỳ nào khoá.
   *
   * ⚠️ **Chuỗi đã resolve, truyền qua props** — không `useTranslations('orgPeriodLock')`.
   * Đây là Client Component, nên đọc namespace ở đây sẽ buộc phải thêm `orgPeriodLock` vào
   * `clientMessages` của `[locale]/layout.tsx`, và mọi thứ ở đó đi vào payload của **MỌI**
   * trang. Cùng khuôn `PrintOptionsBar`, `NewsletterForm`, `MemberActions`.
   *
   * 📌 Trang đọc cờ từ `GET /period-locks` (rỗng = không có kỳ nào khoá), **không** từ
   * response của `PATCH /organizations`: cờ đó chỉ về **sau** khi người dùng đã bấm Lưu, mà
   * câu này phải có mặt **trước** lúc họ cân nhắc.
   */
  lockedPeriodsNotice?: string | null
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [endDay, setEndDay] = useState(initialEndDay)
  const [saved, setSaved] = useState(initialEndDay)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  /*
   * ⚠️ Trước 2026-08-03 đây là `canEdit && v2` — cờ `orgV2Enabled()` đã bị xoá toàn dự án,
   * nên điều kiện triển khai không còn. Giờ chỉ còn điều kiện **vai trò**.
   */
  const editable = canEdit

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const result = await updateOrgPeriod(endDay)
      if (result.ok) {
        setSaved(endDay)
        setMessage(t('periodSaved'))
      } else {
        setMessage(tErrors(errorMessageKeyForCode(result.errorCode)))
      }
    })
  }

  /*
   * 🔴 Cảnh báo hiện **TRƯỚC** khi lưu, không phải sau (REQ-6).
   *
   * Nó chỉ xuất hiện khi giá trị đang chọn khác giá trị đã lưu — tức đúng lúc người dùng
   * sắp gây ra hậu quả, chứ không phải một dòng chữ thường trực mà mắt sẽ học cách bỏ qua.
   *
   * ⛔ Không dùng `confirm()` của trình duyệt: repo không dùng nó ở đâu, và chuỗi trong
   * đó **không dịch được** qua next-intl.
   */
  const dirty = endDay !== saved

  return (
    <form className={s.form} onSubmit={submit}>
      <label className={s.field} htmlFor={`${uid}-org-endday`}>
        <span className={s.label}>{t('periodEndDayLabel')}</span>
        {/*
          `<select>` chứ KHÔNG `<input type="number">`.

          Giới hạn 1..28 là **luật nghiệp vụ khó đoán** — ngày 29/30/31 bị loại vì tháng
          2 không có chúng. Một ô số cho người ta gõ 31 rồi mới báo lỗi; một danh sách
          đóng thì tình huống đó không tồn tại.
        */}
        <select
          id={`${uid}-org-endday`}
          className={s.select}
          value={endDay}
          disabled={!editable || pending}
          onChange={(e) => setEndDay(Number(e.target.value))}
        >
          <option value={0}>{t('periodCalendarMonth')}</option>
          {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
            <option key={day} value={day}>
              {t('periodDayOption', { day })}
            </option>
          ))}
        </select>
        <span className={s.hint}>{t('periodOrgHint')}</span>
      </label>

      {/*
        Không phải Chủ → nói RÕ ai đổi được, không ẩn ô đi (REQ-7.1). Biến mất thì người
        ta không hiểu vì sao kỳ lại là 26→25; hiện mà không sửa được thì họ biết phải hỏi ai.
      */}
      {!canEdit ? <p className={s.hint}>{t('periodReadOnlyHint')}</p> : null}

      {dirty ? <p className={s.warning}>{t('periodRecomputeWarning')}</p> : null}

      {/*
        ════════════════════════════════════════════════════════════════════════
        O5b OQ-3 — tổ chức đang có kỳ đã chốt sổ. **KHÔNG CHẶN**, chỉ nói ra.
        ════════════════════════════════════════════════════════════════════════

        Chốt 2026-08-03: chặn cứng là **trừng phạt một thao tác hợp lệ vì một trường hợp
        hiếm** — không tăng lương cho ai được nữa chỉ vì tháng trước đã chốt sổ.

        Kỳ đã khoá **giữ nguyên ranh giới** dù cấu hình đổi, vì `period_locks` lưu
        `period_start`/`period_end` **đã tính sẵn** (REQ-1.2). Nên câu này là một lời **cam
        kết**, không phải một lời đe.

        📌 Hiện **thường trực** khi có kỳ đã chốt, khác `dirty` ở trên (chỉ hiện khi đang
        đổi): đây là **bối cảnh** người dùng cần trước khi cân nhắc, không phải hệ quả của
        một thao tác họ vừa làm.
      */}
      {lockedPeriodsNotice ? <p className={s.note}>{lockedPeriodsNotice}</p> : null}
      {message ? <p className={s.note}>{message}</p> : null}

      {editable ? (
        <div className={s.actions}>
          <button className={s.submit} type="submit" disabled={pending || !dirty} aria-busy={pending}>
            {pending ? <ButtonSpinner /> : null}
            {pending ? t('periodSaving') : t('periodSave')}
          </button>
        </div>
      ) : null}
    </form>
  )
}
