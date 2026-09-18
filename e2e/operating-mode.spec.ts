import { test, expect, type Browser, type Page } from '@playwright/test'
import {
  loadOrgFixture,
  restoreOrg,
  setSwitches,
  signIn,
  api,
  sql,
  type OrgFixture,
} from './fixtures'

/**
 * **Chế độ vận hành** — `../../specs/org_operating_mode/` T12.
 *
 * Ba công tắc độc lập (`self_clock` · `proxy_clock` · `onsite_clock`), không phải một
 * enum A/B. Ca ở đây kiểm đúng ba thứ mà lớp kiểm khác không thấy:
 *
 * 1. Tắt **tự chấm** ⇒ thẻ Vào/Tan ca biến mất khỏi `/entries`.
 * 2. Tắt **chấm hộ** ⇒ ô TẠO của người khác biến mất, nhưng **hàng đã có bản ghi vẫn
 *    sửa/xoá được** (REQ-14 cố ý giữ hai đường đó).
 * 3. Tắt **cả ba** ⇒ server chặn bằng `ORG_064`, và câu tiếng Việt phải tới được màn
 *    hình — không phải "Đã có lỗi xảy ra".
 *
 * ⚠️ File này đổi cấu hình của một tổ chức thật. `afterAll` trả lại nguyên trạng.
 */

let fx: OrgFixture

test.beforeAll(() => {
  fx = loadOrgFixture()
})

test.afterAll(async () => {
  await restoreOrg(fx)
})

async function openAs(browser: Browser, url: string): Promise<Page> {
  const context = await browser.newContext({ locale: 'vi-VN' })
  await signIn(context, fx)
  const page = await context.newPage()
  await page.goto(url)
  return page
}

/**
 * Thẻ Vào/Tan ca. Tiêu đề của nó là **`aria-label` của một `region`**, không phải chữ
 * trên màn — `getByText` không thấy nó.
 */
const clockCard = (page: Page) => page.getByRole('region', { name: 'Chấm giờ vào – ra' })

test('tắt tự chấm công → thẻ Vào/Tan ca biến mất khỏi Chấm công', async ({ browser }) => {
  setSwitches(fx, { self: true })
  const on = await openAs(browser, '/entries')
  await expect(clockCard(on)).toBeVisible()
  await on.context().close()

  setSwitches(fx, { self: false })
  const off = await openAs(browser, '/entries')
  await expect(clockCard(off)).toHaveCount(0)
  // Trang vẫn dùng được — tắt tự chấm KHÔNG phải khoá cả màn.
  await expect(off.getByRole('heading', { level: 1 })).toBeVisible()
  await off.context().close()
})

/**
 * Ô chọn loại công của **hàng chấm công** (`OrgEntryRowForm`).
 *
 * ⚠️ `exact: true` là bắt buộc: `getByLabel` khớp **chuỗi con, không phân biệt hoa
 * thường**, nên chuỗi trần còn vớ luôn ô *"Chọn ca / loại công"* của thẻ Vào/Tan ca —
 * và phép đếm bên dưới sẽ đo lẫn hai thứ khác nhau.
 */
const rowWorkTypeSelects = (page: Page) => page.getByLabel('Loại công', { exact: true })

test('tắt chấm công hộ → mất ô TẠO, nhưng hàng đã có bản ghi vẫn sửa/xoá được', async ({
  browser,
}) => {
  /*
   * 🔴 Ngày xem phải là ngày **đã có bản ghi của người khác** — đó là điều kiện để vế
   * thứ hai của REQ-14 (sửa/xoá vẫn chạy) có gì để kiểm. Lấy từ DB chứ không viết cứng:
   * một ca kiểm neo vào "hôm nay" sẽ âm thầm chạy trên trang rỗng kể từ ngày mai, và
   * **vẫn xanh** vì phần lớn phép so là "ít hơn".
   */
  // `entries.date` là **chuỗi** `yyyy-MM-dd` (quy ước xuyên repo), không phải kiểu DATE.
  const [row] = sql<{ date: string }>(
    `SELECT date
       FROM entries
      WHERE organization_id = $1 AND deleted_at IS NULL AND member_id <> $2
      ORDER BY date DESC
      LIMIT 1`,
    [fx.organizationId, fx.ownerMemberId],
  )
  expect(row, 'cần ít nhất một bản ghi công của người KHÁC để ca này có nghĩa').toBeTruthy()
  const url = `/entries?date=${row.date}`

  setSwitches(fx, { self: true, proxy: true })
  const on = await openAs(browser, url)
  const formsWhenOn = await rowWorkTypeSelects(on).count()
  expect(formsWhenOn, 'cần tổ chức có ≥2 nhân sự để ca này có nghĩa').toBeGreaterThan(1)
  await on.context().close()

  setSwitches(fx, { proxy: false })
  const off = await openAs(browser, url)
  expect(
    await rowWorkTypeSelects(off).count(),
    'ô TẠO của người khác phải biến mất',
  ).toBeLessThan(formsWhenOn)
  // Vế thứ hai của REQ-14: hai đường này cố ý KHÔNG bị khoá theo.
  await expect(
    off.getByRole('button', { name: 'Xoá', exact: true }).first(),
    'hàng đã có bản ghi vẫn phải xoá được',
  ).toBeVisible()
  await off.context().close()
})

test('tắt nốt công tắc cuối → đúng câu ORG_064 trên màn hình', async ({ browser }) => {
  /*
   * Dựng thế: hai đường đã tắt, chỉ còn "chấm công tại điểm". Bấm tắt nốt nó là chạm
   * đúng guard REQ-13 — tổ chức không còn cách nào ghi công.
   */
  setSwitches(fx, { self: false, proxy: false, onsite: true })

  const page = await openAs(browser, '/org')
  await page.getByRole('button', { name: 'Cài đặt tổ chức' }).click()

  const onsite = page.getByLabel('Cho chấm công tại điểm (mã QR / thiết bị chung)')
  await expect(onsite).toBeChecked()
  /*
   * `.click()` chứ không `.uncheck()`: công tắc là **controlled**, nó chỉ đổi hình sau
   * khi server đồng ý. Server từ chối ⇒ ô vẫn tick ⇒ `.uncheck()` báo *"clicking did not
   * change its state"* và ta mất luôn phép kiểm thật ở dưới.
   */
  await onsite.click()

  // 🔴 Câu này chỉ hiện đúng nếu `ORG_064` nằm trong `KNOWN_ERROR_CODES` của web.
  // ⚠️ `p[role="alert"]`, không phải vai trần — xem ghi chú ở `org-qr.spec.ts`.
  await expect(page.locator('p[role="alert"]')).toContainText(
    'Phải bật ít nhất một cách ghi công cho tổ chức',
  )
  // Và công tắc phải quay lại BẬT: server từ chối thì trạng thái không được đổi.
  await page.reload()
  await page.getByRole('button', { name: 'Cài đặt tổ chức' }).click()
  await expect(page.getByLabel('Cho chấm công tại điểm (mã QR / thiết bị chung)')).toBeChecked()

  await page.context().close()
})

test('đổi chế độ mã QR để lại vết trong nhật ký hoạt động, bằng tiếng Việt', async ({
  browser,
}) => {
  /*
   * Đổi qua API THẬT (không phải SQL): nhật ký chỉ được ghi trên đường `PATCH
   * /organizations`, và chính cái vết đó là thứ ca này kiểm.
   */
  const before = fx.initial.qr_mode === 'static' ? 'rotating' : 'static'
  expect((await api(fx.token, 'PATCH', '/organizations', { qr_mode: before })).status).toBe(200)

  const page = await openAs(browser, '/activity')
  // Nhãn cột và giá trị đều phải là chữ người đọc được, không phải `qr_mode`/`static`.
  await expect(page.getByText('Chế độ mã QR').first()).toBeVisible()
  await expect(page.getByText(/Mã cố định|Mã làm mới liên tục/).first()).toBeVisible()
  await expect(page.getByText('qr_mode')).toHaveCount(0)

  await page.context().close()
})

/**
 * **Mốc neo cho deep link từ app** — `../../specs/app_web_bridge/` REQ-4, T18.
 *
 * 🔴 Ca này tồn tại vì mốc neo sai **thất bại im lặng**: trình duyệt gặp
 * `#khong-ton-tai` thì không làm gì cả — không lỗi, không log, không test nào đỏ.
 * App vẫn mở đúng trang, chỉ là không cuộn tới đâu. Ba dòng dưới đây là thứ
 * **duy nhất** bắt được việc ai đó đổi tên `id` sau này.
 *
 * ⚠️ Ba chuỗi này là **hợp đồng với app** (`so_cham_cong_app/lib/core/config/
 * web_only_surfaces.dart`). Đổi ở đây phải đổi cả bên đó.
 */
test('mốc neo deep link còn nguyên trên /org', async ({ browser }) => {
  const page = await openAs(browser, '/org')

  for (const id of ['org-profile', 'operating-mode', 'qr-mode']) {
    await expect(page.locator(`#${id}`), `thiếu mốc neo #${id}`).toHaveCount(1)
  }

  await page.context().close()
})
