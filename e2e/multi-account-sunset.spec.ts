import fs from 'node:fs'
import path from 'node:path'
import { test, expect, type BrowserContext } from '@playwright/test'
import { sql, tokenFor } from './fixtures'

/**
 * `org_operating_mode` đợt 4 — T39 (REQ-22→24): tạm ngừng doanh nghiệp nhiều tài khoản.
 *
 * CHỈ ĐỌC — không đổi gì trong DB. Cần backend chạy với `ORG_MULTI_ACCOUNT_SUNSET_ON` đã
 * đặt (E2E_API_BASE) và nhóm `quan-coffee` trên UAT: `cf_owner` (Chủ, có 4 tài khoản
 * khác) + `cf_manager`.
 */

const WEB = new URL(process.env.E2E_WEB_BASE ?? 'http://localhost:3000')

type Account = { user_id: string; tv: number; org_id: string }

function account(userName: string, role: string): Account {
  const [row] = sql<Account>(
    `SELECT u.id AS user_id, u.token_version AS tv, m.organization_id AS org_id
       FROM users u
       JOIN organization_members m ON m.user_id = u.id AND m.deleted_at IS NULL
      WHERE u.user_name = $1 AND m.role = $2
      LIMIT 1`,
    [userName, role],
  )
  if (!row) throw new Error(`⛔ Không thấy ${userName} (${role}) — gieo nhóm quan-coffee trước.`)
  return row
}

async function signInAs(context: BrowserContext, a: Account) {
  await context.addCookies([
    { name: 'access_token', value: tokenFor(a.user_id, a.tv), domain: WEB.hostname, path: '/' },
    { name: 'scc_mode', value: 'org', domain: WEB.hostname, path: '/' },
    { name: 'scc_org_id', value: a.org_id, domain: WEB.hostname, path: '/' },
  ])
}

const vi = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'src/messages/vi.json'), 'utf8'),
)
const sunset = vi.org.sunset

test.describe('Chủ của tổ chức nhiều tài khoản', () => {
  test.beforeEach(async ({ context }) => signInAs(context, account('cf_owner', 'OWNER')))

  test('thấy dải đếm ngược trên /org và /entries, mở được chi tiết', async ({ page }) => {
    await page.goto('/vi/org')
    await expect(page.getByText(sunset.title)).toBeVisible()
    await page.getByText(sunset.details).click()
    await expect(page.getByText(sunset.todo)).toBeVisible()

    await page.goto('/vi/entries')
    await expect(page.getByText(sunset.title)).toBeVisible()
  })

  test('không còn tab Mời người', async ({ page }) => {
    await page.goto('/vi/org')
    await expect(page.getByRole('button', { name: vi.org.inviteTitle })).toHaveCount(0)
  })
})

test('Quản lý không thấy dải đếm ngược và không có tab Mời (REQ-22.2)', async ({ context, page }) => {
  await signInAs(context, account('cf_manager', 'MANAGER'))
  await page.goto('/vi/org')
  await expect(page.getByRole('heading').first()).toBeVisible()
  await expect(page.getByText(sunset.title)).toHaveCount(0)
  await expect(page.getByRole('button', { name: vi.org.inviteTitle })).toHaveCount(0)
})

test('trang chủ và /guide không còn mời người vào / bước tự chấm (REQ-24)', async ({ page }) => {
  await page.goto('/vi')
  await expect(page.getByText(vi.home.business.lead)).toBeVisible()
  await expect(page.getByText('mời người vào bằng mã')).toHaveCount(0)

  await page.goto('/vi/guide')
  await expect(page.getByText('Mười bốn bước')).toBeVisible()
  await expect(page.getByText('Bước 14', { exact: false }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nhân viên tự chấm công' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Duyệt công' })).toHaveCount(0)
})
