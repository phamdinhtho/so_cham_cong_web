'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import {
  saveOrgRateMatrix,
  type OrgRateChange,
} from '@/app/[locale]/(app)/settings/org-rate-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor } from '@/lib/entity-colors'
import type { OrgMember, OrgRole } from '@/lib/org'
import {
  ORG_RATE_ERROR,
  canReadOrgRates,
  canWriteOrgRates,
  indexOrgRates,
  isOrgRateCellCreatable,
  orgRateColumns,
  orgRateKey,
  orgRateRows,
  parseOrgRateKey,
  parseRateInput,
  type OrgWorkTypeColumn,
  type OrgWorkplaceRate,
} from '@/lib/org-rates'
import s from './OrgRateMatrix.module.css'

/**
 * **Ma trận đơn giá theo người** (O2 REQ-4 tầng 3): hàng = **nhân sự**, cột = **loại
 * công của tổ chức**. Ô trống = *"dùng đơn giá chung của loại công"* (tầng 4).
 *
 * Cùng bài toán với `RateMatrix` (chế độ Cá nhân) nhưng **đổi trục** — và không gộp
 * được: bản cá nhân là (nơi làm việc × loại công) với `POST` **bắt buộc**
 * `workplace_id`, bản này là (nhân sự × loại công) với `POST` **bắt buộc không có**
 * `workplace_id`. Backend cũng phải tách 2 DTO nghiêm ngặt vì đúng lý do đó.
 *
 * Vì sao là ma trận chứ không phải danh sách "ai được trả khác": câu hỏi thật của
 * Owner luôn là **so sánh** (*"thợ chính 450k, thợ phụ 300k, còn ai đang khác mức
 * chung?"*), mà so sánh thì cần thấy cả bảng một lúc.
 *
 * 🔴 **`MANAGER` không render khối này chút nào** — không phải ẩn cột `unit_rate`.
 * Strip cột tiền đi thì phần còn lại là danh sách *"ai được trả khác mức chung"*,
 * **bản thân nó đã là thông tin về tiền**. Backend trả **403** cho cả `GET`
 * (`assert_can_read_org_rates`) chứ không strip — nên gọi API rồi ẩn cột sẽ chỉ ra
 * một khối lỗi đỏ, không phải một khối "thiếu cột".
 */
export function OrgRateMatrix({
  locale,
  role,
  members,
  workTypes,
  rates,
  viewerMemberId,
}: {
  locale: string
  /** Vai trò của **người đang xem** trong tổ chức. */
  role: OrgRole
  /** `GET /organizations/members` — trục dọc. */
  members: OrgMember[]
  /** `GET /work-types?scope=org` — trục ngang (gồm cả đã lưu trữ; xem `orgRateColumns`). */
  workTypes: OrgWorkTypeColumn[]
  /**
   * `GET /workplace-rates?scope=org`.
   *
   * ⚠️ Với `MEMBER` backend **đã lọc theo hàng** (chỉ đơn giá của chính họ). UI
   * **không** dựng tầng lọc thứ hai trên dữ liệu này — chỉ render những gì API trả.
   */
  rates: OrgWorkplaceRate[]
  /**
   * `organization_members.id` của người đang xem, nếu biết. Hiện backend **không
   * cấp** (xem `orgRateRows`) — để `undefined` là bình thường.
   */
  viewerMemberId?: string
}) {
  const t = useTranslations('orgCatalog')
  const tErrors = useTranslations('errors')

  const money = new Intl.NumberFormat(locale)

  const canWrite = canWriteOrgRates(role)
  const columns = orgRateColumns(workTypes, rates)
  const rows = orgRateRows(members, rates, role, viewerMemberId)
  const existing = indexOrgRates(rates)

  /** Giá trị đang nhập, chỉ chứa ô người dùng đã chạm. `''` = bỏ khai. */
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [partial, setPartial] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  /**
   * Đơn giá chung của loại công dạng chữ, `null` khi backend **không trả** field đó
   * (`strip_money` xoá hẳn với `MANAGER`).
   *
   * ⛔ Không `?? 0`: `0` là đơn giá hợp lệ, nên hiện `0` ở đây là bịa ra một con số
   * tiền rồi để người dùng đối chiếu với nó.
   */
  function defaultText(wt: OrgWorkTypeColumn): string | null {
    return wt.unit_rate === undefined ? null : money.format(wt.unit_rate)
  }

  function valueFor(key: string): string {
    if (key in draft) return draft[key]
    const row = existing.get(key)
    // `String(0)` là `'0'` — ô "không lương" phải hiện số 0, không được hiện rỗng.
    return row ? String(row.unit_rate) : ''
  }

  function save() {
    const changes: OrgRateChange[] = []
    for (const [key, raw] of Object.entries(draft)) {
      const { memberId, workTypeId } = parseOrgRateKey(key)
      const row = existing.get(key)

      const parsed = parseRateInput(raw)
      if (!parsed.ok) {
        setError(t('rateInvalid'))
        return
      }

      if (parsed.value === null) {
        // Rỗng → rỗng là không có việc gì.
        if (row) {
          changes.push({
            member_id: memberId,
            work_type_id: workTypeId,
            unit_rate: null,
            existing_id: row.id,
          })
        }
        continue
      }

      // Không đổi thì không gửi — tránh một lượt PUT vô nghĩa cho mỗi ô đã chạm.
      // `Number(...)` vì đơn giá đọc từ API có thể tới dạng chuỗi tuỳ driver.
      if (row && Number(row.unit_rate) === parsed.value) continue

      changes.push({
        member_id: memberId,
        work_type_id: workTypeId,
        unit_rate: parsed.value,
        existing_id: row?.id ?? null,
      })
    }

    if (changes.length === 0) {
      setError(null)
      setPartial(null)
      setSaved(true)
      return
    }

    setError(null)
    setPartial(null)
    startTransition(async () => {
      const result = await saveOrgRateMatrix(changes)
      if (result.ok) {
        setDraft({})
        setSaved(true)
        return
      }
      setSaved(false)
      // Giữ `draft` khi lỗi: xoá đi là người dùng mất các ô chưa kịp ghi. Ô đã ghi
      // xong thì `revalidatePath` đã trả về giá trị thật nên bấm lưu lại là an toàn
      // (ô đó rơi vào nhánh "bỏ qua" hoặc `PUT`, không phải `POST` lần hai).
      setPartial(result.appliedCount > 0 ? result.appliedCount : null)
      setError(localErrorText(result.errorCode))
    })
  }

  /**
   * Hai mã đua-ghi được xử lý TẠI CHỖ vì `api-errors.ts` chưa đăng ký nhóm
   * `WORKPLACE_*` — nếu đi qua `errorMessageKeyForCode` chúng thành *"lỗi không rõ"*
   * cho hai tình huống hoàn toàn rõ. Xem `ORG_RATE_ERROR`.
   */
  function localErrorText(code: string | undefined): string {
    if (code === ORG_RATE_ERROR.ALREADY_EXISTS) return t('rateConflict')
    if (code === ORG_RATE_ERROR.GONE) return t('rateGone')
    return tErrors(errorMessageKeyForCode(code))
  }

  // 🔴 Manager: không render gì. Đặt sau các hook để không phá thứ tự hook giữa
  // các lần render (luật của React), nhưng trước mọi thứ đọc dữ liệu.
  if (!canReadOrgRates(role)) return null

  if (rows.length === 0 || columns.length === 0) {
    // Member chưa có đơn giá riêng nào ⇒ họ đang ăn đơn giá chung. Câu đó khác hẳn
    // "chưa khai loại công nào", nên hai copy khác nhau.
    const key = role === 'MEMBER' && columns.length > 0 ? 'rateEmptyMember' : 'rateEmpty'
    return <p className={s.empty}>{t(key)}</p>
  }

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('rateHint')}</p>
      {!canWrite ? <p className={s.readOnly}>{t('rateReadOnly')}</p> : null}

      {error ? (
        <p className={s.error} role="alert">
          {error}
          {partial !== null ? ` ${t('rateSavePartial', { count: partial })}` : null}
        </p>
      ) : null}

      <div className={s.tableScroll}>
        <table className={s.table}>
          <caption className={s.srOnly}>{t('rateTitle')}</caption>
          <thead>
            <tr>
              <th className={s.thCorner} scope="col">
                {t('rateCorner')}
              </th>
              {columns.map((wt) => (
                <th key={wt.id} className={s.th} scope="col">
                  {/* `Number()` bắt buộc: pg trả `BIGINT` thành string, và `cssColor`
                      chỉ sống được nhờ `&` tự ép chuỗi — mọi phép tính khác sẽ sai. */}
                  <span style={{ color: cssColor(Number(wt.color_value)) }}>{wt.name}</span>
                  {/* Đơn giá chung ngay dưới tên cột: thấy được mình đang ghi đè cái
                      gì, không phải mở màn khác để đối chiếu. Không có thì KHÔNG vẽ
                      dòng này — vẽ `0` là bịa một con số tiền. */}
                  {defaultText(wt) !== null ? (
                    <span className={s.thDefault} title={t('rateDefaultLabel')}>
                      {defaultText(wt)}
                    </span>
                  ) : null}
                  {wt.is_archived ? (
                    <span className={s.badge}>{t('rateArchivedWorkType')}</span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.memberId}>
                <th className={s.thRow} scope="row">
                  {row.member ? (
                    row.member.display_name
                  ) : (
                    // Nhân sự đã bị gỡ nhưng hàng đơn giá vẫn tồn tại và
                    // `resolve_rate` vẫn đọc khi tính lại kỳ cũ — hiện ra để Owner
                    // xoá được, thay vì để nó vô hình mà vẫn thắng.
                    <span className={s.removed}>{t('rateRemovedMember')}</span>
                  )}
                </th>
                {columns.map((wt) => {
                  const key = orgRateKey(row.memberId, wt.id)
                  const rate = existing.get(key)
                  const creatable = isOrgRateCellCreatable(row, wt, rate !== undefined)
                  const label = `${row.member?.display_name ?? t('rateRemovedMember')} · ${wt.name}`

                  if (!canWrite) {
                    return (
                      <td key={wt.id} className={s.td}>
                        {rate ? (
                          <span className={s.roValue}>{money.format(Number(rate.unit_rate))}</span>
                        ) : (
                          // Không để ô trống: "đang dùng đơn giá chung" và "không có
                          // dữ liệu" là hai câu khác nhau, và người chỉ đọc không có
                          // placeholder của input để phân biệt. Gạch ngang khi chính
                          // con số chung cũng bị ẩn — ký tự, không phải copy.
                          <span className={s.roDefault} title={t('rateDefaultLabel')}>
                            {defaultText(wt) ?? '—'}
                          </span>
                        )}
                      </td>
                    )
                  }

                  return (
                    <td key={wt.id} className={s.td}>
                      <input
                        className={s.cellInput}
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1000"
                        // Placeholder = đơn giá chung → ô rỗng đọc ra được "đang dùng
                        // mức chung", chứ không phải "chưa có dữ liệu".
                        placeholder={defaultText(wt) ?? undefined}
                        value={valueFor(key)}
                        disabled={!creatable || pending}
                        title={!creatable ? t('rateCellLocked') : undefined}
                        onChange={(e) => {
                          setSaved(false)
                          setDraft((prev) => ({ ...prev, [key]: e.target.value }))
                        }}
                        aria-label={label}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canWrite ? (
        <div className={s.actions}>
          <button
            className={s.submit}
            type="button"
            onClick={save}
            disabled={pending || Object.keys(draft).length === 0}
            aria-busy={pending}
          >
            {pending ? <ButtonSpinner /> : null}
            {t('rateSave')}
          </button>
          {saved ? <span className={s.savedNote}>{t('rateSaved')}</span> : null}
        </div>
      ) : null}
    </div>
  )
}
