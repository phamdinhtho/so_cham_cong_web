import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonCard, SkeletonPage } from '@/components/Skeleton'

/** Thiết lập: nhiều thẻ cài đặt xếp dọc, không có bảng. */
export default async function SettingsLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="24%" h={26} radius={10} />
      <SkeletonCard lines={3} />
      <SkeletonCard lines={2} />
      <SkeletonCard lines={4} />
    </SkeletonPage>
  )
}
