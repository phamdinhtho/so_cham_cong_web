import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { AuthShell } from '@/components/AuthShell'
import { VerifyDeviceStep } from '@/components/VerifyDeviceStep'
import { Link } from '@/i18n/navigation'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'auth.verifyDevice' })
  return { title: t('metaTitle') }
}

export const dynamic = 'error'

export default async function VerifyDevicePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'auth.verifyDevice' })
  const shared = await getTranslations({ locale, namespace: 'auth.shared' })

  return (
    /*
     * `lead` ở đây CỐ Ý là câu trung tính ("Đây là lần đầu bạn đăng nhập từ thiết bị
     * này.") — trang là SSG `dynamic = 'error'` nên **không thể** biết lượt này đi đường
     * duyệt-qua-app hay OTP email (state ở `sessionStorage`, chỉ client đọc được).
     *
     * 🔴 Trước 2026-09-07 câu này nói cứng "Nhập mã chúng tôi vừa gửi qua email" — sẽ
     * nói SAI ở màn chờ. Phần cắt ra thành `auth.verifyDevice.leadOtp`, do chính nhánh
     * OTP render (`VerifyDeviceForm`).
     */
    <AuthShell
      locale={locale}
      title={t('title')}
      lead={t('lead')}
      footer={<Link href="/login">{shared('backToLogin')}</Link>}
    >
      <VerifyDeviceStep />
    </AuthShell>
  )
}
