import { getTranslations } from 'next-intl/server'
import { ActivityLogList } from '@/components/ActivityLogList'
import { apiFetch } from '@/lib/api'
import { ApiError } from '@/lib/api-types'
import type { AuditLogRow } from '@/lib/org-activity'
import s from './OrgDayEntries.module.css'

/**
 * Lịch sử thay đổi của **một** bản ghi công — REQ-4.
 *
 * ## Vì sao nó ở đây, cạnh con số, chứ không chỉ ở `/activity`
 *
 * Câu hỏi mà nó trả lời — *"sao công ngày 12 của tôi đổi?"* — nảy ra **đúng lúc** người
 * ta đang nhìn con số đó. Bắt họ rời màn, mở một trang khác rồi tự lọc lại đúng bản ghi
 * vừa xem là cách chắc chắn để không ai dùng.
 *
 * Với **Nhân sự** đây là bề mặt gần nhất: họ *cũng* vào được `/activity` (REQ-1.0,
 * phạm vi tự siết), nhưng ở đây thì không phải tìm.
 *
 * ## `<details>` chứ không phải state
 *
 * Mở/đóng bằng HTML thuần → **không** gửi JS nào về máy, và vẫn dùng được khi JS tắt.
 * Đánh đổi: nội dung được **tải sẵn** cùng trang thay vì tải khi bấm mở.
 *
 * Với quy mô thật thì đó là đổi đúng: một ngày × một nhân sự thường có 1-3 bản ghi, mỗi
 * bản ghi vài dòng nhật ký. Nếu về sau một bản ghi có hàng chục lần sửa thì lúc đó mới
 * đổi sang tải-khi-mở — dựa trên số thật, không phỏng đoán bây giờ.
 */
export async function OrgEntryHistory({
  locale,
  entryId,
  workTypeNames,
}: {
  locale: string
  entryId: string
  /**
   * `work_type_id` → tên loại công.
   *
   * Ở đây **không** phải gọi thêm API: `/entries` đã tải danh mục loại công cho ô chọn,
   * nên chỉ truyền xuống. (Khác `/activity` — trang đó phải gọi thêm một lượt.)
   */
  workTypeNames: Map<string, string>
}) {
  const t = await getTranslations({ locale, namespace: 'org' })

  /*
   * Ba kết quả, ba cách xử lý khác nhau — và đây là chỗ dễ gộp sai:
   *
   * - **404**: `for_entry` trả 404 khi không có dòng nhật ký nào cho bản ghi này. Với
   *   bản ghi tạo **trước** 2026-07-31 (lúc đường ghi chưa gọi `record()`) thì đó là
   *   trường hợp **bình thường**, không phải lỗi → nói "chưa có lịch sử".
   * - **403**: bản ghi **không phải của mình** (Nhân sự). Phải đọc ra đúng nghĩa đó,
   *   không phải "có lỗi" — người dùng cần biết đây là giới hạn, không phải sự cố.
   * - lỗi khác: để nổi lên. Che một lỗi mạng thành "chưa có lịch sử" là **nói sai** về
   *   dữ liệu, và ở một màn đối soát thì đó là điều tệ nhất.
   */
  let rows: AuditLogRow[] = []
  let forbidden = false
  try {
    rows = await apiFetch<AuditLogRow[]>(`/entry-audit-logs/entry/${entryId}`)
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) forbidden = true
    else if (error instanceof ApiError && error.status === 404) rows = []
    else throw error
  }

  return (
    <details className={s.history}>
      <summary className={s.historySummary}>{t('historyShow')}</summary>
      {forbidden ? (
        <p className={s.historyEmpty}>{t('historyForbidden')}</p>
      ) : rows.length === 0 ? (
        <p className={s.historyEmpty}>{t('historyEmpty')}</p>
      ) : (
        /*
         * `hideSubject`: mọi dòng ở đây đều về **cùng một người**, nên nhắc tên họ ở
         * từng dòng là nhiễu. Ở `/activity` thì ngược lại — tên chủ thể là thứ phân biệt
         * các dòng với nhau.
         */
        <ActivityLogList locale={locale} rows={rows} hideSubject workTypeNames={workTypeNames} />
      )}
    </details>
  )
}
