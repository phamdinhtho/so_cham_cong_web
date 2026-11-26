'use client'

import { useTranslations } from 'next-intl'
import { hasBranches, type OrgWorkplace } from '@/lib/org-workplaces'
import { Fragment, useEffect, useId, useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import {
  addManagedMember,
  type DuplicateCandidate,
  countPendingOrgEntries,
  createInviteForMember,
  createStandaloneInvite,
  removeMember,
  revokeInvite,
  setInviteEnabled,
  updateMemberDates,
  updateMemberRole,
  updateMemberStatus,
  updateOrgSettings,
  type ActionResult,
} from '@/app/[locale]/(app)/org/actions'
import {
  acceptOwnerTransfer,
  leaveOrganization,
  offerOwnerTransfer,
  rejectOwnerTransfer,
  requestOrgDeletion,
  revokeOwnerTransfer,
} from '@/app/[locale]/(app)/org/lifecycle-actions'
import { Link, useRouter } from '@/i18n/navigation'
import { OrgBulkImport } from './OrgBulkImport'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import {
  approvalModeLabelKey,
  effectiveApprovalMode,
} from '@/lib/org-approval'
import type { ApprovalMode, MemberStatus } from '@/lib/org'
import { todayLocalIso } from '@/lib/stats'
import {
  assignableRoles,
  canManageMembers,
  computeHeadcount,
  computeOrgAlerts,
  eligibleSuccessors,
  inviteExpired,
  isOwner,
  nameConfirmationMatches,
  type OrgMember,
  type OrgRole,
  type OrgSize,
  type Organization,
  type OwnerTransferOffer,
} from '@/lib/org'
import {
  IconBadgeCheck,
  IconCheckCircle,
  IconClock,
  IconUserPlus,
  IconUsers,
  IconXCircle,
} from './icons'
import s from './OrgPanel.module.css'

const SIZES: readonly OrgSize[] = ['SMALL', 'MEDIUM', 'LARGE']

type OrgTab = 'team' | 'invite' | 'settings' | 'danger'

/**
 * **Tổ chức** — điểm vào duy nhất của chế độ Doanh nghiệp hiện có (URL vẫn một
 * route `/org`, không có trang con nào).
 *
 * 🔴 **Đảo quyết định 2026-07-30 — chốt lại 2026-09-24.** Bản trước ghi: *"ít
 * màn hình nhưng mỗi màn hình phải thể hiện tổng quát đầy đủ... Không tab,
 * không modal, không trang con"*. Component đã phình tới 1541 dòng, gộp 5 việc
 * (nhân sự · chuyển quyền · mời · cài đặt · vùng nguy hiểm) xếp thẳng đuôi
 * nhau — đúng cách rối đã sửa ở `/settings` (`OrgSettingsSection`). Chủ dự án
 * xác nhận đảo quyết định cũ, gộp thành 4 tab (`OrgTab`) theo đúng khuôn đó.
 *
 * Vẫn giữ nguyên hai điều gốc: vai trò/trạng thái/mốc ngày/mã mời của **cùng
 * một người** nằm trên **cùng một dòng** trong bảng nhân sự (không rời ra
 * modal/trang riêng); và `members`/`organization` **luôn** lấy từ props (Server
 * Component truyền xuống), không copy vào state.
 *
 * Tab chỉ đổi **phần render**, không đổi cách fetch — mọi dữ liệu vẫn tới từ
 * `org/page.tsx` trong một lượt như cũ, và mọi state/hook hiện có (form thêm
 * nhân sự, sửa mốc ngày, bộ lọc công trình...) giữ nguyên vị trí khai báo dù
 * đang ở tab nào. Chuyển tab qua `router.replace('/org?tab=...')` (không phải
 * `<Link>`): component này 100% Client, đổi URL không cần round-trip Server
 * Component vì dữ liệu đã có sẵn ở client.
 */
export function OrgPanel({
  locale,
  organization,
  role,
  members,
  orgWorkplaces = [],
  transferOffer,
  deletionScheduledAt,
  myMemberId,
  todayIso,
  initialTab,
  acceptingAccounts = true,
}: {
  locale: string
  organization: Organization
  /** Vai trò của **người đang xem**, không phải của một dòng nào trong bảng. */
  role: OrgRole
  members: OrgMember[]
  /**
   * O12 REQ-6/REQ-7 — công trình của **tổ chức**. Rỗng ⇒ màn này giống hệt trước O12:
   * không bộ lọc, không cột "Công trình", không lời mời "hãy chia tổ".
   */
  /**
   * 🔴 Có `is_archived` từ 2026-09-11 (`org_branches` REQ-15): trang cha **đã** lấy cả
   * chi nhánh đã lưu trữ, và `hasBranches()` phải loại chúng ra. Thiếu cờ này thì hai
   * chi nhánh mà một cái đã đóng cửa vẫn bị coi là "doanh nghiệp nhiều chi nhánh".
   */
  orgWorkplaces?: { id: string; name: string; is_archived?: boolean }[]
  /** O29 REQ-6 — lời đề nghị chuyển quyền chưa có kết cục; `null` = không có. */
  transferOffer: OwnerTransferOffer | null
  /**
   * O29 REQ-1.4 — từ `membership.deletion_scheduled_at` (top-level, KHÔNG trong
   * `organization` — smoke T13 bắt được lỗi đọc nhầm chỗ). Chỉ để rẽ nhánh khối
   * Vùng nguy hiểm; ngày + nút Huỷ thuộc về banner của layout.
   */
  deletionScheduledAt: string | null
  /** `organization_members.id` của người đang xem — `null` khi backend chưa trả. */
  myMemberId: string | null
  /** `yyyy-MM-dd` theo giờ địa phương, tính ở server để không lệch giữa 2 phía. */
  todayIso: string
  /** `?tab=` đọc ở `org/page.tsx` — chuỗi lạ/thiếu quyền rơi về tab đầu bên dưới. */
  initialTab?: string
  /**
   * org_operating_mode REQ-23 — `false` ⇒ bỏ tab Mời + nút tạo lời mời, giữ nút thu
   * hồi. Vắng ⇒ như cũ. Server vẫn chặn (`ORG_069`) — đây chỉ là không hiện thứ
   * chắc chắn lỗi.
   */
  acceptingAccounts?: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [error, setError] = useState<string | null>(null)

  const [notice, setNotice] = useState<string | null>(null)
  /** `id` của dòng/khối đang chờ server — để chỉ khoá đúng nó, không khoá cả bảng. */
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  /*
   * O12 REQ-7 — bộ lọc theo công trình, **client-side trên tập backend đã siết**.
   *
   * ⛔ KHÔNG gửi `workplace_id` lên server: server đã trả đúng tập được phép, lọc thêm
   * ở đó là dựng **nguồn luật phạm vi thứ hai** — Business Rules chỉ cho phép một.
   *
   * `'all'` = tất cả trong phạm vi (mặc định, REQ-7) · `'none'` = chưa gán công trình.
   */
  const [wpFilter, setWpFilter] = useState<string>('all')

  /*
   * 🔴 REQ-6 — điều kiện ẩn/hiện đọc từ **công trình của tổ chức**, KHÔNG từ việc người
   * xem có phạm vi hay không. Một Chủ chưa gán ai vẫn cần thấy rằng tổ chức mình chưa
   * có công trình nào — và khi đó màn này phải giống hệt trước O12.
   */
  const showWorkplaces = orgWorkplaces.length > 0

  const visibleMembers = showWorkplaces
    ? members.filter((m) => {
        if (wpFilter === 'all') return true
        const ids = (m.workplaces ?? []).map((w) => w.id)
        // `'none'` là một lựa chọn CÓ NGHĨA: người chưa gán công trình nào chính là
        // nhóm Chủ cần tìm để gán, không phải nhóm bị ẩn đi.
        return wpFilter === 'none' ? ids.length === 0 : ids.includes(wpFilter)
      })
    : members

  /*
   * Hai khối — `../../specs/deletion_data_lifecycle/` REQ-11.
   *
   * Người đã nghỉ hẳn **vẫn hiện**, không bị lọc đi: các kỳ chấm công có họ tham
   * gia phải đối soát được. Nhưng họ không nằm lẫn giữa người đang làm, vì bảng
   * này là chỗ để bấm vào mà xếp ca và chấm công.
   */
  const workingMembers = visibleMembers.filter((m) => m.status !== 'RESIGNED')
  const resignedMembers = visibleMembers.filter((m) => m.status === 'RESIGNED')

  const [addOpen, setAddOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newNote, setNewNote] = useState('')
  /** O26 REQ-1 — nhãn thời vụ cho người sắp thêm. */
  const [newSeasonal, setNewSeasonal] = useState(false)

  const [datesFor, setDatesFor] = useState<string | null>(null)
  const [joinedAt, setJoinedAt] = useState('')
  const [leftAt, setLeftAt] = useState('')
  // 5.8 (2026-09-05) — hàng inline hỏi ngày nghỉ, thay `window.prompt`.
  const [resignFor, setResignFor] = useState<string | null>(null)
  const [resignDate, setResignDate] = useState('')

  const [orgName, setOrgName] = useState(organization.name)
  const [orgSize, setOrgSize] = useState<OrgSize>(organization.size)

  const [transferTo, setTransferTo] = useState<string | null>(null)

  /** O29 REQ-1/REQ-3 — khối "Vùng nguy hiểm" ở cuối màn. */
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [leaveOpen, setLeaveOpen] = useState(false)

  const [copied, setCopied] = useState<string | null>(null)

  /**
   * Mã mời độc lập vừa tạo (`standalone:MEMBER`/`standalone:MANAGER`) — mã này
   * không gắn hàng nhân sự nào (`member_id: null` tới lúc được dùng), nên
   * `revalidateOrg()` không có dòng nào trong bảng để hiện lại nó. Đây là NƠI
   * DUY NHẤT nó xuất hiện; mất state này là mất mã, không có chỗ khác để tra.
   */
  const [standaloneInvite, setStandaloneInvite] = useState<
    { id: string; code: string; role: OrgRole; expires_at: string } | null
  >(null)
  const [standaloneQr, setStandaloneQr] = useState<string | null>(null)

  /**
   * Link mời = `/org?code=…` — `OrgOnboarding` (đường "chưa thuộc tổ chức nào"
   * của cùng route) đọc `?code=` để điền sẵn ô nhập, người nhận chỉ cần bấm
   * "Tham gia". `as-needed`: locale mặc định `vi` không có prefix (xem
   * `i18n/routing.ts`).
   */
  function standaloneJoinLink(code: string): string {
    if (typeof window === 'undefined') return ''
    const prefix = locale === 'vi' ? '' : `/${locale}`
    return `${window.location.origin}${prefix}/org?code=${code}`
  }

  /*
   * `qrcode` dynamic import + render SVG string — cùng ADR với màn QR chấm công
   * (`org/qr/[workplaceId]/OrgQrDisplay.tsx`): không canvas.
   */
  useEffect(() => {
    // `standaloneQr` cũ được xoá NGAY lúc set `standaloneInvite` mới (ở nơi gọi
    // `run(...)`, không phải ở đây) — nếu xoá ở đây thì nhánh này gọi
    // `setStandaloneQr` một cách đồng bộ ngay khi effect chạy, thứ compiler
    // chặn (dựng render chồng render). `return` không kèm `setState` là hợp lệ.
    if (!standaloneInvite) return
    let cancelled = false
    ;(async () => {
      const QRCode = (await import('qrcode')).default
      const svg = await QRCode.toString(standaloneJoinLink(standaloneInvite.code), {
        type: 'svg',
        errorCorrectionLevel: 'M',
        margin: 1,
      })
      if (!cancelled) setStandaloneQr(svg)
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standaloneInvite])

  const owner = isOwner(role)
  const canManage = canManageMembers(role)
  const counts = computeHeadcount(members, todayIso)

  /*
   * 4 tab thay cho 5 khối xếp thẳng đuôi nhau — chốt với chủ dự án 2026-09-24
   * (đảo quyết định "không tab" 2026-07-30, xem doc comment đầu file).
   *
   * `team`/`danger` luôn có nội dung cho mọi vai (bảng đọc-được-với-mọi-vai,
   * xoá-hoặc-rời tuỳ vai) — chỉ `invite`/`settings` cần lọc theo quyền, cùng
   * điều kiện đã ẩn 2 khối đó trước đây (`canManage`/`owner`).
   */
  const availableTabs: OrgTab[] = [
    'team',
    ...(canManage && acceptingAccounts ? (['invite'] as const) : []),
    ...(owner ? (['settings'] as const) : []),
    'danger',
  ]
  const [activeTab, setActiveTab] = useState<OrgTab>(
    availableTabs.includes(initialTab as OrgTab) ? (initialTab as OrgTab) : availableTabs[0],
  )
  const router = useRouter()
  function selectTab(tab: OrgTab) {
    setActiveTab(tab)
    // Đổi URL để chia sẻ được, KHÔNG điều hướng lại trang — dữ liệu đã có sẵn
    // ở client, một round-trip Server Component chỉ để đổi tab là thừa.
    router.replace(`/org?tab=${tab}`, { scroll: false })
  }

  /*
   * `org_branches` REQ-15 (đợt 2) — Quản lý chưa được gán phạm vi thì **đang thấy toàn
   * bộ doanh nghiệp** (luật O12 *"vắng phạm vi = toàn tổ chức"*). Luật đó giữ nguyên —
   * đổi nó là gỡ quyền của mọi quản lý đang chạy. REQ-15 chỉ **nói ra**.
   *
   * 🔴 `=== false`, ⛔ không `!x`: `undefined` = backend chưa deploy đợt 2 ⇒ ẩn. Web
   * deploy **độc lập** với backend ở repo này nên đó là ca có thật, không phải giả định.
   *
   * 🔴 Dùng `hasBranches()`, ⛔ không tự đếm: hàm đó đếm chi nhánh **chưa lưu trữ** và
   * ngưỡng là **2** (REQ-2). Tự đếm sai là chữ "chi nhánh" rò ra với tổ chức một điểm —
   * đúng lỗi `/overview` đã mắc với điều kiện `length > 0`.
   */
  const managersWithoutScope = hasBranches(orgWorkplaces as OrgWorkplace[])
    ? members.filter((m) => m.role === 'MANAGER' && m.has_manager_scope === false).length
    : 0
  const num = new Intl.NumberFormat(locale)

  /** REQ-9 — danh sach nguoi trung dang cho nguoi dung xac nhan; `null` = khong hoi gi. */
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[] | null>(null)

  /**
   * REQ-9 — thêm nhân sự, có bước hỏi khi trùng.
   *
   * Không đi qua `run()` vì `run` biến mọi thất bại thành một dòng lỗi, mà
   * `ORG_056` **không phải lỗi** — nó là một câu hỏi. Đường riêng ở đây giữ
   * nguyên form (người dùng không phải gõ lại) và chỉ thêm khối xác nhận.
   */
  function submitAdd(confirmDuplicate: boolean) {
    setError(null)
    setNotice(null)
    setBusy('add')
    startTransition(async () => {
      const result = await addManagedMember({
        display_name: newName,
        phone_number: newPhone,
        note: newNote,
        is_seasonal: newSeasonal,
        ...(confirmDuplicate ? { confirm_duplicate: true } : {}),
      })
      setBusy(null)
      if (result.ok) {
        setDuplicates(null)
        setNewName('')
        setNewPhone('')
        setNewNote('')
        setNewSeasonal(false)
        setAddOpen(false)
        return
      }
      if (result.errorCode === 'ORG_056' && result.duplicates?.length) {
        setDuplicates(result.duplicates)
        return
      }
      setError(errorMessageKeyForCode(result.errorCode))
    })
  }

  function run(
    key: string,
    action: () => Promise<ActionResult>,
    onDone?: (result: ActionResult) => void,
  ) {
    setError(null)
    setNotice(null)
    setBusy(key)
    startTransition(async () => {
      const result = await action()
      setBusy(null)
      if (result.ok) onDone?.(result)
      else setError(errorMessageKeyForCode(result.errorCode))
    })
  }

  /**
   * `org_operating_mode` REQ-15 — TẮT một đường ghi công đang bật thì hỏi
   * trước nếu tổ chức còn bản ghi chờ duyệt: chốt sổ sẽ bị chặn cho tới khi
   * chúng được duyệt hoặc từ chối, và người bấm nút này nên biết trước.
   *
   * ⛔ Không tự duyệt, không tự từ chối — cả hai đều là quyết định về tiền
   * thay người quản lý cho một thao tác họ tưởng chỉ là đổi cấu hình hiển thị.
   * `true` = cứ lưu (không có gì chờ, hoặc đã xác nhận); `false` = huỷ thao tác.
   */
  async function confirmDisableIfPending(): Promise<boolean> {
    const count = await countPendingOrgEntries()
    if (count <= 0) return true
    return window.confirm(t('operatingModeDisablePendingConfirm', { count }))
  }

  /**
   * Đang chạy ĐÚNG hành động này?
   *
   * `disabled` cố ý khoá rộng (cả dòng, hoặc cả bảng) để không ai bấm chồng lên
   * một lượt ghi đang bay. Còn vòng quay thì phải hẹp: hiện trên mọi nút bị khoá
   * là nói rằng tất cả đang chạy, trong khi chỉ một cái chạy.
   */
  const acting = (key: string) => busy === key && pending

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

  /*
   * Cảnh báo lấy từ `computeOrgAlerts` ở `lib/org.ts` — MỘT bản dùng chung với bảng
   * điều khiển tổ chức ở `/overview`.
   *
   * Trước 2026-07-30 danh sách này viết ngay tại đây. Giữ nguyên rồi viết bản thứ hai
   * cho dashboard sẽ làm hai bên trôi lệch: dashboard báo "3 người chưa được mời" mà
   * mở `/org` ra thấy số khác — hoặc tệ hơn, dashboard im lặng về việc `/org` đang báo.
   */
  const alerts = computeOrgAlerts(members, organization, role)

  return (
    <div className={s.wrap}>
      <header className={s.head}>
        <div>
          <h1>{organization.name}</h1>
          <p className={s.meta}>
            <span className={s.badge}>{t(`size.${organization.size}`)}</span>
            <span className={`${s.badge} ${s.roleBadge}`}>{t(`role.${role}`)}</span>
            <span className={s.badge}>
              {t(approvalModeLabelKey(effectiveApprovalMode(organization)))}
            </span>
          </p>
        </div>
      </header>

      {notice && (
        <p className={s.hint} role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className={s.error} role="alert">
          {tErrors(error)}
        </p>
      )}

      {managersWithoutScope > 0 && (
        <p className={s.warnHint}>
          {t('managerNoScopeWarn', { n: managersWithoutScope })}
        </p>
      )}

      {/* ── Dải số ───────────────────────────────────────────────────────────── */}
      <ul className={s.metrics}>
        <li>
          <span className={s.metricValue}>{num.format(counts.total)}</span>
          <span className={s.metricLabel}>
            <IconUsers />
            {t('metricTotal')}
          </span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.active)}</span>
          <span className={s.metricLabel}>
            <IconCheckCircle />
            {t('metricActive')}
          </span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.withAccount)}</span>
          <span className={s.metricLabel}>
            <IconBadgeCheck />
            {t('metricWithAccount')}
          </span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.managed)}</span>
          <span className={s.metricLabel}>
            <IconUserPlus />
            {t('metricManaged')}
          </span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.pendingInvites)}</span>
          <span className={s.metricLabel}>
            <IconClock />
            {t('metricPending')}
          </span>
        </li>
        <li>
          <span className={s.metricValue}>{num.format(counts.leftCount)}</span>
          <span className={s.metricLabel}>
            <IconXCircle />
            {t('metricLeft')}
          </span>
        </li>
      </ul>

      {alerts.length > 0 && (
        <ul className={s.alerts}>
          {alerts.map((a) => (
            <li key={a.key}>{a.count === undefined ? t(a.key) : t(a.key, { count: a.count })}</li>
          ))}
        </ul>
      )}

      {/* ── Dải lời đề nghị chuyển quyền (O29 REQ-6.1 → 6.3) ─────────────────────
          Chỉ hai người liên quan thấy: NGƯỜI NHẬN (chấp nhận/từ chối) và CHỦ đã
          gửi (thu hồi). Thành viên khác không thấy gì — với họ chưa có gì đổi.
          `status` từ GET chỉ có thể là `pending` hoặc `expired` (cron theo giờ). */}
      {transferOffer && transferOffer.to_member_id === myMemberId && transferOffer.status === 'pending' && (
        <div className={s.offerStrip} role="status">
          <p>
            {t('lifecycle.offerToMe', {
              name: transferOffer.from_display_name,
              date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
                new Date(transferOffer.expires_at),
              ),
            })}
          </p>
          <div className={s.rowButtons}>
            <button
              type="button"
              className={s.primary}
              disabled={pending}
              onClick={() => {
                /*
                 * `confirm` nguyên bản như nút gỡ thành viên: nhận quyền Chủ là nhận
                 * nghĩa vụ trả lương — một cú bấm nhầm không được phép đủ.
                 */
                if (window.confirm(t('lifecycle.offerAcceptConfirm', { name: organization.name }))) {
                  run('offer-accept', () => acceptOwnerTransfer())
                }
              }}
              aria-busy={acting('offer-accept')}
            >
              {acting('offer-accept') ? <ButtonSpinner /> : null}
              {t('lifecycle.offerAccept')}
            </button>
            <button
              type="button"
              className={s.ghost}
              disabled={pending}
              onClick={() => run('offer-reject', () => rejectOwnerTransfer())}
              aria-busy={acting('offer-reject')}
            >
              {acting('offer-reject') ? <ButtonSpinner /> : null}
              {t('lifecycle.offerReject')}
            </button>
          </div>
        </div>
      )}
      {transferOffer && owner && (
        <div className={s.offerStrip} role="status">
          <p>
            {transferOffer.status === 'expired'
              ? t('lifecycle.offerFromMeExpired', { name: transferOffer.to_display_name })
              : t('lifecycle.offerFromMe', {
                  name: transferOffer.to_display_name,
                  date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
                    new Date(transferOffer.expires_at),
                  ),
                })}
          </p>
          <div className={s.rowButtons}>
            <button
              type="button"
              className={s.ghost}
              disabled={pending}
              onClick={() => run('offer-revoke', () => revokeOwnerTransfer())}
              aria-busy={acting('offer-revoke')}
            >
              {acting('offer-revoke') ? <ButtonSpinner /> : null}
              {t('lifecycle.offerRevoke')}
            </button>
          </div>
        </div>
      )}

      {/*
        Thanh tab — nhãn dùng lại đúng khoá i18n đã có (không thêm khoá mới):
        `teamTitle`/`inviteTitle` là tiêu đề cũ của 2 khối, `settingsToggle` là
        chữ nút bật/tắt cài đặt cũ (giữ NGUYÊN — 5 chỗ trong
        `e2e/operating-mode.spec.ts` bấm đúng chữ này), `lifecycle.dangerTitle`
        là tiêu đề cũ của Vùng nguy hiểm.
      */}
      <nav className={s.tabs} aria-label={t('tabsNav')}>
        <button
          type="button"
          className={activeTab === 'team' ? `${s.tab} ${s.tabCurrent}` : s.tab}
          aria-current={activeTab === 'team' ? 'page' : undefined}
          onClick={() => selectTab('team')}
        >
          {t('teamTitle')}
        </button>
        {canManage && acceptingAccounts && (
          <button
            type="button"
            className={activeTab === 'invite' ? `${s.tab} ${s.tabCurrent}` : s.tab}
            aria-current={activeTab === 'invite' ? 'page' : undefined}
            onClick={() => selectTab('invite')}
          >
            {t('inviteTitle')}
          </button>
        )}
        {owner && (
          <button
            type="button"
            className={activeTab === 'settings' ? `${s.tab} ${s.tabCurrent}` : s.tab}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            onClick={() => selectTab('settings')}
          >
            {t('settingsToggle')}
          </button>
        )}
        <button
          type="button"
          className={activeTab === 'danger' ? `${s.tab} ${s.tabCurrent}` : s.tab}
          aria-current={activeTab === 'danger' ? 'page' : undefined}
          onClick={() => selectTab('danger')}
        >
          {t('lifecycle.dangerTitle')}
        </button>
      </nav>

      {/* ── Đội ──────────────────────────────────────────────────────────────── */}
      {activeTab === 'team' && (
      <>
      <section className={s.section} aria-labelledby={`${uid}-team`}>
        <div className={s.sectionHead}>
          <h2 id={`${uid}-team`}>{t('teamTitle')}</h2>
          {canManage && (
            <div className={s.sectionActions}>
              <button type="button" className={s.ghost} onClick={() => setAddOpen((v) => !v)}>
                {t('addManaged')}
              </button>
              {/*
                O15 — nhập hàng loạt. Nút đặt NGAY CẠNH nút thêm-từng-người có chủ
                đích: người dùng gặp hai lựa chọn cùng lúc, thay vì phải biết trước
                là có đường thứ hai. Với tổ chức "trên 50 người" (chính O1 cho chọn)
                thì đây mới là đường đúng.
              */}
              <button type="button" className={s.ghost} onClick={() => setBulkOpen((v) => !v)}>
                {t('bulkOpen')}
              </button>
            </div>
          )}
        </div>

        {canManage && bulkOpen && (
          <OrgBulkImport members={members} onClose={() => setBulkOpen(false)} />
        )}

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
            {/* O26 REQ-1 — thợ làm 3 ngày rồi đi: khai tên là đủ, và sau 30
                ngày không công thì tự rời danh sách chấm mới (lịch sử giữ). */}
            <label>
              <input
                type="checkbox"
                checked={newSeasonal}
                onChange={(e) => setNewSeasonal(e.target.checked)}
              />{' '}
              {t('addSeasonalLabel')}
            </label>
            <button
              type="button"
              className={s.primary}
              disabled={pending || !newName.trim()}
              onClick={() => submitAdd(false)}
              aria-busy={acting('add')}
            >
              {acting('add') ? <ButtonSpinner /> : null}
              {t('addSubmit')}
            </button>

            {/*
              REQ-9 — cảnh báo trùng. **Cảnh báo, không chặn**: hai người tên
              "Nguyễn Văn A" là chuyện bình thường, nên quyết định cuối thuộc về
              người dùng. Hiện rõ *ai* trùng (kèm "đã có tài khoản") để họ nhận ra
              ngay đây có phải cùng một người không.
            */}
            {duplicates ? (
              <div className={s.warnHint}>
                <p>{t('duplicateLead', { count: duplicates.length })}</p>
                <ul>
                  {duplicates.map((d) => (
                    <li key={d.id}>
                      {d.display_name}
                      {d.phone_number ? ` · ${d.phone_number}` : ''}
                      {d.has_account ? ` · ${t('duplicateHasAccount')}` : ''}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={s.primary}
                  disabled={pending}
                  onClick={() => submitAdd(true)}
                >
                  {t('duplicateAddAnyway')}
                </button>
                <button type="button" className={s.ghost} disabled={pending} onClick={() => setDuplicates(null)}>
                  {t('cancel')}
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/*
          REQ-6/REQ-7 — bộ lọc CHỈ xuất hiện khi tổ chức đã có công trình. Điều kiện đọc
          từ `orgWorkplaces` (của tổ chức), không từ việc người xem có phạm vi hay không.
        */}
        {showWorkplaces && (
          <div className={s.wpFilter}>
            <label htmlFor={`${uid}-wp`}>{t('scope.filterLabel')}</label>
            <select
              id={`${uid}-wp`}
              value={wpFilter}
              onChange={(e) => setWpFilter(e.target.value)}
            >
              <option value="all">{t('scope.filterAll')}</option>
              {orgWorkplaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
              <option value="none">{t('scope.filterUnassigned')}</option>
            </select>
          </div>
        )}

        <div className={s.tableScroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{t('colMember')}</th>
                <th scope="col">{t('colRole')}</th>
                {showWorkplaces && <th scope="col">{t('scope.columnWorkplaces')}</th>}
                <th scope="col">{t('colStatus')}</th>
                <th scope="col">{t('colDates')}</th>
                <th scope="col">{t('colInvite')}</th>
                {canManage && <th scope="col">{t('colActions')}</th>}
              </tr>
            </thead>
            <tbody>
              {[...workingMembers, ...resignedMembers].map((m, idx) => {
                const rowBusy = busy?.startsWith(`${m.id}:`) === true && pending
                const isOwnerRow = m.role === 'OWNER'
                /*
                 * Hàng tiêu đề chèn ngay TRƯỚC người đã nghỉ đầu tiên. 🔴 Ẩn hẳn
                 * khi không có ai — một tiêu đề "Đã nghỉ" trên khoảng trống bắt
                 * mọi tổ chức chưa từng cho ai nghỉ phải đọc một mục không liên
                 * quan gì đến họ.
                 */
                const isFirstResigned =
                  resignedMembers.length > 0 && idx === workingMembers.length
                return (
                  <Fragment key={m.id}>
                    {isFirstResigned && (
                      <tr className={s.groupRow}>
                        <td colSpan={5 + (showWorkplaces ? 1 : 0) + (canManage ? 1 : 0)}>
                          {t('resignedGroup')}
                        </td>
                      </tr>
                    )}
                  <tr className={m.status !== 'ACTIVE' ? s.inactiveRow : undefined}>
                    <th scope="row" className={s.memberCell}>
                      {/*
                        ══════════════════════════════════════════════════════════════
                        🔴 O1 REQ-1 — CHỈ **TÊN** LÀ LINK, KHÔNG PHẢI CẢ HÀNG
                        ══════════════════════════════════════════════════════════════

                        Hàng này chứa 4–6 nút thao tác ngay trên dòng, **trong đó có gỡ
                        khỏi tổ chức**. Một hàng vừa là link vừa chứa nút là cái bẫy bấm
                        nhầm cổ điển — và ở đây cái nút bấm nhầm được đó **không hoàn tác
                        được**.

                        ⚠️ `Link` của **`@/i18n/navigation`**, không `next/link`: bản
                        `next/*` không giữ prefix locale, nên người đang ở `/en/org` sẽ bị
                        đá về tiếng Việt.

                        Vai **Nhân sự**: không render link (REQ-1.1) — backend ném 403 cho
                        họ, nên một link chắc chắn dẫn tới câu lỗi là link không nên có.
                      */}
                      {role === 'MEMBER' ? (
                        <span className={s.memberName}>{m.display_name}</span>
                      ) : (
                        <Link className={s.memberName} href={`/org/${m.id}`}>
                          {m.display_name}
                        </Link>
                      )}
                      <span className={s.memberSub}>
                        {/*
                          "Chấm hộ" là thông tin quan trọng nhất về một dòng sau
                          cái tên: người đó KHÔNG tự chấm được, nên mọi ngày công
                          của họ phụ thuộc việc ai đó nhớ chấm.
                        */}
                        {!m.has_account && <em className={s.tagManaged}>{t('tagManaged')}</em>}
                        {/*
                          O26 REQ-1/REQ-2 — nhãn thời vụ, và nếu server đã phán
                          "nghỉ dài" thì nói luôn ngày công gần nhất. Người đọc
                          bảng cần biết vì sao một cái tên có ở đây mà không có
                          trong danh sách chấm hôm nay.
                        */}
                        {m.is_seasonal && <em className={s.tagManaged}>{t('tagSeasonal')}</em>}
                        {m.is_dormant && (
                          <em className={s.tagManaged}>
                            {m.last_entry_date
                              ? t('tagDormantSince', { date: m.last_entry_date })
                              : t('tagDormantNever')}
                          </em>
                        )}
                        {m.phone_number && <span>{m.phone_number}</span>}
                        {m.note && <span className={s.note}>{m.note}</span>}
                      </span>
                    </th>

                    <td data-label={t('colRole')}>
                      {owner && !isOwnerRow ? (
                        <select
                          aria-label={t('colRole')}
                          value={m.role}
                          disabled={rowBusy}
                          onChange={(e) =>
                            run(`${m.id}:role`, () =>
                              updateMemberRole(m.id, e.target.value as OrgRole),
                            )
                          }
                        >
                          {assignableRoles().map((r) => (
                            <option key={r} value={r}>
                              {t(`role.${r}`)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={s.roleText}>{t(`role.${m.role}`)}</span>
                      )}
                    </td>

                    {/* O12 REQ-7 — chỉ tồn tại khi tổ chức có công trình. */}
                    {showWorkplaces && (
                      <td data-label={t('scope.columnWorkplaces')} className={s.wpCell}>
                        {(m.workplaces ?? []).length > 0
                          ? (m.workplaces ?? []).map((w) => w.name).join(' · ')
                          : '—'}
                      </td>
                    )}

                    <td data-label={t('colStatus')}>
                      {/*
                        🔴 Bộ chọn BA mức thay công tắc nhị phân cũ
                        (`../../specs/deletion_data_lifecycle/` REQ-9).

                        Công tắc cũ lật `ACTIVE ⇄ INACTIVE`. Với giá trị thứ ba nó
                        vừa **không đặt được** `RESIGNED`, vừa xử sai người đang ở
                        trạng thái đó: bấm vào một người đã nghỉ hẳn sẽ đưa họ
                        thẳng về `ACTIVE`, bỏ qua cả bước xác nhận lẫn ngày nghỉ.

                        ⚠️ Chọn "đã nghỉ hẳn" hỏi ngày nghỉ trước khi gửi. Chiều
                        ngược lại không gửi `left_at` — server tự xoá mốc đó.
                      */}
                      {canManage && !isOwnerRow ? (
                        <select
                          className={m.status === 'ACTIVE' ? s.statusOn : s.statusOff}
                          disabled={rowBusy}
                          value={resignFor === m.id ? 'RESIGNED' : m.status}
                          onChange={(e) => {
                            const next = e.target.value as MemberStatus
                            if (next === m.status) return
                            if (next === 'RESIGNED') {
                              // 5.8 (2026-09-05): hàng inline thay `window.prompt` — prompt gõ
                              // sai định dạng là im lặng quay về, không ai biết vì sao. Mặc
                              // định theo giờ máy: `toISOString()` là UTC, từ 0h đến 7h sáng
                              // giờ VN nó đề sẵn ngày HÔM QUA.
                              setResignDate(todayLocalIso())
                              setResignFor(m.id)
                              return
                            }
                            run(`${m.id}:status`, () => updateMemberStatus(m.id, next))
                          }}
                        >
                          {(['ACTIVE', 'INACTIVE', 'RESIGNED'] as MemberStatus[]).map(
                            (option) => (
                              <option key={option} value={option}>
                                {t(`status.${option}`)}
                              </option>
                            ),
                          )}
                        </select>
                      ) : (
                        <span>{t(`status.${m.status}`)}</span>
                      )}
                      {resignFor === m.id ? (
                        <div className={s.datesEdit}>
                          <label>
                            {t('resignDatePrompt')}
                            <input
                              type="date"
                              value={resignDate}
                              onChange={(e) => setResignDate(e.target.value)}
                            />
                          </label>
                          <button
                            type="button"
                            className={s.primary}
                            disabled={rowBusy || !/^\d{4}-\d{2}-\d{2}$/.test(resignDate)}
                            onClick={() =>
                              run(
                                `${m.id}:resign`,
                                () => updateMemberStatus(m.id, 'RESIGNED', resignDate),
                                (r) => {
                                  setResignFor(null)
                                  // F-065 residual — mốc lùi quá khứ đè lên công đã có thì nói ra.
                                  setNotice(
                                    r.entriesAfterLeftAt
                                      ? t('resignEntriesAfterNotice', { count: r.entriesAfterLeftAt })
                                      : null,
                                  )
                                },
                              )
                            }
                            aria-busy={acting(`${m.id}:resign`)}
                          >
                            {acting(`${m.id}:resign`) ? <ButtonSpinner /> : null}
                            {t('resignConfirm')}
                          </button>
                          <button
                            type="button"
                            className={s.linkish}
                            disabled={rowBusy}
                            onClick={() => setResignFor(null)}
                          >
                            {t('cancel')}
                          </button>
                        </div>
                      ) : null}
                    </td>

                    <td data-label={t('colDates')}>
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
                                `${m.id}:dates`,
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
                            aria-busy={acting(`${m.id}:dates`)}
                          >
                            {acting(`${m.id}:dates`) ? <ButtonSpinner /> : null}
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

                    <td data-label={t('colInvite')}>
                      {m.pending_invite ? (
                        <div className={s.inviteCell}>
                          {!acceptingAccounts ? null : m.pending_invite.code ? (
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
                          {acceptingAccounts && (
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
                          )}
                          {canManage && (
                            <button
                              type="button"
                              className={s.linkish}
                              disabled={rowBusy}
                              onClick={() =>
                                run(`${m.id}:revoke-invite`, () =>
                                  revokeInvite(m.pending_invite!.id),
                                )
                              }
                              aria-busy={acting(`${m.id}:revoke-invite`)}
                            >
                              {acting(`${m.id}:revoke-invite`) ? <ButtonSpinner /> : null}
                              {t('revoke')}
                            </button>
                          )}
                        </div>
                      ) : m.has_account ? (
                        <span className={s.hasAccount}>{t('hasAccount')}</span>
                      ) : canManage && acceptingAccounts ? (
                        <button
                          type="button"
                          className={s.linkish}
                          disabled={rowBusy}
                          onClick={() => run(`${m.id}:create-invite`, () => createInviteForMember(m.id))}
                          aria-busy={acting(`${m.id}:create-invite`)}
                        >
                          {acting(`${m.id}:create-invite`) ? <ButtonSpinner /> : null}
                          {t('createInvite')}
                        </button>
                      ) : (
                        <span>—</span>
                      )}
                    </td>

                    {canManage && (
                      <td data-label={t('colActions')} className={s.actionsCell}>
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
                                  run(`${m.id}:remove`, () => removeMember(m.id))
                                }
                              }}
                              aria-busy={acting(`${m.id}:remove`)}
                            >
                              {acting(`${m.id}:remove`) ? <ButtonSpinner /> : null}
                              {t('remove')}
                            </button>
                            {/*
                              🔴 **Thêm `m.role !== 'OWNER'` ngày 2026-08-10 (O29 T26) —
                              sửa lỗi đang chạy.** Bản trước là
                              `owner && m.has_account && m.status === 'ACTIVE'`, tức nút
                              "Chuyển quyền Chủ" hiện **cả trên dòng của chính Chủ**: bấm
                              vào là tự chuyển quyền cho mình.

                              Điều kiện này giờ là `eligibleSuccessors()` ở `lib/org.ts` —
                              cùng luật, có test, và **cùng luật quyết định câu chữ** ở khối
                              Vùng nguy hiểm dưới. Hai bản của một luật trong cùng file là
                              cách chắc nhất để chúng lệch nhau.

                              `!transferOffer` (T25): mỗi tổ chức chỉ một lời đề nghị chờ —
                              đang có thì backend trả 409 `ORG_034`; ẩn nút và để dải phía
                              trên (kèm nút thu hồi) là đường thao tác duy nhất.
                            */}
                            {owner &&
                              !transferOffer &&
                              m.has_account &&
                              m.status === 'ACTIVE' &&
                              m.role !== 'OWNER' && (
                              <button
                                type="button"
                                className={s.linkish}
                                disabled={rowBusy}
                                onClick={() => setTransferTo(m.id)}
                              >
                                {t('makeOwner')}
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>

        {/*
          🔴 BA trạng thái rỗng, và cái quan trọng nhất là cái ĐẦU (REQ-6):
          tổ chức chưa có công trình ⇒ câu y hệt hôm nay. Đây là điều kiện để tính năng
          này không phá gì với tổ chức không dùng công trình.
        */}
        {members.length === 0 && <p className={s.empty}>{t('teamEmpty')}</p>}
        {members.length > 0 && visibleMembers.length === 0 && (
          <p className={s.empty}>
            {wpFilter === 'all' ? t('scope.emptyAssigned') : t('teamEmpty')}
          </p>
        )}
      </section>

      {/* ── Gửi lời đề nghị chuyển quyền (O29 REQ-6) ─────────────────────────────
          T25 đổi từ `transferOwnership` (đổi vai NGAY) sang `offerOwnerTransfer`:
          quyền chỉ đổi khi người nhận chấp nhận, và thu hồi được. Khuôn gõ-lại-tên
          đã RỜI khỏi luồng này sang luồng xóa tổ chức — ma sát đi theo mức độ
          không-hoàn-tác, mà thao tác này nay hoàn tác được. */}
      {transferTo && (
        <section className={s.section} aria-labelledby={`${uid}-transfer`}>
          <h2 id={`${uid}-transfer`}>{t('transferTitle')}</h2>
          <p>
            {t('transferWarn', {
              name: members.find((m) => m.id === transferTo)?.display_name ?? '',
            })}
          </p>
          <div className={s.rowButtons}>
            <button
              type="button"
              className={s.primary}
              disabled={pending}
              onClick={() =>
                run(
                  'transfer',
                  () => offerOwnerTransfer(transferTo),
                  () => setTransferTo(null),
                )
              }
              aria-busy={acting('transfer')}
            >
              {acting('transfer') ? <ButtonSpinner /> : null}
              {t('transferSubmit')}
            </button>
            <button type="button" className={s.ghost} onClick={() => setTransferTo(null)}>
              {t('cancel')}
            </button>
          </div>
        </section>
      )}
      </>
      )}

      {/* ── Mời người vào ────────────────────────────────────────────────────── */}
      {activeTab === 'invite' && canManage && (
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
                  onClick={() =>
                    run(
                      'standalone:MEMBER',
                      () => createStandaloneInvite('MEMBER'),
                      (result) => {
                        setStandaloneQr(null)
                        setStandaloneInvite(result.invite ?? null)
                      },
                    )
                  }
                  aria-busy={acting('standalone:MEMBER')}
                >
                  {acting('standalone:MEMBER') ? <ButtonSpinner /> : null}
                  {t('standaloneAsMember')}
                </button>
                <button
                  type="button"
                  className={s.ghost}
                  disabled={pending}
                  onClick={() =>
                    run(
                      'standalone:MANAGER',
                      () => createStandaloneInvite('MANAGER'),
                      (result) => {
                        setStandaloneQr(null)
                        setStandaloneInvite(result.invite ?? null)
                      },
                    )
                  }
                  aria-busy={acting('standalone:MANAGER')}
                >
                  {acting('standalone:MANAGER') ? <ButtonSpinner /> : null}
                  {t('standaloneAsManager')}
                </button>
              </div>
              {/*
                ⚠️ Mã độc lập tạo **hàng nhân sự mới** khi được dùng. Với người đã có
                trong bảng, phải dùng nút "Tạo mã mời" **trên dòng của họ** — nếu
                không, cùng một con người sẽ có hai hàng và lịch sử công bị chẻ đôi.
              */}
              <p className={s.warnHint}>{t('standaloneWarn')}</p>

              {standaloneInvite && (
                <div className={s.standaloneResult}>
                  <p className={s.bigCode}>
                    <code>{standaloneInvite.code}</code>
                    <button
                      type="button"
                      className={s.linkish}
                      onClick={() => copy(standaloneInvite.code)}
                    >
                      {copied === standaloneInvite.code ? t('copied') : t('copy')}
                    </button>
                  </p>
                  <p className={s.hint}>
                    {t('standaloneRoleLine', { role: t(`role.${standaloneInvite.role}`) })}
                    {' · '}
                    {inviteExpired(standaloneInvite)
                      ? t('inviteExpired')
                      : t('inviteExpires', {
                          date: new Date(standaloneInvite.expires_at).toLocaleDateString(locale),
                        })}
                  </p>
                  <div className={s.standaloneLink}>
                    <code>{standaloneJoinLink(standaloneInvite.code)}</code>
                    <button
                      type="button"
                      className={s.linkish}
                      onClick={() => copy(standaloneJoinLink(standaloneInvite.code))}
                    >
                      {copied === standaloneJoinLink(standaloneInvite.code)
                        ? t('copied')
                        : t('copy')}
                    </button>
                  </div>
                  {standaloneQr && (
                    // SVG do thư viện `qrcode` sinh từ link của chính mình — không phải
                    // HTML người dùng nhập, an toàn cho `dangerouslySetInnerHTML`.
                    <div
                      className={s.standaloneQr}
                      dangerouslySetInnerHTML={{ __html: standaloneQr }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── Cài đặt tổ chức (chỉ Owner) ──────────────────────────────────────── */}
      {owner && activeTab === 'settings' && (
        <section className={s.section} aria-labelledby={`${uid}-settings`}>
          <h2 id={`${uid}-settings`}>{t('settingsTitle')}</h2>

            <label id="org-profile" tabIndex={-1} className={`${s.field} ${s.anchor}`} htmlFor={`${uid}-oname`}>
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
                aria-busy={acting('settings')}
              >
                {acting('settings') ? <ButtonSpinner /> : null}
                {t('save')}
              </button>
            </div>

            {/*
              `org_entry_approval` REQ-1.4 — 3 mức thay checkbox nhị phân cũ.
              Radio bấm-là-lưu, cùng cơ chế `run` với checkbox trước đó.
            */}
            <p className={s.hint}>{t('approvalModeTitle')}</p>
            {(['auto', 'manager', 'owner'] as ApprovalMode[]).map((mode) => (
              <label key={mode} className={s.switchRow}>
                <input
                  type="radio"
                  name="approval_mode"
                  checked={effectiveApprovalMode(organization) === mode}
                  disabled={busy === 'approval' && pending}
                  onChange={() =>
                    run('approval', () => updateOrgSettings({ approval_mode: mode }))
                  }
                />
                <span>{t(approvalModeLabelKey(mode))}</span>
              </label>
            ))}
            {/* REQ-2.2 — nói trước để khỏi hiểu nhầm "tự động" là tắt luật khung giờ ca. */}
            <p className={s.hint}>{t('approvalModeAutoHint')}</p>

            {/*
              ── Chế độ vận hành — `org_operating_mode` REQ-12 ──────────────────

              🔴 **Preset trước, công tắc sau.** A/B là chữ người dùng đọc; ba
              công tắc là thứ hệ thống lưu. Đổi công tắc tay ⇒ preset tự nhảy
              sang "Tuỳ chỉnh" — không phải lỗi, là hiển thị đúng trạng thái.

              ⚠️ `'custom'` **phải xuất hiện trên UI**: 3 boolean = 7 tổ hợp hợp
              lệ, A và B phủ đúng 2. Nếu radio chỉ có A/B thì 5 tổ hợp còn lại
              làm **không cái nào được chọn** — đọc như hỏng.
            */}
            <p id="operating-mode" tabIndex={-1} className={`${s.hint} ${s.anchor}`}>{t('operatingModeTitle')}</p>
            {(['A', 'B', 'custom'] as const).map((preset) => (
              <label key={preset} className={s.switchRow}>
                <input
                  type="radio"
                  name="operating_mode"
                  checked={(organization.operating_mode ?? 'B') === preset}
                  // "Tuỳ chỉnh" là TRẠNG THÁI SUY RA, không phải lựa chọn bấm được:
                  // muốn vào đó thì đổi từng công tắc bên dưới.
                  disabled={preset === 'custom' || (busy === 'operating' && pending)}
                  onChange={() => {
                    // `custom` không bấm được (disabled ở trên) — nhánh này chỉ
                    // để TypeScript thấy `preset` đã thu hẹp về 'A' | 'B'.
                    if (preset === 'custom') return
                    // REQ-15 — preset 'A' tắt tự chấm nếu nó đang bật.
                    const willDisableSelf = preset === 'A' && organization.self_clock_enabled !== false
                    run('operating', async () => {
                      if (willDisableSelf && !(await confirmDisableIfPending())) {
                        return { ok: true } // huỷ theo ý người dùng — không phải lỗi
                      }
                      return updateOrgSettings({ preset })
                    })
                  }}
                />
                <span>{t(`operatingMode_${preset}`)}</span>
              </label>
            ))}

            {(
              [
                ['self_clock_enabled', 'selfClock'],
                ['proxy_clock_enabled', 'proxyClock'],
                ['onsite_clock_enabled', 'onsiteClock'],
              ] as const
            ).map(([field, key]) => (
              <label key={field} className={s.switchRow}>
                <input
                  type="checkbox"
                  // `!== false`: backend cũ không trả field ⇒ coi như đang BẬT.
                  // `=== true` sẽ âm thầm hiện mọi công tắc ở trạng thái tắt.
                  checked={organization[field] !== false}
                  disabled={busy === field && pending}
                  onChange={(e) => {
                    /*
                     * 🔴 Chốt `checked` ra một biến NGAY Ở ĐÂY, đừng đọc lại
                     * `e.target.checked` bên trong closure async của `run()`.
                     * Input này là **controlled** (`checked={organization[field]
                     * !== false}`); `run()` gọi `setBusy(key)` đồng bộ trước khi
                     * vào `startTransition`, kích một lượt re-render còn dùng
                     * `organization[field]` CŨ — React đặt lại DOM checkbox về
                     * đúng giá trị đó. Đọc `e.target.checked` sau lượt re-render
                     * này ra giá trị đã bị resét, không phải giá trị người dùng
                     * vừa bấm — bug thật đã bắt bằng Playwright (gửi `true` thay
                     * vì `false`, ORG_064 không bao giờ xảy ra).
                     */
                    const nextChecked = e.target.checked
                    // REQ-15 — tắt một đường ĐANG BẬT thì hỏi trước nếu còn chờ duyệt.
                    const willDisable = organization[field] !== false && !nextChecked
                    run(field, async () => {
                      if (willDisable && !(await confirmDisableIfPending())) {
                        return { ok: true } // huỷ theo ý người dùng — không phải lỗi
                      }
                      return updateOrgSettings({ [field]: nextChecked })
                    })
                  }}
                />
                <span>{t(`${key}Label`)}</span>
              </label>
            ))}
            {/*
              🔴 REQ-14 — câu này BẮT BUỘC có vế thứ hai. Tắt chấm hộ chỉ chặn
              TẠO MỚI; sửa và xoá vẫn chạy. Thiếu vế đó, Chủ tưởng mình đã khoá hết.
            */}
            <p className={s.hint}>{t('proxyClockHint')}</p>

            {/*
              `org_operating_mode` REQ-16/17 (đợt 3) — cột THỨ TƯ, độc lập với
              preset A/B và ba công tắc ở trên (không tham gia tổ hợp preset,
              không tính vào luật "không tắt cả ba"). Tách RIÊNG khỏi mảng ba
              công tắc phía trên — đúng lý do `manager_can_set_shift_hours`
              cũng đứng riêng: đây là một trục khác, không phải công tắc thứ tư
              "của cùng một nhóm".
            */}
            <label className={s.switchRow}>
              <input
                type="checkbox"
                checked={organization.owner_self_clock_enabled === true}
                disabled={busy === 'owner_self_clock_enabled' && pending}
                onChange={(e) =>
                  run('owner_self_clock_enabled', () =>
                    updateOrgSettings({ owner_self_clock_enabled: e.target.checked }),
                  )
                }
              />
              <span>{t('ownerSelfClockLabel')}</span>
            </label>
            <p className={s.hint}>{t('ownerSelfClockHint')}</p>

            {/*
              O23 VĐ-1 (18/09) — Chủ cấp quyền đặt giờ ca cho Quản lý. Mặc định BẬT.
              Đặt cạnh ba công tắc trên vì cùng loại "luật chơi của cả đội", nhưng
              KHÁC chúng ở một điểm phải nói ra: nó đổi QUYỀN, không đổi mặc định.
            */}
            <label className={s.switchRow}>
              <input
                type="checkbox"
                checked={organization.manager_can_set_shift_hours !== false}
                disabled={busy === 'manager_can_set_shift_hours' && pending}
                onChange={(e) =>
                  run('manager_can_set_shift_hours', () =>
                    updateOrgSettings({ manager_can_set_shift_hours: e.target.checked }),
                  )
                }
              />
              <span>{t('managerShiftHoursLabel')}</span>
            </label>
            <p className={s.hint}>{t('managerShiftHoursHint')}</p>

            {/*
              ── Chế độ mã QR mặc định — `org_qr_clock` REQ-10 ──────────────────
              Từng chi nhánh ghi đè được ở danh mục điểm chấm công (/settings).
            */}
            <p id="qr-mode" tabIndex={-1} className={`${s.hint} ${s.anchor}`}>{t('qrModeTitle')}</p>
            {(['rotating', 'static'] as const).map((mode) => (
              <label key={mode} className={s.switchRow}>
                <input
                  type="radio"
                  name="qr_mode"
                  checked={(organization.qr_mode ?? 'rotating') === mode}
                  disabled={busy === 'qr_mode' && pending}
                  onChange={() => run('qr_mode', () => updateOrgSettings({ qr_mode: mode }))}
                />
                <span>{t(`qrMode_${mode}`)}</span>
              </label>
            ))}
            {/* Mã cố định cần điểm chấm công đã khai toạ độ — server chặn (ORG_063). */}
            <p className={s.hint}>{t('qrModeStaticHint')}</p>
        </section>
      )}

      {/* ── Vùng nguy hiểm — O29 REQ-1/1.2/3/3.1/3.2 ──────────────────────────────
        *
        * Đặt **cuối màn** và là khối duy nhất có nền đỏ: hai thao tác trong đây là hai
        * thao tác duy nhất ở màn này mà người dùng **không tự sửa lại được** sau khi
        * xong.
        *
        * 🔴 **Chủ thấy "Xóa tổ chức", người khác thấy "Rời tổ chức" — hai nhánh loại
        * trừ nhau, không phải hai nút cạnh nhau.** Chủ **không rời được** (backend trả
        * 403 `ORG_033`), nên hiện nút "Rời tổ chức" cho Chủ là mời họ bấm một nút chắc
        * chắn lỗi. Ngược lại, người không phải Chủ **không xóa được** tổ chức.
        */}
      {activeTab === 'danger' && (
      <section className={s.dangerZone} aria-labelledby={`${uid}-danger`}>
        <h2 id={`${uid}-danger`}>{t('lifecycle.dangerTitle')}</h2>

        {owner ? (
          deletionScheduledAt ? (
            /*
             * Đã có yêu cầu xóa đang chờ ⇒ **không** hiện lại nút: bấm nữa chỉ nhận 409.
             * Ngày cụ thể + nút Huỷ nằm ở dải cảnh báo (T27), không nhân bản ở đây —
             * hai chỗ hiện cùng một ngày là hai chỗ có thể lệch nhau.
             */
            <p className={s.hint}>{t('lifecycle.deletePending')}</p>
          ) : (
            <>
              <h3>{t('lifecycle.deleteTitle')}</h3>
              <p>{t('lifecycle.deleteExplain')}</p>
              {/*
                REQ-3.1 + REQ-2.1 — câu này chỉ nêu những đường **thật sự khả thi**: có
                người nhận được quyền ⇒ nêu cả chuyển quyền; **không** có ai ⇒ nêu **chỉ**
                xóa tổ chức. Nêu chuyển quyền khi không ai nhận được là mời người dùng đi
                làm một việc bất khả thi — đúng cái bế tắc mà T6 tồn tại để gỡ.
              */}
              <p className={s.hint}>
                {eligibleSuccessors(members).length > 0
                  ? t('lifecycle.ownerCannotLeave')
                  : t('lifecycle.ownerCannotLeaveAlone')}
              </p>

              {deleteOpen ? (
                <>
                  {/*
                    Gõ lại tên tổ chức — **cùng khuôn** với luồng chuyển quyền ngay trên,
                    không dựng khuôn thứ hai. Sau T25 khuôn này **rời khỏi** chuyển quyền
                    (nay hoàn tác được) và chỉ còn ở đây: ma sát đi theo mức độ
                    không-hoàn-tác.
                  */}
                  <label className={s.field} htmlFor={`${uid}-delconfirm`}>
                    {t('lifecycle.confirmNameLabel', { name: organization.name })}
                    <input
                      id={`${uid}-delconfirm`}
                      value={deleteConfirm}
                      onChange={(e) => setDeleteConfirm(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                  <div className={s.rowButtons}>
                    <button
                      type="button"
                      className={s.danger}
                      disabled={
                        pending || !nameConfirmationMatches(deleteConfirm, organization.name)
                      }
                      onClick={() =>
                        run(
                          'deleteOrg',
                          // Gửi **nguyên chuỗi người dùng gõ**, không gửi
                          // `organization.name`: backend so khớp lại (REQ-1.2), và gửi tên
                          // lấy sẵn thì phép so đó **luôn** khớp — tức bỏ hẳn lớp ma sát.
                          () => requestOrgDeletion(deleteConfirm),
                          () => {
                            setDeleteOpen(false)
                            setDeleteConfirm('')
                          },
                        )
                      }
                      aria-busy={acting('deleteOrg')}
                    >
                      {acting('deleteOrg') ? <ButtonSpinner /> : null}
                      {t('lifecycle.deleteSubmit')}
                    </button>
                    <button
                      type="button"
                      className={s.ghost}
                      onClick={() => {
                        setDeleteOpen(false)
                        setDeleteConfirm('')
                      }}
                    >
                      {t('cancel')}
                    </button>
                  </div>
                </>
              ) : (
                <div className={s.rowButtons}>
                  <button
                    type="button"
                    className={s.danger}
                    onClick={() => {
                      setDeleteOpen(true)
                      setDeleteConfirm('')
                    }}
                  >
                    {t('lifecycle.deleteOpen')}
                  </button>
                </div>
              )}
            </>
          )
        ) : (
          <>
            <h3>{t('lifecycle.leaveTitle')}</h3>
            <p>{t('lifecycle.leaveExplain')}</p>

            {leaveOpen ? (
              <>
                {/*
                  REQ-3.2 — link xuất phiếu công phải ở **trong** hộp xác nhận, không phải
                  ở một chỗ khác trên màn: sau khi rời, `get_membership` chặn và dữ liệu
                  công phía tổ chức **không còn đọc được**. Đây là lần cuối họ lấy được nó,
                  nên nó phải nằm đúng chỗ họ đang đứng.
                */}
                <p className={s.hint}>{t('lifecycle.leaveSlipHint')}</p>
                <p>
                  <Link href="/slip" className={s.linkish}>
                    {t('lifecycle.leaveSlipLink')}
                  </Link>
                </p>
                <div className={s.rowButtons}>
                  <button
                    type="button"
                    className={s.danger}
                    disabled={pending}
                    onClick={() =>
                      run('leaveOrg', () => leaveOrganization(), () => setLeaveOpen(false))
                    }
                    aria-busy={acting('leaveOrg')}
                  >
                    {acting('leaveOrg') ? <ButtonSpinner /> : null}
                    {t('lifecycle.leaveSubmit')}
                  </button>
                  <button type="button" className={s.ghost} onClick={() => setLeaveOpen(false)}>
                    {t('cancel')}
                  </button>
                </div>
              </>
            ) : (
              <div className={s.rowButtons}>
                <button type="button" className={s.danger} onClick={() => setLeaveOpen(true)}>
                  {t('lifecycle.leaveOpen')}
                </button>
              </div>
            )}
          </>
        )}
      </section>
      )}
    </div>
  )
}
