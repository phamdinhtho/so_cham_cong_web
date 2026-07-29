'use client'

import { useTranslations } from 'next-intl'
import { useForm } from 'react-hook-form'
import { cssColor } from '@/lib/entity-colors'
import type { Entry, WorkType } from '@/lib/models'
import s from '@/styles/form.module.css'
import w from './WorkTypeForm.module.css'

export interface EntryFormValues {
  date: string
  work_type_id: string
  hours: number
  note: string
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
  onSubmit,
  onCancel,
  submitting,
}: {
  existing?: Entry
  /** Chỉ loại công còn sống — dropdown không nên chứa loại công đã xoá mềm. */
  workTypes: WorkType[]
  onSubmit: (values: EntryFormValues) => void
  onCancel: () => void
  submitting: boolean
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
        <button className={s.submit} type="submit" disabled={submitting}>
          {existing ? t('save') : t('create')}
        </button>
        <button className={w.cancel} type="button" onClick={onCancel} disabled={submitting}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
