'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { Link } from '@/i18n/navigation'
import {
  createOrgWorkplace,
  deleteOrgWorkplace,
  updateOrgWorkplace,
  type OrgWorkplaceInput,
} from '@/app/[locale]/(app)/settings/org-workplace-actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { cssColor, DEFAULT_ENTITY_COLOR, ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import type { OrgRole } from '@/lib/org'
import { argbToNumber } from '@/lib/org-catalog'
import { ISO_WEEKDAYS, normalizeRestDays, weekdayShortKey } from '@/lib/org-calendar'
import {
  canDisplayOrgQr,
  canWriteOrgWorkplaces,
  sortOrgWorkplaces,
  type OrgWorkplace,
} from '@/lib/org-workplaces'
import s from './OrgWorkTypeManager.module.css'

/**
 * **Công trình / địa điểm của tổ chức** (O12 — `specs/org_workplaces/` W6).
 *
 * Một bảng, mọi thao tác **ngay trên dòng** — cùng khuôn `OrgWorkTypeManager` và
 * `OrgPanel`, cùng lý do (chủ dự án 2026-07-30: *"ít màn hình nhưng mỗi màn phải thể
 * hiện tổng quát"*).
 *
 * 📌 **Dùng lại `OrgWorkTypeManager.module.css`**, không tạo file CSS gần-giống. Hai
 * khối nằm cạnh nhau trong cùng một màn và phải trông **giống hệt** nhau; hai file CSS
 * song song là hai chỗ để chúng trôi lệch — và không có gì cảnh báo khi chúng lệch.
 *
 * 🔴 **Chỉ HAI vai trò, không phải ba như loại công.** Bảng này **không có trường
 * tiền** nào, nên `MANAGER` đọc được đầy đủ — khác hẳn `OrgWorkTypeManager` (ẩn cột đơn
 * giá) và `OrgRateMatrix` (403 hẳn). Xem `canReadOrgWorkplaces()`.
 *
 * - `OWNER`: sửa hết
 * - mọi vai còn lại (**kể cả `MANAGER`**): chỉ đọc, thấy đủ mọi cột
 *
 * ⚠️ Đây là bố cục, **không** phải bảo mật: backend mới là nơi chặn.
 */
export function OrgWorkplaceManager({
  role,
  canDisplayQr = false,
  items,
  workTypes = [],
  branchLabelKey = 'labelNeutral',
}: {
  /** Vai trò của **người đang xem**, từ `GET /organizations/me`. */
  role: OrgRole
  /**
   * `org_qr_clock` REQ-8 (đợt 2) — người xem được Chủ uỷ quyền mở màn mã QR.
   * Mặc định `false`: backend cũ không trả field ⇒ hành vi về đúng trước đợt 2.
   */
  canDisplayQr?: boolean
  /** Nguyên văn `GET /workplaces?scope=org` — **gồm cả** hàng đã lưu trữ. */
  items: OrgWorkplace[]
  /**
   * `org_branches` REQ-4 — loại công của tổ chức, để chọn ca nào áp cho chi nhánh nào.
   *
   * ⚠️ Mặc định `[]` nên **đứt tầng truyền prop không làm `typecheck`/`lint`/`test`
   * đỏ** — khối chọn ca chỉ im lặng biến mất. Đúng cái đã đứt một lần thật với prop
   * `workplaces` của `OrgDayEntries` (02/08). Nếu khối không hiện, kiểm
   * `settings/page.tsx` trước khi nghi component.
   */
  workTypes?: { id: string; name: string; is_archived?: boolean }[]
  /**
   * `org_branches` REQ-1 (K7) — khoá i18n của **chữ gọi thực thể địa điểm**, theo loại
   * hình kinh doanh (O32). Trang truyền xuống vì nó có `membership`.
   *
   * 📌 Ba chuỗi dùng nó: `subtitle`, `add`, và tiêu đề form. Cả ba trước đây khoá cứng
   * chữ *"nơi làm việc"* — Playwright T18 (07/09) là thứ phát hiện, vì tiêu đề khối đã
   * đọc đúng "Chi nhánh" trong khi ba chỗ này vẫn nói kiểu cũ ngay bên dưới nó.
   */
  branchLabelKey?: string
}) {
  const t = useTranslations('orgWorkplace')
  const tErrors = useTranslations('errors')

  const canWrite = canWriteOrgWorkplaces(role)
  // Quan ly xem duoc ma QR nhung khong sua duoc danh muc — hai quyen khac nhau.
  const canShowQr = canDisplayOrgQr(role, canDisplayQr)
  const showActionsCol = canWrite || canShowQr

  // `null` = không mở form; `'new'` = thêm mới; còn lại = id đang sửa.
  const [editing, setEditing] = useState<'new' | string | null>(null)
  /** Key trong namespace `errors` — không phải câu đã dịch, để đổi ngôn ngữ không phải dịch lại. */
  const [errorKey, setErrorKey] = useState<string | null>(null)
  /** Key trong `orgWorkplace` cho câu "vừa xảy ra chuyện gì" — xem `remove()`. */
  const [noticeKey, setNoticeKey] = useState<'deletedArchived' | 'deletedRemoved' | null>(null)
  /** `id` dòng đang chờ server — khoá đúng dòng đó, không khoá cả bảng. */
  const [busy, setBusy] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  /*
   * `items` LUÔN lấy từ props (Server Component truyền xuống), không copy vào state:
   * sau mỗi Server Action, `revalidatePath` làm Server Component render lại và props tự
   * cập nhật. Copy vào state là tự tạo hai nguồn sự thật rồi lệch nhau.
   */
  const rows = sortOrgWorkplaces(items)

  /** Số cột thật của bảng — dùng cho `colSpan` của dòng form. Sai số này là bảng vỡ. */
  const columnCount = 3 + (showActionsCol ? 1 : 0)

  function closeForm() {
    setEditing(null)
    setErrorKey(null)
  }

  function submit(values: OrgWorkplaceInput) {
    const target = editing
    if (target === null) return

    setErrorKey(null)
    setNoticeKey(null)
    setBusy(target)
    startTransition(async () => {
      const result =
        target === 'new'
          ? await createOrgWorkplace(values)
          : await updateOrgWorkplace(target, values)
      setBusy(null)
      if (result.ok) {
        closeForm()
        return
      }
      setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  /**
   * Xoá — **câu thông báo phải nói đúng cái vừa xảy ra**.
   *
   * 🔴 Backend chọn nhánh bằng cách đếm bản ghi công **và** khoản tạm ứng đang trỏ tới
   * công trình này, nên **client không biết trước** là "lưu trữ" hay "xoá". Vì thế câu
   * **thông báo** đọc cờ `archived` từ response thay vì đoán: *"đã lưu trữ"* nói dữ
   * liệu còn, *"đã xoá"* nói nó mất — đoán ở đây là nói sai với người đang đối soát.
   */
  function remove(item: OrgWorkplace) {
    if (!window.confirm(t('deleteConfirm', { name: item.name }))) return

    setErrorKey(null)
    setNoticeKey(null)
    setBusy(item.id)
    startTransition(async () => {
      const result = await deleteOrgWorkplace(item.id)
      setBusy(null)
      if (result.ok) {
        setNoticeKey(result.archived ? 'deletedArchived' : 'deletedRemoved')
        return
      }
      setErrorKey(errorMessageKeyForCode(result.errorCode))
    })
  }

  const editingItem = editing && editing !== 'new' ? rows.find((r) => r.id === editing) : undefined

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('subtitle', { label: t(branchLabelKey) })}</p>

      {!canWrite && <p className={s.hint}>{t('readOnlyHint')}</p>}
      {errorKey && <p className={s.hint}>{tErrors(errorKey)}</p>}
      {noticeKey && <p className={s.hint}>{t(noticeKey)}</p>}

      {rows.length === 0 && editing !== 'new' && <p className={s.empty}>{t('empty')}</p>}

      {rows.length > 0 && (
        <div className={s.tableScroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>{t('name', { label: t(branchLabelKey) })}</th>
                <th>{t('note')}</th>
                {/* Tiêu đề cột là TRẠNG THÁI, không phải "Đã lưu trữ": ô bên dưới
                    chứa "Đã lưu trữ" hoặc "—", nên lấy cùng một khoá cho cả tiêu đề
                    và nội dung thì cột đọc thành "Đã lưu trữ: Đã lưu trữ" (thấy rõ
                    khi bảng đổi sang thẻ ở khổ điện thoại). */}
                <th>{t('colStatus')}</th>
                {showActionsCol && <th aria-label={t('edit')} />}
              </tr>
            </thead>
            <tbody>
              {rows.map((item) =>
                editing === item.id ? (
                  <tr key={item.id} className={s.formRow}>
                    <td colSpan={columnCount}>
                      <WorkplaceForm workTypes={workTypes} branchLabelKey={branchLabelKey}
                        initial={editingItem}
                        busy={busy === item.id}
                        onCancel={closeForm}
                        onSubmit={submit}
                      />
                    </td>
                  </tr>
                ) : (
                  <tr key={item.id} className={item.is_archived ? s.archivedRow : undefined}>
                    <td className={s.nameCell}>
                      <span
                        className={s.name}
                        style={{ borderInlineStartColor: cssColor(argbToNumber(item.color_value)) }}
                      >
                        {item.name}
                      </span>
                      {/*
                        org_branches REQ-16 — `undefined` (backend chưa deploy) và `0`
                        (thật sự chưa có ai) là HAI ca khác nhau; `?? 0` gộp chúng lại là
                        hiện "chưa có ai" cho mọi chi nhánh ngay hôm deploy web trước.

                        ⚠️ Đặt cạnh tên, KHÔNG trong khối cảnh báo: chi nhánh vừa tạo
                        chưa có ai là **bình thường**, không phải lỗi.
                      */}
                      {item.member_count === 0 && (
                        <span className={s.hint}>{t('noMembers')}</span>
                      )}
                    </td>
                    <td data-label={t('note')}>
                      {item.note ?? '—'}
                      {/* O6a — điểm đã khai toạ độ: dấu 📍 kèm toạ độ trong title. */}
                      {item.latitude != null && (
                        <span title={`${item.latitude}, ${item.longitude} · ${item.radius_m}m`}>
                          {' '}
                          📍
                        </span>
                      )}
                    </td>
                    <td data-label={t('colStatus')}>
                      <span className={item.is_archived ? s.tagArchived : s.tagActive}>
                        {item.is_archived ? t('archived') : '—'}
                      </span>
                    </td>
                    {showActionsCol && (
                      <td className={s.actionsCell}>
                        {/* org_qr_clock REQ-2 — loi vao man hien ma cua diem nay.
                            Khong render cho hang da luu tru: khong ai cham o do nua.

                            🔴 Gate rieng `canShowQr`, KHONG dung `canWrite` (sua 08/09):
                            day la loi vao DUY NHAT tra ma QR trong ca san pham, va de
                            trong khoi `canWrite` = `isOwner` thi Quan ly khong bam duoc
                            gi du backend da cap quyen cho ho. Xem docblock cua
                            `canDisplayOrgQr`. */}
                        {canShowQr && !item.is_archived && (
                          <Link href={`/org/qr/${item.id}`}>{t('qrCode')}</Link>
                        )}
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => setEditing(item.id)}
                            disabled={busy !== null}
                          >
                            {t('edit')}
                          </button>
                        )}
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => remove(item)}
                            disabled={busy !== null}
                            aria-busy={busy === item.id}
                          >
                            {busy === item.id ? <ButtonSpinner /> : null}
                            {t('delete')}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}

      {canWrite && editing === 'new' && (
        <WorkplaceForm workTypes={workTypes} branchLabelKey={branchLabelKey} busy={busy === 'new'} onCancel={closeForm} onSubmit={submit} />
      )}

      {canWrite && editing === null && (
        <div className={s.head}>
          <button type="button" onClick={() => setEditing('new')}>
            {t('add', { label: t(branchLabelKey) })}
          </button>
        </div>
      )}
    </div>
  )
}

/** Form thêm/sửa — dùng chung cho cả hai, khác nhau ở `initial`. */
function WorkplaceForm({
  initial,
  busy,
  onCancel,
  onSubmit,
  workTypes,
  branchLabelKey,
}: {
  initial?: OrgWorkplace
  busy: boolean
  onCancel: () => void
  onSubmit: (values: OrgWorkplaceInput) => void
  workTypes: { id: string; name: string; is_archived?: boolean }[]
  /** Xem docblock ở `OrgWorkplaceManager`. */
  branchLabelKey: string
}) {
  const t = useTranslations('orgWorkplace')
  /*
   * Tên thứ trong tuần dùng lại `org.weekdayShort*` — namespace `org` đã có 7 khoá đó
   * từ O33 và đã ở trong `clientMessages`. Thêm bộ thứ hai vào `orgWorkplace` là hai
   * chỗ dịch cùng một chữ, rồi lệch nhau.
   */
  const tOrg = useTranslations('org')
  const id = useId()

  const [name, setName] = useState(initial?.name ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [color, setColor] = useState(
    initial ? argbToNumber(initial.color_value) : DEFAULT_ENTITY_COLOR,
  )
  const [archived, setArchived] = useState(initial?.is_archived ?? false)
  /*
   * O6a (`org_gps_clock` REQ-1) — toạ độ dưới dạng CHUỖI trong form: ô số
   * trống phải phân biệt được với 0, và người dán "21,0285" (dấu phẩy VN)
   * cần được chấp nhận. Parse một chỗ ở submit.
   */
  const [lat, setLat] = useState(initial?.latitude != null ? String(initial.latitude) : '')
  const [lng, setLng] = useState(initial?.longitude != null ? String(initial.longitude) : '')
  const [radius, setRadius] = useState(
    initial?.radius_m != null ? String(initial.radius_m) : '',
  )
  const [geoError, setGeoError] = useState<string | null>(null)
  /*
   * Đang hỏi vị trí trình duyệt. `getCurrentPosition` chờ tới 12 giây và KHÔNG đi
   * qua `useTransition`, nên không có cờ này thì nút đứng chết cả 12 giây mà không
   * dấu hiệu gì — người dùng bấm lại, hoặc kết luận nút hỏng.
   */
  const [geoBusy, setGeoBusy] = useState(false)

  /*
   * `org_branches` REQ-3 — BA trạng thái, và `null` là một trong ba:
   *   `null` = theo cả doanh nghiệp (chưa cấu hình)
   *   `[]`   = cố ý không nghỉ ngày nào
   *   `[1]`  = nghỉ Thứ Hai
   *
   * 🔴 Vì thế state là `number[] | null`, không phải `number[]`. Gộp `null` với `[]`
   * ở đây là làm Chủ không còn đường quay về "theo doanh nghiệp" — và mất luôn phân
   * biệt mà cột nullable ở DB được dựng lên để giữ.
   */
  const [restDays, setRestDays] = useState<number[] | null>(initial?.weekly_rest_days ?? null)
  const [branchWorkTypes, setBranchWorkTypes] = useState<string[]>(initial?.work_type_ids ?? [])

  // Ca đã lưu trữ vẫn hiện NẾU chi nhánh đang áp nó — bỏ đi là lần Lưu kế tiếp gỡ mất
  // một cấu hình mà Chủ không hề đụng tới.
  const selectableWorkTypes = workTypes.filter(
    (wt) => !wt.is_archived || branchWorkTypes.includes(wt.id),
  )

  const parseNum = (v: string) => {
    const trimmed = v.trim().replace(',', '.')
    if (trimmed === '') return null
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : NaN
  }

  function useMyPosition() {
    if (!navigator.geolocation) {
      setGeoError(t('geoUnavailable'))
      return
    }
    setGeoBusy(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false)
        setGeoError(null)
        setLat(pos.coords.latitude.toFixed(6))
        setLng(pos.coords.longitude.toFixed(6))
        if (radius.trim() === '') setRadius('50')
      },
      () => {
        setGeoBusy(false)
        setGeoError(t('geoDenied'))
      },
      { enableHighAccuracy: true, timeout: 12_000 },
    )
  }

  return (
    <form
      className={s.form}
      onSubmit={(event) => {
        event.preventDefault()
        /*
         * O6a — bộ ba toạ độ cùng có hoặc cùng trống; chặn LẺ BỘ và số rác
         * TRƯỚC khi gửi (backend cũng chặn, nhưng 400 chung chung không nói
         * được "bạn thiếu ô bán kính").
         */
        const latN = parseNum(lat)
        const lngN = parseNum(lng)
        const radiusN = parseNum(radius)
        const given = [latN, lngN, radiusN].filter((v) => v !== null).length
        if ([latN, lngN, radiusN].some((v) => Number.isNaN(v)) || (given !== 0 && given !== 3)) {
          setGeoError(t('geoIncomplete'))
          return
        }
        if (radiusN !== null && (!Number.isInteger(radiusN) || radiusN < 10)) {
          setGeoError(t('geoRadiusInvalid'))
          return
        }
        setGeoError(null)
        onSubmit({
          name: name.trim(),
          color_value: color,
          // Chuỗi rỗng → `null`: ô ghi chú để trống nghĩa là "không có ghi chú",
          // không phải "ghi chú là chuỗi rỗng".
          note: note.trim() === '' ? null : note.trim(),
          is_archived: archived,
          latitude: latN,
          longitude: lngN,
          radius_m: radiusN,
          // `org_branches` — `null` đi qua NGUYÊN VẸN (xoá cấu hình), không ép thành `[]`.
          weekly_rest_days: restDays === null ? null : normalizeRestDays(restDays),
          work_type_ids: branchWorkTypes,
        })
      }}
    >
      <p className={s.formTitle}>{initial ? t('edit') : t('add', { label: t(branchLabelKey) })}</p>

      <div className={s.formFields}>
        <label htmlFor={`${id}-name`}>{t('name', { label: t(branchLabelKey) })}</label>
        <input
          id={`${id}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('namePlaceholder')}
          maxLength={100}
          required
        />

        <label htmlFor={`${id}-note`}>{t('note')}</label>
        <input
          id={`${id}-note`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
        />

        <span>{t('color')}</span>
        <div>
          {ENTITY_COLOR_PALETTE.map((value) => (
            <button
              key={value}
              type="button"
              aria-label={t('color')}
              aria-pressed={value === color}
              onClick={() => setColor(value)}
              style={{ background: cssColor(value) }}
            />
          ))}
        </div>

        {/* O6a — toạ độ điểm chấm công (đủ bộ ba hoặc để trống cả ba). */}
        <label htmlFor={`${id}-lat`}>{t('geoLat')}</label>
        <input
          id={`${id}-lat`}
          value={lat}
          onChange={(event) => setLat(event.target.value)}
          inputMode="decimal"
          placeholder="21.028500"
        />

        <label htmlFor={`${id}-lng`}>{t('geoLng')}</label>
        <input
          id={`${id}-lng`}
          value={lng}
          onChange={(event) => setLng(event.target.value)}
          inputMode="decimal"
          placeholder="105.854200"
        />

        <label htmlFor={`${id}-radius`}>{t('geoRadius')}</label>
        <input
          id={`${id}-radius`}
          value={radius}
          onChange={(event) => setRadius(event.target.value)}
          inputMode="numeric"
          placeholder="50"
        />

        <span />
        <div>
          <button type="button" onClick={useMyPosition} disabled={geoBusy} aria-busy={geoBusy}>
            {geoBusy ? <ButtonSpinner /> : null}
            {t('geoUseCurrent')}
          </button>
          {geoError && <p className={s.hint}>{geoError}</p>}
        </div>

        {/*
          org_branches REQ-3 — ngày nghỉ tuần riêng của chi nhánh.

          🔴 Cả form này CHỈ Chủ thấy (`canWriteOrgWorkplaces` = `isOwner`), nên hai
          khối dưới đây đã được gác đúng theo REQ-5.3 mà không cần điều kiện thêm. Đó
          cũng là lý do chúng đặt trong FORM chứ không thành CỘT của bảng: bảng thì mọi
          vai đọc được, kể cả Quản lý — và ngày nghỉ tuần chạm tiền.
        */}
        <span>{t('restDaysTitle')}</span>
        <div>
          {restDays === null ? (
            /*
             * 🔴 Nhãn ở đây là HÀNH ĐỘNG ("đặt riêng"), không phải trạng thái hiện tại.
             * Bản đầu dùng chung `restDaysFollowOrg` cho cả hai nhánh, nên khi đang
             * "theo doanh nghiệp" thì nút cũng đọc là "Theo cả doanh nghiệp" — bấm vào
             * không rõ sẽ ra gì. Playwright T18 phát hiện.
             */
            <button type="button" onClick={() => setRestDays([])}>
              {t('restDaysSetOwn')}
            </button>
          ) : (
            <>
              <span className={s.swatches}>
                {ISO_WEEKDAYS.map((d) => (
                  <label key={d}>
                    <input
                      type="checkbox"
                      checked={restDays.includes(d)}
                      onChange={(event) =>
                        setRestDays(
                          event.target.checked
                            ? [...restDays, d]
                            : restDays.filter((x) => x !== d),
                        )
                      }
                    />
                    {tOrg(weekdayShortKey(d))}
                  </label>
                ))}
              </span>
              <button type="button" onClick={() => setRestDays(null)}>
                {t('restDaysFollowOrg')}
              </button>
              {restDays.length === 0 && <p className={s.hint}>{t('restDaysNone')}</p>}
            </>
          )}
          <p className={s.hint}>{t('restDaysHint')}</p>
        </div>

        {/*
          org_branches REQ-4 / REQ-4.2 — rỗng hiện thành "tất cả ca của doanh nghiệp",
          KHÔNG hiện thành danh sách trống. Người đọc "không ca nào" sẽ đi tìm xem tại
          sao nhân viên không chấm được công, trong khi thực tế mọi ca đều áp dụng.
        */}
        <span>{t('workTypesTitle')}</span>
        <div>
          {branchWorkTypes.length === 0 && <p className={s.hint}>{t('workTypesAll')}</p>}
          <span className={s.swatches}>
            {selectableWorkTypes.map((wt) => (
              <label key={wt.id}>
                <input
                  type="checkbox"
                  checked={branchWorkTypes.includes(wt.id)}
                  onChange={(event) =>
                    setBranchWorkTypes(
                      event.target.checked
                        ? [...branchWorkTypes, wt.id]
                        : branchWorkTypes.filter((x) => x !== wt.id),
                    )
                  }
                />
                {wt.name}
              </label>
            ))}
          </span>
        </div>

        {initial && (
          <>
            <label htmlFor={`${id}-archived`}>{t('archived')}</label>
            <input
              id={`${id}-archived`}
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />
          </>
        )}
      </div>

      <div className={s.head}>
        <button type="submit" disabled={busy || name.trim() === ''} aria-busy={busy}>
          {busy ? <ButtonSpinner /> : null}
          {t('save')}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
