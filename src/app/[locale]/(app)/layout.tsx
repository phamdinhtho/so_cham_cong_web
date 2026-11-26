import { setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { AssistantWidget } from '@/components/AssistantWidget'
import { AppShell } from '@/components/AppShell'
import { OrgContextBanner } from '@/components/OrgContextBanner'
import { OrgDeletionBanner } from '@/components/OrgDeletionBanner'
import { OrgSunsetBanner } from '@/components/OrgSunsetBanner'
import { redirect } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import type { AuthUser } from '@/lib/models'
import { multiAccountSunsetOf, type MultiAccountSunset, type OrgMembership, type OrgMembershipSummary } from '@/lib/org'
import { isStaleOrgSelection } from '@/lib/org-select'
import { resolveMemberships, resolveSelectedOrgId } from '@/lib/org-select-server'

/**
 * Cổng gác cho mọi trang cần đăng nhập (REQ-7).
 *
 * Mọi route trong `(app)` đều đọc cookie session nên **không** prerender tĩnh
 * được — cố ý KHÔNG đặt `export const dynamic = 'error'` ở đây (khác 4 trang
 * pháp lý và 4 trang auth, xem CLAUDE.md Rule 7).
 */

/**
 * `force-dynamic` là BẮT BUỘC, không phải tuỳ chọn: `[locale]/layout.tsx` có
 * `generateStaticParams`, nên Next mặc định thử prerender cả các route con —
 * và chúng gọi `headers()` để forward cookie, khiến build fail. Khai ở layout
 * thì áp cho toàn bộ `(app)/*`, không phải nhắc lại ở từng trang.
 */
export const dynamic = 'force-dynamic'
export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)

  let user: AuthUser | null = null
  try {
    user = await apiFetch<AuthUser>('/auth/me')
  } catch {
    // Mọi lỗi (401 hết session, backend chết, lỗi mạng) đều xử lý như "chưa
    // đăng nhập" — an toàn hơn là hiện app rỗng rồi lỗi ở từng trang con.
    user = null
  }

  // `redirect()` PHẢI gọi ngoài try/catch: nó hoạt động bằng cách throw 1 error
  // đặc biệt cho Next.js bắt, đặt trong `catch` ở trên là chính khối đó nuốt
  // mất và trang treo thay vì chuyển hướng.
  //
  // `return` dù `redirect()` có kiểu `never`: TypeScript không tự thu hẹp
  // `user` sau lời gọi này vì `redirect` là biến destructure từ
  // `createNavigation()`, không phải hàm có annotation tường minh (giới hạn của
  // control-flow analysis). `return` làm TS thấy nhánh này kết thúc.
  if (!user) return redirect({ href: '/login', locale })

  /*
   * Chế độ Cá nhân / Tổ chức. Logic (cookie trước, `/user-settings` khi thiếu
   * cookie) nằm ở `resolveAppMode()` vì `/overview` cũng cần đúng giá trị này —
   * `cache()` trong đó bảo đảm hai nơi thấy CÙNG một câu trả lời và chỉ tốn tối đa
   * một lượt gọi API.
   */
  const mode = await resolveAppMode()

  /*
   * S7 REQ-1.2 — hỏi MỘT lần ở đây rồi truyền xuống, thay vì để widget tự hỏi
   * lại ở mọi trang.
   *
   * `.catch()` riêng: trợ lý hỏng không được làm vỡ khung app — cùng luật với
   * ba lời gọi chế độ Tổ chức bên dưới. Lỗi ⇒ coi như tắt, tức không vẽ nút.
   */
  const assistant = await apiFetch<{ enabled: boolean }>('/assistant/config').catch(() => null)

  /*
   * Tên tổ chức cho công tắc trong menu Tài khoản.
   *
   * Chỉ gọi khi đang ở chế độ Tổ chức: ở chế độ Cá nhân, công tắc vẫn hiện (đó là
   * đường vào duy nhất để tạo/tham gia tổ chức) nhưng không cần tên — nên người
   * dùng cá nhân **không** phải trả thêm một lượt gọi API ở mọi trang.
   */
  let orgName: string | null = null
  /*
   * O29 REQ-1.4 — dải cảnh báo "tổ chức đang chờ xóa" trên MỌI bề mặt tổ chức.
   * Đọc từ chính lời gọi `/organizations/me` bên dưới (0 request thêm) — field
   * `deletion_scheduled_at` được thêm vào contract đúng vì chỗ này. Nút "Huỷ"
   * chỉ Owner (REQ-1.5).
   */
  let deletionScheduledAt: string | null = null
  // org_operating_mode REQ-22 — cùng lời gọi `/organizations/me`, 0 request thêm.
  let multiAccountSunset: MultiAccountSunset | null = null
  let isOwner = false
  /*
   * O10 — số chưa đọc cho chuông trên header.
   *
   * Chỉ ở chế độ Tổ chức (REQ-5), và dùng endpoint `unread-count` chứ **không**
   * tải danh sách: đây là một lượt gọi thêm ở **mọi trang**, nên nó phải là một
   * `COUNT` chứ không phải 50 hàng.
   */
  let unreadCount = 0
  /*
   * rbac_tenant REQ-4.1 — danh sách công ty cho bộ chọn trong menu Tài khoản.
   * Chỉ ở chế độ Tổ chức, cùng lý do với `orgName`: người dùng cá nhân không
   * phải trả thêm một lượt gọi ở mọi trang.
   */
  let memberships: OrgMembershipSummary[] = []
  const selectedOrgId = await resolveSelectedOrgId()
  if (mode === 'org') {
    /*
     * 🔴 BA lời gọi này chạy SONG SONG, không tuần tự — sửa 07/09/2026.
     *
     * Chúng độc lập hoàn toàn (không cái nào dùng kết quả của cái kia), nhưng bản
     * trước `await` lần lượt, nên MỌI trang ở chế độ Tổ chức phải chờ **ba** vòng
     * round-trip cộng dồn trước khi khung app dựng xong. Đó là độ trễ THẬT, có ở
     * mọi lượt điều hướng — khác phần khung chờ/vòng quay chỉ chữa cảm giác.
     *
     * 🔴 `.catch()` đặt trên TỪNG promise, KHÔNG phải một `try` bọc `Promise.all`:
     * `Promise.all` vỡ ngay ở lỗi đầu tiên, nên bọc ngoài sẽ để một lỗi mạng ở
     * chuông thông báo xoá luôn tên tổ chức và bộ chọn công ty. Ba nhánh hỏng ở
     * đây phải độc lập nhau — đó là điều ba khối `catch` riêng của bản cũ bảo đảm,
     * và là thứ dễ mất nhất khi gộp song song.
     */
    const [membership, unread, memberList] = await Promise.all([
      // `null` = "chưa thuộc tổ chức nào" theo đúng nghĩa công tắc cần; lỗi mạng ở
      // đây không được làm vỡ khung app.
      apiFetch<OrgMembership | null>('/organizations/me').catch(() => null),
      // Backend chưa deploy O10 (404) hoặc lỗi mạng ⇒ chuông không có huy hiệu.
      // Khung app không được vỡ vì một con số trang trí.
      apiFetch<{ count: number }>('/notifications/unread-count?scope=org').catch(() => null),
      // Lỗi (backend chưa deploy rbac_tenant, mạng) ⇒ mảng rỗng, xử lý bên
      // trong `resolveMemberships`: tiện ích hỏng thì ẩn, khung app vẫn dựng.
      resolveMemberships(),
    ])

    orgName = membership?.organization.name ?? null
    // 🔴 Top-level của MEMBERSHIP, không phải organization — smoke T13 đã bắt
    // đúng lỗi đọc nhầm chỗ này (banner câm lặng vĩnh viễn).
    deletionScheduledAt = membership?.deletion_scheduled_at ?? null
    multiAccountSunset = multiAccountSunsetOf(membership)
    isOwner = membership?.role === 'OWNER'
    unreadCount = unread?.count ?? 0
    memberships = memberList
  }

  return (
    <AppShell
      userName={user.full_name ?? user.user_name}
      email={user.email}
      avatarUrl={user.avatar}
      mode={mode}
      orgName={orgName}
      memberships={memberships}
      selectedOrgId={selectedOrgId}
      unreadCount={unreadCount}
    >
      {/*
        Cookie trỏ công ty không còn là của mình (rbac_tenant REQ-4.2). Phải
        nói ra: `/organizations/me` trả `200 data: null` chứ không ném lỗi,
        nên nếu im lặng thì mọi bề mặt tổ chức rơi về "chưa thuộc tổ chức nào"
        và mời người dùng đi TẠO tổ chức mới — xem `isStaleOrgSelection`.
      */}
      {isStaleOrgSelection(selectedOrgId, memberships) && <OrgContextBanner locale={locale} />}
      {deletionScheduledAt && (
        <OrgDeletionBanner
          locale={locale}
          scheduledAt={deletionScheduledAt}
          isOwner={isOwner}
        />
      )}
      {multiAccountSunset && <OrgSunsetBanner locale={locale} sunset={multiAccountSunset} />}
      {children}
      {/* REQ-1 — nổi trên MỌI trang đã đăng nhập. Chưa đăng nhập thì không tới
          được đây (cổng gác ở đầu layout), nên REQ-1.1 đúng theo cấu trúc. */}
      <AssistantWidget enabled={assistant?.enabled ?? false} />
    </AppShell>
  )
}
