import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { WorkTypeManager } from '@/components/WorkTypeManager'
import { apiFetch } from '@/lib/api'
import type { WorkType } from '@/lib/models'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'workTypes' })
  return { title: t('metaTitle') }
}

export default async function WorkTypesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'workTypes' })

  // Không try/catch: `(app)/layout.tsx` đã xác nhận session hợp lệ trước khi
  // render trang này, nên lỗi ở đây là lỗi thật (backend chết) — để nó nổi lên
  // `error.tsx` thay vì hiện danh sách rỗng như thể user chưa tạo loại công nào.
  const workTypes = await apiFetch<WorkType[]>('/work-types')

  return (
    <>
      <h1>{t('title')}</h1>
      <p>{t('lead')}</p>
      <WorkTypeManager items={workTypes} />
    </>
  )
}
