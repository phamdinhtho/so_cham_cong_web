import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import type { OrgRole } from './org'
import { BUSINESS_TYPES, canSeeMoney } from './org'
import type { OrgWorkplace } from './org-workplaces'
import {
  activeOrgWorkplaces,
  BRANCH_LABEL_KEY,
  branchLabelKey,
  canReadOrgWorkplaces,
  canWriteOrgWorkplaces,
  filterEntriesByWorkplace,
  hasBranches,
  sortOrgWorkplaces,
  workplaceFilterOptions,
  workTypesForBranch,
} from './org-workplaces'

/**
 * Test cho `org-workplaces.ts` — **trục công trình cấp tổ chức** (O12,
 * `specs/org_workplaces/` W2).
 *
 * Theo ADR 005: mỗi chỗ docstring viết 🔴 *"đừng làm X"* phải có một ca **chứng minh X
 * sai**. Ca đáng giá nhất ở đây là `canReadOrgWorkplaces('MANAGER') === true` — hàm
 * quyền **đầu tiên** của tổ chức mà Quản lý được `true`.
 */

const ALL_ROLES: OrgRole[] = ['OWNER', 'MANAGER', 'ACCOUNTANT', 'MEMBER']

const workplace = (over: Partial<OrgWorkplace> = {}): OrgWorkplace => ({
  id: 'wp-1',
  user_id: null,
  organization_id: 'org-1',
  name: 'Công trình Nguyễn Trãi',
  color_value: 0xff0000ff,
  note: null,
  is_archived: false,
  sort_order: 0,
  ...over,
})

describe('quyền', () => {
  it('🔴 MỌI vai ĐỌC được — kể cả Quản lý', () => {
    for (const role of ALL_ROLES) {
      expect(canReadOrgWorkplaces(role), role).toBe(true)
    }
  })

  it('🔴 KHÁC `canSeeMoney` — đây là chỗ hai hàm PHẢI rẽ đôi', () => {
    /*
     * Tên công trình không phải trường tiền, và Quản lý *cần* nó để chấm công đúng ngữ
     * cảnh. Ai "dọn cho gọn" bằng `canSeeMoney` sẽ ẩn oan cả khối khỏi đúng người dùng
     * nó nhiều nhất — backend vẫn trả 200 nên không có gì kêu.
     *
     * Ca này cố ý assert sự KHÁC BIỆT, không phải giá trị: nó đỏ ngay khi ai đó thay
     * thân hàm bằng `canSeeMoney(role)`.
     */
    expect(canReadOrgWorkplaces('MANAGER')).toBe(true)
    expect(canSeeMoney('MANAGER')).toBe(false)
    expect(canReadOrgWorkplaces('MANAGER')).not.toBe(canSeeMoney('MANAGER'))
  })

  it('ghi: CHỈ Chủ — Kế toán thấy đủ tiền nhưng không sửa danh mục', () => {
    expect(canWriteOrgWorkplaces('OWNER')).toBe(true)
    for (const role of ['MANAGER', 'ACCOUNTANT', 'MEMBER'] as OrgRole[]) {
      expect(canWriteOrgWorkplaces(role), role).toBe(false)
    }
  })
})

describe('sortOrgWorkplaces', () => {
  it('đang hoạt động trước, đã lưu trữ xuống cuối; trong nhóm theo `sort_order`', () => {
    const items = [
      workplace({ id: 'c', sort_order: 1, is_archived: true }),
      workplace({ id: 'a', sort_order: 2 }),
      workplace({ id: 'b', sort_order: 0 }),
    ]
    expect(sortOrgWorkplaces(items).map((w) => w.id)).toEqual(['b', 'a', 'c'])
  })

  it('🔴 KHÔNG sửa mảng gốc', () => {
    // `Array.prototype.sort` sửa tại chỗ — sort thẳng props là sửa dữ liệu của Server
    // Component, và React sẽ không thấy thay đổi ở lần render sau.
    const items = [workplace({ id: 'a', sort_order: 2 }), workplace({ id: 'b', sort_order: 0 })]
    sortOrgWorkplaces(items)
    expect(items.map((w) => w.id)).toEqual(['a', 'b'])
  })
})

describe('activeOrgWorkplaces', () => {
  it('bỏ hàng đã lưu trữ — dùng cho ô CHỌN khi chấm công', () => {
    const items = [workplace({ id: 'a' }), workplace({ id: 'b', is_archived: true })]
    expect(activeOrgWorkplaces(items).map((w) => w.id)).toEqual(['a'])
  })
})

describe('workplaceFilterOptions', () => {
  const wps = [
    workplace({ id: 'wp-a', name: 'A', sort_order: 0 }),
    workplace({ id: 'wp-b', name: 'B', sort_order: 1 }),
  ]

  it('🔴 nhóm "chưa gán" là option RIÊNG, khoá `null`, KHÔNG phải `\'\'`', () => {
    /*
     * Với OQ-3 đã chốt (không bắt buộc chọn công trình), nhóm này là nhóm ĐÔNG NHẤT
     * trong nhiều tháng đầu — mọi bản ghi tạo trước spec này đều nằm đó. Gộp nó đi là
     * làm phần lớn dữ liệu biến mất khỏi màn hình đã lọc.
     */
    const options = workplaceFilterOptions(wps, [
      { workplace_id: 'wp-a' },
      { workplace_id: null },
      { workplace_id: null },
    ])
    const unassigned = options.find((o) => o.workplaceId === null)
    expect(unassigned).toBeDefined()
    expect(unassigned?.count).toBe(2)
    expect(unassigned?.workplace).toBeNull()
    // Chuỗi rỗng là một id hợp lệ về mặt kiểu — dùng nó làm sentinel là trộn "chưa gán"
    // với một id thật.
    expect(options.some((o) => (o.workplaceId as unknown) === '')).toBe(false)
  })

  it('KHÔNG hiện nhóm "chưa gán" khi mọi bản ghi đều đã gán', () => {
    const options = workplaceFilterOptions(wps, [{ workplace_id: 'wp-a' }])
    expect(options.some((o) => o.workplaceId === null)).toBe(false)
  })

  it('đếm đúng, và công trình chưa có bản ghi vẫn hiện với count 0', () => {
    const options = workplaceFilterOptions(wps, [
      { workplace_id: 'wp-a' },
      { workplace_id: 'wp-a' },
    ])
    expect(options.find((o) => o.workplaceId === 'wp-a')?.count).toBe(2)
    expect(options.find((o) => o.workplaceId === 'wp-b')?.count).toBe(0)
  })

  it('🔴 GIỮ công trình đã lưu trữ — khác `activeOrgWorkplaces`', () => {
    // Bản ghi công cũ vẫn trỏ tới chúng, và bộ lọc là chỗ người dùng đi tìm chính
    // những thứ đã đóng.
    const withArchived = [...wps, workplace({ id: 'wp-old', is_archived: true, sort_order: 9 })]
    const options = workplaceFilterOptions(withArchived, [{ workplace_id: 'wp-old' }])
    expect(options.some((o) => o.workplaceId === 'wp-old')).toBe(true)
  })

  it('`undefined` (field vắng) gom về cùng nhóm với `null`', () => {
    const options = workplaceFilterOptions(wps, [
      { workplace_id: null },
      { workplace_id: undefined as unknown as null },
    ])
    expect(options.find((o) => o.workplaceId === null)?.count).toBe(2)
  })

  it('tổ chức chưa có công trình nào → mảng rỗng (REQ-4: không render bộ lọc)', () => {
    expect(workplaceFilterOptions([], [])).toEqual([])
  })
})

describe('filterEntriesByWorkplace', () => {
  const entries = [
    { id: 'e1', workplace_id: 'wp-a' },
    { id: 'e2', workplace_id: null },
    { id: 'e3', workplace_id: 'wp-b' },
  ]

  it('🔴 BA trạng thái: `undefined` = tất cả, `null` = chưa gán, id = công trình đó', () => {
    // Gộp "tất cả" với "chưa gán" thì chọn nhóm chưa gán sẽ hiện TOÀN BỘ bảng — sai một
    // cách trông rất giống đúng.
    expect(filterEntriesByWorkplace(entries, undefined)).toHaveLength(3)
    expect(filterEntriesByWorkplace(entries, null).map((e) => e.id)).toEqual(['e2'])
    expect(filterEntriesByWorkplace(entries, 'wp-a').map((e) => e.id)).toEqual(['e1'])
  })

  it('không sửa mảng gốc khi trả "tất cả"', () => {
    const out = filterEntriesByWorkplace(entries, undefined)
    expect(out).not.toBe(entries)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// org_branches (O35) — chieu chi nhanh
// ─────────────────────────────────────────────────────────────────────────────

function messages(locale: 'vi' | 'en'): Record<string, string> {
  const p = join(process.cwd(), 'src', 'messages', `${locale}.json`)
  const json = JSON.parse(readFileSync(p, 'utf8')) as {
    orgWorkplace?: Record<string, string>
  }
  return json.orgWorkplace ?? {}
}

describe('BRANCH_LABEL_KEY — REQ-1, và là phần bù cho check:messages', () => {
  it('mọi BusinessType có một khoá nhãn', () => {
    for (const type of BUSINESS_TYPES) {
      expect(BRANCH_LABEL_KEY[type], type).toBeTruthy()
    }
    // Không nhiều hơn 8: thêm khoá cho một loại hình không tồn tại là rác im lặng.
    expect(Object.keys(BRANCH_LABEL_KEY).sort()).toEqual([...BUSINESS_TYPES].sort())
  })

  it('mọi khoá nhãn CÓ MẶT ở cả vi.json và en.json', () => {
    const vi = messages('vi')
    const en = messages('en')
    for (const type of BUSINESS_TYPES) {
      const key = BRANCH_LABEL_KEY[type]
      expect(vi[key], `vi thiếu orgWorkplace.${key} (${type})`).toBeTruthy()
      expect(en[key], `en thiếu orgWorkplace.${key} (${type})`).toBeTruthy()
    }
  })

  it('4 nhóm có địa điểm cố định đọc là "Chi nhánh"; xây dựng/xưởng/vận tải riêng', () => {
    expect(BRANCH_LABEL_KEY.CAFE).toBe('labelBranch')
    expect(BRANCH_LABEL_KEY.RESTAURANT).toBe('labelBranch')
    expect(BRANCH_LABEL_KEY.RETAIL).toBe('labelBranch')
    expect(BRANCH_LABEL_KEY.SERVICE).toBe('labelBranch')
    expect(BRANCH_LABEL_KEY.CONSTRUCTION).toBe('labelSite')
    expect(BRANCH_LABEL_KEY.MANUFACTURING).toBe('labelWorkshop')
    expect(BRANCH_LABEL_KEY.TRANSPORT).toBe('labelDepot')
    expect(BRANCH_LABEL_KEY.OTHER).toBe('labelNeutral')
  })

  it('null và undefined → nhãn trung tính, KHÔNG suy thành OTHER', () => {
    // `null` = tổ chức tạo trước O32 · `undefined` = backend chưa deploy O32.
    // Luật của `src/lib/org.ts`: đừng viết `?? 'OTHER'` ở bất kỳ đâu.
    expect(branchLabelKey(null)).toBe('labelNeutral')
    expect(branchLabelKey(undefined)).toBe('labelNeutral')
    expect(branchLabelKey('CAFE')).toBe('labelBranch')
  })
})

describe('hasBranches — REQ-2', () => {
  it('0 và 1 chi nhánh → false (ẩn hoàn toàn chiều chi nhánh)', () => {
    expect(hasBranches([])).toBe(false)
    expect(hasBranches([workplace()])).toBe(false)
  })

  it('2 chi nhánh chưa lưu trữ → true', () => {
    expect(hasBranches([workplace({ id: 'a' }), workplace({ id: 'b' })])).toBe(true)
  })

  it('🔴 2 chi nhánh mà 1 đã lưu trữ → false: doanh nghiệp đang vận hành MỘT điểm', () => {
    expect(hasBranches([workplace({ id: 'a' }), workplace({ id: 'b', is_archived: true })])).toBe(false)
  })

  it('điều kiện cũ `length > 0` đã vi phạm REQ-2 — ca này khoá lại', () => {
    const one = [workplace()]
    expect(one.length > 0).toBe(true) // hành vi cũ
    expect(hasBranches(one)).toBe(false) // hành vi đúng
  })
})

describe('workTypesForBranch — REQ-4.1, REQ-4.2', () => {
  const types = [{ id: 'wt1' }, { id: 'wt2' }, { id: 'wt3' }]

  it('REQ-4.2: chi nhánh chưa cấu hình → KHÔNG lọc (mọi ca áp dụng)', () => {
    expect(workTypesForBranch(types, workplace())).toHaveLength(3)
    expect(workTypesForBranch(types, workplace({ work_type_ids: [] }))).toHaveLength(3)
    expect(workTypesForBranch(types, null)).toHaveLength(3)
    expect(workTypesForBranch(types, undefined)).toHaveLength(3)
  })

  it('có cấu hình → chỉ ca đã áp', () => {
    const got = workTypesForBranch(types, workplace({ work_type_ids: ['wt1', 'wt3'] }))
    expect(got.map((w) => w.id)).toEqual(['wt1', 'wt3'])
  })

  it('🔴 lọc ra RỖNG → bỏ lọc, hiện đủ. Cấu hình sai không được chặn ghi công', () => {
    // Ca thật: Chủ áp một ca rồi lưu trữ chính ca đó, nên `work_type_ids` trỏ tới thứ
    // không còn trong danh sách. Trả rỗng ở đây là nhân viên không chấm được công.
    const got = workTypesForBranch(types, workplace({ work_type_ids: ['da-luu-tru'] }))
    expect(got).toHaveLength(3)
  })

  it('trả mảng MỚI, không sửa tại chỗ', () => {
    const got = workTypesForBranch(types, workplace())
    expect(got).not.toBe(types)
  })
})
