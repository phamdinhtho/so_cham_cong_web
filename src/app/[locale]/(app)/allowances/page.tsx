import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { AllowanceManager } from '@/components/AllowanceManager'
import { apiFetch } from '@/lib/api'
import type { Allowance } from '@/lib/models'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'allowances' })
  return { title: t('metaTitle') }
}

/**
 * Phụ cấp định kỳ (P2) — khoản **cộng** vào thu nhập, độc lập với đơn giá của
 * loại công.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session để gọi
 * backend, giống mọi trang khác trong `(app)`.
 *
 * Không có bộ chọn kỳ như `/advance-deductions`: phụ cấp là **cấu hình định kỳ**,
 * không phải sự kiện có ngày. Nó được phân bổ theo số ngày của kỳ ở Thống kê.
 */
export default async function AllowancesPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'allowances' })

  const items = await apiFetch<Allowance[]>('/allowances')
  const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order)

  return (
    <>
      <h1>{t('title')}</h1>
      <AllowanceManager locale={locale} items={sorted} />
    </>
  )
}
