import { getTranslations } from 'next-intl/server'
import { Skeleton, SkeletonCard, SkeletonPage } from '@/components/Skeleton'

/**
 * Khung chờ dùng chung cho MỌI trang trong `(app)`.
 *
 * Vì sao cần: cả 29 trang trong nhóm này là Server Component đọc cookie session
 * (`force-dynamic` ở layout), nên mỗi lần điều hướng là một lượt render server
 * + gọi backend. Không có file này thì trong suốt lượt đó trình duyệt giữ nguyên
 * trang cũ, không dấu hiệu nào — người dùng đọc ra là "treo", không phải "đang
 * tải". Đó là nguyên nhân chính của phản hồi *"dùng cảm giác chậm, hơi lag"*
 * (07/09/2026).
 *
 * Đặt ở cấp nhóm nên nó đỡ cho mọi route con chưa có `loading.tsx` riêng.
 * Trang nào có bố cục đặc trưng thì thêm file riêng cạnh `page.tsx` — file đó
 * thắng file này.
 *
 * Khung ở đây cố ý TRUNG TÍNH (tiêu đề + 2 thẻ): nó đỡ cho hàng chục trang có
 * bố cục khác nhau, nên vẽ giống một trang cụ thể sẽ sai ở phần còn lại.
 */
export default async function AppLoading() {
  const t = await getTranslations('common')

  return (
    <SkeletonPage label={t('loading')}>
      <Skeleton w="30%" h={26} radius={10} />
      <SkeletonCard lines={3} />
      <SkeletonCard lines={4} />
    </SkeletonPage>
  )
}
