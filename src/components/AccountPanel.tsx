'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  cancelAccountDeletion,
  changePassword,
  requestAccountDeletion,
  updateProfile,
  type ActionResult,
} from '@/app/[locale]/(app)/account/actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { AuthUser, UserInfo } from '@/lib/models'
import s from './AccountPanel.module.css'

const GENDERS = ['male', 'female', 'other'] as const

/**
 * **Tài khoản & bảo mật** — một màn giữ trọn 3 nhóm việc bảo mật: hồ sơ, đổi mật
 * khẩu, xoá tài khoản.
 *
 * Gộp vì chúng luôn được dùng trong cùng một ngữ cảnh ("tôi muốn xử lý tài khoản
 * của mình") và vì tách ra sẽ thành 3 trang mà mỗi trang chỉ có 1 form — đúng cái
 * "nhiều màn hình nông" đã bị phê ở lượt trước.
 *
 * Xoá tài khoản đặt cuối, trong khối cảnh báo riêng: thứ tự đọc từ ít nguy hiểm
 * tới nguy hiểm nhất, không để nút phá hoại nằm lẫn giữa các form thường.
 */
export function AccountPanel({
  user,
  info,
  deletionDueAt,
  blockingOrgNames,
}: {
  user: AuthUser
  info: UserInfo | null
  /** `null` = không có yêu cầu xoá nào đang chờ. */
  deletionDueAt: string | null
  /**
   * REQ-1.1 (`../../specs/deletion_data_lifecycle/`) — tên tổ chức người này còn
   * thuộc về. `null` = không còn ràng buộc nào, **hoặc** không đọc được; cả hai
   * trường hợp đều hiện form và để server quyết.
   */
  blockingOrgNames: string | null
}) {
  const t = useTranslations('account')
  const tErrors = useTranslations('errors')
  const uid = useId()
  const [pending, startTransition] = useTransition()
  /** Form vừa bấm — bốn nút dùng chung `pending`, không có nó thì cả bốn cùng quay. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const [profileMsg, setProfileMsg] = useState<string | null>(null)
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null)
  const [dangerMsg, setDangerMsg] = useState<string | null>(null)

  const [fullName, setFullName] = useState(info?.full_name ?? user.full_name ?? '')
  const [gender, setGender] = useState(info?.gender ?? '')
  const [dob, setDob] = useState(info?.date_of_birth?.slice(0, 10) ?? '')
  const [phone, setPhone] = useState(info?.phone_number ?? user.phone_number ?? '')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [deletePassword, setDeletePassword] = useState('')

  function report(setter: (v: string | null) => void, okKey: string) {
    return (result: ActionResult) => {
      setter(result.ok ? t(okKey) : tErrors(errorMessageKeyForCode(result.errorCode)))
    }
  }

  function saveProfile(event: React.FormEvent) {
    event.preventDefault()
    setProfileMsg(null)
    setBusyKey('profile')
    startTransition(async () => {
      report(setProfileMsg, 'profileSaved')(
        await updateProfile({
          full_name: fullName.trim(),
          ...(gender ? { gender: gender as (typeof GENDERS)[number] } : {}),
          // Chuỗi rỗng chứ không bỏ field: backend `@Transform` đổi `''` thành
          // `null`, tức "xoá ngày sinh" — bỏ field thì giữ nguyên giá trị cũ.
          date_of_birth: dob,
          ...(phone.trim() ? { phone_number: phone.trim() } : {}),
        }),
      )
    })
  }

  function savePassword(event: React.FormEvent) {
    event.preventDefault()
    setPasswordMsg(null)
    // Chặn ở client để người dùng thấy lỗi ngay, nhưng backend vẫn là nơi quyết
    // định — đây chỉ là để đỡ một vòng gọi mạng.
    if (newPassword !== confirmPassword) {
      setPasswordMsg(t('passwordMismatch'))
      return
    }
    if (newPassword.length < 8) {
      setPasswordMsg(t('passwordTooShort'))
      return
    }
    setBusyKey('password')
    startTransition(async () => {
      const result = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      report(setPasswordMsg, 'passwordSaved')(result)
      if (result.ok) {
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
      }
    })
  }

  function requestDeletion(event: React.FormEvent) {
    event.preventDefault()
    setDangerMsg(null)
    if (!window.confirm(t('deleteConfirm'))) return
    setBusyKey('delete')
    startTransition(async () => {
      report(setDangerMsg, 'deleteRequested')(await requestAccountDeletion(deletePassword))
      setDeletePassword('')
    })
  }

  function cancelDeletion() {
    setDangerMsg(null)
    setBusyKey('cancelDelete')
    startTransition(async () => {
      report(setDangerMsg, 'deleteCancelled')(await cancelAccountDeletion())
    })
  }

  return (
    <div className={s.sections}>
      {/* ── Định danh: chỉ đọc. Đổi username/email là việc của endpoint admin,
             không phải màn này — nói rõ thay vì để ô nhập không lưu được. ── */}
      <section className={s.card}>
        <h2 className={s.sectionTitle}>{t('identityTitle')}</h2>
        <dl className={s.identity}>
          <dt>{t('userName')}</dt>
          <dd>{user.user_name}</dd>
          <dt>{t('email')}</dt>
          <dd>
            {user.email}
            {user.email_verified ? null : <span className={s.warnTag}>{t('emailUnverified')}</span>}
          </dd>
        </dl>
      </section>

      <section className={s.card}>
        <h2 className={s.sectionTitle}>{t('profileTitle')}</h2>
        <form className={s.form} onSubmit={saveProfile}>
          <label className={s.field} htmlFor={`${uid}-name`}>
            <span className={s.label}>{t('fullName')}</span>
            <input
              id={`${uid}-name`}
              className={s.input}
              type="text"
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>

          <div className={s.row}>
            <label className={s.field} htmlFor={`${uid}-gender`}>
              <span className={s.label}>{t('gender')}</span>
              <select
                id={`${uid}-gender`}
                className={s.input}
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="">{t('genderUnset')}</option>
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {t(`genderOption.${g}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className={s.field} htmlFor={`${uid}-dob`}>
              <span className={s.label}>{t('dateOfBirth')}</span>
              <input
                id={`${uid}-dob`}
                className={s.input}
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
              />
            </label>
          </div>

          <label className={s.field} htmlFor={`${uid}-phone`}>
            <span className={s.label}>{t('phone')}</span>
            <input
              id={`${uid}-phone`}
              className={s.input}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>

          {profileMsg ? <p className={s.note}>{profileMsg}</p> : null}

          <div className={s.actions}>
            <button
              className={s.submit}
              type="submit"
              disabled={pending}
              aria-busy={pending && busyKey === 'profile'}
            >
              {pending && busyKey === 'profile' ? <ButtonSpinner /> : null}
              {t('save')}
            </button>
          </div>
        </form>
      </section>

      <section className={s.card} id="password">
        <h2 className={s.sectionTitle}>{t('passwordTitle')}</h2>
        {/* Nói rõ luật ngay dưới tiêu đề: mật khẩu bị từ chối mà không biết vì sao
            là một trong những trải nghiệm khó chịu nhất. */}
        <p className={s.cardLead}>{t('passwordRule')}</p>
        <form className={s.form} onSubmit={savePassword}>
          <label className={s.field} htmlFor={`${uid}-cur`}>
            <span className={s.label}>{t('currentPassword')}</span>
            <input
              id={`${uid}-cur`}
              className={s.input}
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </label>
          <div className={s.row}>
            <label className={s.field} htmlFor={`${uid}-new`}>
              <span className={s.label}>{t('newPassword')}</span>
              <input
                id={`${uid}-new`}
                className={s.input}
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </label>
            <label className={s.field} htmlFor={`${uid}-confirm`}>
              <span className={s.label}>{t('confirmPassword')}</span>
              <input
                id={`${uid}-confirm`}
                className={s.input}
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </label>
          </div>

          {passwordMsg ? <p className={s.note}>{passwordMsg}</p> : null}

          <div className={s.actions}>
            <button
              className={s.submit}
              type="submit"
              disabled={pending}
              aria-busy={pending && busyKey === 'password'}
            >
              {pending && busyKey === 'password' ? <ButtonSpinner /> : null}
              {t('changePassword')}
            </button>
          </div>
        </form>
      </section>

      <section className={s.danger} id="danger">
        <h2 className={s.sectionTitle}>{t('dangerTitle')}</h2>

        {deletionDueAt ? (
          <>
            <p className={s.dangerLead}>{t('deletionPending', { date: deletionDueAt.slice(0, 10) })}</p>
            {dangerMsg ? <p className={s.note}>{dangerMsg}</p> : null}
            <button
              className={s.submit}
              type="button"
              onClick={cancelDeletion}
              disabled={pending}
              aria-busy={pending && busyKey === 'cancelDelete'}
            >
              {pending && busyKey === 'cancelDelete' ? <ButtonSpinner /> : null}
              {t('cancelDeletion')}
            </button>
          </>
        ) : blockingOrgNames ? (
          /*
           * REQ-1.1 — chặn SỚM, không để gõ mật khẩu rồi mới báo. Server vẫn
           * chặn độc lập (`ACC_DEL_006`); đây chỉ là lớp trải nghiệm.
           */
          <p className={s.dangerLead}>
            {t('deleteBlockedMembership', { names: blockingOrgNames })}
          </p>
        ) : (
          <>
            <p className={s.dangerLead}>{t('deleteExplain')}</p>
            <form className={s.form} onSubmit={requestDeletion}>
              <label className={s.field} htmlFor={`${uid}-delpw`}>
                <span className={s.label}>{t('currentPassword')}</span>
                <input
                  id={`${uid}-delpw`}
                  className={s.input}
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  required
                />
              </label>
              {dangerMsg ? <p className={s.note}>{dangerMsg}</p> : null}
              <div className={s.actions}>
                <button
                  className={s.dangerBtn}
                  type="submit"
                  disabled={pending}
                  aria-busy={pending && busyKey === 'delete'}
                >
                  {pending && busyKey === 'delete' ? <ButtonSpinner /> : null}
                  {t('requestDeletion')}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  )
}
