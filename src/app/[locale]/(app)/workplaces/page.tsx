import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { WorkplaceManager } from '@/components/WorkplaceManager'
import { apiFetch } from '@/lib/api'
import type { Workplace } from '@/lib/models'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'workplaces' })
  return { title: t('metaTitle') }
}

/**
 * Nơi làm việc / chủ thuê (P9).
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 *
 * Trả về **cả nơi đã lưu trữ** (`is_archived`) — bộ lọc/lịch sử cần chúng, và
 * người dùng phải bỏ lưu trữ được. Sắp: đang hoạt động trước, đã lưu trữ xuống
 * cuối, trong mỗi nhóm theo `sort_order`.
 */
export default async function WorkplacesPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'workplaces' })

  const items = await apiFetch<Workplace[]>('/workplaces')
  const sorted = [...items].sort(
    (a, b) =>
      Number(a.is_archived) - Number(b.is_archived) || a.sort_order - b.sort_order,
  )

  return (
    <>
      <h1>{t('title')}</h1>
      <WorkplaceManager items={sorted} />
    </>
  )
}
