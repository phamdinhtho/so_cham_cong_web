import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import s from '@/styles/doc.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'orgExport' })
  return {
    title: t('metaTitle'),
    // ⛔ Trang riêng tư, gắn với một mã tải — không được lập chỉ mục.
    robots: { index: false, follow: false },
  }
}

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * Tải gói xuất toàn tổ chức — REQ-8.3
 * (`../../../../specs/deletion_data_lifecycle/`)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * 🔴 **Đặt NGOÀI nhóm `(app)` có chủ đích.** Tổ chức đã bị xoá, nên người mở
 * liên kết này rất có thể **không còn phiên đăng nhập nào** — họ bấm từ email.
 * Trang nằm trong `(app)` sẽ bị layout đá về `/login`, tức đóng đúng cửa mà
 * REQ-8.3 mở ra.
 *
 * 🔴 **Trang này KHÔNG hiện dữ liệu tổ chức.** Nó chỉ dựng một đường tải trỏ
 * thẳng tới backend. Ai cầm được liên kết là tải được — nên càng ít thứ hiển
 * thị trên một trang không đăng nhập càng tốt; kể cả **tên tổ chức** cũng
 * không in ra, vì bản thân cái tên đã là thông tin.
 *
 * ⚠️ Không tự gọi API để kiểm mã còn hạn hay không: làm vậy là **dùng mất** một
 * lần tải (backend đóng dấu `export_downloaded_at` ngay khi trả file, và mốc đó
 * là chốt chặn của cron dọn dữ liệu). Trang hiện cả hai lối — tải, và xin cấp
 * lại — rồi để backend trả `410` nếu mã đã hết hạn.
 */
export default async function OrgExportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ token?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { token } = await searchParams
  const t = await getTranslations({ locale, namespace: 'orgExport' })

  /*
   * Doc server-side. Gia tri nay la origin CONG KHAI cua backend (browser phai
   * toi duoc no de tai file), nen in vao HTML la dung muc dich — khac han cac
   * secret khac trong env.
   */
  const apiBase = process.env.API_BASE_URL ?? ''

  return (
    <main className={s.sec}>
      <h1>{t('title')}</h1>
      {token ? (
        <>
          <p>{t('ready')}</p>
          {/*
            Thẻ `<a>` thường, KHÔNG `Link` của next-intl: đích là **backend**,
            không phải một route của web. `Link` sẽ chèn prefix locale vào và
            phá URL.
          */}
          <p>
            <a href={`${apiBase}/organizations/export?token=${encodeURIComponent(token)}`}>
              {t('download')}
            </a>
          </p>
        </>
      ) : (
        <>
          <h2>{t('expiredTitle')}</h2>
          <p>{t('missingToken')}</p>
          <p>
            <Link href="/login">{t('signIn')}</Link>
          </p>
        </>
      )}
    </main>
  )
}
