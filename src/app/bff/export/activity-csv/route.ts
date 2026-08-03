import { getTranslations } from 'next-intl/server'
import { NextResponse, type NextRequest } from 'next/server'
import { apiFetch } from '@/lib/api'
import type { AuditLogRow } from '@/lib/org-activity'
import { targetTypeLabel } from '@/components/ActivityLogList'

/**
 * Xuất CSV **nhật ký hoạt động** để đối soát tranh chấp (O11 REQ-5).
 *
 * **Là Route Handler, không phải Server Action**: đây là một lượt **tải file** — browser
 * điều hướng tới URL và nhận `Content-Disposition: attachment`. Server Action trả dữ
 * liệu về cho React, không trả được một tệp tải xuống.
 *
 * Đặt dưới `/bff/*` để nằm ngoài locale routing (giống `bff/export/entries-csv`);
 * `locale` truyền qua query param vì tiêu đề cột cần song ngữ.
 *
 * ⚪ **Không** kiểm quyền ở đây. `GET /entry-audit-logs/export` đã enforce
 * `ROLES_THAT_CAN_EXPORT` (Chủ + Kế toán) và **bắt buộc** khoảng ngày; dựng thêm một
 * tầng quyền ở web là tạo ra một chỗ thứ hai có thể lệch với chỗ thật. Việc của web là
 * **không hiện nút** cho vai không được xuất — đó là bố cục, không phải bảo mật.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const locale = req.nextUrl.searchParams.get('locale') === 'en' ? 'en' : 'vi'
  const from = req.nextUrl.searchParams.get('from')
  const to = req.nextUrl.searchParams.get('to')
  const member = req.nextUrl.searchParams.get('member')

  /*
   * Khoảng ngày **bắt buộc** — `ExportEntryAuditLogQueryDto` khai hai trường `!`, tức
   * server sẽ trả 400. Chặn ở đây trước để thông báo đọc được, thay vì để người dùng
   * nhận một trang lỗi 400 thô của backend.
   *
   * Lý do luật này tồn tại: nhật ký giữ **vĩnh viễn** (không purge), nên "xuất toàn bộ"
   * ở một tổ chức lâu năm là một file hàng trăm nghìn dòng — và một lần bấm vô tình.
   */
  if (!from || !to) {
    return new NextResponse('Thiếu khoảng ngày (from, to)', { status: 400 })
  }

  const t = await getTranslations({ locale, namespace: 'csvActivity' })
  // Nhãn loại đối tượng sống ở namespace `org` (dùng chung với màn hình) — hai namespace
  // trong cùng một file là có chủ đích, không phải nhầm.
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const q = new URLSearchParams({ from_date: from, to_date: to })
  if (member) q.set('subject_member_id', member)

  /*
   * 🔴 **`data` của endpoint này là `{ rows }`, KHÔNG phải một mảng** — sửa 2026-08-03.
   *
   * Bản trước khai `apiFetch<AuditLogRow[]>` rồi `for (const row of rows_data)`, và nó
   * ném `TypeError: rows_data is not iterable` ⇒ **500 cho mọi lần xuất**. Tức tính năng
   * xuất nhật ký **chưa từng chạy được** kể từ lúc ship: nó không có test nào, và
   * `/activity` thì gọi endpoint **list** (shape `paginated()`) nên không lộ ra lỗi này.
   *
   * Nguồn sự thật: `entry_audit_log.service.ts#export_range` kết thúc bằng
   * `return { rows: rows.map(...) }`, rồi controller bọc `ok()`.
   *
   * ⚠️ Đây là **lần thứ hai** cùng một lớp lỗi trong module này — commit `4ebc1a7` đã sửa
   * *"/activity trả 500 — đoán sai shape của `paginated()`"*. Lần đó sửa **trang**, không
   * sửa **route xuất**. Bài học: đoán shape response là hỏng **lúc chạy**, `typecheck`
   * luôn xanh vì generic của `apiFetch` là thứ ta tự khai.
   */
  const { rows: rows_data } = await apiFetch<{ rows: AuditLogRow[] }>(
    `/entry-audit-logs/export?${q.toString()}`,
  )

  const stamp = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' })

  const rows: string[][] = [
    [
      t('colStamp'),
      t('colAction'),
      t('colActor'),
      t('colSubject'),
      t('colTargetType'),
      t('colTarget'),
      t('colEntryDate'),
      t('colChanges'),
      t('colReason'),
      t('colHidden'),
    ],
  ]

  for (const row of rows_data) {
    /*
     * `changes` gộp thành MỘT ô dạng `trường: trước → sau; …`.
     *
     * Vì sao không tách mỗi trường một cột: tập trường **thay đổi theo vai người xem**
     * (Quản lý bị `strip_money`) và theo epic (O9 sẽ thêm trường tiền mới). Một bảng có
     * số cột thay đổi thì không mở được bằng Excel một cách ổn định — mà mở bằng Excel
     * chính là lý do file này tồn tại.
     */
    const changes = Object.entries(row.changes ?? {})
      .map(([field, c]) => `${field}: ${c.before ?? '—'} → ${c.after ?? '—'}`)
      .join('; ')

    rows.push([
      stamp.format(new Date(row.created_at)),
      row.action,
      // `null` = **hệ thống** ghi (O4 `sync_overwrite`), không phải dữ liệu thiếu.
      row.actor_display_name ?? t('systemActor'),
      /*
       * 🔴 `?? ''` chứ KHÔNG `'—'`. File này mở bằng Excel để lọc/sắp xếp; một dấu
       * gạch trong cột ngày là dữ liệu rác làm hỏng cả phép sắp xếp cột đó. Khác luật
       * của màn hình, nơi `—` là cách nói "không có giá trị".
       */
      row.subject_display_name ?? '',
      // Nhãn ĐÃ DỊCH, không phải giá trị thô. (Cột `colAction` ngay trên vẫn in thô —
      // đó là nợ cũ, đừng chép sang đây.)
      targetTypeLabel(tOrg, row.target_type),
      row.target_display_name ?? '',
      row.entry_date ?? '',
      changes,
      row.reason ?? '',
      // `0` ở đây là con số THẬT (không có trường nào bị ẩn), không phải "không biết" —
      // nên in `0`, khác hẳn luật `?? 0` bị cấm cho trường tiền.
      String(row.hidden_field_count),
    ])
  }

  const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')

  // 🔴 UTF-8 BOM là BẮT BUỘC, không phải tuỳ chọn: thiếu nó thì Excel trên Windows đọc
  // file như ANSI và mọi dấu tiếng Việt hiện thành ký tự rác — người dùng sẽ kết luận
  // phần mềm hỏng. Cùng lý do `bff/export/entries-csv` và bản app đều ghi BOM.
  const body = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(csv)])
  const fileName = `nhat-ky-${from}-den-${to}.csv`

  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${fileName}"`,
      // Dữ liệu gắn với từng tổ chức và từng vai → không được cache ở bất kỳ tầng nào.
      'cache-control': 'no-store',
    },
  })
}

/**
 * Escape một ô CSV theo RFC 4180.
 *
 * 🔴 Bắt buộc cho **mọi** ô, không chỉ ô "có vẻ nguy hiểm": `reason` là **chữ người dùng
 * tự viết** nên nó chắc chắn sẽ có dấu phẩy, dấu ngoặc kép, và xuống dòng. Một ô không
 * escape làm **lệch toàn bộ các cột phía sau** trên mọi dòng còn lại — và người dùng chỉ
 * phát hiện khi đang đối soát tranh chấp.
 */
function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}
