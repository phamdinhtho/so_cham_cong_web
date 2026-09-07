'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  createOrgWorkType,
  deleteOrgWorkType,
  updateOrgWorkType,
  type OrgWorkTypeInput,
} from '@/app/[locale]/(app)/settings/org-work-type-actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor, DEFAULT_ENTITY_COLOR, ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import type { OrgRole } from '@/lib/org'
import {
  argbToNumber,
  hiddenMoneyFieldCount,
  orgWorkTypePermissions,
  sortOrgWorkTypes,
  type OrgWorkType,
} from '@/lib/org-catalog'
import { WORK_TYPE_ICONS } from '@/lib/work-type-icons'
import { ButtonSpinner } from '@/components/Spinner'
import { MaterialSymbol } from './MaterialSymbol'
import { WorkTypeBadge } from './WorkTypeBadge'
import s from './OrgWorkTypeManager.module.css'

/**
 * **Danh mục loại công của tổ chức** (O2 — `specs/org_work_types/`).
 *
 * Một bảng, mọi thao tác **ngay trên dòng** — cùng khuôn `OrgPanel`, và cùng lý do
 * (chủ dự án 2026-07-30: *"ít màn hình nhưng mỗi màn phải thể hiện tổng quát"*). Tên,
 * hệ số, giờ chuẩn, đơn giá và trạng thái lưu trữ của **cùng một** loại công nằm trên
 * **cùng một** dòng vì đó là cách người khai bảng giá nghĩ về nó.
 *
 * `items` **luôn** lấy từ props (Server Component truyền xuống), không copy vào
 * state: sau mỗi Server Action, `revalidatePath` làm Server Component render lại và
 * props tự cập nhật. Copy vào state là tự tạo hai nguồn sự thật rồi lệch nhau.
 *
 * 🔴 **Ba vai trò thấy ba màn khác nhau** — xem `orgWorkTypePermissions()`:
 *
 * - `MANAGER`: **không render cột đơn giá**, form **không có ô đơn giá**. Backend trả
 *   **403** nếu Quản lý gửi `unit_rate` (REQ-2.1), nên một ô nhập ở đây không phải
 *   "tiện thêm" — nó là một cái bẫy chắc chắn thất bại.
 * - `ACCOUNTANT` / `MEMBER`: thấy đơn giá, **chỉ đọc** — không nút thêm/sửa/xoá.
 * - `OWNER`: sửa hết.
 *
 * ⚠️ Đây là bố cục, **không** phải bảo mật: backend mới là nơi chặn. Ẩn cột vì nó
 * luôn rỗng, ẩn nút vì nó chắc chắn 403.
 */
export function OrgWorkTypeManager({
  locale,
  role,
  items,
}: {
  locale: string
  /** Vai trò của **người đang xem**, từ `GET /organizations/me`. */
  role: OrgRole
  /** Nguyên văn `GET /work-types?scope=org` — **gồm cả** hàng đã lưu trữ. */
  items: OrgWorkType[]
}) {
  const t = useTranslations('orgCatalog')
  const tErrors = useTranslations('errors')

  const { canWrite, canSeeRate } = orgWorkTypePermissions(role)
  /*
   * O23 — khung giờ ca là cấu hình **chỉ Owner** (REQ-6.1): nó quyết định bản
   * ghi của cả đội bị chặn hay rơi vào chờ duyệt — cùng lớp quyền với bật/tắt
   * duyệt công, KHÔNG suy từ `canSeeRate` (Kế toán thấy tiền nhưng không đặt
   * được khung). Quản lý gửi field này là backend 403, nên ô nhập không được
   * tồn tại ở nhánh của họ — cùng khuôn ô đơn giá.
   */
  const canEditShift = role === 'OWNER'

  // `null` = không mở form; `'new'` = thêm mới; còn lại = id đang sửa.
  const [editing, setEditing] = useState<'new' | string | null>(null)
  /** Key trong namespace `errors` — không phải câu đã dịch, để đổi ngôn ngữ không cần dịch lại. */
  const [errorKey, setErrorKey] = useState<string | null>(null)
  /**
   * Key trong namespace `orgCatalog` cho câu "vừa xảy ra chuyện gì".
   *
   * Cần riêng khỏi `errorKey` vì `DELETE` có **hai** kết cục thành công khác nhau
   * hẳn về nghĩa (lưu trữ / xoá) — xem `remove()`.
   */
  const [noticeKey, setNoticeKey] = useState<string | null>(null)
  /** `id` của dòng đang chờ server — để chỉ khoá đúng dòng đó, không khoá cả bảng. */
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const money = new Intl.NumberFormat(locale)
  const rows = sortOrgWorkTypes(items)
  const hiddenCount = hiddenMoneyFieldCount(items)

  /** Số cột thật của bảng — dùng cho `colSpan` của dòng form. Sai số này là bảng vỡ. */
  const columnCount = 4 + (canSeeRate ? 1 : 0) + (canWrite ? 1 : 0)

  function closeForm() {
    setEditing(null)
    setErrorKey(null)
  }

  function submit(values: OrgWorkTypeInput) {
    const target = editing
    if (target === null) return

    setErrorKey(null)
    setNoticeKey(null)
    // Khoá mang cả HÀNH ĐỘNG, không chỉ id dòng: `remove()` cũng đặt id dòng, nên
    // khoá trần không phân biệt được "đang xoá dòng X" với "đang lưu form dòng X".
    setBusy(`save:${target}`)
    startTransition(async () => {
      const result =
        target === 'new' ? await createOrgWorkType(values) : await updateOrgWorkType(target, values)
      setBusy(null)
      if (result.ok) {
        closeForm()
        return
      }
      setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  /**
   * Xoá — và **câu thông báo phải nói đúng cái vừa xảy ra**.
   *
   * 🔴 Backend chọn nhánh bằng cách đếm bản ghi công đang trỏ tới loại công này, nên
   * **client không biết trước** là "lưu trữ" hay "xoá". Vì thế:
   *
   * - Câu **xác nhận** (trước khi gọi) nói cả hai khả năng — hứa một cái là hứa sai
   *   một nửa số lần.
   * - Câu **thông báo** (sau khi gọi) đọc cờ `archived` từ response. "Đã lưu trữ,
   *   thống kê cũ giữ nguyên" khác hẳn "đã xoá": một câu nói dữ liệu còn, câu kia nói
   *   nó mất. Đoán ở đây là nói sai với người đang đối soát tiền.
   */
  function remove(item: OrgWorkType) {
    if (!window.confirm(t('workTypeDeleteConfirm', { name: item.name }))) return

    setErrorKey(null)
    setNoticeKey(null)
    setBusy(`delete:${item.id}`)
    startTransition(async () => {
      const result = await deleteOrgWorkType(item.id)
      setBusy(null)
      if (result.ok) {
        setNoticeKey(result.archived ? 'workTypeArchivedNotice' : 'workTypeDeletedNotice')
        return
      }
      setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  const editingItem = editing && editing !== 'new' ? rows.find((r) => r.id === editing) : undefined

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('workTypeLead')}</p>

      {/*
        Quản lý cần biết CÓ thứ bị ẩn, thay vì tưởng loại công không có đơn giá — hai
        câu trả lời rất khác nhau khi đang đối soát công. Con số lấy từ
        `hidden_field_count` của response, thứ backend cố ý trả về cho đúng việc này.

        ⚠️ Điều kiện là **vai trò** (`canSeeRate`), không phải `hiddenCount > 0`: với
        Owner con số đó luôn `0`, mà `0` cũng là giá trị của "không có gì bị ẩn".
      */}
      {!canSeeRate && hiddenCount > 0 && (
        <p className={s.hint}>{t('workTypeRateHiddenHint', { count: hiddenCount })}</p>
      )}

      {!canWrite && <p className={s.hint}>{t('workTypeReadOnlyHint')}</p>}

      {errorKey && (
        <p className={s.error} role="alert">
          {tErrors(errorKey)}
        </p>
      )}

      {noticeKey && (
        <p className={s.notice} role="status">
          {t(noticeKey)}
        </p>
      )}

      {canWrite && (
        <div className={s.head}>
          <button
            type="button"
            className={s.ghost}
            disabled={pending}
            onClick={() => {
              setNoticeKey(null)
              setErrorKey(null)
              setEditing(editing === 'new' ? null : 'new')
            }}
          >
            {editing === 'new' ? t('workTypeCancel') : t('workTypeAdd')}
          </button>
        </div>
      )}

      {rows.length === 0 && editing !== 'new' ? (
        <p className={s.empty}>{t('workTypeEmpty')}</p>
      ) : (
        <div className={s.tableScroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{t('workTypeColName')}</th>
                <th scope="col">{t('workTypeColCoefficient')}</th>
                <th scope="col">{t('workTypeColStandardHours')}</th>
                {/* Cột đơn giá KHÔNG tồn tại với Quản lý — không phải render rỗng. */}
                {canSeeRate && <th scope="col">{t('workTypeColUnitRate')}</th>}
                <th scope="col">{t('workTypeColStatus')}</th>
                {canWrite && <th scope="col">{t('workTypeColActions')}</th>}
              </tr>
            </thead>
            <tbody>
              {/* Dòng thêm mới nằm NGAY TRONG bảng, ở đầu: nó là một dòng sắp có, và
                  đặt ở đây thì các ô của nó thẳng cột với dữ liệu đang có. */}
              {editing === 'new' && (
                <tr className={s.formRow}>
                  <td colSpan={columnCount}>
                    <CatalogRowForm
                      canSeeRate={canSeeRate}
                      canEditShift={canEditShift}
                      submitting={pending}
                      saving={pending && busy === 'save:new'}
                      onSubmit={submit}
                      onCancel={closeForm}
                    />
                  </td>
                </tr>
              )}

              {rows.map((item) => {
                // Khoá dòng khoá RỘNG (cả hai hành động) — không ai được bấm chồng
                // lên một lượt ghi đang bay. Vòng quay thì đọc khoá chính xác.
                const rowBusy = pending && (busy === `save:${item.id}` || busy === `delete:${item.id}`)
                const deleting = pending && busy === `delete:${item.id}`
                const color = cssColor(argbToNumber(item.color_value))
                return (
                  <tr
                    key={item.id}
                    className={item.is_archived ? s.archivedRow : undefined}
                    aria-busy={rowBusy || undefined}
                  >
                    <th scope="row" className={s.nameCell}>
                      <WorkTypeBadge
                        colorValue={argbToNumber(item.color_value)}
                        iconCodePoint={item.icon_code_point}
                        size={28}
                      />
                      <span className={s.name} style={{ color }}>
                        {item.name}
                      </span>
                    </th>

                    <td className={s.num} data-label={t('workTypeColCoefficient')}>
                      {item.coefficient}
                    </td>
                    <td className={s.num} data-label={t('workTypeColStandardHours')}>
                      {item.standard_hours}
                    </td>

                    {canSeeRate && (
                      <td className={s.num} data-label={t('workTypeColUnitRate')}>
                        {/*
                          `unit_rate` là key CÓ THỂ KHÔNG TỒN TẠI (backend xoá hẳn nó
                          với Quản lý). Ở nhánh này người xem được thấy tiền nên nó
                          luôn có — nhưng vẫn không viết `?? 0`: nếu một ngày nó vắng
                          mặt ở đây thì đó là quyền bị hiểu sai, và một dấu "—" nói
                          đúng điều đó, còn `0` là một con số SAI sẽ bị đem đi cộng.
                        */}
                        {item.unit_rate === undefined ? '—' : money.format(item.unit_rate)}
                      </td>
                    )}

                    <td data-label={t('workTypeColStatus')}>
                      {item.is_archived ? (
                        <span className={s.tagArchived}>{t('workTypeStatusArchived')}</span>
                      ) : (
                        <span className={s.tagActive}>{t('workTypeStatusActive')}</span>
                      )}
                    </td>

                    {canWrite && (
                      <td className={s.actionsCell} data-label={t('workTypeColActions')}>
                        <button
                          type="button"
                          className={s.ghost}
                          disabled={pending}
                          onClick={() => {
                            setNoticeKey(null)
                            setErrorKey(null)
                            setEditing(editing === item.id ? null : item.id)
                          }}
                        >
                          {editing === item.id ? t('workTypeCancel') : t('workTypeEdit')}
                        </button>
                        {/*
                          Hàng đã lưu trữ KHÔNG có nút xoá: nó được lưu trữ vì đã có bản
                          ghi công trỏ tới, nên gọi `DELETE` lần nữa chỉ lưu trữ lại —
                          một cái nút không làm gì. Xem `workTypeArchiveOneWayHint` cho
                          chuyện chưa bỏ lưu trữ được.
                        */}
                        {!item.is_archived && (
                          <button
                            type="button"
                            className={s.danger}
                            disabled={pending}
                            aria-busy={deleting}
                            onClick={() => remove(item)}
                          >
                            {deleting ? <ButtonSpinner /> : null}
                            {t('workTypeDelete')}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}

              {/* Form sửa mở NGAY DƯỚI dòng của nó, không phải modal: người dùng vẫn
                  đọc được các dòng khác để so hệ số/đơn giá trong lúc sửa. */}
              {editingItem && (
                <tr className={s.formRow}>
                  <td colSpan={columnCount}>
                    <CatalogRowForm
                      // `key` buộc form remount khi đổi dòng đang sửa — thiếu nó, React
                      // giữ state cũ và hiện dữ liệu của loại công trước đó.
                      key={editingItem.id}
                      existing={editingItem}
                      canSeeRate={canSeeRate}
                      canEditShift={canEditShift}
                      submitting={pending}
                      saving={pending && busy === `save:${editingItem.id}`}
                      onSubmit={submit}
                      onCancel={closeForm}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/*
        Hai câu này nói hai chuyện người dùng KHÔNG đoán được từ giao diện:
        1. "Xoá" có thể biến thành "lưu trữ", và vì sao (REQ-5).
        2. Lưu trữ rồi thì web chưa có đường bỏ lưu trữ.
      */}
      <p className={s.hint}>{t('workTypeArchiveHint')}</p>
      {canWrite && <p className={s.hint}>{t('workTypeArchiveOneWayHint')}</p>}
    </div>
  )
}

/**
 * Số ≥ 0 từ ô nhập, hoặc `null` nếu không hợp lệ.
 *
 * 🔴 Ô **rỗng trả `null`, không phải `0`**. Ba trường số ở đây (`coefficient`,
 * `standard_hours`, `unit_rate`) đều là `NOT NULL` ở DB, nên chúng luôn *có* một giá
 * trị — và `0` là giá trị **hợp lệ** với đơn giá (làm không lương / tình nguyện,
 * REQ-4.1). Suy ra `0` từ một ô rỗng nghĩa là **ghi một con số người dùng không hề
 * gõ**, đúng vào trường tiền. Rỗng là chưa gõ xong, và phải bị chặn ở form.
 *
 * Vì cùng lý do: **không** dùng `Number(raw) || null` — `0 || null` là `null`, tức
 * biến số hợp lệ thành "chưa khai".
 */
function parseNonNegative(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return parsed
}

/**
 * Form một dòng: dùng cho **cả** thêm mới và sửa.
 *
 * Giữ số ở dạng **chuỗi** trong state (không `number`): chỉ chuỗi mới phân biệt được
 * *"ô đang rỗng"* với *"ô đang là 0"*. `useState<number>` buộc phải chọn một con số
 * cho trạng thái rỗng, và con số đó sẽ được lưu thật.
 *
 * Màu và icon **không** ở dạng chuỗi: chúng là lựa chọn từ một tập hữu hạn (palette
 * dùng chung với app), không phải ô nhập.
 */
function CatalogRowForm({
  existing,
  canSeeRate,
  canEditShift,
  submitting,
  saving,
  onSubmit,
  onCancel,
}: {
  existing?: OrgWorkType
  /** `false` ⇒ **không render ô đơn giá**, và không gửi `unit_rate`. */
  canSeeRate: boolean
  /** O23 — `false` ⇒ không render 3 ô khung giờ, không gửi field (chỉ Owner). */
  canEditShift: boolean
  submitting: boolean
  /** Riêng dòng NÀY đang chờ server — `submitting` là cờ chung của cả bảng. */
  saving: boolean
  onSubmit: (values: OrgWorkTypeInput) => void
  onCancel: () => void
}) {
  const t = useTranslations('orgCatalog')
  // O23 — nhãn khung giờ. Tên khác `t`: check-messages dò biến ↔ namespace.
  const tClock = useTranslations('orgClock')
  const uid = useId()

  const [name, setName] = useState(existing?.name ?? '')
  const [coefficient, setCoefficient] = useState(existing ? String(existing.coefficient) : '1')
  const [standardHours, setStandardHours] = useState(
    existing ? String(existing.standard_hours) : '8',
  )
  const [unitRate, setUnitRate] = useState(
    existing?.unit_rate === undefined ? '0' : String(existing.unit_rate),
  )
  const [colorValue, setColorValue] = useState(
    existing ? argbToNumber(existing.color_value) : DEFAULT_ENTITY_COLOR,
  )
  const [iconCodePoint, setIconCodePoint] = useState(
    existing?.icon_code_point ?? WORK_TYPE_ICONS[0].codePoint,
  )
  // O23 — 'HH:mm' hoặc '' (không khung). Biên mặc định 15 (OQ-4, điền sẵn).
  const [shiftStart, setShiftStart] = useState(existing?.shift_start ?? '')
  const [shiftEnd, setShiftEnd] = useState(existing?.shift_end ?? '')
  const [shiftMargin, setShiftMargin] = useState(String(existing?.shift_margin_minutes ?? 15))
  // org_qr_clock REQ-1 — chi Owner (cung `canEditShift`).
  const [requireQr, setRequireQr] = useState(existing?.require_qr ?? false)
  const [requireLocation, setRequireLocation] = useState(existing?.require_location ?? false)
  const [localErrorKey, setLocalErrorKey] = useState<string | null>(null)

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    const trimmedName = name.trim()
    if (trimmedName === '') {
      setLocalErrorKey('workTypeNameRequired')
      return
    }

    const parsedCoefficient = parseNonNegative(coefficient)
    const parsedStandardHours = parseNonNegative(standardHours)
    if (parsedCoefficient === null || parsedStandardHours === null) {
      setLocalErrorKey('workTypeNumberInvalid')
      return
    }

    /*
     * 🔴 Quản lý: `unit_rate` là `undefined` ⇒ action **không gửi field**.
     *
     * Không phải "để backend tự bỏ qua": backend trả **403** cho trường tiền do Quản
     * lý gửi (REQ-2.1) — cố ý, để không ai nhận `200 OK` rồi tin rằng đơn giá đã đổi.
     * Nên ô nhập không được tồn tại ở nhánh này, và giá trị cũng không được đi kèm.
     */
    let parsedUnitRate: number | undefined
    if (canSeeRate) {
      const value = parseNonNegative(unitRate)
      if (value === null) {
        setLocalErrorKey('workTypeNumberInvalid')
        return
      }
      parsedUnitRate = value
    }

    /*
     * O23 — cặp khung giờ "cả hai hoặc không cái nào" (server enforce bằng
     * 400 + CHECK; UI chặn TRƯỚC). Rỗng cả cặp = gửi `null` cả cặp (gỡ
     * khung khi sửa, không-có-khung khi tạo).
     */
    let shiftFields: Pick<OrgWorkTypeInput, 'shift_start' | 'shift_end' | 'shift_margin_minutes'> = {}
    if (canEditShift) {
      if ((shiftStart === '') !== (shiftEnd === '')) {
        setLocalErrorKey('workTypeNumberInvalid')
        return
      }
      const margin = parseNonNegative(shiftMargin)
      if (shiftStart !== '' && (margin === null || margin > 120)) {
        setLocalErrorKey('workTypeNumberInvalid')
        return
      }
      shiftFields = {
        shift_start: shiftStart === '' ? null : shiftStart,
        shift_end: shiftEnd === '' ? null : shiftEnd,
        ...(shiftStart !== '' ? { shift_margin_minutes: margin! } : {}),
      }
    }

    setLocalErrorKey(null)
    onSubmit({
      name: trimmedName,
      color_value: colorValue,
      coefficient: parsedCoefficient,
      icon_code_point: iconCodePoint,
      standard_hours: parsedStandardHours,
      ...(parsedUnitRate !== undefined ? { unit_rate: parsedUnitRate } : {}),
      ...shiftFields,
      // org_qr_clock — chi Owner co checkbox; Quan ly khong gui field nay
      // (cung ly do voi `unit_rate`: backend 403 chu khong bo qua im lang).
      ...(canEditShift ? { require_qr: requireQr, require_location: requireLocation } : {}),
    })
  }

  return (
    <form className={s.form} onSubmit={handleSubmit} noValidate>
      <p className={s.formTitle}>
        {existing ? t('workTypeEditTitle', { name: existing.name }) : t('workTypeCreateTitle')}
      </p>

      <div className={s.formFields}>
        <label htmlFor={`${uid}-name`}>
          {t('workTypeFieldName')}
          <input
            id={`${uid}-name`}
            type="text"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label htmlFor={`${uid}-coefficient`}>
          {t('workTypeFieldCoefficient')}
          <input
            id={`${uid}-coefficient`}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.1"
            value={coefficient}
            onChange={(e) => setCoefficient(e.target.value)}
          />
        </label>

        <label htmlFor={`${uid}-hours`}>
          {t('workTypeFieldStandardHours')}
          <input
            id={`${uid}-hours`}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.5"
            value={standardHours}
            onChange={(e) => setStandardHours(e.target.value)}
          />
        </label>

        {/* Ô đơn giá KHÔNG render với Quản lý — xem ghi chú ở `handleSubmit`. */}
        {canSeeRate && (
          <label htmlFor={`${uid}-rate`}>
            {t('workTypeFieldUnitRate')}
            <input
              id={`${uid}-rate`}
              type="number"
              inputMode="numeric"
              min="0"
              step="1000"
              value={unitRate}
              onChange={(e) => setUnitRate(e.target.value)}
            />
          </label>
        )}

        {/* O23 — khung giờ ca, CHỈ Owner (xem `canEditShift`). Để trống cả hai
            = không có khung; xoá cả hai khi sửa = gỡ khung. */}
        {canEditShift && (
          <>
            <label htmlFor={`${uid}-shift-start`}>
              {tClock('shiftStart')}
              <input
                id={`${uid}-shift-start`}
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
              />
            </label>
            <label htmlFor={`${uid}-shift-end`}>
              {tClock('shiftEnd')}
              <input
                id={`${uid}-shift-end`}
                type="time"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
              />
            </label>
            {shiftStart !== '' && (
              <label htmlFor={`${uid}-shift-margin`}>
                {tClock('shiftMargin')}
                <input
                  id={`${uid}-shift-margin`}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="120"
                  value={shiftMargin}
                  onChange={(e) => setShiftMargin(e.target.value)}
                />
              </label>
            )}
            {/* org_qr_clock REQ-1/REQ-6 — cung lop chi-Owner voi khung gio. */}
            <label htmlFor={`${uid}-require-qr`}>
              <input
                id={`${uid}-require-qr`}
                type="checkbox"
                checked={requireQr}
                onChange={(e) => setRequireQr(e.target.checked)}
              />{' '}
              {tClock('requireQrLabel')}
            </label>
            {/* O6a org_gps_clock REQ-2 — cung lop chi-Owner. */}
            <label htmlFor={`${uid}-require-location`}>
              <input
                id={`${uid}-require-location`}
                type="checkbox"
                checked={requireLocation}
                onChange={(e) => setRequireLocation(e.target.checked)}
              />{' '}
              {tClock('requireLocationLabel')}
            </label>
          </>
        )}
      </div>

      {/* Chỉ 8 màu của palette dùng chung với app — KHÔNG `<input type="color">`:
          màu tự do sẽ không có ô nào được chọn khi mở cùng loại công đó trên mobile. */}
      <fieldset className={s.picker}>
        <legend>{t('workTypeFieldColor')}</legend>
        <div className={s.swatches}>
          {ENTITY_COLOR_PALETTE.map((argb) => (
            <button
              key={argb}
              type="button"
              className={`${s.swatch}${argb === colorValue ? ` ${s.swatchSelected}` : ''}`}
              style={{ background: cssColor(argb) }}
              aria-label={cssColor(argb)}
              aria-pressed={argb === colorValue}
              onClick={() => setColorValue(argb)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className={s.picker}>
        <legend>{t('workTypeFieldIcon')}</legend>
        <div className={s.swatches}>
          {WORK_TYPE_ICONS.map((icon) => (
            <button
              key={icon.codePoint}
              type="button"
              className={`${s.iconOption}${icon.codePoint === iconCodePoint ? ` ${s.iconSelected}` : ''}`}
              aria-label={icon.name}
              aria-pressed={icon.codePoint === iconCodePoint}
              onClick={() => setIconCodePoint(icon.codePoint)}
            >
              <MaterialSymbol name={icon.name} size={20} />
            </button>
          ))}
        </div>
      </fieldset>

      {localErrorKey && (
        <p className={s.formError} role="alert">
          {t(localErrorKey)}
        </p>
      )}

      <div className={s.formActions}>
        <button type="submit" className={s.primary} disabled={submitting} aria-busy={saving}>
          {saving ? <ButtonSpinner /> : null}
          {t('workTypeSave')}
        </button>
        <button type="button" className={s.ghost} onClick={onCancel} disabled={submitting}>
          {t('workTypeCancel')}
        </button>
      </div>
    </form>
  )
}
