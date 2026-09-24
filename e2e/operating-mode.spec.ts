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
  /*
   * REQ-15 (T11) — tắt một đường ĐANG BẬT thì web hỏi trước bằng
   * `window.confirm` nếu tổ chức còn bản ghi chờ duyệt (fixture này có, thật
   * trên UAT). Playwright **mặc định huỷ** hộp thoại chưa được lắng nghe —
   * không `accept()` thì cú tắt không bao giờ tới được server, và test dưới
   * không bao giờ thấy `ORG_064`.
   */
  page.on('dialog', (dialog) => dialog.accept())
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

/**
 * **REQ-15 (T11) — hỏi trước khi tắt nếu còn bản ghi chờ duyệt.**
 *
 * Khác ba ca trên: chúng đổi công tắc thẳng qua SQL rồi mới mở trang, nên
 * không đi qua đường UI phát sinh hộp thoại. Ca này bấm THẬT trên UI để đúng
 * là đường REQ-15 muốn kiểm.
 */
test('tắt một công tắc đang bật, còn bản ghi chờ duyệt → hỏi trước, đúng số; huỷ thì không đổi gì', async ({
  browser,
}) => {
  const [{ pending }] = sql<{ pending: string }>(
    `SELECT count(*)::text AS pending
       FROM entries
      WHERE organization_id = $1 AND status = 'pending' AND deleted_at IS NULL`,
    [fx.organizationId],
  )
  const pendingCount = Number(pending)
  expect(pendingCount, 'cần tổ chức có bản ghi chờ duyệt để ca này có nghĩa').toBeGreaterThan(0)

  setSwitches(fx, { self: true, proxy: true })

  const page = await openAs(browser, '/org')
  let dialogMessage = ''
  page.on('dialog', (dialog) => {
    dialogMessage = dialog.message()
    // Huỷ trước — vế "giữ nguyên nếu huỷ" chỉ có nghĩa nếu ca này THẬT SỰ huỷ.
    void dialog.dismiss()
  })
  await page.getByRole('button', { name: 'Cài đặt tổ chức' }).click()

  const self = page.getByLabel('Cho nhân viên tự chấm công')
  await expect(self).toBeChecked()
  await self.click()

  await expect
    .poll(() => dialogMessage, { message: 'hộp thoại REQ-15 phải hiện ra' })
    .not.toBe('')
  expect(dialogMessage, 'câu hỏi phải có đúng số bản ghi chờ duyệt').toContain(String(pendingCount))

  // Huỷ ⇒ KHÔNG gọi PATCH — công tắc giữ nguyên BẬT sau khi tải lại trang.
  await page.reload()
  await page.getByRole('button', { name: 'Cài đặt tổ chức' }).click()
  await expect(page.getByLabel('Cho nhân viên tự chấm công')).toBeChecked()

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
 * **Công tắc thứ tư — "Chủ tự chấm công cho mình"** (đợt 3, T22, REQ-16/17).
 *
 * 🔴 Khác luật với ba công tắc trên: cột `owner_self_clock_enabled` KHÔNG tham
 * gia tổ hợp preset A/B/Tuỳ chỉnh, và KHÔNG tính vào luật "không tắt cả ba"
 * (`ORG_064`) — ca dưới đây kiểm đúng tính ĐỘC LẬP đó, không lặp lại các ca
 * đã có cho ba công tắc gốc.
 *
 * ⚪ Không có ca "ẩn với vai Quản lý/Kế toán" ở đây: khối này nằm TRONG section
 * cài đặt tổ chức vốn đã ẩn hoàn toàn với hai vai đó (`{owner && settingsOpen}`
 * ở `OrgPanel.tsx`) — thêm một ca Playwright riêng chỉ lặp lại đúng cái gate đó,
 * không kiểm thêm gì của tính năng này.
 */
test('bật "Chủ tự chấm công cho mình" → lưu độc lập, để lại vết tiếng Việt', async ({
  browser,
}) => {
  setSwitches(fx, { self: true, proxy: true, ownerSelf: false })

  const page = await openAs(browser, '/org')
  await page.getByRole('button', { name: 'Cài đặt tổ chức' }).click()

  const ownerSelf = page.getByLabel('Chủ tự chấm công cho mình')
  await expect(ownerSelf).not.toBeChecked()
  await ownerSelf.click()
  await expect(ownerSelf).toBeChecked()

  // Độc lập: bật cột thứ tư không đổi hàng preset lẫn hai công tắc kia.
  await page.reload()
  await page.getByRole('button', { name: 'Cài đặt tổ chức' }).click()
  await expect(page.getByLabel('Chủ tự chấm công cho mình')).toBeChecked()
  await expect(page.getByLabel('Cho nhân viên tự chấm công')).toBeChecked()
  await expect(page.getByLabel('Cho chấm công hộ')).toBeChecked()

  // Vết trong nhật ký hoạt động — chữ người đọc được, không phải tên cột thô.
  await page.goto('/activity')
  await expect(page.getByText('Chủ tự chấm công cho mình').first()).toBeVisible()
  await expect(page.getByText('đã bật').first()).toBeVisible()
  await expect(page.getByText('owner_self_clock_enabled')).toHaveCount(0)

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
 *
 * 🔴 Sửa 2026-09-24: cả 3 mốc nằm TRONG tab "Cài đặt tổ chức" (`OrgPanel`
 * dựng lại thành 4 tab, xem doc comment đầu file đó) — phải bấm mở tab trước
 * khi kiểm, giống 4 test khác trong file này đã làm. Thiếu bước bấm này là
 * lý do ca này đứng im tại chỗ, không phải mốc neo bị đổi tên.
 */
test('mốc neo deep link còn nguyên trên /org', async ({ browser }) => {
  const page = await openAs(browser, '/org')
  await page.getByRole('button', { name: 'Cài đặt tổ chức' }).click()

  for (const id of ['org-profile', 'operating-mode', 'qr-mode']) {
    await expect(page.locator(`#${id}`), `thiếu mốc neo #${id}`).toHaveCount(1)
  }

  await page.context().close()
})
