import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonPage, SkeletonRows } from '@/components/Skeleton'

/** Lương: thanh chọn kỳ rồi bảng — trang này gần như chỉ có bảng. */
export default async function PayrollLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="22%" h={26} radius={10} />
      <Skeleton w="100%" h={44} radius={999} />
      <SkeletonRows rows={8} />
    </SkeletonPage>
  )
}
