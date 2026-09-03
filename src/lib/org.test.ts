import { describe, expect, it } from 'vitest'

import type { OrgMember, OrgMembership, OrgRole, Organization } from './org'
import {
  BUSINESS_TYPES,
  ROLES_THAT_CAN_EXPORT,
  ROLES_THAT_CAN_WRITE_ENTRIES,
  ROLES_THAT_MANAGE_MONEY,
  ROLES_THAT_SEE_MONEY,
  assignableRoles,
  canExport,
  canManageMembers,
  hasLimitedScope,
  canManageMoney,
  canSeeMoney,
  canWriteEntries,
  computeHeadcount,
  computeOrgAlerts,
  eligibleSuccessors,
  inviteExpired,
  isMonthlySalary,
  isOwner,
  nameConfirmationMatches,
  orgPayPeriodEndDay,
  orgStandardWorkDays,
} from './org'

/**
 * Test cho `org.ts` — **luật vai trò** của chế độ Doanh nghiệp.
 *
 * ⚠️ Đọc trước khi tin quá tay: 4 danh sách dưới đây chỉ dùng để **bố cục** (ẩn cột
 * tiền luôn rỗng, ẩn nút chắc chắn 403). **Backend mới là nơi chặn.** Test này
 * không phải test bảo mật — nó khoá lại **ý định**, vì mỗi danh sách đều có một vai
 * **cố ý vắng mặt** và đó là loại luật dễ bị "dọn cho gọn" nhất.
 */

const ALL_ROLES: OrgRole[] = ['OWNER', 'MANAGER', 'ACCOUNTANT', 'MEMBER']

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

const org = (over: Partial<Organization> = {}): Organization => ({
  id: 'o-1',
  name: 'Tổ chức A',
  size: 'SMALL',
  require_approval: false,
  ...over,
})

const membership = (o: Partial<Organization> = {}): OrgMembership => ({
  organization: org(o),
  role: 'OWNER',
  member_id: 'm-1',
})

describe('4 danh sách vai trò — gương của backend', () => {
  /*
   * 🔴 Đối chiếu tay với
   * `so_cham_cong_backend/src/modules/identity/organization/organization.permission.ts`
   * (khớp 100% lúc viết test này, 2026-08-02).
   *
   * ⚠️ Cố ý **KHÔNG** đọc file backend lúc chạy test: đó là repo khác, và một unit
   * test phụ thuộc đường dẫn ngoài repo sẽ đỏ trên Vercel build (nơi chỉ có repo
   * này). Nên đây là bản chép cứng — nó bắt được việc *web tự đổi*, không bắt được
   * việc *backend đổi mà web không biết*. Chỗ hở đó chỉ smoke test HTTP thật lấp được.
   */
  it('nội dung đúng từng danh sách', () => {
    expect(ROLES_THAT_SEE_MONEY).toEqual(['OWNER', 'ACCOUNTANT', 'MEMBER'])
    expect(ROLES_THAT_CAN_EXPORT).toEqual(['OWNER', 'ACCOUNTANT'])
    expect(ROLES_THAT_CAN_WRITE_ENTRIES).toEqual(['OWNER', 'MANAGER'])
    expect(ROLES_THAT_MANAGE_MONEY).toEqual(['OWNER', 'ACCOUNTANT'])
  })

  it('🔴 Quản lý KHÔNG thấy tiền — chấm hộ được nhưng không thấy tiền (O11 REQ-8)', () => {
    expect(canSeeMoney('MANAGER')).toBe(false)
    expect(canManageMoney('MANAGER')).toBe(false)
    expect(canExport('MANAGER')).toBe(false)
    // Nhưng vẫn chấm công được — đó chính là lý do vai này tồn tại.
    expect(canWriteEntries('MANAGER')).toBe(true)
  })

  it('🔴 Kế toán đọc tiền nhưng KHÔNG chấm công', () => {
    expect(canSeeMoney('ACCOUNTANT')).toBe(true)
    expect(canManageMoney('ACCOUNTANT')).toBe(true)
    expect(canWriteEntries('ACCOUNTANT')).toBe(false)
  })

  it('🔴 Nhân sự XEM được tiền của mình nhưng không TỰ GHI, không xuất file', () => {
    // Nếu tự ghi được, "tôi đã ứng 5 triệu" thành điều thợ tự khai và số thực nhận
    // trên phiếu công không còn là chứng từ.
    expect(canSeeMoney('MEMBER')).toBe(true)
    expect(canManageMoney('MEMBER')).toBe(false)
    expect(canExport('MEMBER')).toBe(false)
    expect(canWriteEntries('MEMBER')).toBe(false)
  })

  it('Chủ làm được mọi thứ', () => {
    for (const can of [canSeeMoney, canManageMoney, canExport, canWriteEntries]) {
      expect(can('OWNER')).toBe(true)
    }
  })

  /*
   * Hai bất biến **giữa** các danh sách. Chúng không được viết ra ở đâu trong code —
   * chỉ tồn tại trong đầu người viết — nên đây là chỗ duy nhất chúng được ghi lại.
   */
  it('bất biến: ghi được tiền ⇒ phải xem được tiền', () => {
    for (const role of ROLES_THAT_MANAGE_MONEY) expect(canSeeMoney(role)).toBe(true)
  })

  it('bất biến: xuất được file ⇒ phải xem được tiền', () => {
    for (const role of ROLES_THAT_CAN_EXPORT) expect(canSeeMoney(role)).toBe(true)
  })
})

describe('canManageMembers / isOwner', () => {
  it('thêm/mời/gỡ người: Chủ + Quản lý; Kế toán KHÔNG', () => {
    expect(canManageMembers('OWNER')).toBe(true)
    expect(canManageMembers('MANAGER')).toBe(true)
    expect(canManageMembers('ACCOUNTANT')).toBe(false)
    expect(canManageMembers('MEMBER')).toBe(false)
  })

  it('isOwner đúng một vai', () => {
    expect(ALL_ROLES.filter(isOwner)).toEqual(['OWNER'])
  })
})

describe('assignableRoles', () => {
  it('🔴 OWNER KHÔNG BAO GIỜ chọn được — nâng quyền phải qua transfer-ownership', () => {
    // Cho chọn ở đây là mời gọi trạng thái "2 Owner hoặc 0 Owner".
    expect(assignableRoles()).not.toContain('OWNER')
  })

  it('Kế toán LUÔN chọn được — cờ triển khai đã bị xoá 2026-08-03', () => {
    /*
     * ⚠️ Bản trước của ca này khẳng định *"Kế toán chỉ chọn được khi backend đang chạy đã
     * có v2"* và kiểm **hai** kết quả khác nhau theo cờ `orgV2Enabled()`. Cờ đó đã bị xoá
     * toàn dự án, nên `assignableRoles()` giờ chỉ có **một** câu trả lời.
     *
     * 🔴 Hệ quả phải biết, không phải chi tiết dọn dẹp: nếu backend đang chạy **chưa** có
     * vai `ACCOUNTANT`, gán vai đó sẽ nhận lỗi từ server thay vì không hiện trong danh
     * sách. Đó là đánh đổi của việc xoá cờ, và nó nằm ngoài phạm vi test này.
     */
    expect(assignableRoles()).toEqual(['MEMBER', 'MANAGER', 'ACCOUNTANT'])
  })
})

describe('computeHeadcount', () => {
  const TODAY = '2026-08-02'

  it('dải số phải CỘNG LẠI ĐÚNG với bảng ngay dưới nó', () => {
    const h = computeHeadcount(
      [
        member({ id: 'a', role: 'OWNER' }),
        member({ id: 'b', role: 'MANAGER', status: 'INACTIVE' }),
        member({ id: 'c', is_managed: true, has_account: false }),
      ],
      TODAY,
    )
    expect(h.total).toBe(3)
    expect(h.active).toBe(2)
    expect(h.inactive).toBe(1)
    // Đây là lý do hàm tồn tại: đếm ở nhiều chỗ là cách chắc nhất để 2 số lệch nhau.
    expect(h.active + h.inactive).toBe(h.total)
    expect(h.managed).toBe(1)
    expect(h.withAccount).toBe(2)
  })

  it('byRole luôn đủ 4 khoá, kể cả vai không có ai', () => {
    const h = computeHeadcount([member({ role: 'OWNER' })], TODAY)
    // UI đọc thẳng `byRole.ACCOUNTANT` — thiếu khoá là `undefined` chảy vào chỗ hiện số.
    expect(h.byRole).toEqual({ OWNER: 1, MANAGER: 0, ACCOUNTANT: 0, MEMBER: 0 })
  })

  it('leftCount: chỉ đếm mốc nghỉ việc ĐÃ QUA, so sánh chuỗi không dựng Date', () => {
    const h = computeHeadcount(
      [
        member({ id: 'a', left_at: '2026-07-01' }), // đã nghỉ
        member({ id: 'b', left_at: TODAY }), // nghỉ đúng hôm nay → tính
        member({ id: 'c', left_at: '2026-12-31' }), // sẽ nghỉ, chưa tính
        member({ id: 'd', left_at: null }), // tổ chức không quản lý mốc
        member({ id: 'e' }), // backend chưa biết khái niệm mốc (undefined)
      ],
      TODAY,
    )
    expect(h.leftCount).toBe(2)
  })

  it('đếm lời mời đang chờ', () => {
    const h = computeHeadcount(
      [
        member({ id: 'a', pending_invite: { id: 'i-1', expires_at: '2026-12-31T00:00:00Z' } }),
        member({ id: 'b' }),
      ],
      TODAY,
    )
    expect(h.pendingInvites).toBe(1)
  })

  it('tổ chức rỗng không ra NaN', () => {
    const h = computeHeadcount([], TODAY)
    expect(h).toMatchObject({ total: 0, active: 0, inactive: 0, leftCount: 0 })
  })
})

describe('inviteExpired', () => {
  const NOW = new Date('2026-08-02T12:00:00Z')

  it('quá hạn → true, còn hạn → false', () => {
    expect(inviteExpired({ id: 'i', expires_at: '2026-08-01T12:00:00Z' }, NOW)).toBe(true)
    expect(inviteExpired({ id: 'i', expires_at: '2026-08-03T12:00:00Z' }, NOW)).toBe(false)
  })

  it('đúng mốc chưa coi là hết hạn (`<` chứ không `<=`)', () => {
    expect(inviteExpired({ id: 'i', expires_at: '2026-08-02T12:00:00Z' }, NOW)).toBe(false)
  })
})

describe('computeOrgAlerts', () => {
  const TODAY_ORG = org()

  it('🔴 vai không quản lý người thì KHÔNG thấy cảnh báo nào', () => {
    for (const role of ['MEMBER', 'ACCOUNTANT'] as OrgRole[]) {
      expect(computeOrgAlerts([member()], org({ invite_enabled: false }), role)).toEqual([])
    }
  })

  it('tắt mời → cảnh báo', () => {
    const alerts = computeOrgAlerts([], org({ invite_enabled: false }), 'OWNER')
    expect(alerts).toContainEqual({ key: 'alertInviteOff' })
  })

  it('`invite_enabled` VẮNG không phải là tắt — `=== false` chứ không falsy', () => {
    // Backend chưa deploy / không trả field ⇒ không được báo động giả.
    // Danh sách có sẵn người kế nhiệm để cô lập đúng một cảnh báo đang xét.
    const healthy = [member({ id: 'a', role: 'OWNER' }), member({ id: 'b' })]
    expect(computeOrgAlerts(healthy, org(), 'OWNER')).toEqual([])
    expect(computeOrgAlerts(healthy, org({ invite_enabled: true }), 'OWNER')).toEqual([])
  })

  it('nhân sự chấm hộ chưa từng được mời — lý do #1 Owner tưởng đã thêm người xong', () => {
    const alerts = computeOrgAlerts(
      [
        member({ id: 'a', is_managed: true, has_account: false, pending_invite: null }),
        member({ id: 'b', is_managed: true, has_account: false, pending_invite: null }),
        // Đã mời rồi → không tính
        member({
          id: 'c',
          is_managed: true,
          has_account: false,
          pending_invite: { id: 'i', expires_at: '2026-12-31T00:00:00Z' },
        }),
      ],
      TODAY_ORG,
      'MANAGER',
    )
    expect(alerts).toContainEqual({ key: 'alertManagedNoInvite', count: 2 })
  })

  it('lời mời hết hạn được đếm riêng', () => {
    const alerts = computeOrgAlerts(
      [member({ pending_invite: { id: 'i', expires_at: '2020-01-01T00:00:00Z' } })],
      TODAY_ORG,
      'OWNER',
    )
    expect(alerts).toContainEqual({ key: 'alertInviteExpired', count: 1 })
  })

  it('không có người kế nhiệm: chỉ báo cho Chủ', () => {
    /*
     * ⚠️ Ca này **đã đổi 2026-08-03** cùng lúc cờ `orgV2Enabled()` bị xoá toàn dự án.
     *
     * Bản trước có thêm một trục: *"và chỉ khi có v2"* — lý do là endpoint chuyển quyền
     * Owner khi đó có thể chưa deploy, nên báo cũng không làm gì được. Cờ không còn, nên
     * chỉ còn **một** điều kiện: **vai trò**.
     */
    const noSuccessor = [member({ id: 'a', role: 'OWNER' })]
    const has = (role: OrgRole) =>
      computeOrgAlerts(noSuccessor, TODAY_ORG, role).some((a) => a.key === 'alertNoSuccessor')

    expect(has('OWNER')).toBe(true)
    // Quản lý không phải người chuyển quyền được → không phải cảnh báo của họ.
    expect(has('MANAGER')).toBe(false)
  })

  it('có người đủ điều kiện kế nhiệm → im lặng', () => {
    const alerts = computeOrgAlerts(
      [member({ id: 'a', role: 'OWNER' }), member({ id: 'b', has_account: true })],
      TODAY_ORG,
      'OWNER',
    )
    expect(alerts.some((a) => a.key === 'alertNoSuccessor')).toBe(false)
  })
})

describe('orgPayPeriodEndDay / orgStandardWorkDays', () => {
  it('vắng ngày chốt → 0 = tháng dương lịch (suy giảm đúng, không phải lỗi)', () => {
    expect(orgPayPeriodEndDay(membership())).toBe(0)
    expect(orgPayPeriodEndDay(membership({ pay_period_end_day: 25 }))).toBe(25)
  })

  it('vắng số ngày chuẩn → 26 = mặc định THẬT của sản phẩm (DB `NOT NULL DEFAULT 26`)', () => {
    expect(orgStandardWorkDays(membership())).toBe(26)
    expect(orgStandardWorkDays(membership({ standard_work_days: 24 }))).toBe(24)
  })

  /*
   * ⚠️ Docstring viết "⛔ Đừng để `0` lọt qua đây", nhưng `?? 26` chỉ chặn
   * `undefined`/`null` — `0` đi thẳng qua. Ghi lại hành vi **đang chạy**, không phải
   * hành vi mong muốn. Hậu quả nếu xảy ra: `monthlySalaryIncome` rơi vào nhánh lưới
   * an toàn `standardWorkDays <= 0` và trả **nguyên lương**, tức mọi ngày vắng không
   * trừ gì cả. Một CHECK ở DB đang chặn nguồn, nên đây là phòng dữ liệu lạ.
   */
  it('⚠️ `standard_work_days = 0` KHÔNG bị chặn ở hàm này', () => {
    expect(orgStandardWorkDays(membership({ standard_work_days: 0 }))).toBe(0)
  })
})

describe('isMonthlySalary', () => {
  it('vắng `salary_model` ⇒ khoán (mặc định), không phải lương tháng', () => {
    // Đảo chiều ở đây là "hôm bật tính năng, mọi kế toán và bảo vệ mất sạch lương".
    expect(isMonthlySalary({})).toBe(false)
    expect(isMonthlySalary({ salary_model: undefined })).toBe(false)
    expect(isMonthlySalary({ salary_model: 'PIECE_RATE' })).toBe(false)
    expect(isMonthlySalary({ salary_model: 'MONTHLY' })).toBe(true)
  })
})

describe('eligibleSuccessors — ai nhận được quyền Chủ (O29 REQ-2.1/3.1)', () => {
  /*
   * 🔴 Hàm này quyết định **câu chữ**, không chỉ một nút: có người nhận được ⇒ câu chặn
   * Chủ nêu *"chuyển quyền hoặc xóa tổ chức"*; không có ai ⇒ nêu **chỉ** xóa tổ chức.
   * Đếm sai theo chiều thừa là mời người dùng đi làm một việc bất khả thi — đúng cái bế
   * tắc T6 tồn tại để gỡ.
   */

  it('nhận: tài khoản thật, đang hoạt động, không phải Chủ', () => {
    const list = eligibleSuccessors([
      member({ id: 'a', has_account: true, status: 'ACTIVE', role: 'MEMBER' }),
      member({ id: 'b', has_account: true, status: 'ACTIVE', role: 'MANAGER' }),
      member({ id: 'c', has_account: true, status: 'ACTIVE', role: 'ACCOUNTANT' }),
    ])
    expect(list.map((m) => m.id)).toEqual(['a', 'b', 'c'])
  })

  it('loại: nhân sự KHÔNG tài khoản — tổ chức sẽ không ai đăng nhập được với quyền Chủ', () => {
    expect(eligibleSuccessors([member({ has_account: false, is_managed: true })])).toEqual([])
  })

  it('loại: đã ngưng hoạt động', () => {
    expect(eligibleSuccessors([member({ status: 'INACTIVE' })])).toEqual([])
  })

  it('loại: chính Chủ hiện tại — nếu không thì "còn 1 người nhận được" là nói về chính họ', () => {
    expect(eligibleSuccessors([member({ role: 'OWNER' })])).toEqual([])
  })

  it('dùng `has_account`, KHÔNG dùng `!is_managed`', () => {
    // Nhân sự managed **đã nhận tài khoản** qua luồng mời US-1.3: `is_managed` vẫn `true`
    // mà `has_account` đã `true`. Lọc bằng `!is_managed` loại oan đúng nhóm này.
    const invited = member({ is_managed: true, has_account: true, status: 'ACTIVE' })
    expect(eligibleSuccessors([invited])).toHaveLength(1)
  })

  it('tổ chức một mình Chủ ⇒ rỗng (ca bế tắc của REQ-2.1)', () => {
    expect(eligibleSuccessors([member({ id: 'own', role: 'OWNER' })])).toHaveLength(0)
  })
})

describe('nameConfirmationMatches — gõ lại tên tổ chức (O29 REQ-1.2)', () => {
  it('khớp thẳng', () => {
    expect(nameConfirmationMatches('Tổ chức A', 'Tổ chức A')).toBe(true)
  })

  it('🔴 NFD (macOS/iOS) khớp NFC — hai chuỗi HIỆN Y HỆT nhau', () => {
    /*
     * Nếu ca này đỏ thì bug không phải "báo sai lỗi": nút phá huỷ bị **khoá vĩnh viễn**,
     * người dùng gõ đúng cái tên họ đang nhìn thấy mà không có gì giải thích tại sao
     * không bấm được. Đúng lớp bug đã bắt được ở backend (T2).
     */
    const nfd = 'Tổ chức A'.normalize('NFD')
    const nfc = 'Tổ chức A'.normalize('NFC')
    expect(nfd === nfc).toBe(false) // chốt lại: chúng THẬT SỰ khác nhau ở mức byte
    expect(nameConfirmationMatches(nfd, nfc)).toBe(true)
    expect(nameConfirmationMatches(nfc, nfd)).toBe(true)
  })

  it('bỏ khoảng trắng đầu/cuối — dán từ clipboard hay kèm', () => {
    expect(nameConfirmationMatches('  Tổ chức A \n', 'Tổ chức A')).toBe(true)
  })

  it('🔴 PHÂN BIỆT chữ hoa/thường — backend cũng không hạ chữ', () => {
    // Không phân biệt là ma sát mất tác dụng: gõ gần đúng cũng xoá được tổ chức.
    expect(nameConfirmationMatches('tổ chức a', 'Tổ chức A')).toBe(false)
  })

  it('không khớp thì là không khớp', () => {
    expect(nameConfirmationMatches('Tổ chức B', 'Tổ chức A')).toBe(false)
    expect(nameConfirmationMatches('', 'Tổ chức A')).toBe(false)
    expect(nameConfirmationMatches('Tổ chức', 'Tổ chức A')).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// hasLimitedScope — O12 REQ-5, REQ-6.1
// ---------------------------------------------------------------------------

describe('hasLimitedScope', () => {
  /*
   * 🔴 CA QUAN TRỌNG NHẤT CỦA CẢ SPEC.
   *
   * Backend chống lỗi này bằng kiểu; web nhận mảng JSON nên **test này là lớp chống
   * duy nhất**. Hiểu ngược ("không có phạm vi = không thấy gì") sẽ ẩn sạch giao diện
   * của gần như mọi Quản lý đang chạy, ngay hôm bật tính năng.
   */
  it('🔴 MANAGER với mảng RỖNG -> false (vắng phạm vi = TOÀN tổ chức)', () => {
    expect(hasLimitedScope('MANAGER', [])).toBe(false)
  })

  it('MANAGER có phạm vi -> true', () => {
    expect(hasLimitedScope('MANAGER', ['wp-1'])).toBe(true)
    expect(hasLimitedScope('MANAGER', ['wp-1', 'wp-2'])).toBe(true)
  })

  /*
   * REQ-5 — Chủ và Kế toán **luôn** toàn tổ chức, kể cả khi bảng còn hàng cũ (ví dụ
   * một Quản lý có phạm vi rồi bị hạ vai). Gương của luật 1 phía backend, chạy TRƯỚC
   * khi nhìn dữ liệu.
   */
  it.each<OrgRole>(['OWNER', 'ACCOUNTANT', 'MEMBER'])(
    '%s -> false kể cả khi còn hàng phạm vi cũ',
    (role) => {
      expect(hasLimitedScope(role, [])).toBe(false)
      expect(hasLimitedScope(role, ['wp-1', 'wp-2'])).toBe(false)
    },
  )
})

/*
 * `BUSINESS_TYPES` — ../../specs/org_business_type/ REQ-2.
 *
 * Khoá lại **thứ tự**, không chỉ nội dung. Thứ tự ở đây là thứ tự hiển thị trên
 * cả app lẫn web, và `'OTHER'` cuối là luật nghiệp vụ: ô hứng đặt giữa danh sách
 * thì người dùng dừng lại ở đó thay vì đọc tiếp — dữ liệu thu về sẽ dồn vào
 * "Khác" mà không ai biết vì sao.
 */
describe('BUSINESS_TYPES', () => {
  it('đúng 8 loại hình', () => {
    expect(BUSINESS_TYPES).toHaveLength(8)
  })

  it("'OTHER' đứng cuối", () => {
    expect(BUSINESS_TYPES[BUSINESS_TYPES.length - 1]).toBe('OTHER')
  })

  it('không có giá trị trùng', () => {
    expect(new Set(BUSINESS_TYPES).size).toBe(BUSINESS_TYPES.length)
  })

  // CAFE tách riêng khỏi RESTAURANT có chủ đích (REQ-2.1) — đây đúng là ví dụ
  // chủ dự án nêu ("Coffee"). Gộp lại là mất đúng thông tin trục này sinh ra để thu.
  it('CAFE và RESTAURANT là hai loại hình riêng', () => {
    expect(BUSINESS_TYPES).toContain('CAFE')
    expect(BUSINESS_TYPES).toContain('RESTAURANT')
  })

  // Hai phân khúc đã chốt ở _chien-luoc.md phải có mặt đủ, nếu không trục này
  // không trả lời được câu hỏi nó tồn tại để trả lời.
  it('phủ cả PK1 và PK2', () => {
    expect(BUSINESS_TYPES).toEqual(
      expect.arrayContaining(['CONSTRUCTION', 'TRANSPORT', 'RESTAURANT', 'CAFE', 'RETAIL']),
    )
  })
})
