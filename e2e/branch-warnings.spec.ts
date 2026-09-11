import { test, expect } from '@playwright/test'
import { loadOrgFixture, signIn, sql, type OrgFixture } from './fixtures'

/**
 * `org_branches` T30 (đợt 2) — hai cảnh báo mới, và **cả hai ca đều là ca PHỦ ĐỊNH**.
 *
 * 🔴 Đúng loại lỗi mà 5 lệnh verify kia mù: `typecheck` không phân biệt được `undefined`
 * với `false`, và `!x` vs `=== false` đều biên dịch sạch. Thứ tách chúng ra là chạy thật
 * rồi nhìn xem có dải cảnh báo nào hiện lên không.
 */

let fx: OrgFixture

test.beforeAll(() => {
  fx = loadOrgFixture()
})

test('tổ chức 1 chi nhánh → REQ-15 KHÔNG hiện, và chữ "chi nhánh" không rò ra', async ({
  browser,
}) => {
  const branches = sql<{ n: string }>(
    `SELECT COUNT(*) AS n FROM workplaces
      WHERE organization_id = $1 AND is_delete = false AND is_archived = false`,
    [fx.organizationId],
  )
  const count = Number(branches[0]?.n ?? 0)
  // Ca này chỉ có nghĩa với tổ chức dưới 2 chi nhánh — nói thẳng ra thay vì xanh giả.
  expect(count, 'fixture phải là tổ chức dưới 2 chi nhánh để ca này có nghĩa').toBeLessThan(2)

  const context = await browser.newContext({ locale: 'vi-VN' })
  await signIn(context, fx)
  const page = await context.newPage()
  await page.goto('/org')

  /*
   * REQ-2: dưới 2 chi nhánh thì **ẩn hoàn toàn** chiều chi nhánh. Dải cảnh báo REQ-15
   * đi qua `hasBranches()` nên nó phải im — kể cả khi có quản lý chưa gán phạm vi.
   */
  await expect(page.getByText(/đang xem được toàn bộ doanh nghiệp/)).toHaveCount(0)

  await context.close()
})

test('backend chưa trả has_manager_scope → vẫn KHÔNG có cảnh báo (undefined ≠ false)', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'vi-VN' })
  await signIn(context, fx)
  const page = await context.newPage()

  /*
   * 🔴 Giả lập backend CŨ: chặn response của danh sách nhân sự và gỡ trường đi.
   *
   * Đây là ca mà `!x` và `=== false` cho hai kết quả khác nhau — `!undefined` là `true`,
   * tức dùng `!x` sẽ hiện cảnh báo cho **mọi** tổ chức ngay hôm deploy web trước backend.
   * Web repo này deploy **độc lập** với backend nên đó là ca có thật, không phải giả định.
   */
  await page.route('**/organizations/members*', async (route) => {
    const response = await route.fetch()
    const body = await response.json().catch(() => null)
    if (body?.data && Array.isArray(body.data)) {
      for (const m of body.data) delete m.has_manager_scope
    }
    await route.fulfill({ response, json: body ?? undefined })
  })

  await page.goto('/org')
  await expect(page.getByText(/đang xem được toàn bộ doanh nghiệp/)).toHaveCount(0)

  await context.close()
})
