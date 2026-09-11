'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { updateMemberInfo } from '../actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { canManageMembers, type OrgMember, type OrgRole } from '@/lib/org'
import s from './profile.module.css'

/**
 * Sửa thông tin nhân sự — REQ-6.
 *
 * ## 🔴 Chỉ dùng namespace `org` + `errors`
 *
 * `[locale]/layout.tsx` cố ý chỉ gửi một **allowlist** namespace sang client, và
 * `orgMemberProfile` **không** nằm trong đó (chốt ở `org_member_profile`
 * design.web.md — đừng mở cửa đó ra). Vỏ khối nằm ở `MemberIdentityCard.tsx`,
 * Server Component, nên nó dùng được `orgMemberProfile`. Đó là lý do khối này bị
 * chẻ làm hai file — cùng thế với `MemberActions`/`MemberActionControls`.
 *
 * ## ⛔ Chỉ ở đây, không nhân đôi xuống dòng bảng `/org`
 *
 * Cùng nguyên tắc "mỗi thao tác một nhà" mà `org_member_profile` OQ-3 đã áp theo
 * chiều ngược lại (gỡ khỏi tổ chức chỉ có ở `/org`). Dòng ở `/org` đã link sang
 * hồ sơ nên không thêm bước nào cho người dùng.
 */
export function MemberIdentityEdit({ member, role }: { member: OrgMember; role: OrgRole }) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')

  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  const [name, setName] = useState(member.display_name)
  const [phone, setPhone] = useState(member.phone_number ?? '')
  const [note, setNote] = useState(member.note ?? '')
  const [seasonal, setSeasonal] = useState(member.is_seasonal ?? false)

  // Gương của `assert_can_manage_members` phía backend — dùng hàm của `lib/org.ts`,
  // không viết lại điều kiện vai trò ở đây.
  if (!canManageMembers(role)) return null

  function reset() {
    setName(member.display_name)
    setPhone(member.phone_number ?? '')
    setNote(member.note ?? '')
    setSeasonal(member.is_seasonal ?? false)
    setError(null)
  }

  function submit() {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const result = await updateMemberInfo(member.id, {
        display_name: name,
        /*
         * Gửi `null` khi ô rỗng, KHÔNG bỏ field đi: hai chuyện khác nhau ở backend
         * — `null` = xoá, vắng = không đụng tới. Người dùng xoá trắng ô SĐT thì ý
         * họ là xoá, và bỏ field đi sẽ im lặng giữ nguyên giá trị cũ.
         */
        phone_number: phone.trim() || null,
        note: note.trim() || null,
        is_seasonal: seasonal,
      })
      if (result.ok) {
        setSaved(true)
        setOpen(false)
      } else {
        setError(tErrors(errorMessageKeyForCode(result.errorCode)))
      }
    })
  }

  if (!open) {
    return (
      <div className={s.actions}>
        <button
          type="button"
          className={s.actionBtn}
          onClick={() => {
            reset()
            setOpen(true)
          }}
        >
          {t('editInfoOpen')}
        </button>
        {saved ? <p className={s.note}>{t('editInfoSaved')}</p> : null}
      </div>
    )
  }

  return (
    <div className={s.actions}>
      <label className={s.actionField}>
        <span>{t('fieldName')}</span>
        <input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} />
      </label>

      <label className={s.actionField}>
        <span>{t('fieldPhone')}</span>
        <input value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
      </label>

      <label className={s.actionField}>
        <span>{t('fieldNote')}</span>
        <input value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} />
      </label>

      <label className={s.actionField}>
        <span>{t('addSeasonalLabel')}</span>
        <input type="checkbox" checked={seasonal} onChange={(e) => setSeasonal(e.target.checked)} />
      </label>

      <div className={s.scopeConfirm}>
        <button
          type="button"
          className={`${s.actionBtn} ${s.actionPrimary}`}
          disabled={pending || !name.trim()}
          onClick={submit}
        >
          {pending ? <ButtonSpinner /> : null}
          {t('save')}
        </button>
        <button type="button" className={s.actionBtn} disabled={pending} onClick={() => setOpen(false)}>
          {t('cancel')}
        </button>
      </div>

      {/*
        Tên phụ không xoá được về rỗng: với nhân sự chưa có tài khoản đó là tên duy
        nhất của họ, và cột bên backend là NOT NULL. Nói ra thay vì chỉ khoá nút.
      */}
      {!name.trim() ? <p className={s.note}>{t('editInfoNameRequired')}</p> : null}
      {error ? <p className={s.error}>{error}</p> : null}
    </div>
  )
}
