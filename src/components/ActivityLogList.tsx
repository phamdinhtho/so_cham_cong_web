import { getTranslations } from 'next-intl/server'
import type { AuditAction, AuditLogRow, AuditTargetType } from '@/lib/org-activity'
import { rateLabelKey } from '@/lib/org-rate-scheme'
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
 * Nhãn cho **tên trường** trong `changes`.
 *
 * 🔴 Server trả **tên cột DB** (`hours`, `note`, `date`, `work_type_id`). Hiện thẳng thì
 * người dùng đọc được `work_type_id` trên một tài liệu đối soát — phát hiện khi xem dữ
 * liệu thật 2026-07-31, `design.web.md` không lường trước.
 *
 * ⚪ Trường **không biết** thì trả về chính tên cột, **không** ẩn dòng: khi O9 thêm
 * trường tiền mới, thà hiện một tên xấu còn hơn **giấu mất một thay đổi** khỏi nhật ký.
 * Nhật ký thiếu dòng là thứ tệ hơn nhật ký xấu.
 */
function fieldLabel(t: LabelT, field: string): string {
  switch (field) {
    case 'hours':
      return t('activityFieldHours')
    case 'note':
      return t('activityFieldNote')
    case 'date':
      return t('activityFieldDate')
    case 'work_type_id':
      return t('activityFieldWorkType')
    // ── O23: mốc giờ vào–ra ─────────────────────────────────────────────────
    // 🔴 Hai case này phải có TRƯỚC khi backend mở rộng `audit_snapshot`
    // (spec clock_in_out, W3 trước T9) — thiếu là `/activity` hiện tên cột DB,
    // đúng bug đã sửa 2026-07-31.
    case 'clock_in':
      return t('activityFieldClockIn')
    case 'clock_out':
      return t('activityFieldClockOut')
    // ── O12: trường của dòng NHÂN SỰ ────────────────────────────────────────
    case 'role':
      return t('activityFieldRole')
    case 'status':
      return t('activityFieldStatus')
    case 'salary_model':
      return t('activityFieldSalaryModel')
    case 'base_salary':
      return t('activityFieldBaseSalary')
    case 'hourly_rate':
      return t('activityFieldHourlyRate')
    case 'display_name':
      return t('activityFieldDisplayName')
    case 'owner_display_name':
      return t('activityFieldOwnerDisplayName')
    // ── deletion_data_lifecycle: hai mốc thuộc tổ chức ──────────────────────
    // 🔴 T32 (2026-09-05) bắt được `left_at` in thô trên /activity — đúng lớp lỗi
    // đã sửa 2026-07-31, lặp lại vì REQ-9 thêm cột mà không thêm nhãn.
    case 'joined_at':
      return t('activityFieldJoinedAt')
    case 'left_at':
      return t('activityFieldLeftAt')
    /*
     * ── org_qr_clock + org_operating_mode (đợt 2, 2026-09-11) ───────────────
     * Bốn cột đổi LUẬT CHƠI của cả đội (ai được ghi công, mã nào hợp lệ).
     * Thiếu nhãn ở đây là `/activity` in **tên cột thô** cho người dùng cuối —
     * đúng lớp lỗi đã sửa 31/07 rồi lặp lại ở T32.
     */
    case 'qr_mode':
      return t('activityFieldQrMode')
    case 'self_clock_enabled':
      return t('activityFieldSelfClock')
    case 'proxy_clock_enabled':
      return t('activityFieldProxyClock')
    case 'onsite_clock_enabled':
      return t('activityFieldOnsiteClock')
    // org_operating_mode REQ-16/17 (đợt 3) — cột thứ tư, cùng lý do audit với ba cột trên.
    case 'owner_self_clock_enabled':
      return t('activityFieldOwnerSelfClock')
    // ── F-073: sáu tham số ra tiền của PATCH /organizations ─────────────────
    case 'approval_mode':
      return t('activityFieldApprovalMode')
    case 'pay_period_end_day':
      return t('activityFieldPayPeriodEndDay')
    case 'standard_work_days':
      return t('activityFieldStandardWorkDays')
    case 'ot_threshold_hours':
      return t('activityFieldOtThresholdHours')
    case 'ot_multiplier':
      return t('activityFieldOtMultiplier')
    case 'weekly_rest_days':
      return t('activityFieldWeeklyRestDays')
    case 'holiday':
      return t('activityFieldHoliday')
    case 'holidays_seeded':
      return t('activityFieldHolidaysSeeded')
    case 'rate_scheme':
      return t('activityFieldRateScheme')
    case 'rate_day_regular':
    case 'rate_night_regular':
    case 'rate_day_ot':
    case 'rate_night_ot':
    case 'rate_rest_day':
    case 'rate_rest_night':
    case 'rate_holiday_day':
    case 'rate_holiday_night':
      return t(rateLabelKey(field))
    case 'annual_leave_days':
      return t('activityFieldAnnualLeaveDays')
    // ── O12 / F-070: gán công trình · O9: đánh dấu trả · REQ-8.3: liên kết tải ──
    case 'workplace_ids':
      return t('activityFieldWorkplaces')
    case 'net_amount':
      return t('activityFieldNetAmount')
    case 'expires_at':
      return t('activityFieldExpiresAt')
    // ── O12: trường của dòng CÔNG TRÌNH ─────────────────────────────────────
    case 'name':
      return t('activityFieldName')
    case 'is_archived':
      return t('activityFieldIsArchived')
    default:
      return field
  }
}

/**
 * Nhãn của **giá trị** enum trong `changes` — O12.
 *
 * 🔴 Không có hàm này thì dòng đọc là *"Vai trò: MEMBER → MANAGER"*. Đó là **cùng lớp
 * lỗi với UUID `work_type_id`** đã sửa 2026-07-31 — chỉ khác là nó trông giống tiếng
 * Anh nên dễ được cho qua trong review.
 *
 * Trả `null` khi không nhận ra ⇒ nơi gọi giữ nguyên giá trị thô. Thà xấu còn hơn giấu
 * mất thay đổi — cùng luật với `work_type_id` tra không ra.
 */
function enumValueLabel(t: LabelT, field: string, value: string): string | null {
  /*
   * 🔴 `switch` với khoá LITERAL, không phải bảng tra `Record<string, string>`.
   * Một bảng tra gọn hơn nhưng làm khoá **vô hình** với `scripts/check-messages.mjs`
   * (nó dò bằng regex trên mã nguồn) — mất đúng lớp kiểm duy nhất bắt được thiếu khoá.
   * Cùng lý do đã ghi ở docstring của `actionLabel`.
   */
  if (field === 'role') {
    switch (value) {
      case 'OWNER':
        return t('activityRoleOwner')
      case 'MANAGER':
        return t('activityRoleManager')
      case 'ACCOUNTANT':
        return t('activityRoleAccountant')
      case 'MEMBER':
        return t('activityRoleMember')
    }
  }
  if (field === 'status') {
    if (value === 'ACTIVE') return t('activityStatusActive')
    if (value === 'INACTIVE') return t('activityStatusInactive')
    // T32 (2026-09-05) — trạng thái thứ ba của REQ-9; thiếu là in "RESIGNED" thô.
    if (value === 'RESIGNED') return t('activityStatusResigned')
  }
  if (field === 'approval_mode') {
    if (value === 'auto') return t('activityApprovalAuto')
    if (value === 'manager') return t('activityApprovalManager')
    if (value === 'owner') return t('activityApprovalOwner')
  }
  if (field === 'qr_mode') {
    if (value === 'rotating') return t('activityQrRotating')
    if (value === 'static') return t('activityQrStatic')
  }
  // Ba công tắc chế độ vận hành + cột thứ tư (REQ-16/17, đợt 3) — giá trị
  // boolean, diễn giải như `is_archived`.
  if (
    field === 'self_clock_enabled' ||
    field === 'proxy_clock_enabled' ||
    field === 'onsite_clock_enabled' ||
    field === 'owner_self_clock_enabled'
  ) {
    if (value === 'true') return t('activitySwitchOn')
    if (value === 'false') return t('activitySwitchOff')
  }
  if (field === 'salary_model') {
    if (value === 'PIECE_RATE') return t('activitySalaryPieceRate')
    if (value === 'MONTHLY') return t('activitySalaryMonthly')
    if (value === 'HOURLY') return t('activitySalaryHourly')
  }
  if (field === 'is_archived') {
    if (value === 'true') return t('activityBoolTrue')
    if (value === 'false') return t('activityBoolFalse')
  }
  return null
}

/** Nhãn loại đối tượng — O12. */
export function targetTypeLabel(t: LabelT, target: AuditTargetType): string {
  switch (target) {
    case 'member':
      return t('activityTargetMember')
    case 'workplace':
      return t('activityTargetWorkplace')
    case 'organization':
      return t('activityTargetOrganization')
    case 'member_workplace':
      return t('activityTargetMemberWorkplace')
    case 'manager_scope':
      return t('activityTargetManagerScope')
    case 'payroll_settlement':
      return t('activityTargetPayrollSettlement')
    case 'period_lock':
      return t('activityTargetPeriodLock')
    case 'org_deletion':
      return t('activityTargetOrgDeletion')
    case 'owner_transfer':
      return t('activityTargetOwnerTransfer')
    case 'org_calendar':
      return t('activityTargetOrgCalendar')
    case 'entry':
    default:
      return t('activityTargetEntry')
  }
}

/**
 * Nhãn cho một loại thao tác.
 *
 * 🔴 **Khoá viết LITERAL, không ghép chuỗi.** `scripts/check-messages.mjs` dò khoá bằng
 * regex trên mã nguồn, nên `t(\`activityAction${x}\`)` là **vô hình** với nó — mất lớp
 * kiểm tra duy nhất bắt được thiếu khoá, mà next-intl thì lỗi **lúc chạy** chứ không
 * lúc build.
 *
 * 🔴 **`switch` không có `default`** có chủ đích: thêm giá trị vào `AUDIT_ACTIONS` mà
 * quên nhãn thì TypeScript báo **ngay tại đây**, thay vì next-intl ném lúc chạy.
 *
 * ⚪ Xuất khẩu để `ActivityFilters` dùng lại — hai chỗ phải gọi **cùng một** tên thao
 * tác. Nếu ô lọc ghi "Sửa" mà danh sách ghi "Cập nhật" thì người dùng không biết mình
 * đang lọc cái gì.
 */
export function actionLabel(t: LabelT, action: AuditAction, target?: AuditTargetType): string {
  switch (action) {
    case 'create':
      // T32 (2026-09-05): "Chấm công" là động từ của BẢN GHI CÔNG. Một dòng đánh dấu
      // trả lương hay gán công trình đọc là "Chấm công · Chủ · đánh dấu trả lương…"
      // thì sai nghĩa. Bộ lọc (không có target) vẫn dùng nhãn cũ.
      if (target && target !== 'entry') return t('activityActionCreateGeneric')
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
  workTypeNames,
}: {
  locale: string
  rows: AuditLogRow[]
  hideSubject?: boolean
  /**
   * `work_type_id` → tên loại công.
   *
   * 🔴 Không có nó thì dòng đổi loại công hiện nguyên **UUID** — vô nghĩa với người đọc.
   * Bỏ trống thì rơi về UUID (thà xấu còn hơn giấu mất thay đổi), nhưng cả hai nơi gọi
   * đều truyền vào.
   */
  workTypeNames?: Map<string, string>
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

  /*
   * Giá trị hiển thị của một đầu `trước`/`sau`.
   *
   * `null` → **dấu gạch**, không phải chuỗi rỗng: ô trống đọc như *"quên điền"*, dấu
   * gạch đọc như *"không có giá trị"*. Cùng luật với phiếu công (O19).
   *
   * 🔴 `work_type_id` là **UUID** — tự nó vô nghĩa. Đổi sang tên loại công khi tra được;
   * tra không ra (loại công đã bị xoá cứng) thì **vẫn hiện UUID** chứ không ẩn: một dòng
   * nhật ký xấu vẫn hơn một thay đổi bị giấu.
   */
  const showValue = (field: string, value: string | null): string => {
    if (value === null) return '—'
    if (field === 'work_type_id') return workTypeNames?.get(value) ?? value
    // O23 — mốc giờ là ISO timestamp (server `format_value` gọi toISOString):
    // in thẳng thì người dùng đọc chuỗi máy trên tài liệu đối soát. Cùng
    // formatter với `created_at` nên hai loại giờ trên một dòng không lệch kiểu.
    if (field === 'clock_in' || field === 'clock_out') return stamp.format(new Date(value))
    /*
     * 🔴 O23 — `hours` giờ có thể LẺ VÔ HẠN, không còn là 8 / 0.5 như khi người
     * dùng tự nhập: nó = số phút / 60, nên một ca 1 phút ra
     * `0.016666666666666666`. Server format bằng `String(number)` nên nhật ký in
     * nguyên 18 ký tự đó — phát hiện khi verify W13 trên trình duyệt thật.
     *
     * Làm tròn **chỉ ở hiển thị**: giá trị lưu giữ nguyên độ chính xác (OQ-3 chốt
     * không làm tròn, vì tiền của O22 sẽ nhân với số này).
     */
    if (field === 'hours' && Number.isFinite(Number(value))) {
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(value))
    }
    // O12 — `role`/`status`/`salary_model`/`is_archived` là chuỗi enum, in thẳng ra
    // "MEMBER → MANAGER". Không nhận ra thì giữ giá trị thô (thà xấu còn hơn giấu).
    return enumValueLabel(t, field, value) ?? value
  }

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
              <span className={s.action}>{actionLabel(t, row.action, row.target_type)}</span>

              {/*
                `actor_display_name` là `null` khi **hệ thống** ghi (O4
                `sync_overwrite`), không phải khi dữ liệu thiếu. Nói "Hệ thống" đúng hơn
                là để trống hoặc ghi "(không rõ)".
              */}
              <span className={s.actor}>
                {t('activityBy', { name: row.actor_display_name ?? t('activityBySystem') })}
              </span>

              {/*
                🔴 BA nhánh, theo thứ tự — O12 REQ-3.1 / REQ-3.2.

                Dòng cấu hình **không có** nhân sự chủ thể (công trình) và **không có**
                ngày. Không render ô đó là **đúng**, không phải thiếu sót: một dấu gạch ở
                ô ngày đọc thành *"có ngày nhưng trống"*, còn ở đây sự thật là *"khái
                niệm ngày không áp dụng"*.

                ⚠️ Khác hẳn luật của `showValue` ngay trên, nơi `null` → `—`. Trong bảng
                `trước → sau`, `null` **là một giá trị** (ô bị xoá). Hai luật khác nhau
                cho hai câu hỏi khác nhau — đừng "dọn cho nhất quán".
              */}
              {hideSubject ? null : row.subject_display_name ? (
                <span className={s.subject}>
                  {t('activityFor', { name: row.subject_display_name })}
                </span>
              ) : row.target_display_name ? (
                <span className={s.subject}>
                  {/*
                    Câu ghép từ **nhãn loại** + tên, không hardcode "công trình": khi
                    `org_teams` thêm `manager_scope` thì câu vẫn đọc đúng mà không phải
                    sửa ở đây. Một chuỗi cứng "công trình {name}" sẽ nói sai loại ngay
                    lần mở rộng đầu tiên.
                  */}
                  {t('activityForTarget', {
                    type: targetTypeLabel(t, row.target_type).toLowerCase(),
                    name: row.target_display_name,
                  })}
                </span>
              ) : null}

              {row.entry_date ? <span className={s.date}>{ddMM(row.entry_date)}</span> : null}
              <time className={s.stamp} dateTime={row.created_at}>
                {stamp.format(new Date(row.created_at))}
              </time>
            </div>

            {changed.length > 0 ? (
              <ul className={s.changes}>
                {changed.map(([field, change]) => (
                  <li className={s.change} key={field}>
                    <span className={s.field}>{fieldLabel(t, field)}</span>
                    {/* `trước → sau` trên cùng một dòng: đó là toàn bộ giá trị của
                        REQ-1.2 — một dòng "đã sửa" không nói giá trị cũ thì không trả
                        lời được câu hỏi mà nhật ký tồn tại để trả lời. */}
                    <span className={s.before}>{showValue(field, change.before)}</span>
                    <span className={s.arrow} aria-hidden="true">
                      →
                    </span>
                    <span className={s.after}>{showValue(field, change.after)}</span>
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
