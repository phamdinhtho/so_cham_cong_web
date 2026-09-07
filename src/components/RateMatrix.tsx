'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { saveRateMatrix, type RateChange } from '@/app/[locale]/(app)/settings/actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor } from '@/lib/entity-colors'
import type { WorkType, Workplace, WorkplaceRate } from '@/lib/models'
import s from './RateMatrix.module.css'

/**
 * **Ma trận đơn giá**: hàng = nơi làm việc, cột = loại công (`workplace` REQ-5).
 *
 * Vì sao là ma trận chứ không phải một danh sách "đơn giá riêng":
 * cùng một loại công có đơn giá khác nhau tuỳ chủ (*"chủ A trả 400k/công, chủ B
 * trả 450k"*), nên câu hỏi thật luôn là **so sánh** — mà so sánh thì cần thấy cả
 * bảng một lúc. Một danh sách phẳng "nơi X · loại công Y · 450k" buộc người dùng
 * tự dựng lại cái bảng trong đầu.
 *
 * Ô rỗng = **chưa khai** → dùng `work_types.unit_rate`, và con số mặc định đó hiện
 * làm `placeholder` để người dùng thấy mình đang ghi đè cái gì.
 *
 * 🔴 Ô ghi `0` **khác** ô rỗng: 0 là khai thật (làm không lương / tình nguyện) và
 * phải thắng đơn giá mặc định. Backend cố ý dùng `@Min(0)` chứ không
 * `@IsPositive`, và `resolveUnitRate` so sánh với `undefined` chứ không dùng
 * truthiness — cả 3 tầng phải giữ đúng phân biệt này.
 */
export function RateMatrix({
  locale,
  workplaces,
  workTypes,
  rates,
}: {
  locale: string
  /** Chỉ nơi còn hoạt động — không khai đơn giá mới cho nơi đã lưu trữ. */
  workplaces: Workplace[]
  workTypes: WorkType[]
  rates: WorkplaceRate[]
}) {
  const t = useTranslations('settings')
  const tErrors = useTranslations('errors')

  const money = new Intl.NumberFormat(locale)

  /** `"<workplace_id>|<work_type_id>"` → bản ghi đơn giá đang có. */
  const existing = new Map(
    rates
      .filter((r) => r.member_id == null)
      .map((r) => [`${r.workplace_id}|${r.work_type_id}`, r]),
  )

  /** Giá trị đang nhập, chỉ chứa ô người dùng đã chạm. `''` = bỏ khai. */
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  function valueFor(key: string): string {
    if (key in draft) return draft[key]
    const row = existing.get(key)
    return row ? String(row.unit_rate) : ''
  }

  function save() {
    const changes: RateChange[] = []
    for (const [key, raw] of Object.entries(draft)) {
      const [workplaceId, workTypeId] = key.split('|')
      const row = existing.get(key)
      const trimmed = raw.trim()

      if (trimmed === '') {
        // Chỉ cần xoá nếu trước đó CÓ khai; rỗng → rỗng là không có việc gì.
        if (row) {
          changes.push({
            workplace_id: workplaceId,
            work_type_id: workTypeId,
            unit_rate: null,
            existing_id: row.id,
          })
        }
        continue
      }

      const parsed = Number(trimmed)
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError(t('rateInvalid'))
        return
      }
      // Không đổi thì không gửi — tránh một lượt PUT vô nghĩa cho mỗi ô đã chạm.
      if (row && Number(row.unit_rate) === parsed) continue

      changes.push({
        workplace_id: workplaceId,
        work_type_id: workTypeId,
        unit_rate: parsed,
        existing_id: row?.id ?? null,
      })
    }

    if (changes.length === 0) {
      setError(null)
      setSaved(true)
      return
    }

    setError(null)
    startTransition(async () => {
      const result = await saveRateMatrix(changes)
      if (result.ok) {
        setDraft({})
        setSaved(true)
        return
      }
      setSaved(false)
      setError(tErrors(errorMessageKeyForCode(result.errorCode)))
    })
  }

  if (workplaces.length === 0 || workTypes.length === 0) {
    return <p className={s.empty}>{t('rateMatrixEmpty')}</p>
  }

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('rateMatrixHint')}</p>

      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={s.tableScroll}>
        <table className={s.table}>
          <thead>
            <tr>
              <th className={s.thCorner} scope="col">
                {t('rateMatrixCorner')}
              </th>
              {workTypes.map((wt) => (
                <th key={wt.id} className={s.th} scope="col">
                  <span style={{ color: cssColor(wt.color_value) }}>{wt.name}</span>
                  {/* Đơn giá mặc định ngay dưới tên cột: người dùng thấy mình
                      đang ghi đè cái gì, không phải mở trang khác để đối chiếu. */}
                  <span className={s.thDefault}>{money.format(wt.unit_rate)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {workplaces.map((wp) => (
              <tr key={wp.id}>
                <th className={s.thRow} scope="row">
                  <span className={s.dot} style={{ background: cssColor(wp.color_value) }} />
                  {wp.name}
                </th>
                {workTypes.map((wt) => {
                  const key = `${wp.id}|${wt.id}`
                  return (
                    <td key={wt.id} className={s.td}>
                      <input
                        className={s.cellInput}
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1000"
                        // Placeholder = đơn giá mặc định → ô rỗng đọc ra được
                        // "đang dùng mặc định", chứ không phải "chưa có dữ liệu".
                        placeholder={money.format(wt.unit_rate)}
                        value={valueFor(key)}
                        onChange={(e) => {
                          setSaved(false)
                          setDraft((prev) => ({ ...prev, [key]: e.target.value }))
                        }}
                        aria-label={`${wp.name} · ${wt.name}`}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={s.actions}>
        <button
          className={s.submit}
          type="button"
          onClick={save}
          disabled={pending || Object.keys(draft).length === 0}
          aria-busy={pending}
        >
          {pending ? <ButtonSpinner /> : null}
          {t('rateMatrixSave')}
        </button>
        {saved ? <span className={s.savedNote}>{t('rateMatrixSaved')}</span> : null}
      </div>
    </div>
  )
}
