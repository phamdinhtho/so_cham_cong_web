'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ButtonSpinner } from '@/components/Spinner'
import { cssColor, DEFAULT_ENTITY_COLOR, ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import type { WorkType } from '@/lib/models'
import { WORK_TYPE_ICONS } from '@/lib/work-type-icons'
import { MaterialSymbol } from './MaterialSymbol'
import s from '@/styles/form.module.css'
import w from './WorkTypeForm.module.css'

export interface WorkTypeFormValues {
  name: string
  coefficient: number
  unit_rate: number
  standard_hours: number
}

/**
 * Form tạo/sửa loại công. Màu + icon KHÔNG nằm trong React Hook Form (chúng là
 * lựa chọn từ 1 tập hữu hạn, không phải input text) → giữ ở `useState` riêng và
 * gộp lại lúc submit.
 */
export function WorkTypeForm({
  existing,
  onSubmit,
  onCancel,
  submitting,
  saving = submitting,
}: {
  existing?: WorkType
  onSubmit: (values: WorkTypeFormValues & { color_value: number; icon_code_point: number }) => void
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
  const t = useTranslations('workTypes.form')
  /*
   * 🔴 `Number()` ở đây SỬA MỘT BUG THẤY ĐƯỢC (2026-07-31), không phải cho vừa kiểu.
   *
   * `color_value` từ API là **string** (cột BIGINT, driver `pg` trả string — xem
   * `entity-colors.ts`). Không ép thì state là string, và phép so ở dưới
   * (`argb === colorValue`, dòng ~153) thành `4279739750 === "4279739750"` → **false**.
   * Hệ quả: mở form **sửa** một loại công thì ô màu đang dùng **không được đánh dấu**,
   * người dùng tưởng chưa chọn màu nào.
   *
   * State phải là số vì nó được **so sánh**, không chỉ render — khác `WorkTypeBadge`.
   */
  const [colorValue, setColorValue] = useState(Number(existing?.color_value ?? DEFAULT_ENTITY_COLOR))
  const [iconCodePoint, setIconCodePoint] = useState(
    existing?.icon_code_point ?? WORK_TYPE_ICONS[0].codePoint,
  )

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<WorkTypeFormValues>({
    defaultValues: {
      name: existing?.name ?? '',
      coefficient: existing?.coefficient ?? 1,
      unit_rate: existing?.unit_rate ?? 0,
      standard_hours: existing?.standard_hours ?? 8,
    },
  })

  return (
    <form
      className={s.form}
      onSubmit={handleSubmit((values) =>
        onSubmit({ ...values, color_value: colorValue, icon_code_point: iconCodePoint }),
      )}
      noValidate
    >
      <h2 className={w.formTitle}>{existing ? t('editTitle') : t('createTitle')}</h2>

      <div className={s.field}>
        <label className={s.label} htmlFor="wt-name">
          {t('nameLabel')}
        </label>
        <input
          id="wt-name"
          className={s.input}
          type="text"
          maxLength={100}
          aria-invalid={errors.name ? 'true' : undefined}
          {...register('name', { required: t('numberInvalid') })}
        />
        {errors.name ? <p className={s.fieldError}>{errors.name.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="wt-coefficient">
          {t('coefficientLabel')}
        </label>
        <input
          id="wt-coefficient"
          className={s.input}
          type="number"
          step="0.1"
          min="0"
          aria-invalid={errors.coefficient ? 'true' : undefined}
          {...register('coefficient', {
            valueAsNumber: true,
            validate: (value) =>
              (Number.isFinite(value) || t('numberInvalid')) && (value >= 0 || t('numberMin')),
          })}
        />
        <p className={s.hint}>{t('coefficientHint')}</p>
        {errors.coefficient ? <p className={s.fieldError}>{errors.coefficient.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="wt-unit-rate">
          {t('unitRateLabel')}
        </label>
        <input
          id="wt-unit-rate"
          className={s.input}
          type="number"
          step="1000"
          min="0"
          aria-invalid={errors.unit_rate ? 'true' : undefined}
          {...register('unit_rate', {
            valueAsNumber: true,
            validate: (value) =>
              (Number.isFinite(value) || t('numberInvalid')) && (value >= 0 || t('numberMin')),
          })}
        />
        <p className={s.hint}>{t('unitRateHint')}</p>
        {errors.unit_rate ? <p className={s.fieldError}>{errors.unit_rate.message}</p> : null}
      </div>

      <div className={s.field}>
        <label className={s.label} htmlFor="wt-standard-hours">
          {t('standardHoursLabel')}
        </label>
        <input
          id="wt-standard-hours"
          className={s.input}
          type="number"
          step="0.5"
          min="0"
          aria-invalid={errors.standard_hours ? 'true' : undefined}
          {...register('standard_hours', {
            valueAsNumber: true,
            validate: (value) =>
              (Number.isFinite(value) || t('numberInvalid')) && (value >= 0 || t('numberMin')),
          })}
        />
        {errors.standard_hours ? (
          <p className={s.fieldError}>{errors.standard_hours.message}</p>
        ) : null}
      </div>

      {/* Chọn màu: chỉ 8 màu của palette dùng chung với app — KHÔNG
          <input type="color">, xem src/lib/entity-colors.ts. */}
      <fieldset className={w.picker}>
        <legend className={s.label}>{t('colorLabel')}</legend>
        <div className={w.swatches}>
          {ENTITY_COLOR_PALETTE.map((argb) => (
            <button
              key={argb}
              type="button"
              className={`${w.swatch}${argb === colorValue ? ` ${w.swatchSelected}` : ''}`}
              style={{ background: cssColor(argb) }}
              aria-label={cssColor(argb)}
              aria-pressed={argb === colorValue}
              onClick={() => setColorValue(argb)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className={w.picker}>
        <legend className={s.label}>{t('iconLabel')}</legend>
        <div className={w.swatches}>
          {WORK_TYPE_ICONS.map((icon) => (
            <button
              key={icon.codePoint}
              type="button"
              className={`${w.iconOption}${icon.codePoint === iconCodePoint ? ` ${w.iconSelected}` : ''}`}
              aria-label={icon.name}
              aria-pressed={icon.codePoint === iconCodePoint}
              onClick={() => setIconCodePoint(icon.codePoint)}
            >
              <MaterialSymbol name={icon.name} size={22} />
            </button>
          ))}
        </div>
      </fieldset>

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
