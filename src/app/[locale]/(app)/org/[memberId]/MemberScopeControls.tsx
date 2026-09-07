'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { isOwner, type OrgMember, type OrgRole } from '@/lib/org'
import { setManagerScope, setMemberWorkplaces } from '../scope-actions'
import s from './profile.module.css'

/**
 * Hai khối gán **phạm vi** — O12 (`../../../../../../specs/org_teams/` REQ-1, REQ-2).
 *
 * 1. *Công trình làm việc* — nhân sự này làm ở đâu. Hiện cho **mọi vai** của người được
 *    xem, nhưng chỉ **Chủ** sửa được.
 * 2. *Phạm vi phụ trách* — Quản lý này phụ trách công trình nào. **Chỉ render khi người
 *    được xem là `MANAGER`** (REQ-2.2); mã `ORG_038` của backend là lưới đỡ.
 *
 * 📌 File riêng thay vì nhồi vào `MemberActionControls.tsx` (276 dòng): đây là một trục
 * nghiệp vụ khác, có state riêng (2 tập tick + 1 dialog). Cùng lý do `scope-actions.ts`
 * tách khỏi `actions.ts`.
 *
 * 🔴 **Hai cảnh báo phản trực giác** ở đây là phần khó nhất, không phải hai khối tick.
 * Cả hai là dialog/callout **tại màn gán**, KHÔNG phải tooltip — cùng bài học đã ghi ở
 * `so_cham_cong_app` P2: chuỗi xác nhận cho một hành vi đảo chiều mà viết theo phỏng
 * đoán thì người dùng đọc xong vẫn hiểu ngược.
 */
export function MemberScopeControls({
  member,
  viewerRole,
  workplaces,
  memberWorkplaceIds,
  managerScopeIds,
}: {
  member: OrgMember
  /** Vai của **người đang xem** — chỉ Chủ mới sửa được. */
  viewerRole: OrgRole
  /** Công trình của tổ chức (`/workplaces?scope=org`). */
  workplaces: { id: string; name: string }[]
  memberWorkplaceIds: string[]
  managerScopeIds: string[]
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')

  const [own, setOwn] = useState<string[]>(memberWorkplaceIds)
  const [scope, setScope] = useState<string[]>(managerScopeIds)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<'own' | 'scope' | null>(null)
  /** Dialog xác nhận của cảnh báo ① — `null` = đang đóng. */
  const [confirmClear, setConfirmClear] = useState(false)
  const [pending, startTransition] = useTransition()
  /** Khối vừa bấm Lưu — để vòng quay chỉ hiện ở đúng nút đó, không hiện ở cả hai. */
  const [busyKey, setBusyKey] = useState<'own' | 'scope' | null>(null)

  const canEdit = isOwner(viewerRole)

  /*
   * REQ-6 tầng giao diện: tổ chức **chưa có công trình nào** thì màn này phải giống hệt
   * hôm nay — không khối gán, không lời mời "hãy chia tổ". Điều kiện đọc từ danh sách
   * công trình của TỔ CHỨC, không từ việc người xem có phạm vi hay không.
   */
  if (workplaces.length === 0) return null

  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id]

  function run(action: () => Promise<{ ok: boolean; errorCode?: string }>, which: 'own' | 'scope') {
    setError(null)
    setSaved(null)
    setBusyKey(which)
    startTransition(async () => {
      const res = await action()
      if (res.ok) setSaved(which)
      else setError(errorMessageKeyForCode(res.errorCode))
    })
  }

  const saveOwn = () => run(() => setMemberWorkplaces(member.id, own), 'own')

  /*
   * 🔴 CẢNH BÁO ① — REQ-6.3. Bỏ công trình **cuối cùng** đọc ra như "thu hẹp hết cỡ",
   * nhưng kết quả thật là người đó **quay về quyền toàn tổ chức**. Chủ sẽ không tự đoán
   * ra, nên phải hỏi lại TRƯỚC KHI LƯU và nói thẳng kết quả.
   *
   * Chỉ hỏi khi đang có phạm vi mà sắp về rỗng — bỏ từ 3 xuống 2 công trình thì không.
   */
  function saveScope() {
    if (scope.length === 0 && managerScopeIds.length > 0) {
      setConfirmClear(true)
      return
    }
    run(() => setManagerScope(member.id, scope), 'scope')
  }

  /*
   * 🔴 CẢNH BÁO ② — chốt ① của design.api.md. Tự chấm công phụ thuộc
   * `member_workplaces`, nên một Quản lý có phạm vi mà **chưa** được gán vào công trình
   * nào sẽ **không tự chấm công được**. Hai khối trên cùng một màn quyết định lẫn nhau,
   * và không ai tự đoán ra điều đó.
   *
   * Cảnh báo, KHÔNG chặn — có thể Chủ cố ý (Quản lý điều hành, không trực tiếp làm).
   */
  const warnNoOwnWorkplace = member.role === 'MANAGER' && own.length === 0

  const checklist = (
    selected: string[],
    onToggle: (id: string) => void,
    name: string,
  ) => (
    <div className={s.actionField}>
      {workplaces.map((w) => (
        <label key={w.id} className={s.scopeItem}>
          <input
            type="checkbox"
            name={name}
            checked={selected.includes(w.id)}
            disabled={!canEdit || pending}
            onChange={() => onToggle(w.id)}
          />
          <span>{w.name}</span>
        </label>
      ))}
    </div>
  )

  return (
    <>
      <section className={s.section}>
        <h2 className={s.sectionTitle}>{t('scope.memberWorkplacesTitle')}</h2>
        <p className={s.note}>{t('scope.memberWorkplacesHint')}</p>
        {checklist(own, (id) => setOwn(toggle(own, id)), 'member-workplaces')}
        {canEdit ? (
          <div className={s.actions}>
            <button
              type="button"
              className={s.actionPrimary}
              disabled={pending}
              aria-busy={pending && busyKey === 'own'}
              onClick={saveOwn}
            >
              {pending && busyKey === 'own' ? <ButtonSpinner /> : null}
              {t('scope.save')}
            </button>
            {saved === 'own' && <span className={s.statusOk}>{t('scope.saved')}</span>}
          </div>
        ) : (
          <p className={s.note}>{t('scope.ownerOnly')}</p>
        )}
      </section>

      {/* REQ-2.2 — khối này CHỈ tồn tại cho Quản lý. Vai khác thấy nó là mời họ đi làm
          một việc backend sẽ từ chối bằng ORG_038. */}
      {member.role === 'MANAGER' && (
        <section className={s.section}>
          <h2 className={s.sectionTitle}>{t('scope.managerScopeTitle')}</h2>
          <p className={s.note}>{t('scope.managerScopeHint')}</p>
          {checklist(scope, (id) => setScope(toggle(scope, id)), 'manager-scope')}

          {warnNoOwnWorkplace && (
            <p className={s.scopeWarn} role="alert">
              {t('scope.warnNoOwnWorkplace', { name: member.display_name })}
            </p>
          )}

          {canEdit ? (
            <div className={s.actions}>
              <button
                type="button"
                className={s.actionPrimary}
                disabled={pending}
                aria-busy={pending && busyKey === 'scope'}
                onClick={saveScope}
              >
                {pending && busyKey === 'scope' ? <ButtonSpinner /> : null}
                {t('scope.save')}
              </button>
              {saved === 'scope' && <span className={s.statusOk}>{t('scope.saved')}</span>}
            </div>
          ) : (
            <p className={s.note}>{t('scope.ownerOnly')}</p>
          )}

          {confirmClear && (
            <div className={s.scopeConfirm} role="alertdialog" aria-live="assertive">
              <strong>{t('scope.confirmClearTitle')}</strong>
              <p>{t('scope.confirmClearBody', { name: member.display_name })}</p>
              <div className={s.actions}>
                <button
                  type="button"
                  className={s.actionBtn}
                  disabled={pending}
                  onClick={() => setConfirmClear(false)}
                >
                  {t('scope.cancel')}
                </button>
                <button
                  type="button"
                  className={s.actionPrimary}
                  disabled={pending}
                  onClick={() => {
                    setConfirmClear(false)
                    run(() => setManagerScope(member.id, []), 'scope')
                  }}
                >
                  {t('scope.confirmClearYes')}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {error && <p className={s.error}>{tErrors(error)}</p>}
    </>
  )
}
