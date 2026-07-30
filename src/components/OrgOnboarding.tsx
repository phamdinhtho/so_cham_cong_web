'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  createOrganization,
  joinOrganization,
  type ActionResult,
} from '@/app/[locale]/(app)/org/actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { OrgSize } from '@/lib/org'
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
export function OrgOnboarding() {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [name, setName] = useState('')
  const [size, setSize] = useState<OrgSize>('SMALL')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function run(action: () => Promise<ActionResult>) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (!result.ok) setError(errorMessageKeyForCode(result.errorCode))
    })
  }

  return (
    <div className={s.wrap}>
      <header className={s.head}>
        <h1>{t('onboardTitle')}</h1>
        <p>{t('onboardLead')}</p>
      </header>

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

          <button
            type="button"
            className={s.primary}
            disabled={pending || !name.trim()}
            onClick={() => run(() => createOrganization(name, size))}
          >
            {t('createSubmit')}
          </button>
        </section>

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
            onClick={() => run(() => joinOrganization(code))}
          >
            {t('joinSubmit')}
          </button>
        </section>
      </div>

      <p className={s.foot}>{t('oneOrgNote')}</p>
    </div>
  )
}
