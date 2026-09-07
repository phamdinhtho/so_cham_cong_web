import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonCard, SkeletonPage, SkeletonRows } from '@/components/Skeleton'

/** Tổ chức: thẻ thông tin công ty rồi danh sách nhân sự. */
export default async function OrgLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="28%" h={26} radius={10} />
      <SkeletonCard lines={2} />
      <SkeletonRows rows={7} />
    </SkeletonPage>
  )
}
