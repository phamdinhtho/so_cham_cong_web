import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonCard, SkeletonPage, SkeletonRows } from '@/components/Skeleton'

/** Đối soát: thẻ tổng hợp tiền rồi danh sách tạm ứng - trừ. */
export default async function ReconcileLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="24%" h={26} radius={10} />
      <SkeletonCard lines={3} />
      <SkeletonRows rows={5} />
    </SkeletonPage>
  )
}
