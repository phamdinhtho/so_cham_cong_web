import { useTranslations } from 'next-intl'
import { cssColor, ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import s from './TeamGridMockup.module.css'

/**
 * Minh hoạ **bảng công đội** (người × ngày) cho khối Doanh nghiệp ở trang chủ.
 *
 * ## Vì sao dựng bằng token, không dùng ảnh chụp
 *
 * Đã thử dùng ảnh chụp thật trong `public/guide/` và cả 12 ảnh web đều **không
 * đăng được lên trang bán hàng** (kiểm bằng mắt 08/09/2026):
 * - `web-04-overview` — trạng thái RỖNG ("chưa có bản ghi công nào trong kỳ này")
 * - `web-01-org` — in rõ chữ `Nhân sự mẫu [test-accounts]`
 * - `web-06-payroll` — hiện tiền đồng có phần thập phân (`26.176.666,667`)
 * - `web-09-slip` — chỉ là màn chọn người, không phải tờ phiếu
 *
 * Cùng lý do đã ghi ở `PhoneMockup`: mock dựng bằng token thì không lệch khi
 * token đổi, và ở đây nó còn không mang theo dữ liệu test lẫn lỗi định dạng.
 *
 * ## Số ở đây là gì
 *
 * Hằng số, cố ý — trang chủ render tĩnh (`dynamic = 'error'`), không gọi API.
 * Màu ô lấy từ `ENTITY_COLOR_PALETTE`, đúng bảng màu mà loại công thật dùng, nên
 * ô ở đây không bao giờ lệch màu với bảng công thật.
 *
 * ⚠️ `aria-hidden`: đây là **hình minh hoạ**, mọi thông tin nó nói đã có trong
 * chữ của khối Doanh nghiệp. Trình đọc màn hình đọc lại một lưới 4×7 ô màu là
 * tiếng ồn. Chú thích dưới hình thì KHÔNG ẩn — đó là chữ thật.
 */

/** 4 hàng người × 7 cột ngày. `null` = ngày chưa chấm; số = chỉ số màu loại công. */
const ROWS: { initials: string; cells: (number | null)[]; total: string }[] = [
  { initials: 'PX', cells: [0, 0, 0, 1, 0, 3, null], total: '26,5' },
  { initials: 'HL', cells: [0, 0, 1, 0, 0, null, null], total: '24,0' },
  { initials: 'VT', cells: [0, 1, 0, 0, 0, 0, null], total: '25,5' },
  { initials: 'ĐT', cells: [0, 0, 0, 0, 1, 3, null], total: '27,0' },
]

export function TeamGridMockup() {
  const t = useTranslations('home')

  return (
    <figure className={s.wrap}>
      <div className={s.frame} aria-hidden>
        <div className={s.head}>
          <span className={s.dot} />
          <span className={s.dot} />
          <span className={s.dot} />
        </div>

        <div className={s.grid}>
          {ROWS.map((row) => (
            <div key={row.initials} className={s.row}>
              <span className={s.avatar}>{row.initials}</span>
              <span className={s.cells}>
                {row.cells.map((c, i) => (
                  <span
                    key={i}
                    className={c === null ? `${s.cell} ${s.cellEmpty}` : s.cell}
                    style={
                      c === null
                        ? undefined
                        : { background: cssColor(ENTITY_COLOR_PALETTE[c]) }
                    }
                  />
                ))}
              </span>
              <span className={s.total}>{row.total}</span>
            </div>
          ))}
        </div>
      </div>

      <figcaption className={s.caption}>{t('business.gridCaption')}</figcaption>
    </figure>
  )
}
