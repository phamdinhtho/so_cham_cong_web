import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonCard, SkeletonPage, SkeletonRows, SkeletonTiles } from '@/components/Skeleton'

/** Tổng quan: thẻ "hôm nay", hàng ô số liệu, rồi danh sách. */
export default async function OverviewLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="26%" h={26} radius={10} />
      <SkeletonCard lines={2} />
      <SkeletonTiles tiles={4} />
      <SkeletonCard lines={1} />
      <SkeletonRows rows={5} />
    </SkeletonPage>
  )
}
