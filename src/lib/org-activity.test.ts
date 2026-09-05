import { describe, expect, it } from 'vitest'
import {
  AUDIT_TARGET_TYPES,
  activityHref,
  buildActivityQuery,
  hasActiveFilters,
  isAuditTargetType,
  parseActivityFilters,
  type ActivityFilters,
} from './org-activity'

/*
 * Trục đối tượng của nhật ký (O12) — spec `../../../specs/org_activity_targets/`.
 *
 * Phạm vi: **hàm thuần** trong `src/lib/` (ADR 005). Không test được `ActivityLogList`
 * hay `ActivityFilters` — chúng là React Server Component, RTL không render được async
 * RSC. Bề mặt đó nằm ở `scripts/smoke-org-pages.mjs` và mắt người (W8).
 */

const base: ActivityFilters = { page: 1, member: null, from: null, to: null, action: null, target: null }

describe('isAuditTargetType', () => {
  it('nhận đủ 3 giá trị đang khai', () => {
    for (const t of AUDIT_TARGET_TYPES) expect(isAuditTargetType(t)).toBe(true)
  })

  /*
   * 🔴 Ca quan trọng nhất của file. Backend có thể trả một loại mà bản web đang chạy
   * chưa có nhãn — đúng kịch bản `org_teams` deploy trước web. Nếu hàm này nhận bừa,
   * giá trị đó vào `<option>` và **next-intl ném lúc CHẠY** trong khi `build` vẫn xanh.
   */
  it('loại giá trị web chưa biết (org_teams deploy trước web)', () => {
    // 2026-09-05: `manager_scope` + `member_workplace` đã được web biết (T32) — ca này
    // giữ Ý ("loại lạ phải bị từ chối") bằng hai giá trị vẫn còn lạ thật.
    expect(isAuditTargetType('shift_assignment')).toBe(false)
    expect(isAuditTargetType('member_workplace_v2')).toBe(false)
  })

  it('loại giá trị rác và kiểu sai', () => {
    expect(isAuditTargetType('')).toBe(false)
    expect(isAuditTargetType('ENTRY')).toBe(false) // phân biệt hoa thường
    expect(isAuditTargetType(null)).toBe(false)
    expect(isAuditTargetType(3)).toBe(false)
    expect(isAuditTargetType(undefined)).toBe(false)
  })
})

describe('parseActivityFilters — ?target=', () => {
  it('đọc giá trị hợp lệ', () => {
    expect(parseActivityFilters({ target: 'workplace' }).target).toBe('workplace')
  })

  /*
   * Bỏ qua **âm thầm**, đúng như 4 bộ lọc còn lại: một URL bị sửa tay thì hành vi hợp lý
   * là "lọc đó không áp dụng", không phải một trang lỗi. Server validate lần nữa.
   */
  it('bỏ qua giá trị rác thay vì ném', () => {
    expect(parseActivityFilters({ target: 'khong-ton-tai' }).target).toBeNull()
    expect(parseActivityFilters({}).target).toBeNull()
  })
})

describe('hasActiveFilters', () => {
  /*
   * 🔴 Quên `target` ở đây thì lọc ra 0 kết quả sẽ hiện **sai câu rỗng**: người dùng đọc
   * "tổ chức chưa có hoạt động nào" trong khi sự thật là "bộ lọc này không khớp gì" —
   * và họ ngồi chờ một thứ đã có sẵn. Đúng lỗi đã sửa một lần cho `action`.
   */
  it('tính `target` là một bộ lọc đang bật', () => {
    expect(hasActiveFilters({ ...base, target: 'member' })).toBe(true)
  })

  it('không có bộ lọc nào -> false', () => {
    expect(hasActiveFilters(base)).toBe(false)
  })

  it('`page` không tính là bộ lọc', () => {
    expect(hasActiveFilters({ ...base, page: 3 })).toBe(false)
  })
})

describe('đổi tên tham số giữa URL và API', () => {
  /*
   * URL của web là thứ người dùng **copy vào Zalo** để chỉ nhau xem, nên nó dùng `target`
   * ngắn gọn; API dùng `target_type` đúng tên trường. Lệch này **có chủ đích**, cùng
   * khuôn `member` ↔ `subject_member_id` đã có.
   */
  it('buildActivityQuery gửi `target_type` cho API', () => {
    const q = new URLSearchParams(buildActivityQuery({ ...base, target: 'workplace' }))
    expect(q.get('target_type')).toBe('workplace')
    expect(q.get('target')).toBeNull()
  })

  it('activityHref giữ `target` cho URL của web', () => {
    expect(activityHref({ target: 'member' })).toBe('/activity?target=member')
  })

  it('không có target -> không gửi tham số nào', () => {
    expect(new URLSearchParams(buildActivityQuery(base)).get('target_type')).toBeNull()
    expect(activityHref({})).toBe('/activity')
  })
})
