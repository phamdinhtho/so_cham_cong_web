import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { OrgOnboarding } from '@/components/OrgOnboarding'
import { OrgPanel } from '@/components/OrgPanel'
import { OrgKioskPanel } from '@/components/OrgKioskPanel'
import { Link } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import { ApiError } from '@/lib/api-types'
import { requireSession } from '@/lib/require-session'
import { fetchJoinAvailability } from '@/lib/org-join-availability'
import { canManageMoney, type OrgMember, type OrgMembership, type OwnerTransferOffer } from '@/lib/org'
import type { OrgWorkplace } from '@/lib/org-workplaces'
import { todayLocalIso } from '@/lib/stats'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'org' })
  return { title: t('metaTitle') }
}

/**
 * **Tổ chức** — điểm vào duy nhất của chế độ Doanh nghiệp trên web.
 *
 * Chủ dự án (2026-07-30): *"mode Doanh Nghiệp là phần quan trọng nhất, đa số user
 * trên web là ở mode này vì mode cá nhân thì user thích bản mobile hơn."*
 *
 * Hai trạng thái, **không** phải hai route:
 * - chưa thuộc tổ chức nào → `OrgOnboarding` (tạo hoặc tham gia)
 * - đã thuộc → `OrgPanel` (số liệu + nhân sự + lời mời + cài đặt)
 *
 * Tách thành `/org/new` + `/org` sẽ cần một lần redirect ở mỗi lần tải trang, và
 * `GET /organizations/me` là thứ duy nhất biết đi hướng nào — nên nó phải chạy
 * trước redirect, tức redirect không tiết kiệm được gì.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session (giống 5
 * trang `(app)` còn lại).
 */
export default async function OrgPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  // Tab đang chọn — chuỗi lạ (gõ tay URL) rơi về tab đầu ở `OrgPanel`, không phải lỗi.
  const rawTab = sp.tab
  const initialTab = Array.isArray(rawTab) ? rawTab[0] : rawTab
  // `?code=` — link mời (`standaloneJoinLink` ở `OrgPanel`) trỏ về đây kèm mã, để
  // `OrgOnboarding` điền sẵn ô nhập thay vì bắt người nhận gõ tay từ ảnh QR.
  const rawCode = sp.code
  const initialCode = Array.isArray(rawCode) ? rawCode[0] : rawCode
  const tPayroll = await getTranslations({ locale, namespace: 'payroll' })

  /*
   * `data: null` là câu trả lời BÌNH THƯỜNG của `GET /organizations/me`, không
   * phải lỗi: nó nghĩa là "tài khoản chưa thuộc tổ chức nào". Bắt lỗi rồi coi
   * `null` là thất bại sẽ chặn đúng những người cần thấy màn onboarding nhất.
   */
  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  // org_operating_mode REQ-23 — không bao giờ ném (lỗi ⇒ `true`), nên không cần `.catch`.
  if (!membership) {
    return <OrgOnboarding initialCode={initialCode} acceptingAccounts={await fetchJoinAvailability()} />
  }

  /*
   * Mọi vai trò đọc được danh sách này — Member cũng thấy đồng nghiệp, chỉ không
   * thấy mã mời thật (backend lọc `code`, xem `organization/CLAUDE.md` quy tắc 3).
   * Nên KHÔNG gọi có điều kiện theo vai trò ở đây: làm vậy là dựng một tầng phân
   * quyền thứ hai ở web, và nó sẽ lệch với tầng thật.
   */
  const [members, orgWorkplaces, acceptingAccounts] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<OrgMember[]>('/organizations/members'),
      /*
       * O12 REQ-6/REQ-7 — danh sách công trình của **tổ chức**, để quyết định có
       * render bộ lọc + cột "Công trình" hay không.
       *
       * 🔴 Điều kiện đọc từ **tổ chức**, KHÔNG từ việc người xem có phạm vi hay
       * không: một Chủ chưa gán ai vẫn cần thấy tổ chức mình chưa có công trình nào.
       *
       * Lỗi ⇒ `[]` ⇒ màn giống hệt hôm nay. Một tiện ích hỏng không được làm vỡ
       * trang quản lý nhân sự.
       */
      apiFetch<OrgWorkplace[]>('/workplaces?scope=org').catch(() => [] as OrgWorkplace[]),
      // org_operating_mode REQ-23 — lỗi ⇒ `true` ngay trong hàm, không làm vỡ trang.
      fetchJoinAvailability(),
    ]),
  )

  /*
   * O29 REQ-6 — lời đề nghị chuyển quyền đang chờ (`data: null` nếu không có).
   * Đọc = `apiFetch` thẳng trong Server Component theo quy ước của repo; dải
   * hiển thị + accept/reject/revoke nằm trong `OrgPanel`.
   *
   * ⚠️ Backend đang chạy có thể CHƯA deploy T4 (O29) ⇒ route này 404 thô — khi đó
   * dải lời đề nghị vắng mặt, cả trang không được vỡ theo (đúng bảng "backend
   * chưa deploy" trong CLAUDE.md). Chỉ nuốt đúng 404; redirect của
   * `requireSession` không phải `ApiError` nên vẫn thoát ra ngoài.
   */
  let transferOffer: OwnerTransferOffer | null = null
  try {
    transferOffer = await requireSession(locale, () =>
      apiFetch<OwnerTransferOffer | null>('/organizations/owner-transfer'),
    )
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err
  }

  return (
    <>
    <OrgPanel
      locale={locale}
      organization={membership.organization}
      role={membership.role}
      members={members}
      orgWorkplaces={orgWorkplaces}
      transferOffer={transferOffer}
      deletionScheduledAt={membership.deletion_scheduled_at ?? null}
      myMemberId={membership.member_id}
      initialTab={initialTab}
      acceptingAccounts={acceptingAccounts}
      /*
       * Tính ở **server** để server và client nhất trí (tránh lệch khi hydrate), và
       * để dùng đúng một hàm với 5 trang `(app)` còn lại.
       *
       * ⚠️ Không phải "giờ địa phương của người dùng": trên Vercel, `new Date()` phía
       * server là **UTC**, nên từ 00:00 đến 07:00 giờ Việt Nam nó trả về **ngày hôm
       * trước**. Ở đây hệ quả nhỏ và có giới hạn — `todayIso` chỉ dùng để đếm
       * `left_at <= today`, nên một người vừa nghỉ **đúng hôm nay** có thể chưa được
       * đếm cho tới 07:00. Sửa đúng cần múi giờ của tổ chức (chưa có trường đó), nên
       * đây là lệch **đã biết**, không phải chỗ bị bỏ sót.
       */
      todayIso={todayLocalIso()}
    />
    {/* O24 — khối "Thiết bị kiosk", CHỈ Chủ (bố cục; backend mới là nơi chặn).
        Section độc lập dưới OrgPanel thay vì prop thứ N vào một component đã lớn. */}
    {membership.role === 'OWNER' && (
      <OrgKioskPanel enabled={membership.organization.kiosk_enabled === true} />
    )}
    {/* O9 phần sau — lối vào màn Trả lương. KHÔNG ở APP_NAV toàn cục (nav
        không có cơ chế lọc vai; mục luôn-lỗi với Quản lý/Nhân sự tệ hơn không
        có) — đặt ở hub /org, chỉ vai thấy-tiền; server vẫn là nơi chặn thật. */}
    {canManageMoney(membership.role) && (
      <p style={{ marginTop: 16 }}>
        <Link href="/payroll">{tPayroll('orgHubCta')} →</Link>
      </p>
    )}
    </>
  )
}
