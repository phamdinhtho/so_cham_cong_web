'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  addManagedMember,
  createInviteForMember,
  createStandaloneInvite,
  removeMember,
  revokeInvite,
  setInviteEnabled,
  transferOwnership,
  updateMemberDates,
  updateMemberRole,
  updateMemberStatus,
  updateOrgSettings,
  type ActionResult,
} from '@/app/[locale]/(app)/org/actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import {
  assignableRoles,
  canManageMembers,
  computeHeadcount,
  inviteExpired,
  isOwner,
  type OrgMember,
  type OrgRole,
  type OrgSize,
  type Organization,
} from '@/lib/org'
import s from './OrgPanel.module.css'

const SIZES: readonly OrgSize[] = ['SMALL', 'MEDIUM', 'LARGE']

/**
 * **Tổ chức** — một màn hình duy nhất cho toàn bộ chế độ Doanh nghiệp hiện có.
 *
 * Chủ dự án (2026-07-30): *"ít màn hình nhưng mỗi màn hình phải thể hiện tổng quát
 * đầy đủ các tính năng liên quan và số liệu liên quan với nhau, giảm bớt ẩn tính
 * năng bên trong các màn hình khác"* — và *"mode Doanh Nghiệp là phần quan trọng
 * nhất, đa số user trên web là ở mode này"*.
 *
 * Nên: dải số → cảnh báo → bảng nhân sự (mọi thao tác **ngay trên dòng**) → mời
 * người → cài đặt. Không tab, không modal, không trang con. Vai trò, trạng thái,
 * mốc ngày và mã mời của **cùng một người** nằm trên **cùng một dòng**, vì đó là
 * cách người quản lý nghĩ về họ.
 *
 * `members`/`organization` **luôn** lấy từ props (Server Component truyền xuống),
 * không copy vào state — sau mỗi Server Action, `revalidatePath` render lại. Copy
 * vào state là tự tạo hai nguồn sự thật rồi lệch nhau.
 */
export function OrgPanel({
  locale,
  organization,
  role,
  members,
  todayIso,
  v2,
}: {
  locale: string
  organization: Organization
  /** Vai trò của **người đang xem**, không phải của một dòng nào trong bảng. */
  role: OrgRole
  members: OrgMember[]
  /** `yyyy-MM-dd` theo giờ địa phương, tính ở server để không lệch giữa 2 phía. */
  todayIso: string
  /** Backend đang chạy đã có nhánh `v2` chưa — xem `src/lib/org.ts`. */
  v2: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [error, setError] = useState<string | null>(null)
  /** `id` của dòng/khối đang chờ server — để chỉ khoá đúng nó, không khoá cả bảng. */
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const [addOpen, setAddOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newNote, setNewNote] = useState('')

  const [datesFor, setDatesFor] = useState<string | null>(null)
  const [joinedAt, setJoinedAt] = useState('')
  const [leftAt, setLeftAt] = useState('')

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [orgName, setOrgName] = useState(organization.name)
  const [orgSize, setOrgSize] = useState<OrgSize>(organization.size)

  const [transferTo, setTransferTo] = useState<string | null>(null)
  const [transferConfirm, setTransferConfirm] = useState('')

  const [copied, setCopied] = useState<string | null>(null)

  const owner = isOwner(role)
  const canManage = canManageMembers(role)
  const counts = computeHeadcount(members, todayIso)
  const num = new Intl.NumberFormat(locale)

  function run(key: string, action: () => Promise<ActionResult>, onDone?: () => void) {
    setError(null)
    setBusy(key)
    startTransition(async () => {
      const result = await action()
      setBusy(null)
      if (result.ok) onDone?.()
      else setError(errorMessageKeyForCode(result.errorCode))
    })
  }

  /**
   * `navigator.clipboard` **không tồn tại trên HTTP** (secure-context only), và
   * `catch` là đường đi thật, không phải phòng xa: mã vẫn hiện dạng chữ ngay cạnh
   * nút, nên người dùng vẫn chọn-copy tay được. Vì thế nút này không bao giờ là
   * đường **duy nhất** để lấy mã.
   */
  function copy(code: string) {
    navigator.clipboard
      ?.writeText(code)
      .then(() => {
        setCopied(code)
        window.setTimeout(() => setCopied(null), 2000)
      })
      .catch(() => setError(errorMessageKeyForCode('WEB_CLIPBOARD_BLOCKED')))
  }

  // ── Cảnh báo: chỉ những thứ CÓ VIỆC PHẢI LÀM ────────────────────────────────
  // Không đưa vào đây thứ chỉ mang tính thông tin — một danh sách cảnh báo mà
  // dòng nào cũng bỏ qua được thì lần có cảnh báo thật cũng bị bỏ qua.
  const alerts: string[] = []
  if (canManage && organization.invite_enabled === false) alerts.push('alertInviteOff')
  // Nhân sự chấm hộ mà chưa từng được mời: họ **không bao giờ** tự chấm được, và
  // đây là lý do #1 khiến Owner tưởng đã "thêm người xong".
  const managedNoInvite = members.filter(
    (m) => m.is_managed && !m.has_account && !m.pending_invite,
  ).length
  if (canManage && managedNoInvite > 0) alerts.push('alertManagedNoInvite')
  const expired = members.filter((m) => m.pending_invite && inviteExpired(m.pending_invite)).length
  if (canManage && expired > 0) alerts.push('alertInviteExpired')
  // Không có ai đủ điều kiện nhận quyền Owner → tổ chức không có đường chuyển
  // quyền nếu Owner rời đi. Chỉ đúng khi đã có `v2` (endpoint mới tồn tại ở đó).
  const transferable = members.filter(
    (m) => m.role !== 'OWNER' && m.has_account && m.status === 'ACTIVE',
  )
  if (owner && v2 && transferable.length === 0) alerts.push('alertNoSuccessor')

  return (
    <div className={s.wrap}>
      <header className={s.head}>
        <div>
          <h1>{organization.name}</h1>
          <p className={s.meta}>
            <span className={s.badge}>{t(`size.${organization.size}`)}</span>
            <span className={`${s.badge} ${s.roleBadge}`}>{t(`role.${role}`)}</span>
            <span className={s.badge}>
              {organization.require_approval ? t('approvalOn') : t('approvalOff')}
            </span>
          </p>
        </div>
        {owner && (
          <button type="button" className={s.ghost} onClick={() => setSettingsOpen((v) => !v)}>
            {t('settingsToggle')}
          </button>
        )}
      </header>

      {error && (
        <p className={s.error} role="alert">
          {tErrors(error)}
        </p>
      )}

      {/* ── Dải số ───────────────────────────────────────────────────────────── */}
      <ul className={s.metrics}>
        <li>
          <span className={s.metricValue}>{num.format(counts.total)}</span>
          <span className={s.metricLabel}>{t('metricTotal')}</span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.active)}</span>
          <span className={s.metricLabel}>{t('metricActive')}</span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.withAccount)}</span>
          <span className={s.metricLabel}>{t('metricWithAccount')}</span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.managed)}</span>
          <span className={s.metricLabel}>{t('metricManaged')}</span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.pendingInvites)}</span>
          <span className={s.metricLabel}>{t('metricPending')}</span>
        </li>
        {/*
          Chỉ hiện khi có `v2`: trên `develop` backend **không trả** `left_at`, nên
          con số này luôn là 0 — và một ô "Đã nghỉ: 0" trông như một sự thật, chứ
          không như một trường chưa tồn tại.
        */}
        {v2 && (
          <li>
            <span className={s.metricValue}>{num.format(counts.leftCount)}</span>
            <span className={s.metricLabel}>{t('metricLeft')}</span>
          </li>
        )}
      </ul>

      {alerts.length > 0 && (
        <ul className={s.alerts}>
          {alerts.map((key) => (
            <li key={key}>
              {key === 'alertManagedNoInvite'
                ? t('alertManagedNoInvite', { count: managedNoInvite })
                : key === 'alertInviteExpired'
                  ? t('alertInviteExpired', { count: expired })
                  : t(key)}
            </li>
          ))}
        </ul>
      )}

      {/* ── Đội ──────────────────────────────────────────────────────────────── */}
      <section className={s.section} aria-labelledby={`${uid}-team`}>
        <div className={s.sectionHead}>
          <h2 id={`${uid}-team`}>{t('teamTitle')}</h2>
          {canManage && (
            <button type="button" className={s.ghost} onClick={() => setAddOpen((v) => !v)}>
              {t('addManaged')}
            </button>
          )}
        </div>

        {canManage && addOpen && (
          <div className={s.addRow}>
            <p className={s.hint}>{t('addManagedHint')}</p>
            <div className={s.addFields}>
              <label htmlFor={`${uid}-mname`}>
                {t('fieldName')}
                <input
                  id={`${uid}-mname`}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={150}
                />
              </label>
              <label htmlFor={`${uid}-mphone`}>
                {t('fieldPhone')}
                <input
                  id={`${uid}-mphone`}
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  maxLength={20}
                  inputMode="tel"
                />
              </label>
              <label htmlFor={`${uid}-mnote`}>
                {t('fieldNote')}
                <input
                  id={`${uid}-mnote`}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  maxLength={255}
                />
              </label>
            </div>
            <button
              type="button"
              className={s.primary}
              disabled={pending || !newName.trim()}
              onClick={() =>
                run(
                  'add',
                  () =>
                    addManagedMember({
                      display_name: newName,
                      phone_number: newPhone,
                      note: newNote,
                    }),
                  () => {
                    setNewName('')
                    setNewPhone('')
                    setNewNote('')
                    setAddOpen(false)
                  },
                )
              }
            >
              {t('addSubmit')}
            </button>
          </div>
        )}

        <div className={s.tableScroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{t('colMember')}</th>
                <th scope="col">{t('colRole')}</th>
                <th scope="col">{t('colStatus')}</th>
                {v2 && <th scope="col">{t('colDates')}</th>}
                <th scope="col">{t('colInvite')}</th>
                {canManage && <th scope="col">{t('colActions')}</th>}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const rowBusy = busy === m.id && pending
                const isOwnerRow = m.role === 'OWNER'
                return (
                  <tr key={m.id} className={m.status === 'INACTIVE' ? s.inactiveRow : undefined}>
                    <th scope="row" className={s.memberCell}>
                      <span className={s.memberName}>{m.display_name}</span>
                      <span className={s.memberSub}>
                        {/*
                          "Chấm hộ" là thông tin quan trọng nhất về một dòng sau
                          cái tên: người đó KHÔNG tự chấm được, nên mọi ngày công
                          của họ phụ thuộc việc ai đó nhớ chấm.
                        */}
                        {!m.has_account && <em className={s.tagManaged}>{t('tagManaged')}</em>}
                        {m.phone_number && <span>{m.phone_number}</span>}
                        {m.note && <span className={s.note}>{m.note}</span>}
                      </span>
                    </th>

                    <td>
                      {owner && !isOwnerRow ? (
                        <select
                          aria-label={t('colRole')}
                          value={m.role}
                          disabled={rowBusy}
                          onChange={(e) =>
                            run(m.id, () => updateMemberRole(m.id, e.target.value as OrgRole))
                          }
                        >
                          {assignableRoles(v2).map((r) => (
                            <option key={r} value={r}>
                              {t(`role.${r}`)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={s.roleText}>{t(`role.${m.role}`)}</span>
                      )}
                    </td>

                    <td>
                      {canManage && !isOwnerRow ? (
                        <button
                          type="button"
                          className={m.status === 'ACTIVE' ? s.statusOn : s.statusOff}
                          disabled={rowBusy}
                          onClick={() =>
                            run(m.id, () =>
                              updateMemberStatus(
                                m.id,
                                m.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                              ),
                            )
                          }
                        >
                          {t(`status.${m.status}`)}
                        </button>
                      ) : (
                        <span>{t(`status.${m.status}`)}</span>
                      )}
                    </td>

                    {v2 && (
                      <td>
                        {datesFor === m.id ? (
                          <div className={s.datesEdit}>
                            <label>
                              {t('fieldJoinedAt')}
                              <input
                                type="date"
                                value={joinedAt}
                                onChange={(e) => setJoinedAt(e.target.value)}
                              />
                            </label>
                            <label>
                              {t('fieldLeftAt')}
                              <input
                                type="date"
                                value={leftAt}
                                onChange={(e) => setLeftAt(e.target.value)}
                              />
                            </label>
                            <button
                              type="button"
                              className={s.primary}
                              disabled={rowBusy}
                              onClick={() =>
                                run(
                                  m.id,
                                  () =>
                                    updateMemberDates(m.id, {
                                      // Ô rỗng = **xoá mốc** (`null`), không phải
                                      // "không đổi". Người dùng xoá nội dung ô là
                                      // đang cố ý bỏ mốc — gửi `undefined` ở đây
                                      // biến hành động đó thành không-làm-gì.
                                      joined_at: joinedAt || null,
                                      left_at: leftAt || null,
                                    }),
                                  () => setDatesFor(null),
                                )
                              }
                            >
                              {t('save')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={s.linkish}
                            disabled={!owner}
                            onClick={() => {
                              setJoinedAt(m.joined_at ?? '')
                              setLeftAt(m.left_at ?? '')
                              setDatesFor(m.id)
                            }}
                          >
                            {m.joined_at || m.left_at
                              ? `${m.joined_at ?? '—'} → ${m.left_at ?? '—'}`
                              : t('datesUnset')}
                          </button>
                        )}
                      </td>
                    )}

                    <td>
                      {m.pending_invite ? (
                        <div className={s.inviteCell}>
                          {m.pending_invite.code ? (
                            <>
                              <code className={s.code}>{m.pending_invite.code}</code>
                              <button
                                type="button"
                                className={s.linkish}
                                onClick={() => copy(m.pending_invite!.code!)}
                              >
                                {copied === m.pending_invite.code ? t('copied') : t('copy')}
                              </button>
                            </>
                          ) : (
                            <span>{t('invitePendingNoCode')}</span>
                          )}
                          <span
                            className={inviteExpired(m.pending_invite) ? s.expired : s.expiresHint}
                          >
                            {inviteExpired(m.pending_invite)
                              ? t('inviteExpired')
                              : t('inviteExpires', {
                                  date: new Date(m.pending_invite.expires_at).toLocaleDateString(
                                    locale,
                                  ),
                                })}
                          </span>
                          {canManage && (
                            <button
                              type="button"
                              className={s.linkish}
                              disabled={rowBusy}
                              onClick={() => run(m.id, () => revokeInvite(m.pending_invite!.id))}
                            >
                              {t('revoke')}
                            </button>
                          )}
                        </div>
                      ) : m.has_account ? (
                        <span className={s.hasAccount}>{t('hasAccount')}</span>
                      ) : canManage ? (
                        <button
                          type="button"
                          className={s.linkish}
                          disabled={rowBusy}
                          onClick={() => run(m.id, () => createInviteForMember(m.id))}
                        >
                          {t('createInvite')}
                        </button>
                      ) : (
                        <span>—</span>
                      )}
                    </td>

                    {canManage && (
                      <td className={s.actionsCell}>
                        {!isOwnerRow && (
                          <>
                            <button
                              type="button"
                              className={s.danger}
                              disabled={rowBusy}
                              onClick={() => {
                                // `confirm` nguyên bản, không dựng modal riêng: câu
                                // hỏi chỉ có một, và nó phải chặn thật. Nội dung câu
                                // nói **không** hứa giữ lịch sử — trên backend
                                // `develop` đây vẫn là xoá cứng.
                                if (window.confirm(t('removeConfirm', { name: m.display_name }))) {
                                  run(m.id, () => removeMember(m.id))
                                }
                              }}
                            >
                              {t('remove')}
                            </button>
                            {owner && v2 && m.has_account && m.status === 'ACTIVE' && (
                              <button
                                type="button"
                                className={s.linkish}
                                disabled={rowBusy}
                                onClick={() => {
                                  setTransferTo(m.id)
                                  setTransferConfirm('')
                                }}
                              >
                                {t('makeOwner')}
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {members.length === 0 && <p className={s.empty}>{t('teamEmpty')}</p>}
      </section>

      {/* ── Chuyển quyền Owner: xác nhận bằng cách gõ lại tên tổ chức ─────────── */}
      {transferTo && (
        <section className={s.dangerZone} aria-labelledby={`${uid}-transfer`}>
          <h2 id={`${uid}-transfer`}>{t('transferTitle')}</h2>
          <p>
            {t('transferWarn', {
              name: members.find((m) => m.id === transferTo)?.display_name ?? '',
            })}
          </p>
          {/*
            Bắt gõ lại **tên tổ chức**, không phải hộp OK/Cancel: sau khi xong,
            người gọi là Manager — họ **không còn quyền** để chuyển ngược lại. Đây
            là thao tác duy nhất trong màn này mà người dùng không tự sửa được.
          */}
          <label className={s.field} htmlFor={`${uid}-confirm`}>
            {t('transferConfirmLabel', { name: organization.name })}
            <input
              id={`${uid}-confirm`}
              value={transferConfirm}
              onChange={(e) => setTransferConfirm(e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className={s.rowButtons}>
            <button
              type="button"
              className={s.danger}
              disabled={pending || transferConfirm.trim() !== organization.name}
              onClick={() =>
                run(
                  'transfer',
                  () => transferOwnership(transferTo),
                  () => setTransferTo(null),
                )
              }
            >
              {t('transferSubmit')}
            </button>
            <button type="button" className={s.ghost} onClick={() => setTransferTo(null)}>
              {t('cancel')}
            </button>
          </div>
        </section>
      )}

      {/* ── Mời người vào ────────────────────────────────────────────────────── */}
      {canManage && (
        <section className={s.section} aria-labelledby={`${uid}-invite`}>
          <h2 id={`${uid}-invite`}>{t('inviteTitle')}</h2>

          <div className={s.inviteGrid}>
            <div className={s.inviteBox}>
              <h3>{t('staticCodeTitle')}</h3>
              {organization.invite_code ? (
                <p className={s.bigCode}>
                  <code>{organization.invite_code}</code>
                  <button
                    type="button"
                    className={s.linkish}
                    onClick={() => copy(organization.invite_code!)}
                  >
                    {copied === organization.invite_code ? t('copied') : t('copy')}
                  </button>
                </p>
              ) : (
                <p className={s.hint}>{t('staticCodeHidden')}</p>
              )}
              <p className={s.hint}>{t('staticCodeHint')}</p>

              {owner && (
                <label className={s.switchRow}>
                  <input
                    type="checkbox"
                    checked={organization.invite_enabled !== false}
                    disabled={busy === 'inviteToggle' && pending}
                    onChange={(e) => run('inviteToggle', () => setInviteEnabled(e.target.checked))}
                  />
                  <span>{t('inviteEnabledLabel')}</span>
                </label>
              )}
              {/*
                Nói rõ giới hạn của công tắc: nó **chỉ** chặn mã tĩnh. Các mã mời cá
                nhân đã phát vẫn dùng được (chúng có hạn + thu hồi riêng). Không nói
                điều này thì Owner tắt công tắc rồi tưởng đã khoá hết đường vào.
              */}
              <p className={s.hint}>{t('inviteToggleScope')}</p>
            </div>

            <div className={s.inviteBox}>
              <h3>{t('standaloneTitle')}</h3>
              <p className={s.hint}>{t('standaloneHint')}</p>
              <div className={s.rowButtons}>
                <button
                  type="button"
                  className={s.ghost}
                  disabled={pending}
                  onClick={() => run('standalone', () => createStandaloneInvite('MEMBER'))}
                >
                  {t('standaloneAsMember')}
                </button>
                <button
                  type="button"
                  className={s.ghost}
                  disabled={pending}
                  onClick={() => run('standalone', () => createStandaloneInvite('MANAGER'))}
                >
                  {t('standaloneAsManager')}
                </button>
              </div>
              {/*
                ⚠️ Mã độc lập tạo **hàng nhân sự mới** khi được dùng. Với người đã có
                trong bảng, phải dùng nút "Tạo mã mời" **trên dòng của họ** — nếu
                không, cùng một con người sẽ có hai hàng và lịch sử công bị chẻ đôi.
              */}
              <p className={s.warnHint}>{t('standaloneWarn')}</p>
            </div>
          </div>
        </section>
      )}

      {/* ── Cài đặt tổ chức (chỉ Owner) ──────────────────────────────────────── */}
      {owner && settingsOpen && (
        <section className={s.section} aria-labelledby={`${uid}-settings`}>
          <h2 id={`${uid}-settings`}>{t('settingsTitle')}</h2>

          {!v2 ? (
            // Không hiện form vô dụng: mọi field ở đây đều đi qua `PATCH
            // /organizations`, endpoint chỉ có trên `v2`. Hiện form rồi báo lỗi khi
            // bấm Lưu là tệ hơn nói trước.
            <p className={s.hint}>{t('settingsNeedsV2')}</p>
          ) : (
            <>
              <label className={s.field} htmlFor={`${uid}-oname`}>
                {t('fieldName')}
                <input
                  id={`${uid}-oname`}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  maxLength={100}
                />
              </label>

              <label className={s.field} htmlFor={`${uid}-osize`}>
                {t('fieldSize')}
                <select
                  id={`${uid}-osize`}
                  value={orgSize}
                  onChange={(e) => setOrgSize(e.target.value as OrgSize)}
                >
                  {SIZES.map((option) => (
                    <option key={option} value={option}>
                      {t(`size.${option}`)}
                    </option>
                  ))}
                </select>
              </label>

              <div className={s.rowButtons}>
                <button
                  type="button"
                  className={s.primary}
                  disabled={
                    pending ||
                    !orgName.trim() ||
                    (orgName.trim() === organization.name && orgSize === organization.size)
                  }
                  onClick={() =>
                    run('settings', () =>
                      updateOrgSettings({
                        // Chỉ gửi field thật sự đổi — xem ghi chú PATCH ở actions.ts.
                        ...(orgName.trim() !== organization.name ? { name: orgName } : {}),
                        ...(orgSize !== organization.size ? { size: orgSize } : {}),
                      }),
                    )
                  }
                >
                  {t('save')}
                </button>
              </div>

              <label className={s.switchRow}>
                <input
                  type="checkbox"
                  checked={organization.require_approval}
                  disabled={busy === 'approval' && pending}
                  onChange={(e) =>
                    run('approval', () => updateOrgSettings({ require_approval: e.target.checked }))
                  }
                />
                <span>{t('requireApprovalLabel')}</span>
              </label>
              <p className={s.hint}>{t('requireApprovalHint')}</p>
            </>
          )}
        </section>
      )}

      {!v2 && <p className={s.foot}>{t('v2Footnote')}</p>}
    </div>
  )
}
