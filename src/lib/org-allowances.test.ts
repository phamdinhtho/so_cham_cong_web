import { describe, expect, it } from 'vitest'

import type { OrgMember, OrgRole } from './org'
import type { OrgAllowance } from './org-allowances'
import {
  canReadOrgAllowances,
  canWriteOrgAllowances,
  orgAllowanceAmount,
  orgAllowanceDailyRate,
  resolveOrgAllowanceTarget,
  sortOrgAllowances,
} from './org-allowances'
import { allowanceDailyRate } from './stats'

/**
 * Test cho `org-allowances.ts` — **phụ cấp cấp tổ chức** (O2).
 *
 * Hai thứ file này khoá lại:
 *
 * 1. `orgAllowanceAmount` trả `number | null` — cùng khuôn `null ≠ 0` mà
 *    `workUnitsFor` đã được test ở `stats.test.ts`. `0` là phụ cấp **hợp lệ**.
 * 2. `orgAllowanceDailyRate` **uỷ quyền** cho `allowanceDailyRate` của `stats.ts`
 *    thay vì tự chia lại. Ca cuối chứng minh sự uỷ quyền đó còn nguyên — nếu ai
 *    chép lại công thức vào đây, web sẽ nói **hai con số cho cùng một khoản**.
 */

const allowance = (over: Partial<OrgAllowance> = {}): OrgAllowance => ({
  id: 'al-1',
  organization_id: 'o-1',
  member_id: null,
  name: 'Ăn trưa',
  amount: 30_000,
  frequency: 'day',
  sort_order: 0,
  ...over,
})

const member = (over: Partial<OrgMember> = {}): OrgMember => ({
  id: 'm-1',
  display_name: 'Thợ A',
  phone_number: null,
  note: null,
  role: 'MEMBER',
  status: 'ACTIVE',
  is_managed: false,
  has_account: true,
  pending_invite: null,
  ...over,
})

describe('orgAllowanceAmount', () => {
  it('số thường đi qua', () => {
    expect(orgAllowanceAmount({ amount: 30_000 })).toBe(30_000)
  })

  it('NUMERIC của Postgres về dạng CHUỖI vẫn ép được', () => {
    // `pg` trả NUMERIC thành string — đã gặp thật ở repo này với `color_value`.
    // Cộng chuỗi không ép kiểu cho ra "1000" + "500" = "1000500", im lặng.
    expect(orgAllowanceAmount({ amount: '30000' as unknown as number })).toBe(30_000)
  })

  it('🔴 `0` trả `0`, KHÔNG phải `null` — phụ cấp 0 là khai thật', () => {
    expect(orgAllowanceAmount({ amount: 0 })).toBe(0)
    expect(orgAllowanceAmount({ amount: 0 })).not.toBeNull()
  })

  it('🔴 không đọc được → `null`, KHÔNG gộp vào `0`', () => {
    // Gộp vào 0 là đúng lớp lỗi mà spec tồn tại để chặn: nơi hiển thị dùng `null`
    // để vẽ "—" thay vì một con số bịa.
    expect(orgAllowanceAmount({ amount: Number.NaN })).toBeNull()
    expect(orgAllowanceAmount({ amount: 'abc' as unknown as number })).toBeNull()
    expect(orgAllowanceAmount({ amount: Number.POSITIVE_INFINITY })).toBeNull()
    // Manager bị strip `amount` khỏi object → `Number(undefined)` = NaN → null.
    expect(orgAllowanceAmount({} as OrgAllowance)).toBeNull()
  })
})

describe('orgAllowanceDailyRate', () => {
  it('quy đổi theo tần suất', () => {
    expect(orgAllowanceDailyRate({ amount: 50_000, frequency: 'hour' })).toBe(400_000)
    expect(orgAllowanceDailyRate({ amount: 50_000, frequency: 'day' })).toBe(50_000)
    expect(orgAllowanceDailyRate({ amount: 700_000, frequency: 'week' })).toBe(100_000)
    expect(orgAllowanceDailyRate({ amount: 3_000_000, frequency: 'month' })).toBe(100_000)
  })

  it('không đọc được số tiền → `0` (đúng cho việc HIỂN THỊ; nơi gọi tự vẽ "—")', () => {
    expect(orgAllowanceDailyRate({ amount: Number.NaN, frequency: 'day' })).toBe(0)
  })

  it('🔴 vẫn UỶ QUYỀN cho `allowanceDailyRate` của stats.ts — không có bản copy thứ hai', () => {
    /*
     * Nếu ai chép lại phép chia tần suất vào `org-allowances.ts`, ca này đỏ ngay khi
     * hai bên lệch một con số. Không có compiler nào bắt được chỗ đó, và lệch nghĩa
     * là màn Thiết lập hiện "≈ 66.667/ngày" trong khi Đối soát cộng một mức khác —
     * người dùng đang đối soát tiền và không có cách nào biết bên nào đúng.
     */
    const cases = [
      { amount: 10_000, frequency: 'hour' as const },
      { amount: 123_456, frequency: 'week' as const },
      { amount: 2_000_000, frequency: 'month' as const },
      { amount: 0, frequency: 'day' as const },
    ]
    for (const c of cases) {
      expect(orgAllowanceDailyRate(c), c.frequency).toBe(allowanceDailyRate(c))
    }
  })
})

describe('resolveOrgAllowanceTarget', () => {
  const members = [member({ id: 'm-1' }), member({ id: 'm-2', display_name: 'Thợ B' })]

  it('`member_id === null` ⇒ áp cho MỌI nhân sự, không phải "chưa gán ai"', () => {
    expect(resolveOrgAllowanceTarget({ member_id: null }, members)).toEqual({ kind: 'everyone' })
  })

  it('gán cho một người, tìm được tên', () => {
    const target = resolveOrgAllowanceTarget({ member_id: 'm-2' }, members)
    expect(target.kind).toBe('member')
    expect(target.kind === 'member' && target.member.display_name).toBe('Thợ B')
  })

  it('🔴 `orphan` là trường hợp CÓ THẬT — xoá mềm không dọn hàng phụ cấp', () => {
    // `DELETE /members/:id` là xoá mềm và không dọn `allowances` trỏ tới người đó.
    // Hiện ô trống là nói với Owner rằng khoản này không thuộc về ai — trong khi nó
    // thuộc về người vừa bị gỡ, và đó chính là thứ Owner cần biết để đi xoá.
    expect(resolveOrgAllowanceTarget({ member_id: 'da-bi-go' }, members)).toEqual({
      kind: 'orphan',
      memberId: 'da-bi-go',
    })
  })

  it('🔴 chuỗi RỖNG không phải "áp cho mọi người" — nó là dữ liệu sai, phải thấy được', () => {
    // `=== null` chứ không falsy-check.
    expect(resolveOrgAllowanceTarget({ member_id: '' }, members)).toEqual({
      kind: 'orphan',
      memberId: '',
    })
  })
})

describe('sortOrgAllowances', () => {
  it('sắp theo `sort_order` của backend', () => {
    const items = [
      allowance({ id: 'a', sort_order: 2 }),
      allowance({ id: 'b', sort_order: 0 }),
      allowance({ id: 'c', sort_order: 1 }),
    ]
    expect(sortOrgAllowances(items).map((i) => i.id)).toEqual(['b', 'c', 'a'])
  })

  it('KHÔNG sửa mảng gốc', () => {
    // `[...items].sort()` chứ không `items.sort()` — React sẽ không thấy thay đổi
    // nếu ta sort tại chỗ một mảng đến từ props.
    const items = [allowance({ id: 'a', sort_order: 2 }), allowance({ id: 'b', sort_order: 0 })]
    sortOrgAllowances(items)
    expect(items.map((i) => i.id)).toEqual(['a', 'b'])
  })

  it('`sort_order` thiếu coi như 0, so sánh vẫn ổn định', () => {
    const items = [
      allowance({ id: 'a', sort_order: 1 }),
      allowance({ id: 'b', sort_order: undefined as unknown as number }),
    ]
    expect(sortOrgAllowances(items).map((i) => i.id)).toEqual(['b', 'a'])
  })
})

describe('quyền phụ cấp tổ chức', () => {
  it('đọc = thấy tiền (Quản lý KHÔNG — cả tên người + số tiền đều là thông tin tiền)', () => {
    expect(canReadOrgAllowances('MANAGER')).toBe(false)
    for (const role of ['OWNER', 'ACCOUNTANT', 'MEMBER'] as OrgRole[]) {
      expect(canReadOrgAllowances(role), role).toBe(true)
    }
  })

  it('ghi = CHỈ Chủ; Kế toán thấy đủ nhưng màn này chỉ-đọc với họ (REQ-2.3)', () => {
    expect(canWriteOrgAllowances('OWNER')).toBe(true)
    for (const role of ['MANAGER', 'ACCOUNTANT', 'MEMBER'] as OrgRole[]) {
      expect(canWriteOrgAllowances(role), role).toBe(false)
    }
  })
})
