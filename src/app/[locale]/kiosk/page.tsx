import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { KioskBoard } from './KioskBoard'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'kiosk' })
  return { title: t('metaTitle') }
}

/**
 * **Màn kiosk** (O24 — `../../specs/org_kiosk/`): tablet của tổ chức đặt ở
 * quầy, cả đội chạm tên mình để Vào/Tan ca.
 *
 * NGOÀI nhóm `(app)` — không session cá nhân, không nav: phiên là THIẾT BỊ
 * (mã kiosk trong localStorage, `KioskBoard` tự quản). Trang chỉ là vỏ SSR
 * mỏng; mọi dữ liệu đi đường client qua `/bff/kiosk/*`.
 */
export default async function KioskPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  return <KioskBoard />
}
