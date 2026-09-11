import { test, expect, type Browser, type Page, type BrowserContext } from '@playwright/test'
import {
  loadOrgFixture,
  restoreOrg,
  setOrgQrMode,
  signIn,
  sql,
  countServerActions,
  type OrgFixture,
} from './fixtures'

/**
 * **Màn hiện mã QR chấm công** — `../../specs/org_qr_clock/` T38 (đợt 2).
 *
 * Đây là nhóm hành vi mà ba lớp kiểm trước **không thể** chạm tới: nó sống trong
 * `navigator.geolocation` và trong một vòng `setTimeout`. `npm test` chạy hàm thuần;
 * `smoke-org-pages.mjs` tải HTML nhưng **không chạy JavaScript**. Nên trước file này,
 * geofence của web và luật *"mã cố định thì thôi poll"* chưa có gì giữ.
 *
 * 🔴 Ca `static` ở đây là **hồi quy của một lỗi thật** (11/09): `expiresIn == null` bị
 * gộp vào nhánh lỗi, nên chế độ mã cố định hiện câu lỗi thay vì mã — **và** gọi server
 * mỗi 5 giây vĩnh viễn trên một tablet cắm ở quầy.
 */

let fx: OrgFixture

test.beforeAll(() => {
  fx = loadOrgFixture()
})

test.afterAll(async () => {
  await restoreOrg(fx)
})

/** Mở màn mã với một vị trí giả lập (hoặc không cấp quyền vị trí). */
async function openQr(
  browser: Browser,
  options: { lat?: number; lng?: number; grant?: boolean },
): Promise<{ page: Page; context: BrowserContext; actions: () => number }> {
  const context = await browser.newContext({
    locale: 'vi-VN',
    ...(options.grant === false
      ? {}
      : {
          permissions: ['geolocation'],
          geolocation: { latitude: options.lat ?? fx.lat, longitude: options.lng ?? fx.lng },
        }),
  })
  await signIn(context, fx)
  const page = await context.newPage()
  const actions = countServerActions(page)
  await page.goto(`/org/qr/${fx.workplaceId}`)
  return { page, context, actions }
}

/** Ô vuông xám lúc chưa có mã. Mã hiện ⇔ nó biến mất — không phụ thuộc class băm. */
const placeholder = (page: Page) => page.locator('[aria-busy="true"]')

/**
 * Khối lỗi của màn — thẻ `p` mang `role="alert"`.
 *
 * ⚠️ **Không dùng `getByRole('alert')` trần.** Next.js gắn sẵn vào mọi trang một
 * `div#__next-route-announcer__` **rỗng** cũng mang `role="alert"`, để đọc tên route cho
 * trình đọc màn hình. Locator trần vì thế vừa phá vỡ strict mode ở ca CÓ lỗi, vừa **luôn
 * đếm ra 1** ở ca lẽ ra phải KHÔNG có lỗi nào — tức nó hỏng theo cả hai chiều.
 */
const alertBox = (page: Page) => page.locator('p[role="alert"]')

test('mã làm mới liên tục, đứng trong bán kính → hiện mã kèm đếm ngược', async ({ browser }) => {
  setOrgQrMode(fx, 'rotating')
  const { page, context } = await openQr(browser, {})

  await expect(page.getByText(/Mã tự đổi sau \d+ giây/)).toBeVisible()
  await expect(placeholder(page)).toHaveCount(0)
  await expect(alertBox(page)).toHaveCount(0)

  await context.close()
})

test('mã cố định → hiện mã, KHÔNG đếm ngược, KHÔNG gọi lại server', async ({ browser }) => {
  setOrgQrMode(fx, 'static')
  const { page, context, actions } = await openQr(browser, {})

  await expect(page.getByText('Mã cố định của điểm này')).toBeVisible()
  await expect(placeholder(page)).toHaveCount(0)
  await expect(page.getByText(/Mã tự đổi sau/)).toHaveCount(0)
  await expect(alertBox(page)).toHaveCount(0)

  /*
   * 🔴 Vế quan trọng nhất của ca này. Lỗi cũ **vẫn hiện đúng chữ** trong nửa giây đầu —
   * thứ tố cáo nó là vòng gọi server 5 giây một lần. Chờ qua mốc đó rồi đếm.
   */
  const before = actions()
  /*
   * ⚠️ Chốt bộ đếm trước đã. Nếu bộ lọc request sai thì `before` = 0 và phép so bên dưới
   * **luôn đúng** — ca kiểm xanh mà không kiểm gì. Một ca kiểm vacuous còn tệ hơn không có.
   */
  expect(before, 'phải có đúng một lượt lấy mã lúc mở màn').toBeGreaterThan(0)
  await page.waitForTimeout(7_000)
  expect(actions(), 'mã cố định không được poll lại').toBe(before)

  await context.close()
})

test('đứng ngoài bán kính → không có mã, câu lỗi mang số mét thật, không poll', async ({
  browser,
}) => {
  setOrgQrMode(fx, 'rotating')
  // +1 độ vĩ ≈ 111 km — chắc chắn ngoài mọi bán kính hợp lý.
  const { page, context, actions } = await openQr(browser, { lat: fx.lat + 1 })

  const alert = alertBox(page)
  await expect(alert).toBeVisible()
  await expect(alert).toContainText(fx.workplaceName)
  // Hai con số THẬT: khoảng cách đọc được (m hoặc km) và bán kính đã khai.
  await expect(alert).toContainText(/\d+(,\d)? km|\d+ m/)
  await expect(alert).toContainText(`${fx.radiusM} m`)
  await expect(placeholder(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible()

  const before = actions()
  expect(before, 'phải có đúng một lượt hỏi server rồi bị từ chối').toBeGreaterThan(0)
  await page.waitForTimeout(7_000)
  expect(actions(), 'lỗi vị trí thì thử lại bao nhiêu lần cũng vậy — không poll').toBe(before)

  await context.close()
})

test('từ chối quyền vị trí → câu giải thích + Thử lại, không gọi server lần nào', async ({
  browser,
}) => {
  setOrgQrMode(fx, 'rotating')
  const { page, context, actions } = await openQr(browser, { grant: false })

  await expect(alertBox(page)).toContainText(
    'Cần vị trí để xác nhận bạn đang ở tại điểm chấm công',
  )
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible()
  await expect(placeholder(page)).toHaveCount(1)

  await page.waitForTimeout(7_000)
  expect(actions(), 'không lấy được vị trí thì không có gì để hỏi server').toBe(0)

  await context.close()
})

test('điểm chấm công chưa khai toạ độ → đúng câu ORG_062, không phải "lỗi không rõ"', async ({
  browser,
}) => {
  setOrgQrMode(fx, 'rotating')
  /*
   * Gỡ toạ độ TẠM THỜI thay vì tạo một điểm mới: ít rủi ro để lại rác hơn, và CHECK ở
   * DB đòi ba cột cùng có hoặc cùng `null` nên phải xoá cả ba.
   */
  sql(
    `UPDATE workplaces SET latitude = NULL, longitude = NULL, radius_m = NULL WHERE id = $1`,
    [fx.workplaceId],
  )
  try {
    const { page, context } = await openQr(browser, {})
    // 🔴 Câu này chỉ hiện đúng nếu `ORG_062` có mặt trong `KNOWN_ERROR_CODES`. Thiếu
    // đăng ký ⇒ "Đã có lỗi xảy ra" — đúng lỗi tìm ra khi viết file này.
    await expect(alertBox(page)).toContainText('Điểm chấm công này chưa khai vị trí')
    await context.close()
  } finally {
    sql(`UPDATE workplaces SET latitude = $2, longitude = $3, radius_m = $4 WHERE id = $1`, [
      fx.workplaceId,
      fx.lat,
      fx.lng,
      fx.radiusM,
    ])
  }
})

test('người được uỷ quyền mở được màn mã nhưng KHÔNG có nút Đổi mã', async ({ browser }) => {
  setOrgQrMode(fx, 'rotating')
  /*
   * Vai tổ chức đọc **live** từ DB mỗi request (không nằm trong JWT), nên một token dùng
   * được cho cả bốn vai — cùng mẹo `smoke-org-pages.mjs` và `seed-o19-demo.js --role`.
   */
  sql(`UPDATE organization_members SET role = 'STAFF', can_display_qr = true WHERE id = $1`, [
    fx.ownerMemberId,
  ])
  try {
    const { page, context } = await openQr(browser, {})
    await expect(page.getByText('Chỉ Chủ tổ chức hoặc Quản lý mở được màn mã này.')).toHaveCount(0)
    await expect(page.getByText(/Mã tự đổi sau \d+ giây/)).toBeVisible()
    // Xem mã ≠ đổi mã — REQ-8. Uỷ quyền không kèm quyền huỷ mã cũ của cả điểm.
    await expect(page.getByRole('button', { name: /Đổi mã/ })).toHaveCount(0)
    await context.close()
  } finally {
    sql(`UPDATE organization_members SET role = 'OWNER', can_display_qr = false WHERE id = $1`, [
      fx.ownerMemberId,
    ])
  }
})
