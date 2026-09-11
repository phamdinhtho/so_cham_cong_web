import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import type { OrgMembership } from '@/lib/org'
import { canDisplayOrgQr, type OrgWorkplace } from '@/lib/org-workplaces'
import { OrgQrDisplay } from './OrgQrDisplay'
import s from './qr.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'orgQr' })
  return { title: t('metaTitle') }
}

/**
 * **Màn hiện mã QR chấm công** của một điểm chấm công —
 * `../../../../../../specs/org_qr_clock/` REQ-2.
 *
 * Màn này sống trên tablet/máy tính đặt Ở CHỖ LÀM: mã to, tự đổi mỗi 60s
 * (`OrgQrDisplay` poll theo `expires_in_seconds`), nhân viên đi qua giơ app
 * lên quét. Chủ + Quản lý mở được (Quản lý là người ở hiện trường); nút
 * **Đổi mã** chỉ Chủ.
 *
 * Không `dynamic = 'error'` — trang đọc cookie session (ƒ Dynamic, rule 7).
 */
export default async function OrgQrPage({
  params,
}: {
  params: Promise<{ locale: string; workplaceId: string }>
}) {
  const { locale, workplaceId } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'orgQr' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )
  if (!membership) {
    return <p className={s.denied}>{t('noOrg')}</p>
  }
  /*
   * Bố cục, không phải bảo mật: server 403 vai khác ở endpoint token.
   *
   * 🔴 Phải đi qua `canDisplayOrgQr` — KHÔNG so vai tay. Đợt 2 thêm người được
   * uỷ quyền (`can_display_qr`), và chính chỗ này là nơi họ bị chặn oan nếu
   * quên: đường vào hiện ra ở danh mục điểm chấm công rồi trang lại từ chối.
   */
  if (!canDisplayOrgQr(membership.role, membership.can_display_qr)) {
    return <p className={s.denied}>{t('denied')}</p>
  }

  // Tên điểm chấm công cho tiêu đề — người đứng quét phải biết mình đang
  // quét mã của chỗ nào.
  const workplaces = await requireSession(locale, () =>
    apiFetch<OrgWorkplace[]>('/workplaces?scope=org'),
  )
  const workplace = workplaces.find((w) => w.id === workplaceId)
  if (!workplace) {
    return <p className={s.denied}>{t('notFound')}</p>
  }

  return (
    <div className={s.wrap}>
      <p className={s.orgName}>{membership.organization.name}</p>
      <h1 className={s.title}>{workplace.name}</h1>
      <OrgQrDisplay workplaceId={workplaceId} canRotate={membership.role === 'OWNER'} />
      <Link className={s.back} href="/settings">
        {t('back')}
      </Link>
    </div>
  )
}
