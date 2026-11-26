'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { useLocale } from 'next-intl'
import {
  createOrganization,
  joinOrganization,
  type ActionResult,
} from '@/app/[locale]/(app)/org/actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { BUSINESS_TYPES, type BusinessType, type OrgSize } from '@/lib/org'
import s from './OrgOnboarding.module.css'

const SIZES: readonly OrgSize[] = ['SMALL', 'MEDIUM', 'LARGE']

/**
 * Màn hình `/org` khi tài khoản **chưa thuộc tổ chức nào** — hai đường đi, cạnh
 * nhau (S1/O1).
 *
 * Hai đường **không** ẩn nhau sau một bộ tab: người dùng tới đây với **một** ý
 * định đã có sẵn (họ được phát mã, hoặc họ là chủ đi tạo). Ẩn một nửa sau tab là
 * bắt họ đọc cả hai để tìm nửa của mình.
 *
 * 📌 Ô mã chỉ có **một**, dù backend nhận **hai** loại mã (mã tổ chức tĩnh và mã
 * mời cá nhân có hạn 7 ngày). Người cầm mã không biết mình cầm loại nào — bắt họ
 * chọn là hỏi một câu họ không thể trả lời. `join()` phía backend tự thử bảng lời
 * mời cá nhân trước rồi mới fallback sang mã tĩnh.
 */
export function OrgOnboarding({
  initialCode,
  acceptingAccounts = true,
}: {
  initialCode?: string
  /** org_operating_mode REQ-23 — `false` ⇒ ẩn khối nhập mã mời. Vắng ⇒ như cũ. */
  acceptingAccounts?: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [name, setName] = useState('')
  const [size, setSize] = useState<OrgSize>('SMALL')
  // `org_business_type` REQ-7 — `null` = chưa chọn. Xem khối bình luận ở fieldset.
  const [businessType, setBusinessType] = useState<BusinessType | null>(null)
  // `?code=` từ link mời (`standaloneJoinLink` ở `OrgPanel`) — điền sẵn, người
  // nhận chỉ cần bấm "Tham gia". Cùng chuẩn hoá với `onChange` bên dưới.
  const [code, setCode] = useState(() => (initialCode ?? '').toUpperCase().replace(/\s/g, ''))
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const locale = useLocale()

  // `org_starter_preset` REQ-5 — mặc định BẬT. Tạo tổ chức xong mà sổ trắng thì chủ
  // phải tự nghĩ ra "loại công" là gì, khái niệm của phần mềm chứ không phải của nghề.
  const [applyPreset, setApplyPreset] = useState(true)
  // REQ-6 — số lượng vừa tạo, để nói ra ngay. `null` = tắt công tắc, hoặc preset thất
  // bại âm thầm; cả hai đều KHÔNG hiện lỗi (REQ-7).
  const [preset, setPreset] = useState<ActionResult['starterPreset']>(null)
  /** Đường đi nào đang chờ server — hai nút dùng chung `pending`. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  function run(key: string, action: () => Promise<ActionResult>) {
    setError(null)
    setBusyKey(key)
    startTransition(async () => {
      const result = await action()
      if (!result.ok) setError(errorMessageKeyForCode(result.errorCode))
      else if (result.starterPreset) setPreset(result.starterPreset)
    })
  }

  return (
    <div className={s.wrap}>
      <header className={s.head}>
        <h1>{t('onboardTitle')}</h1>
        <p>{acceptingAccounts ? t('onboardLead') : t('onboardLeadCreateOnly')}</p>
      </header>

      {!acceptingAccounts && (
        <p className={s.hint} role="status">
          {t('sunset.joinPaused')}
        </p>
      )}

      {error && (
        <p className={s.error} role="alert">
          {tErrors(error)}
        </p>
      )}

      <div className={s.grid}>
        <section className={s.card} aria-labelledby={`${uid}-create`}>
          <h2 id={`${uid}-create`}>{t('createTitle')}</h2>
          <p className={s.hint}>{t('createHint')}</p>

          <label className={s.field} htmlFor={`${uid}-name`}>
            {t('fieldName')}
            <input
              id={`${uid}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoComplete="organization"
            />
          </label>

          <fieldset className={s.sizes}>
            <legend>{t('fieldSize')}</legend>
            {SIZES.map((option) => (
              <label key={option} className={s.radio}>
                <input
                  type="radio"
                  name={`${uid}-size`}
                  checked={size === option}
                  onChange={() => setSize(option)}
                />
                <span>
                  <strong>{t(`size.${option}`)}</strong>
                  <em>{t(`sizeHint.${option}`)}</em>
                </span>
              </label>
            ))}
          </fieldset>

          {/*
            Nói trước hệ quả của quy mô, vì nó **không** chỉ là nhãn: backend đặt
            `require_approval = size !== SMALL`. Chọn "10-50" là bật duyệt công cho
            cả tổ chức ngay từ giây đầu — người dùng phải biết điều đó lúc chọn,
            không phải lúc phát hiện công của nhân viên không tự vào bảng.
          */}
          <p className={s.consequence}>
            {size === 'SMALL' ? t('approvalOffNote') : t('approvalOnNote')}
          </p>

          {/*
            `org_business_type` REQ-7 — trục thứ hai, cùng 8 nhãn với app.

            Mặc định **chưa chọn** (`businessType === null`), khác `size` (có sẵn
            'SMALL'): chọn sẵn một giá trị là thu về dữ liệu của người chưa từng
            đọc câu hỏi, đúng thứ trục này tồn tại để tránh.
          */}
          <fieldset className={s.sizes}>
            <legend>{t('fieldBusinessType')}</legend>
            {BUSINESS_TYPES.map((option) => (
              <label key={option} className={s.radio}>
                <input
                  type="radio"
                  name={`${uid}-business-type`}
                  checked={businessType === option}
                  onChange={() => setBusinessType(option)}
                />
                <span>
                  <strong>{t(`businessType.${option}`)}</strong>
                </span>
              </label>
            ))}
          </fieldset>

          {/*
            `org_starter_preset` REQ-5 — ẩn hẳn khi chưa chọn loại hình: chưa biết sẽ
            tạo gì thì một công tắc không nói được điều gì.
          */}
          {businessType !== null && (
            <label className={s.radio}>
              <input
                type="checkbox"
                checked={applyPreset}
                onChange={(e) => setApplyPreset(e.target.checked)}
              />
              <span>
                <strong>{t('starterPresetToggle')}</strong>
                <br />
                {t('starterPresetToggleHint', {
                  businessType: t(`businessType.${businessType}`),
                })}
              </span>
            </label>
          )}

          {preset && (
            <p className={s.hint}>
              {t('starterPresetCreated', {
                workTypes: preset.work_types,
                workplaces: preset.workplaces,
              })}
            </p>
          )}

          <button
            type="button"
            className={s.primary}
            // REQ-7 — chưa chọn loại hình thì chưa tạo được. Chặn ở đây thay vì
            // để server trả 400: người dùng thấy ngay nút chưa bấm được, không
            // phải bấm rồi đọc thông báo lỗi.
            disabled={pending || !name.trim() || businessType === null}
            aria-busy={pending && busyKey === 'create'}
            onClick={() =>
              businessType &&
              run('create', () =>
                createOrganization(name, size, businessType, applyPreset, locale),
              )
            }
          >
            {pending && busyKey === 'create' ? <ButtonSpinner /> : null}
            {t('createSubmit')}
          </button>
        </section>

        {acceptingAccounts && (
          <section className={s.card} aria-labelledby={`${uid}-join`}>
            <h2 id={`${uid}-join`}>{t('joinTitle')}</h2>
            <p className={s.hint}>{t('joinHint')}</p>

            <label className={s.field} htmlFor={`${uid}-code`}>
              {t('fieldCode')}
              <input
                id={`${uid}-code`}
                value={code}
                // Chữ in + không dấu cách ngay khi gõ: mã sinh từ bộ
                // `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (đã bỏ I/O/0/1 để không đọc
                // nhầm), nên ô nhập không có lý do gì nhận chữ thường.
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
                maxLength={8}
                className={s.codeInput}
                inputMode="text"
                autoCapitalize="characters"
                spellCheck={false}
              />
            </label>
            <p className={s.hint}>{t('codeHint')}</p>

            <button
              type="button"
              className={s.primary}
              disabled={pending || code.trim().length < 6}
              aria-busy={pending && busyKey === 'join'}
              onClick={() => run('join', () => joinOrganization(code))}
            >
              {pending && busyKey === 'join' ? <ButtonSpinner /> : null}
              {t('joinSubmit')}
            </button>
          </section>
        )}
      </div>

      <p className={s.foot}>{t('oneOrgNote')}</p>
    </div>
  )
}
