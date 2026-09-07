import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonPage, SkeletonRows } from '@/components/Skeleton'

/** Nhật ký: thanh lọc rồi các dòng log. */
export default async function ActivityLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="26%" h={26} radius={10} />
      <Skeleton w="100%" h={56} radius={14} />
      <SkeletonRows rows={8} />
    </SkeletonPage>
  )
}
