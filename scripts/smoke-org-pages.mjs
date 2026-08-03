/**
 * Smoke test **trang web** ở chế độ Tổ chức — tải HTML thật rồi kiểm nội dung.
 *
 * ## 🔴 Nó lấp đúng khoảng trống mà tôi đã đánh giá sai
 *
 * Repo này không có test runner, và suốt `org_entries` → `org_attendance_entry` →
 * `org_activity_log` mọi bước verify cuối đều ghi *"chỉ chủ dự án kiểm được"*. Điều đó
 * **đúng một nửa**: layout, bản in, chế độ tối thì đúng là phải nhìn bằng mắt.
 *
 * Nhưng **con số sai, chữ sai, nút hiện sai vai, lỗi 500** thì hoàn toàn kiểm được bằng
 * cách tải HTML — và đó mới là nhóm lỗi tốn kém nhất. Ba feature đã ship mà không có
 * lớp này.
 *
 * ## Nó KHÔNG kiểm được — đừng tin quá tay
 *
 * - Bố cục, tràn chữ, nút đè nhau
 * - `@media print` (phiếu công in ra giấy)
 * - Chế độ tối / sáng
 * - Excel mở CSV có lỗi font tiếng Việt không
 *
 * Bốn thứ đó **vẫn** cần mắt người.
 *
 * ## Đăng nhập bằng cách nào
 *
 * **Không** dùng mật khẩu. Tài khoản Owner trên UAT là tài khoản thật của chủ dự án, và
 * đoán/lưu mật khẩu là việc không nên làm. Thay vào đó script **ký một access token**
 * bằng đúng `create_access_token` của backend (khuôn y `smoke-org-scope.js`) rồi gắn vào
 * cookie `access_token` — Next.js chuyển tiếp nguyên chuỗi cookie sang backend.
 *
 * Cookie `scc_mode=org` để ép chế độ Tổ chức mà không phải đụng cài đặt tài khoản.
 *
 * ## Chạy
 *
 * ```bash
 * # cần CẢ HAI server: web :3000 và backend :3002
 * node scripts/smoke-org-pages.mjs
 * ```
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BACKEND_DIR = path.resolve(__dirname, '../../so_cham_cong_backend')

/*
 * Nạp `create_access_token` (TypeScript) từ repo backend. `createRequire` + `ts-node`
 * chạy trong ngữ cảnh của **backend**, không phải web — đó là lý do phải đổi `cwd` khi
 * đăng ký `tsconfig-paths`.
 */
const require = createRequire(path.join(BACKEND_DIR, 'package.json'))
require('dotenv').config({ path: path.join(BACKEND_DIR, '.env') })
process.chdir(BACKEND_DIR)
require('ts-node/register')
require('tsconfig-paths/register')
const { create_access_token } = require('../so_cham_cong_backend/src/utils/helpers')
const { Client } = require('pg')

const WEB = process.env.SMOKE_WEB_BASE ?? 'http://localhost:3000'
const API = process.env.SMOKE_BASE ?? 'http://localhost:3002/api'

let pass = 0
let fail = 0

function ok(name, cond, detail = '') {
  if (cond) {
    console.log(`  ✓ ${name}`)
    pass++
  } else {
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`)
    fail++
  }
}

/**
 * Gọi **backend** trực tiếp (`:3002`), không qua web.
 *
 * Dùng để **tự tạo dữ liệu** cho ca kiểm thay vì phụ thuộc vào thứ tình cờ có sẵn trong
 * DB. Một ca kiểm dựa vào dữ liệu người khác gieo là ca **lúc xanh lúc đỏ**, và nó sẽ đỏ
 * đúng hôm ai đó dọn DB.
 */
async function api(path, token, method = 'GET', body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* body không phải JSON — status là đủ */
  }
  return { status: res.status, json }
}

/** Tải một trang với vai hiện tại. Trả `{ status, html }`. */
async function page(url, token) {
  const res = await fetch(`${WEB}${url}`, {
    headers: { cookie: `access_token=${token}; scc_mode=org` },
    redirect: 'manual',
  })
  return { status: res.status, html: await res.text() }
}

/**
 * HTML của Next.js có ký tự đã escape (`&#x27;`, `&quot;`) và chữ bị chèn thẻ. Nên so
 * khớp trên bản đã **gỡ thẻ + gộp khoảng trắng**, không so trên HTML thô.
 */
function textOf(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
}

async function main() {
  const db = new Client({
    host: process.env.DB_HOST,
    port: +process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  })
  await db.connect()

  const { rows } = await db.query(
    `SELECT u.id AS user_id, u.token_version AS tv, m.id AS member_id, m.organization_id
       FROM users u
       JOIN organization_members m ON m.user_id = u.id AND m.deleted_at IS NULL
      WHERE m.role = 'OWNER' LIMIT 1`,
  )
  const owner = rows[0]
  if (!owner) throw new Error('Không tìm thấy Owner nào trong DB')

  const token = create_access_token({ id: owner.user_id, token_version: owner.tv })

  /*
   * Đổi vai bằng SQL, giống `seed-o19-demo.js --role`: vai tổ chức đọc **live** từ DB mỗi
   * request (`get_membership`), không nằm trong JWT — nên một token dùng được cho cả 4 vai.
   */
  const set_role = (role) =>
    db.query(`UPDATE organization_members SET role = $1 WHERE id = $2`, [role, owner.member_id])

  /*
   * 🔴 **Neo kỳ vào DỮ LIỆU, không vào hôm nay** — sửa 2026-08-01.
   *
   * `/slip` và `/reconcile` mặc định lấy kỳ chứa **ngày hôm nay**. Dữ liệu demo nằm ở
   * tháng 7/2026; sang 1/8 mọi ca của hai màn đó bắt đầu chạy trên **trang rỗng** —
   * và chúng **vẫn xanh**, vì phần lớn là assert *phủ định* (`!includes('3.037.500')`).
   *
   * Đó đúng là kiểu hỏng file này sinh ra để chống: không đỏ, không cảnh báo, chỉ là
   * thôi kiểm gì nữa. Một ca kiểm hết hạn theo lịch còn tệ hơn không có ca kiểm, vì nó
   * vẫn báo "xanh".
   */
  const anchor = (
    await db.query(
      `SELECT max(date) AS d FROM entries WHERE organization_id IS NOT NULL AND deleted_at IS NULL`,
    )
  ).rows[0]?.d
  if (!anchor)
    throw new Error('Không có bản ghi công cấp tổ chức nào — hãy chạy seed-o19-demo.js trước')

  /*
   * 🔴 `parseAnchor()` của web **chỉ** nhận đúng `yyyy-MM-dd`; mọi thứ khác nó **âm thầm**
   * rơi về kỳ chứa hôm nay. Mà `pg` parse cột `date` thành **Date object**, nên
   * `?anchor=${anchor}` gửi đi "Wed Jul 15 2026 00:00:00 GMT+0700 (…)" — không khớp regex,
   * và ca kiểm chạy trên kỳ hôm nay thay vì kỳ có dữ liệu. Không đỏ, chỉ thôi kiểm gì nữa:
   * đúng kiểu hỏng mà ghi chú "neo kỳ vào DỮ LIỆU" ở trên sinh ra để chống.
   */
  const anchorIso =
    anchor instanceof Date
      ? `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-${String(
          anchor.getDate(),
        ).padStart(2, '0')}`
      : String(anchor).slice(0, 10)

  /*
   * O13 — ngày chốt công GỐC. Phải trả lại trong `finally`, cùng khuôn với việc trả
   * vai Owner: bỏ lại `25` trong UAT sẽ làm **mọi** ca kiểm khác của file này lệch kỳ,
   * và chúng sẽ đỏ ở những chỗ không liên quan gì tới O13.
   */
  /** Hoisted: `finally` phải dọn được dù `try` đã ném giữa chừng. */
  let subjectId = null
  const originalPeriod = (await db.query(`SELECT pay_period_end_day FROM organizations LIMIT 1`))
    .rows[0]?.pay_period_end_day
  const setPeriod = (day) => db.query(`UPDATE organizations SET pay_period_end_day = $1`, [day])

  /*
   * O17 — mô hình lương gốc của người bị đem ra thử, và số ngày công chuẩn gốc.
   * Phải trả lại trong `finally`: để lại một người ở `MONTHLY` sẽ làm mọi ca kiểm tiền
   * khác tính theo công thức khác, và chúng sẽ đỏ ở chỗ không liên quan.
   */
  const originalStdDays = (await db.query(`SELECT standard_work_days FROM organizations LIMIT 1`))
    .rows[0]?.standard_work_days
  const setSalary = (id, model, base) =>
    db.query(`UPDATE organization_members SET salary_model = $1, base_salary = $2 WHERE id = $3`, [
      model,
      base,
      id,
    ])

  console.log(`Web:     ${WEB}`)
  console.log(`Owner:   ${owner.user_id}`)
  console.log(`Kỳ kiểm: tháng của ${anchor} (neo theo dữ liệu, không theo hôm nay)\n`)

  try {
    // ── /activity — vai CHỦ ──────────────────────────────────────────────────
    console.log('── /activity · Chủ ──')
    const a = await page('/activity', token)
    ok('200, không lỗi runtime', a.status === 200, `status=${a.status}`)

    const at = textOf(a.html)
    ok('có tiêu đề nhật ký', at.includes('Nhật ký hoạt động'))
    ok('có nút Xuất CSV hoặc lời nhắc chọn khoảng ngày', /Xuất CSV|khoảng ngày/.test(at))

    /*
     * 🔴 Ca này bắt đúng lỗi vừa sửa: `changes.work_type_id` từng render nguyên UUID.
     * Nếu HTML còn chứa một UUID trong khối thay đổi thì bản sửa đã hỏng.
     */
    ok(
      'KHÔNG còn UUID lộ ra trong nhật ký (work_type_id đã đổi thành tên)',
      !/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.test(at),
      'còn UUID trong chữ hiển thị',
    )
    ok('tên trường đã dịch (không phải tên cột DB)', !at.includes('work_type_id'))
    ok('có nhãn "Loại công" hoặc "Số giờ"', /Loại công|Số giờ/.test(at))
    ok('hiện lý do thật, không phải chuỗi rỗng', at.includes('Thợ báo về muộn'))
    ok('có giá trị trước→sau của giờ', at.includes('8') && at.includes('10'))

    // ── /activity — bộ lọc ra 0 kết quả ──────────────────────────────────────
    console.log('\n── /activity · hai câu rỗng phải KHÁC nhau ──')
    const empty = await page('/activity?from=2020-01-01&to=2020-01-02', token)
    const et = textOf(empty.html)
    ok('lọc ra 0 kết quả → 200', empty.status === 200, `status=${empty.status}`)
    ok(
      'nói "không có kết quả cho bộ lọc này", KHÔNG phải "chưa có hoạt động nào"',
      et.includes('Không có kết quả cho bộ lọc'),
      'câu rỗng sai — hai trạng thái đang bị gộp',
    )
    ok('có nút xoá bộ lọc', et.includes('Xoá bộ lọc'))

    // ── /activity — vai QUẢN LÝ ──────────────────────────────────────────────
    console.log('\n── /activity · Quản lý ──')
    await set_role('MANAGER')
    const m = await page('/activity', token)
    const mt = textOf(m.html)
    ok('200', m.status === 200, `status=${m.status}`)
    ok('KHÔNG có nút Xuất CSV (không thuộc ROLES_THAT_CAN_EXPORT)', !mt.includes('Xuất CSV'))

    // ── /activity — vai NHÂN SỰ ──────────────────────────────────────────────
    console.log('\n── /activity · Nhân sự ──')
    await set_role('MEMBER')
    const mem = await page('/activity', token)
    const memt = textOf(mem.html)
    ok('200 — KHÔNG còn 403 (REQ-1.0)', mem.status === 200, `status=${mem.status}`)
    ok(
      'KHÔNG có ô lọc theo nhân sự (REQ-1.4 — mọi lựa chọn khác đều 403)',
      !memt.includes('Nhân sự</'),
    )
    ok('KHÔNG có nút Xuất CSV', !memt.includes('Xuất CSV'))
    ok('dùng câu dẫn riêng cho Nhân sự', memt.includes('công của bạn'))

    // ── /entries — Kế toán không có ô nhập ───────────────────────────────────
    console.log('\n── /entries · Kế toán ──')
    await set_role('ACCOUNTANT')
    const acc = await page('/entries', token)
    const acct = textOf(acc.html)
    ok('200', acc.status === 200, `status=${acc.status}`)
    /*
     * 🔴 Kiểm bằng **ô nhập của hàng chấm công**, không bằng chữ trên nút.
     *
     * Bản đầu của ca này so `acct.includes('Chấm công đội')` — **sai**, vì đó là **tiêu
     * đề trang** mà Kế toán *phải* thấy. Nó vừa báo đỏ oan vừa không kiểm đúng thứ cần
     * kiểm. (Đã xác minh tay: Kế toán thấy 4 nút, tất cả là đổi ngôn ngữ / theme / menu
     * / "Xem ngày này" — không nút chấm công nào.)
     *
     * `<select>` (loại công) và `type="number"` (số giờ) là **hai ô chỉ có ở
     * `OrgEntryRowForm`**. Vắng cả hai = form không được render, đúng REQ-5: **không
     * dựng**, chứ không phải dựng-rồi-disable.
     *
     * ⚪ `type="date"` thì **vẫn phải có** — bộ chọn ngày là quyền đọc, Kế toán được
     * xem ngày khác.
     */
    ok(
      'KHÔNG render ô nhập nào (REQ-5: không dựng, chứ không disable)',
      !acc.html.includes('<select') && !acc.html.includes('type="number"'),
      'còn ô nhập — Kế toán đang được dựng đường ghi',
    )
    ok('vẫn có bộ chọn ngày (quyền ĐỌC không bị cắt)', acc.html.includes('type="date"'))
    ok('vẫn đọc được bảng công', acct.includes('Chấm công đội'))

    // ── /entries — chặn ngày tương lai ───────────────────────────────────────
    console.log('\n── /entries · chặn ngày tương lai ──')
    await set_role('OWNER')
    const future = await page('/entries?date=2027-01-01', token)
    const ft = textOf(future.html)
    ok('200 (kẹp lại, không phải lỗi)', future.status === 200, `status=${future.status}`)
    ok(
      'NÓI RA là đã kẹp, không im lặng đổi ngày',
      ft.includes('chưa tới'),
      'thiếu lời giải thích — người dùng sẽ tưởng trang lỗi',
    )

    // ── /slip — con số phải đúng ─────────────────────────────────────────────
    console.log('\n── /slip · phiếu công (con số) ──')
    const pick = await page('/slip', token)
    ok('màn chọn người → 200', pick.status === 200, `status=${pick.status}`)
    ok('có nhãn "không có tài khoản"', textOf(pick.html).includes('không có tài khoản'))

    const tu = (
      await db.query(
        `SELECT id, display_name FROM organization_members WHERE display_name = 'Trần Văn Tư' LIMIT 1`,
      )
    ).rows[0]
    if (tu) {
      subjectId = tu.id
      /*
       * 🔴 **Tự tạo dữ liệu** thay vì hy vọng DB có sẵn.
       *
       * Ba dòng tiền của phiếu công chỉ hiện khi **có số** — `WorkSlip` cố ý ẩn dòng khi
       * giá trị là `0` (không in "Tạm ứng: 0 đ"). Nên nếu không có khoản nào, ca kiểm
       * "có dòng Tạm ứng" sẽ đỏ **mà sản phẩm vẫn đúng**.
       *
       * Tạo qua **API thật** (`POST /advance-deductions?scope=org`) chứ không `INSERT`
       * thẳng: nhờ vậy ca này cũng chứng minh luôn đường ghi chạy được end-to-end.
       */
      const made = await api('/advance-deductions?scope=org', token, 'POST', {
        member_id: tu.id,
        date: anchor, // phải nằm TRONG kỳ đang xem, nếu không phiếu ẩn dòng
        amount: 300000,
        type: 'advance',
        note: '_smoke-pages',
      })
      ok('tạo khoản tạm ứng qua API → 2xx', made.status < 300, `status=${made.status}`)

      const slip = await page(`/slip?member=${tu.id}&anchor=${anchor}`, token)
      const st = textOf(slip.html)
      ok('phiếu của Trần Văn Tư → 200', slip.status === 200, `status=${slip.status}`)
      /*
       * 🔴 Ca đắt nhất của file: anh này có **đơn giá riêng** 420.000 đ/công (tầng 3 của
       * `resolve_rate`). Nếu web quên gọi `/workplace-rates?scope=org` thì số ra
       * 3.037.500 thay vì 4.117.500 — và con số sai đó **trông hoàn toàn bình thường**.
       */
      /*
       * ⚠️ Assert **khẳng định** đi kèm — một mình vế phủ định là ca kiểm rỗng: trang
       * trắng cũng "không chứa 3.037.500". Chính chỗ này đã xanh giả suốt ngày 1/8.
       */
      ok(
        'phiếu CÓ số tiền (không phải trang rỗng)',
        /\d\.\d{3}\.\d{3}/.test(st),
        'không thấy số tiền nào — kỳ đang xem rỗng, mọi ca dưới đây là vô nghĩa',
      )
      ok(
        'áp ĐƠN GIÁ RIÊNG (không phải đơn giá chung)',
        !st.includes('3.037.500'),
        'thấy 3.037.500 — web đã quên /workplace-rates?scope=org',
      )
      /*
       * 🔴 **HAI ca này ĐẢO CHIỀU 2026-07-31 (O9)** — hợp đồng đổi **có chủ đích**.
       *
       * Bản trước assert **KHÔNG** có "Thực nhận"/"Đã ứng", và đó là **đúng lúc đó**:
       * tạm ứng cấp tổ chức chưa tồn tại, nên in `0` lên tờ giấy thợ mang về đối soát nợ
       * là nói *"đã trừ tạm ứng và không có"*.
       *
       * `org_advance_deduction` đã làm nó tồn tại → giờ ba dòng đó **phải có mặt**.
       *
       * ⚠️ Ghi rõ để lần sau ai đọc git log không tưởng là "nới test cho xanh": việc đảo
       * chiều đã được **ghi trước** trong `specs/org_advance_deduction/tasks.md` W9.
       */
      ok('CÓ dòng "Thực nhận" (O9 đã mở khoá)', st.includes('Thực nhận'))
      // ⚠️ Nhãn ở phiếu công là **"Tạm ứng"** (`slip.totalAdvances`), không phải
      // "Đã ứng" (`org.advanceTotalAdvances`, dùng ở `/reconcile`). Hai màn, hai
      // namespace — assertion đầu tiên của tôi dùng nhầm chuỗi của màn kia.
      ok('CÓ dòng "Tạm ứng"', st.includes('Tạm ứng'))
      ok('số tạm ứng lên phiếu đúng', st.includes('300.000'), 'không thấy 300.000')

      /*
       * ⛔ `dayOffCount` **vẫn** không được truyền — ngày nghỉ là khái niệm **cá nhân**
       * (P7), không có tương đương ở tổ chức. Vắng field ⇒ không render dòng.
       *
       * Ca này giữ ranh giới: O9 mở 3 dòng, **không phải 4**.
       */
      ok('vẫn KHÔNG có dòng "Ngày nghỉ" (P7 là khái niệm cá nhân)', !st.includes('Ngày nghỉ'))
    }

    const nam = (
      await db.query(
        `SELECT id FROM organization_members WHERE display_name = 'Lê Thị Năm' LIMIT 1`,
      )
    ).rows[0]
    if (nam) {
      const slip = await page(`/slip?member=${nam.id}&anchor=${anchor}`, token)
      const st = textOf(slip.html)
      // Chị này có 2 bản ghi `standard_hours = 0` → phải hiện DẤU GẠCH, không phải `0`.
      ok('phiếu của Lê Thị Năm có bản ghi', !st.includes('Chưa có bản ghi'), 'kỳ rỗng')
      ok('bản ghi không quy đổi được → hiện dấu gạch', st.includes('—'), 'thiếu dấu gạch')
    }

    // ── /reconcile — đối soát cấp tổ chức (O9) ───────────────────────────────
    console.log('\n── /reconcile · Chủ ──')
    await set_role('OWNER')
    const rec = await page(`/reconcile?anchor=${anchor}`, token)
    const rect = textOf(rec.html)
    ok('200, không lỗi runtime', rec.status === 200, `status=${rec.status}`)
    ok('có khối tạm ứng', rect.includes('Tạm ứng & khoản trừ'))
    ok('có ô "Thực nhận"', rect.includes('Thực nhận'))
    ok('có ô "Thu nhập gộp"', rect.includes('Thu nhập gộp'))
    /*
     * Chủ ghi được → phải có ô nhập. `type="number"` là ô Số tiền của `OrgAdvanceForm`,
     * thứ chỉ tồn tại khi form được render.
     */
    ok('Chủ có ô nhập (ghi được)', rec.html.includes('type="number"'))

    console.log('\n── /reconcile · Quản lý ──')
    await set_role('MANAGER')
    const recM = await page(`/reconcile?anchor=${anchor}`, token)
    const recMt = textOf(recM.html)
    ok('200', recM.status === 200, `status=${recM.status}`)
    /*
     * 🔴 Ca quan trọng nhất của khối này.
     *
     * Quản lý **không thấy tiền**, và khối tạm ứng **không được tồn tại trên DOM** —
     * không phải ẩn bằng CSS, không phải một câu "bạn không có quyền" (nói ra là tiết lộ
     * *"ở đây có tiền"*).
     */
    ok('KHÔNG có "Thực nhận"', !recMt.includes('Thực nhận'))
    ok('KHÔNG có "Đã ứng"', !recMt.includes('Đã ứng'))
    ok('KHÔNG có khối tạm ứng', !recMt.includes('Tạm ứng & khoản trừ'))
    ok('KHÔNG có ô nhập nào', !recM.html.includes('type="number"'))
    /*
     * …nhưng **vẫn đọc được** phần không phải tiền. Quản lý bị cắt tiền, không bị cắt
     * khỏi trang.
     */
    ok('VẪN thấy số giờ (không bị cắt khỏi trang)', recMt.includes('Số giờ'))

    console.log('\n── /reconcile · Nhân sự ──')
    await set_role('MEMBER')
    const recU = await page(`/reconcile?anchor=${anchor}`, token)
    const recUt = textOf(recU.html)
    ok('200', recU.status === 200, `status=${recU.status}`)
    // Nhân sự CÓ trong `ROLES_THAT_SEE_MONEY` — họ xem được tiền **của mình**.
    ok('CÓ "Thực nhận" (Nhân sự xem được tiền của mình)', recUt.includes('Thực nhận'))
    // …nhưng không ghi được: `ROLES_THAT_MANAGE_MONEY` chỉ có Chủ + Kế toán.
    ok('KHÔNG có ô nhập (chỉ xem, không tự ghi cho mình)', !recU.html.includes('type="number"'))

    await set_role('OWNER')

    // ══════════════════════════════════════════════════════════════════════
    // O13 — kỳ chốt công cấp tổ chức
    //
    // Hai trong ba ca dưới đây bắt **lỗi hỏng im lặng**: chúng không kêu gì khi
    // hỏng, chỉ âm thầm đưa mọi màn về tháng dương lịch.
    // ══════════════════════════════════════════════════════════════════════
    console.log('\n── O13 · kỳ chốt công ──')
    {
      /*
       * 🔴 CA BẮT LỖI IM LẶNG SỐ 1 — `pay_period_end_day` phải tới được vai **Nhân sự**.
       *
       * Backend gói `invite_code`/`invite_enabled` trong nhánh `can_see_invite_settings`
       * (Owner/Manager). Nếu ai đó xếp nhầm `pay_period_end_day` vào đó thì **không có
       * lỗi nào xảy ra**: web nhận `undefined`, `orgPayPeriodEndDay` trả `0`, và Nhân sự
       * thấy **kỳ khác Chủ** cho cùng một tổ chức.
       *
       * Ca này kiểm qua HTML thật thay vì qua API: đường web mới là đường người dùng đi,
       * và nó có thêm một tầng (`lib/org.ts`) có thể tự làm hỏng.
       */
      await setPeriod(25)
      await set_role('MEMBER')
      const memSlip = await page('/reconcile', token)
      const memText = textOf(memSlip.html)
      ok(
        'Nhân sự thấy kỳ TUỲ CHỈNH (25), không phải tháng dương lịch',
        /\(\d{2}\/\d{2} – \d{2}\/\d{2}\)/.test(memText),
        'không thấy khoảng ngày — field có thể đang nằm nhầm trong nhánh can_see_invite_settings',
      )

      await set_role('OWNER')

      /*
       * 🔴 REQ-2.1 + REQ-5.1 — hai màn, cùng người, cùng kỳ, **cùng một khoảng ngày**.
       *
       * Đây là ràng buộc đã bị vi phạm một lần thật (phiếu công khoá cứng tháng đang
       * chạy trong khi đối soát nhận kỳ từ URL). Ca này so **chuỗi khoảng ngày** lấy ra
       * từ chính HTML của hai màn, không so hai biến trong cùng một tiến trình.
       */
      const rangeOf = (html) => textOf(html).match(/\((\d{2}\/\d{2} – \d{2}\/\d{2})\)/)?.[1]
      const recRange = rangeOf((await page('/reconcile', token)).html)
      ok('/reconcile ghi rõ khoảng ngày của kỳ', !!recRange, 'không tìm thấy khoảng ngày')

      if (tu && recRange) {
        const slipRange = rangeOf((await page(`/slip?member=${tu.id}`, token)).html)
        ok(
          '/slip và /reconcile CÙNG một khoảng ngày (REQ-5.1)',
          slipRange === recRange,
          `slip="${slipRange}" vs reconcile="${recRange}"`,
        )
        /*
         * Khoảng ngày phải **thật sự** là kỳ tuỳ chỉnh, không phải mùng 1 → cuối tháng.
         * Thiếu ca này thì một bản cài đặt bị bỏ qua vẫn đi qua ca trên (hai màn cùng
         * sai giống nhau vẫn là "cùng nhau").
         */
        ok(
          '…và đó KHÔNG phải mùng 1 → cuối tháng',
          !!recRange && !recRange.startsWith('01/'),
          `khoảng = ${recRange} — cài đặt 25 không có tác dụng`,
        )
      }

      /*
       * 🔴 CA BẮT LỖI IM LẶNG SỐ 2 — đổi từ 25 **về 0** phải có tác dụng.
       *
       * Nếu service viết `dto.pay_period_end_day && {...}` (truthy) thay vì
       * `!== undefined` thì `0` bị nuốt: người dùng bấm lưu, nhận 200 OK, và kỳ vẫn là
       * 26→25 mãi mãi. Không có dòng log nào.
       */
      await setPeriod(0)
      const back = textOf((await page('/reconcile', token)).html)
      ok(
        'về 0 thì KHÔNG còn khoảng ngày (kỳ = tháng dương lịch)',
        !/\(\d{2}\/\d{2} – \d{2}\/\d{2}\)/.test(back),
        'vẫn thấy khoảng ngày — giá trị 0 đang bị nuốt',
      )
    }

    // ══════════════════════════════════════════════════════════════════════
    // O17 — mô hình lương tháng cố định
    //
    // 🔴 Mọi assert ở đây là **CON SỐ CỤ THỂ**, không phải "có số tiền nào đó".
    // Một assertion mơ hồ ở màn tiền là assertion vô dụng — chính kiểu assert phủ
    // định lỏng lẻo đã làm 5 ca của file này xanh giả suốt một ngày (xem O13).
    // ══════════════════════════════════════════════════════════════════════
    console.log('\n── O17 · mô hình lương tháng ──')
    if (tu) {
      await db.query(`UPDATE organizations SET standard_work_days = 26`)
      await setSalary(tu.id, 'MONTHLY', 13000000)

      /*
       * 🔴 CA 1 — hai luật khác nhau, rất dễ gộp nhầm thành một.
       *
       * Quản lý **không** thấy "Lương cơ bản" (là tiền) **nhưng có** thấy nhãn "Lương
       * tháng cố định" (không phải tiền, và họ **cần** nó để đọc đúng bảng công: với
       * họ, ô "0 công" của một kế toán nghĩa là **đủ lương**).
       *
       * Gộp hai vế vào một ca là có chủ đích — tách ra thì một bản sửa làm hỏng vế này
       * mà giữ vế kia sẽ chỉ đỏ một nửa, và người đọc dễ kết luận "chỉ là chuyện hiển thị".
       */
      await set_role('MANAGER')
      const mgrSettings = textOf((await page('/settings', token)).html)
      ok(
        'Quản lý KHÔNG thấy "Lương cơ bản"',
        !mgrSettings.includes('Lương cơ bản'),
        'Quản lý đang thấy dữ liệu tiền',
      )
      ok(
        '…NHƯNG có thấy nhãn "Lương tháng cố định" (họ cần nó để đọc bảng công)',
        mgrSettings.includes('Lương tháng cố định'),
        'giấu mô hình lương khỏi Quản lý là bắt họ đọc sai bảng công',
      )

      await set_role('OWNER')

      /*
       * 🔴 CA 2 — con số cụ thể: 13.000.000 − 2 × (13.000.000 ÷ 26) = **12.000.000**.
       */
      const absIds = []
      for (const d of ['2026-07-06', '2026-07-07']) {
        const made = await api('/member-absences', token, 'POST', {
          member_id: tu.id,
          date: d,
          reason: '_smoke-pages vắng',
        })
        if (made.json?.data?.id) absIds.push(made.json.data.id)
      }
      ok('tạo được 2 ngày vắng qua API', absIds.length === 2, `chỉ tạo được ${absIds.length}`)

      const slipT = textOf((await page(`/slip?member=${tu.id}&anchor=2026-07-05`, token)).html)
      ok('phiếu công hiện lương cơ bản 13.000.000', slipT.includes('13.000.000'))
      ok('…và thực nhận 12.000.000 (đã trừ 2 × 500.000)', slipT.includes('12.000.000'))
      ok('…và liệt kê lý do của ngày vắng', slipT.includes('_smoke-pages vắng'))
      ok(
        'phiếu KHÔNG còn "Tổng công" (số đó không tham gia thu nhập của họ)',
        !slipT.includes('Tổng công'),
        'vẫn in tổng công lên phiếu lương tháng',
      )

      /*
       * 🔴 CA 3 — cột tổng công trong ma trận là `—`, KHÔNG phải `0`.
       *
       * `0` gợi ý người này **không làm gì**, trong khi họ hưởng **đủ lương**.
       */
      const ovText = textOf((await page('/overview?anchor=2026-07-05', token)).html)
      const rowStart = ovText.indexOf(tu.display_name)
      const rowChunk = rowStart >= 0 ? ovText.slice(rowStart, rowStart + 120) : ''
      ok(
        'ma trận: hàng của họ có nhãn "Lương tháng cố định"',
        rowChunk.includes('Lương tháng cố định'),
        `chunk="${rowChunk.slice(0, 80)}"`,
      )
      ok(
        'ma trận: cột tổng của họ là dấu gạch, không phải 0',
        rowChunk.includes('—'),
        `chunk="${rowChunk.slice(0, 80)}"`,
      )

      await setSalary(tu.id, 'PIECE_RATE', null)

      /*
       * 🔴 CA 4 — tổng đội **cộng cả hai nhóm** (REQ-2.4), đo bằng **hiệu số**.
       *
       * ⚠️ **Phải dùng người KHÔNG có bản ghi công nào trong kỳ**, không dùng lại Tư.
       *
       * Bản đầu của ca này dùng Tư và assert hiệu số = 12.000.000. Nó **đỏ**, nhưng
       * **code đúng — assertion sai**: chuyển Tư sang lương tháng vừa **cộng** 12.000.000
       * vừa **trừ** 4.222.500 bản ghi khoán cũ của anh ấy (đúng cơ chế chống trả-hai-lần
       * của W10), nên hiệu số thật là 7.777.500.
       *
       * Dùng người không có bản ghi thì phép đo **cô lập** được đúng một biến, và con số
       * mong đợi không phụ thuộc dữ liệu seed.
       */
      const grossOf = (t) => {
        const m = t.match(/Thu nhập gộp\s+([\d.]+)/)
        return m ? Number(m[1].replace(/\./g, '')) : null
      }
      const idle = (
        await db.query(
          `SELECT m.id FROM organization_members m
            WHERE m.deleted_at IS NULL AND m.status = 'ACTIVE'
              AND NOT EXISTS (
                SELECT 1 FROM entries e
                 WHERE e.member_id = m.id AND e.deleted_at IS NULL
                   AND e.date BETWEEN '2026-07-01' AND '2026-07-31')
            LIMIT 1`,
        )
      ).rows[0]

      if (idle) {
        const before = grossOf(textOf((await page('/reconcile?anchor=2026-07-05', token)).html))
        await setSalary(idle.id, 'MONTHLY', 13000000)
        const after = grossOf(textOf((await page('/reconcile?anchor=2026-07-05', token)).html))
        await setSalary(idle.id, 'PIECE_RATE', null)
        ok(
          'tổng đội CỘNG nhóm lương tháng — thêm một người 13tr thì tổng tăng đúng 13.000.000',
          before !== null && after !== null && after - before === 13000000,
          `${after} − ${before} = ${(after ?? 0) - (before ?? 0)}`,
        )
      } else {
        ok('có nhân sự không bản ghi để đo tổng đội', false, 'không tìm thấy — ca này bị bỏ qua')
      }
    }

    // ── O5a · xuất bảng công ─────────────────────────────────────────────────
    /*
     * `specs/org_timesheet_export/` W9. Toàn bộ khối này ở tầng HTTP nên **không cần mắt
     * người** — khác hẳn phần bố cục/`@media print` của cùng task đó.
     *
     * 🔴 Ca quan trọng nhất là **403 cho Quản lý**. Route này khác `activity-csv`: không
     * có endpoint backend nào enforce `ROLES_THAT_CAN_EXPORT` hộ (nó ghép từ 6 endpoint
     * đọc thường mà Quản lý đọc được hợp lệ), nên route **tự kiểm**. Nếu assertion đó đỏ
     * thì bảng công tổ chức đang rò qua URL gõ tay — và không có màn hình nào cho thấy.
     */
    console.log('\n── O5a · xuất bảng công (org_timesheet_export) ──')
    {
      const ANCHOR = '2026-07-05'
      const csvGet = async (qs) => {
        const res = await fetch(`${WEB}/bff/export/timesheet-csv?${qs}`, {
          headers: { cookie: `access_token=${token}; scc_mode=org` },
          redirect: 'manual',
        })
        const buf = Buffer.from(await res.arrayBuffer())
        return {
          status: res.status,
          type: res.headers.get('content-type') ?? '',
          disp: res.headers.get('content-disposition') ?? '',
          // BOM UTF-8 — thiếu là Excel trên Windows đọc file như ANSI.
          bom: buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf,
          text: buf.subarray(3).toString('utf8'),
        }
      }

      await set_role('OWNER')
      const ovOwner = textOf((await page(`/overview?anchor=${ANCHOR}`, token)).html)
      ok('Chủ: /overview CÓ nút "Xuất bảng công"', ovOwner.includes('Xuất bảng công'))

      const owner_csv = await csvGet(`locale=vi&anchor=${ANCHOR}`)
      ok('Chủ: tải được CSV (200)', owner_csv.status === 200, `status=${owner_csv.status}`)
      ok('…content-type là text/csv', owner_csv.type.includes('text/csv'), owner_csv.type)
      ok('…là một lượt TẢI FILE (attachment)', owner_csv.disp.includes('attachment'))
      ok(
        '…tên file không dấu, mang khoảng ngày',
        /bang-cong-\d{4}-\d{2}-\d{2}-den-/.test(owner_csv.disp),
        owner_csv.disp,
      )
      ok('…có BOM UTF-8 (Excel Windows đọc đúng tiếng Việt)', owner_csv.bom)
      ok(
        '…có hàng "Tổng theo ngày" (REQ-8, thứ màn hình cố ý để dành cho O5)',
        owner_csv.text.includes('Tổng theo ngày'),
      )
      ok('…có hàng "Tổng cộng"', owner_csv.text.includes('Tổng cộng'))

      // 🔴 Ca bảo mật — không có backend nào enforce hộ.
      await set_role('MANAGER')
      const ovMgr = textOf((await page(`/overview?anchor=${ANCHOR}`, token)).html)
      ok(
        'Quản lý: KHÔNG có nút xuất (không thuộc ROLES_THAT_CAN_EXPORT)',
        !ovMgr.includes('Xuất bảng công'),
      )
      const mgr_csv = await csvGet(`locale=vi&anchor=${ANCHOR}`)
      ok(
        '🔴 Quản lý gõ THẲNG URL → 403, KHÔNG tải được bảng công',
        mgr_csv.status === 403,
        `status=${mgr_csv.status}`,
      )

      await set_role('MEMBER')
      const mem_csv = await csvGet(`locale=vi&anchor=${ANCHOR}`)
      ok('Nhân sự gõ thẳng URL → 403', mem_csv.status === 403, `status=${mem_csv.status}`)

      await set_role('ACCOUNTANT')
      const acc_csv = await csvGet(`locale=vi&anchor=${ANCHOR}`)
      ok(
        'Kế toán: tải được (ROLES_THAT_CAN_EXPORT có ACCOUNTANT)',
        acc_csv.status === 200,
        `status=${acc_csv.status}`,
      )

      // REQ-1.2 — kỳ rỗng vẫn xuất được: "không ai làm" là sự thật cần chứng minh.
      await set_role('OWNER')
      const empty_csv = await csvGet('locale=vi&anchor=2020-01-05')
      ok('kỳ RỖNG vẫn tải được (REQ-1.2)', empty_csv.status === 200, `status=${empty_csv.status}`)
      ok('…và vẫn có tiêu đề cột', empty_csv.text.includes('Nhân sự'))

      // REQ-6 — nhóm lương tháng ra `—`, không phải `0`.
      if (subjectId) {
        await setSalary(subjectId, 'MONTHLY', 13000000)
        const monthly_csv = await csvGet(`locale=vi&anchor=${ANCHOR}`)
        await setSalary(subjectId, 'PIECE_RATE', null)
        ok(
          'nhân sự lương tháng: cột tổng ra "—" chứ không phải 0 (REQ-6)',
          monthly_csv.text.includes('—'),
        )
      }
    }

    // ── W8 · CSV nhật ký không lệch cột ──────────────────────────────────────
    /*
     * `specs/org_activity_targets/` W8. Task đó ghi *"CSV mở bằng Excel không lệch cột"* —
     * **mở bằng Excel** thì cần mắt người, nhưng **lệch cột** thì không: đếm số ô của mỗi
     * hàng sau khi parse theo RFC 4180 là kiểm được chính xác.
     *
     * 🔴 Vì sao đáng kiểm: `reason` là **chữ người dùng tự viết**, nên nó sẽ có dấu phẩy.
     * Một ô không escape làm lệch **toàn bộ** các cột phía sau trên mọi hàng còn lại — và
     * người dùng chỉ phát hiện khi đang đối soát tranh chấp.
     */
    console.log('\n── W8 · CSV nhật ký (org_activity_targets) ──')
    {
      await set_role('OWNER')
      const rawGet = async (url) => {
        const res = await fetch(`${WEB}${url}`, {
          headers: { cookie: `access_token=${token}; scc_mode=org` },
          redirect: 'manual',
        })
        const buf = Buffer.from(await res.arrayBuffer())
        const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf
        return { status: res.status, bom, text: (bom ? buf.subarray(3) : buf).toString('utf8') }
      }

      /** Parse RFC 4180 — đủ để ĐẾM ô, gồm cả ô có dấu phẩy/xuống dòng trong ngoặc kép. */
      const parseCsv = (text) => {
        const rows = []
        let row = ['']
        let q = false
        for (let i = 0; i < text.length; i++) {
          const c = text[i]
          if (q) {
            if (c === '"') {
              if (text[i + 1] === '"') {
                row[row.length - 1] += '"'
                i++
              } else q = false
            } else row[row.length - 1] += c
          } else if (c === '"') q = true
          else if (c === ',') row.push('')
          else if (c === '\r') {
            /* bỏ */
          } else if (c === '\n') {
            rows.push(row)
            row = ['']
          } else row[row.length - 1] += c
        }
        if (row.length > 1 || row[0] !== '') rows.push(row)
        return rows
      }

      const csv = await rawGet('/bff/export/activity-csv?locale=vi&from=2026-07-01&to=2026-08-31')
      ok('CSV nhật ký: 200', csv.status === 200, `status=${csv.status}`)
      ok('…có BOM UTF-8', csv.bom)

      const rows = parseCsv(csv.text).filter((r) => r.length > 1 || r[0] !== '')
      const widths = [...new Set(rows.map((r) => r.length))]
      ok(
        '…MỌI hàng cùng số cột — không lệch cột',
        widths.length === 1,
        `số cột thấy được: ${widths.join('/')}`,
      )
      ok('…đúng 10 cột theo design', rows[0]?.length === 10, `header có ${rows[0]?.length} cột`)
      ok(
        '…không rò chữ "undefined"/"null" vào file (dòng thiếu ngày/chủ thể phải ra ô TRỐNG)',
        !/(^|,|")(undefined|null)(,|"|$)/m.test(csv.text),
      )

      const bad = await rawGet('/bff/export/activity-csv?locale=vi')
      ok(
        'thiếu khoảng ngày → 400 chặn ở web, không để backend trả 400 thô',
        bad.status === 400,
        `status=${bad.status}`,
      )
    }

    // ── T20 · gác phiên ở (app) ───────────────────────────────────────────────
    /*
     * `specs/personal_web_app/` T20 — ca *"đăng xuất → vào /entries phải bị đẩy về
     * /login"*. Kiểm bằng cách **không gửi cookie**, tương đương phiên đã hết.
     */
    console.log('\n── T20 · gác phiên (chưa đăng nhập) ──')
    {
      const noAuth = await fetch(`${WEB}/entries`, { redirect: 'manual' })
      const loc = noAuth.headers.get('location') ?? ''
      ok(
        'chưa đăng nhập vào /entries → bị đẩy đi, KHÔNG trả 200',
        [302, 307, 308].includes(noAuth.status),
        `status=${noAuth.status}`,
      )
      ok('…đích là /login', loc.includes('/login'), loc || '(không có Location)')
    }

    // ── /overview/print — bản in bảng công ký được (O14) ─────────────────────
    /*
     * 🔴 **Ca đáng giá nhất của cả khối này là ca ẩn tiền**, và nó phải assert trên **HTML
     * THÔ**, không trên `textOf()`: điều duy nhất phân biệt *che* với *không tính* là con
     * số có nằm trong nguồn trang hay không. Ẩn ở tầng render thì `textOf` sạch mà HTML
     * vẫn còn tiền — đúng cái rò rỉ mà công tắc này tồn tại để chặn.
     *
     * ⚠️ **Đừng assert "HTML không chứa chuỗi «Thu nhập»"** (đo được 2026-08-03): nhãn đó
     * **luôn** có mặt ~5 lần trên **mọi** trang `(app)` vì nằm trong payload
     * `clientMessages` của `[locale]/layout.tsx`. Ca như vậy sẽ đỏ mà không có bug nào.
     * Cách đúng: lấy **chính những số tiền** xuất hiện ở bản đủ, rồi đòi chúng **biến mất**
     * ở bản ẩn.
     *
     * ⚠️ **Mọi assert PHỦ ĐỊNH ở đây đều phải kèm `moneyInFull.length > 0`.** Nếu không,
     * một trang trả 500 sẽ làm `moneyInFull` rỗng và **mọi** ca "không có số tiền" **xanh
     * hết** — đã gặp thật ngay lượt chạy đầu 2026-08-03. Một ca kiểm xanh vì thôi kiểm gì
     * nữa còn tệ hơn không có ca kiểm.
     */
    console.log('\n── /overview/print · Chủ ──')
    await set_role('OWNER')
    const printUrl = `/overview/print?anchor=${anchorIso}`
    const doc = await page(printUrl, token)
    const docText = textOf(doc.html)
    ok('200', doc.status === 200, `status=${doc.status}`)
    ok('có đầu phiếu "BẢNG CÔNG"', docText.includes('BẢNG CÔNG'))
    ok('có kỳ + khoảng ngày (REQ-1.1)', /Kỳ:\s*\d/.test(docText))
    // REQ-1.2 — chữ NẰM TRÊN CHỨNG TỪ (chốt OQ-3). Đổi nó là đổi tờ giấy hai bên đã ký.
    ok('có chỗ ký "Bên giao việc"', docText.includes('Bên giao việc'))
    ok('có chỗ ký "Bên nhận việc"', docText.includes('Bên nhận việc'))
    ok('có dòng ngày tháng để ký', docText.includes('Ngày'))

    // Những số tiền THẬT của bản đủ — dùng làm mồi cho ca ẩn tiền bên dưới.
    const moneyInFull = [...new Set(docText.match(/\d{1,3}(?:\.\d{3})+/g) ?? [])]
    ok('bản đủ CÓ số tiền', moneyInFull.length > 0, `tìm thấy ${moneyInFull.length} cụm`)
    ok('bản đủ có cột "Thu nhập"', docText.includes('Thu nhập'))

    console.log('\n── /overview/print · Chủ + ẩn tiền (?money=off) ──')
    const off = await page(`${printUrl}&money=off`, token)
    const offText = textOf(off.html)
    ok('200', off.status === 200, `status=${off.status}`)
    const leaked = moneyInFull.filter((m) => off.html.includes(m))
    ok(
      '🔴 số tiền KHÔNG TỒN TẠI trong HTML (không chỉ ẩn trên màn hình)',
      moneyInFull.length > 0 && leaked.length === 0,
      `còn sót: ${leaked.join(', ')}`,
    )
    // REQ-2 — ẩn tiền KHÔNG được kéo theo cột công: tờ giấy vẫn phải đối chiếu được ngày.
    ok('vẫn còn dòng "Tổng cộng" (REQ-2)', offText.includes('Tổng cộng'))
    ok('vẫn còn cột "Tổng công" (REQ-2)', offText.includes('Tổng công'))
    // REQ-2.1 — nói ra, để người nhận không đọc thành "tổ chức trả 0 đồng".
    ok('có câu "bản này không có số tiền" (REQ-2.1)', offText.includes('không có số tiền'))
    ok('vẫn có chỗ ký', offText.includes('Bên giao việc'))

    console.log('\n── /overview/print · Kế toán ──')
    await set_role('ACCOUNTANT')
    const docAcc = await page(printUrl, token)
    ok('200', docAcc.status === 200, `status=${docAcc.status}`)
    ok(
      'Kế toán xem được bản ĐỦ (có tiền)',
      moneyInFull.some((m) => docAcc.html.includes(m)),
    )

    console.log('\n── /overview/print · Quản lý ──')
    await set_role('MANAGER')
    /*
     * 🔴 Chốt OQ-2: Quản lý **mở được** (họ là người đối soát ngày công với thợ), nhưng
     * **cả hai** URL đều không được có tiền — kể cả URL **không** có `money=off`. Nếu chỉ
     * kiểm URL có `money=off` thì một lỗi `withMoney: canSeeMoney(role)` sẽ **lọt**: nó
     * chỉ rò ở đúng URL mặc định, tức URL mà link ở `/overview` sinh ra.
     */
    for (const [label, url] of [
      ['URL mặc định', printUrl],
      ['URL ?money=off', `${printUrl}&money=off`],
    ]) {
      const mgr = await page(url, token)
      const mgrLeak = moneyInFull.filter((m) => mgr.html.includes(m))
      ok(`Quản lý mở được (${label})`, mgr.status === 200, `status=${mgr.status}`)
      ok(
        `🔴 Quản lý: HTML không có số tiền (${label})`,
        moneyInFull.length > 0 && mgrLeak.length === 0,
        `còn sót: ${mgrLeak.join(', ')}`,
      )
      ok(`Quản lý vẫn thấy chỗ ký (${label})`, textOf(mgr.html).includes('Bên giao việc'))
    }

    console.log('\n── /overview/print · Nhân sự (REQ-8) ──')
    await set_role('MEMBER')
    const memDoc = await page(printUrl, token)
    const memText = textOf(memDoc.html)
    // Không phải trang trắng, cũng không phải 500: một câu đọc được.
    ok('không phải lỗi 5xx', memDoc.status < 500, `status=${memDoc.status}`)
    ok('có câu giải thích quyền', memText.includes('quyền Quản lý trở lên'))
    ok('KHÔNG render tài liệu', !memText.includes('Bên giao việc'))
    ok(
      'KHÔNG có số tiền',
      moneyInFull.length > 0 && moneyInFull.every((m) => !memDoc.html.includes(m)),
    )

    console.log('\n── /overview/print · kỳ rỗng (REQ Empty) ──')
    await set_role('OWNER')
    /*
     * Kỳ chắc chắn không có bản ghi nào. Tờ giấy vẫn phải in được: *"một bảng công rỗng có
     * chỗ ký là cách ghi nhận «kỳ này không ai làm», và đó là thứ đáng ký"*.
     */
    const emptyDoc = await page('/overview/print?anchor=2019-03-15', token)
    const emptyText = textOf(emptyDoc.html)
    ok('200', emptyDoc.status === 200, `status=${emptyDoc.status}`)
    ok('nói rõ kỳ không có bản ghi', emptyText.includes('không có bản ghi công nào'))
    ok('🔴 VẪN có chỗ ký (REQ Empty)', emptyText.includes('Bên giao việc'))
    ok('vẫn có đầu phiếu', emptyText.includes('BẢNG CÔNG'))

    console.log('\n── /overview · lối vào bản in (W7) ──')
    const ovOwner = await page(`/overview?anchor=${anchorIso}`, token)
    ok('Chủ thấy link "In bảng công"', textOf(ovOwner.html).includes('In bảng công'))
    await set_role('MANAGER')
    const ovMgr = await page(`/overview?anchor=${anchorIso}`, token)
    // Quản lý IN ĐƯỢC ⇒ phải thấy link. Đây là chỗ dễ chép sai điều kiện của nút CSV sang.
    ok('Quản lý CŨNG thấy link (chốt OQ-2)', textOf(ovMgr.html).includes('In bảng công'))
    await set_role('MEMBER')
    const ovMem = await page(`/overview?anchor=${anchorIso}`, token)
    ok('Nhân sự KHÔNG thấy link', !textOf(ovMem.html).includes('In bảng công'))
    await set_role('OWNER')

    // ── Tiếng Anh ────────────────────────────────────────────────────────────
    console.log('\n── /en · bản tiếng Anh ──')
    const en = await page('/en/activity', token)
    const ent = textOf(en.html)
    ok('200', en.status === 200, `status=${en.status}`)
    ok('đã dịch sang tiếng Anh', ent.includes('Activity log'))
    ok('KHÔNG lẫn chữ Việt', !ent.includes('Nhật ký hoạt động'))
  } catch (err) {
    console.log(`\n✗ NGOẠI LỆ: ${err.message}`)
    fail++
  } finally {
    // 🔴 LUÔN trả vai gốc, kể cả khi một assert ném.
    await set_role('OWNER')

    // …và trả cả ngày chốt công. Cùng lý do: script không được để lại một thay đổi
    // CÀI ĐẶT nào trong DB dùng chung.
    if (originalPeriod !== undefined) await setPeriod(originalPeriod)

    // O17 — trả mô hình lương + số ngày công chuẩn về gốc, và xoá ngày vắng đã tạo.
    await db.query(`DELETE FROM member_absences WHERE reason LIKE '_smoke-pages%'`)
    if (subjectId) await setSalary(subjectId, 'PIECE_RATE', null)
    if (originalStdDays !== undefined) {
      await db.query(`UPDATE organizations SET standard_work_days = $1`, [originalStdDays])
    }

    // Dọn khoản tạm ứng do chính ca kiểm tạo — xoá CỨNG bằng SQL vì đường API là xoá
    // mềm, và một hàng `deleted_at` để lại vẫn là rác trong UAT.
    await db.query(`DELETE FROM advance_deductions WHERE note = '_smoke-pages'`)
    const [{ role }] = (
      await db.query(`SELECT role FROM organization_members WHERE id = $1`, [owner.member_id])
    ).rows
    console.log(`\n  ${role === 'OWNER' ? '✓' : '✗'} Owner thật vẫn role=${role}`)
    if (role !== 'OWNER') fail++

    console.log(`\n${pass} pass, ${fail} fail`)
    await db.end()
    process.exit(fail === 0 ? 0 : 1)
  }
}

main()
