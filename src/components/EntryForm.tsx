'use client'

import { useTranslations } from 'next-intl'
import { useForm } from 'react-hook-form'
import { ButtonSpinner } from '@/components/Spinner'
import { cssColor } from '@/lib/entity-colors'
import type { Entry, WorkType, Workplace } from '@/lib/models'
import s from '@/styles/form.module.css'
import w from './WorkTypeForm.module.css'

export interface EntryFormValues {
  date: string
  work_type_id: string
  hours: number
  note: string
  /**
   * Nơi làm việc (P9 REQ-3). Chuỗi **rỗng** = không gán — `TimesheetPanel` đổi nó
   * thành `null` trước khi gửi, vì `<select>` không mang được giá trị null.
   */
  workplace_id: string
}

/** `yyyy-MM-dd` theo múi giờ LOCAL — `toISOString()` sẽ lệch 1 ngày ở VN (UTC+7). */
function todayLocalIso(): string {
  const now = new Date()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function EntryForm({
  existing,
  workTypes,
  workplaces = [],
  lastUsedWorkplaceId,
  onSubmit,
  onCancel,
  submitting,
  saving = submitting,
}: {
  existing?: Entry
  /** Chỉ loại công còn sống — dropdown không nên chứa loại công đã xoá mềm. */
  workTypes: WorkType[]
  /**
   * Nơi làm việc còn hoạt động (P9). **Rỗng thì bộ chọn không hiện** — tương
   * đương REQ-1.1 ("tính năng đang TẮT thì không hiện UI nào"), vì trên web việc
   * tạo nơi đầu tiên chính là hành động bật tính năng (web không đọc được cờ
   * `workplaceEnabled` của app — cờ đó nằm trong sqflite cục bộ, không đồng bộ).
   */
  workplaces?: Workplace[]
  /** Nơi dùng gần nhất — điền sẵn khi thêm mới (REQ-3.1). */
  lastUsedWorkplaceId?: string | null
  onSubmit: (values: EntryFormValues) => void
  onCancel: () => void
  submitting: boolean
  /**
   * Đang chạy đúng lượt lưu CỦA FORM NÀY.
   *
   * Tách khỏi `submitting` vì chỗ gọi dùng một cờ chung cho cả form và nút xoá từng
   * hàng: mở form rồi xoá một hàng sẽ làm nút Lưu quay oan. `submitting` vẫn là thứ
   * khoá nút — khoá rộng là đúng, chỉ vòng quay mới cần hẹp.
   */
  saving?: boolean
}) {
  const t = useTranslations('entries.form')

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EntryFormValues>({
    defaultValues: {
      date: existing?.date ?? todayLocalIso(),
      work_type_id: existing?.work_type_id ?? workTypes[0]?.id ?? '',
      hours: existing?.hours ?? 8,
      note: existing?.note ?? '',
      // REQ-3.1 — điền sẵn nơi đã dùng gần nhất khi thêm mới, để trường hợp phổ
      // biến (làm cho cùng một chủ nhiều ngày liền) không phải chọn lại mỗi lần.
      workplace_id: existing?.workplace_id ?? lastUsedWorkplaceId ?? '',
    },
  })

  return (
    <form className={s.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      <h2 className={w.formTitle}>{existing ? t('editTitle') : t('createTitle')}</h2>

      <div className={s.field}>
        <label className={s.label} htmlFor="entry-date">
          {t('dateLabel')}
        </label>
        <input
          id="entry-date"
          className={s.input}
          type="date"
          aria-invalid={errors.date ? 'true' : undefined}
          {...register('date', { required: t('dateInvalid') })}
        />
        {errors.date ? <p className={s.fieldError}>{errors.date.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="entry-work-type">
          {t('workTypeLabel')}
        </label>
        <select
          id="entry-work-type"
          className={s.input}
          aria-invalid={errors.work_type_id ? 'true' : undefined}
          {...register('work_type_id', { required: t('dateInvalid') })}
        >
          {workTypes.map((wt) => (
            // Màu chỉ để gợi nhắc — tên loại công vẫn là thông tin chính, không
            // để người dùng phải phân biệt bằng màu (nhiều browser cũng bỏ qua
            // style trong <option>).
            <option key={wt.id} value={wt.id} style={{ color: cssColor(wt.color_value) }}>
              {wt.name}
            </option>
          ))}
        </select>
        {errors.work_type_id ? <p className={s.fieldError}>{errors.work_type_id.message}</p> : null}
      </div>

      {/*
        REQ-1.1 chuyển thể cho web: chưa có nơi làm việc nào thì KHÔNG hiện bộ
        chọn. Web không đọc được cờ `workplaceEnabled` của app (cờ nằm trong
        sqflite cục bộ, không nằm trong `/user-settings`), nên "có ≥1 nơi" là dấu
        hiệu duy nhất đáng tin cho việc người dùng có dùng tính năng này hay không.
      */}
      {workplaces.length > 0 ? (
        <div className={s.field}>
          <label className={s.label} htmlFor="entry-workplace">
            {t('workplaceLabel')}
          </label>
          <select id="entry-workplace" className={s.input} {...register('workplace_id')}>
            {/* REQ-3.2 — "không có nơi" là lựa chọn hợp lệ, không phải trạng thái lỗi. */}
            <option value="">{t('workplaceNone')}</option>
            {workplaces.map((wp) => (
              <option key={wp.id} value={wp.id}>
                {wp.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className={s.field}>
        <label className={s.label} htmlFor="entry-hours">
          {t('hoursLabel')}
        </label>
        <input
          id="entry-hours"
          className={s.input}
          type="number"
          step="0.5"
          min="0"
          aria-invalid={errors.hours ? 'true' : undefined}
          {...register('hours', {
            valueAsNumber: true,
            validate: (value) =>
              (Number.isFinite(value) || t('numberInvalid')) && (value >= 0 || t('numberMin')),
          })}
        />
        {errors.hours ? <p className={s.fieldError}>{errors.hours.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="entry-note">
          {t('noteLabel')}
        </label>
        <input id="entry-note" className={s.input} type="text" {...register('note')} />
      </div>

      <div className={w.formActions}>
        <button className={s.submit} type="submit" disabled={submitting} aria-busy={saving}>
          {saving ? <ButtonSpinner /> : null}
          {existing ? t('save') : t('create')}
        </button>
        <button className={w.cancel} type="button" onClick={onCancel} disabled={submitting}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
