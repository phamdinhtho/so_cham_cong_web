import { getTranslations } from 'next-intl/server'
import type { AuditAction, AuditLogRow } from '@/lib/org-activity'
import s from './ActivityLogList.module.css'

/**
 * Hàm dịch — **chỉ** nhận một khoá, không tham số nội suy.
 *
 * Hẹp có chủ đích: `actionLabel` không bao giờ cần nội suy, và khai rộng hơn (thêm
 * `values?`) làm kiểu **không tương thích** với `Translator` của next-intl (nó siết
 * `values` về `string | number | Date`, chặt hơn `unknown`).
 */
type LabelT = (key: string) => string

/**
 * Nhãn cho một loại thao tác.
 *
 * 🔴 **Khoá viết LITERAL, không ghép chuỗi.** `scripts/check-messages.mjs` dò khoá bằng
 * regex trên mã nguồn, nên `t(\`activityAction${x}\`)` là **vô hình** với nó — mất lớp
 * kiểm tra duy nhất bắt được thiếu khoá, mà next-intl thì lỗi **lúc chạy** chứ không
 * lúc build.
 *
 * 🔴 **`switch` không có `default`** có chủ đích: thêm giá trị vào `AUDIT_ACTIONS` mà
 * quên nhãn thì TypeScript báo **ngay tại đây**, thay vì next-intl ném lúc chạy đúng
 * ngày O4 ship.
 *
 * ⚪ Xuất khẩu để `ActivityFilters` dùng lại — hai chỗ phải gọi **cùng một** tên thao
 * tác. Nếu ô lọc ghi "Sửa" mà danh sách ghi "Cập nhật" thì người dùng không biết mình
 * đang lọc cái gì.
 */
export function actionLabel(t: LabelT, action: AuditAction): string {
  switch (action) {
    case 'create':
      return t('activityActionCreate')
    case 'update':
      return t('activityActionUpdate')
    case 'delete':
      return t('activityActionDelete')
    case 'approve':
      return t('activityActionApprove')
    case 'reject':
      return t('activityActionReject')
    case 'sync_overwrite':
      return t('activityActionSyncOverwrite')
  }
}

/**
 * Danh sách dòng nhật ký hoạt động (**O11**) — spec `../../specs/org_activity_log/`.
 *
 * ## Vì sao ở `src/components/` chứ không colocate
 *
 * Dùng ở **2** route: `/activity` (cả tổ chức) và `/entries` (lịch sử một bản ghi) —
 * đúng ngưỡng của `CLAUDE.md` rule 4.
 *
 * Nhưng lý do thật nặng hơn quy tắc: cách trình bày một dòng *"A đổi giờ của B từ 8 →
 * 10 vì …"* **phải giống nhau** ở hai chỗ. Đây là nội dung người ta đọc khi **tranh
 * chấp tiền công** — hai cách trình bày cùng một sự việc là thứ tệ nhất có thể có, vì
 * nó cho hai bên hai câu chuyện.
 *
 * Server Component: chỉ đọc và render, không có tương tác nào.
 */
export async function ActivityLogList({
  locale,
  rows,
  /** `true` ở `/entries` — dòng nào cũng cùng một người nên bỏ tên chủ thể cho gọn. */
  hideSubject = false,
}: {
  locale: string
  rows: AuditLogRow[]
  hideSubject?: boolean
}) {
  const t = await getTranslations({ locale, namespace: 'org' })

  /*
   * Ngày + giờ theo locale người xem. `created_at` là ISO có timezone từ server, nên
   * `new Date()` ở đây parse đúng — khác `entry_date` (`yyyy-MM-dd`, không timezone) mà
   * dự án này luôn xử lý bằng cắt chuỗi.
   */
  const stamp = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  })
  const ddMM = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

  return (
    <ol className={s.list}>
      {rows.map((row) => {
        const changed = Object.entries(row.changes ?? {})
        return (
          <li className={s.row} key={row.id}>
            <div className={s.head}>
              {/*
                Nhãn thao tác TRUNG TÍNH, kể cả `delete` — đây là **bản ghi lịch sử**,
                không phải cảnh báo. Tô đỏ mọi dòng xoá sẽ làm một nhật ký bình thường
                đọc như một danh sách sự cố, và người dùng sẽ sợ chính dữ liệu của mình.
              */}
              <span className={s.action}>{actionLabel(t, row.action)}</span>

              {/*
                `actor_display_name` là `null` khi **hệ thống** ghi (O4
                `sync_overwrite`), không phải khi dữ liệu thiếu. Nói "Hệ thống" đúng hơn
                là để trống hoặc ghi "(không rõ)".
              */}
              <span className={s.actor}>
                {t('activityBy', { name: row.actor_display_name ?? t('activityBySystem') })}
              </span>

              {hideSubject ? null : (
                <span className={s.subject}>
                  {t('activityFor', { name: row.subject_display_name })}
                </span>
              )}

              <span className={s.date}>{ddMM(row.entry_date)}</span>
              <time className={s.stamp} dateTime={row.created_at}>
                {stamp.format(new Date(row.created_at))}
              </time>
            </div>

            {changed.length > 0 ? (
              <ul className={s.changes}>
                {changed.map(([field, change]) => (
                  <li className={s.change} key={field}>
                    <span className={s.field}>{field}</span>
                    {/* `trước → sau` trên cùng một dòng: đó là toàn bộ giá trị của
                        REQ-1.2 — một dòng "đã sửa" không nói giá trị cũ thì không trả
                        lời được câu hỏi mà nhật ký tồn tại để trả lời. */}
                    <span className={s.before}>{change.before ?? '—'}</span>
                    <span className={s.arrow} aria-hidden="true">
                      →
                    </span>
                    <span className={s.after}>{change.after ?? '—'}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            {/*
              🔴 Nói ra khi có trường bị ẩn (REQ-6.1).

              Đây là **ngoại lệ có lý do** của nguyên tắc "đừng làm ồn": ở một tài liệu
              đối soát, *"còn 2 trường bạn không được xem"* là thông tin **cần thiết** —
              nó khác hẳn *"không có gì đổi"*. Im lặng ở đây khiến Quản lý tin rằng mình
              đang xem bản đầy đủ.

              Đọc THẲNG `hidden_field_count` (server trả ở mọi response, kể cả Chủ = 0);
              ⛔ không suy từ `changes`, ⛔ không `?? 0`.
            */}
            {row.hidden_field_count > 0 ? (
              <p className={s.hidden}>
                {t('activityHiddenFields', { count: row.hidden_field_count })}
              </p>
            ) : null}

            {/*
              Lý do — thứ duy nhất trả lời *"vì sao"* (REQ-1.3). Ẩn nó đi thì cả luật
              bắt buộc lý do (`org_attendance_entry` REQ-9) trở thành vô nghĩa: Chủ bị
              bắt viết mà không ai đọc.
            */}
            <p className={row.reason ? s.reason : s.noReason}>
              {row.reason ?? t('activityNoReason')}
            </p>
          </li>
        )
      })}
    </ol>
  )
}
