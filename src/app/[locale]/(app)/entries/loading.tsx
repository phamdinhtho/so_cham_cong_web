import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonCard, SkeletonPage, SkeletonRows } from '@/components/Skeleton'

/** Chấm công: thanh chọn ngày, thẻ vào/tan ca, rồi các dòng công của ngày. */
export default async function EntriesLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="24%" h={26} radius={10} />
      <Skeleton w="100%" h={44} radius={999} />
      <SkeletonCard lines={2} />
      <SkeletonRows rows={6} />
    </SkeletonPage>
  )
}
