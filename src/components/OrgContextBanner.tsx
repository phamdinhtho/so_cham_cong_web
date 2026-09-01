import { getTranslations } from 'next-intl/server'
import s from './OrgContextBanner.module.css'

/**
 * Dải cảnh báo **công ty đang chọn không còn là của mình** — rbac_tenant
 * REQ-4.2 (design.web.md § UI States: *"403 ORG_041 giữa phiên → copy chọn
 * lại công ty"*).
 *
 * 🔴 Vì sao cần một dải riêng thay vì để đường lỗi bình thường lo:
 * `GET /organizations/me` **không ném lỗi** với công ty lạ, nó trả
 * `200 data: null`. Không có dải này thì mọi bề mặt tổ chức im lặng rơi về
 * trạng thái "chưa thuộc tổ chức nào" — và mời người dùng đi **tạo tổ chức
 * mới** trong khi công ty của họ vẫn còn nguyên, chỉ là cookie trỏ sai.
 *
 * Server Component, **0 request thêm**: nơi gọi suy ra bằng
 * `isStaleOrgSelection()` từ danh sách membership layout đã tải sẵn.
 *
 * Dùng lại copy `errors.ORG_041` — cùng một câu cho cùng một tình huống, dù
 * tới từ dải này hay từ ErrorState của một trang.
 */
export async function OrgContextBanner({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'errors' })

  return (
    <div className={s.banner} role="alert">
      <p className={s.text}>{t('ORG_041')}</p>
    </div>
  )
}
