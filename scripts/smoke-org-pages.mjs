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

  console.log(`Web:     ${WEB}`)
  console.log(`Owner:   ${owner.user_id}\n`)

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
        `SELECT id FROM organization_members WHERE display_name = 'Trần Văn Tư' LIMIT 1`,
      )
    ).rows[0]
    if (tu) {
      const slip = await page(`/slip?member=${tu.id}`, token)
      const st = textOf(slip.html)
      ok('phiếu của Trần Văn Tư → 200', slip.status === 200, `status=${slip.status}`)
      /*
       * 🔴 Ca đắt nhất của file: anh này có **đơn giá riêng** 420.000 đ/công (tầng 3 của
       * `resolve_rate`). Nếu web quên gọi `/workplace-rates?scope=org` thì số ra
       * 3.037.500 thay vì 4.117.500 — và con số sai đó **trông hoàn toàn bình thường**.
       */
      ok(
        'áp ĐƠN GIÁ RIÊNG (không phải đơn giá chung)',
        !st.includes('3.037.500'),
        'thấy 3.037.500 — web đã quên /workplace-rates?scope=org',
      )
      /*
       * 4 con số của phiếu Cá nhân KHÔNG được xuất hiện: tạm ứng cấp tổ chức là O9, chưa
       * có. In "Thực nhận" ở đây là hàm ý "đã trừ tạm ứng và không có" — sai về ý nghĩa.
       */
      ok('KHÔNG có dòng "Thực nhận" (O9 chưa có)', !st.includes('Thực nhận'))
      ok('KHÔNG có dòng "Đã ứng"', !st.includes('Đã ứng'))
    }

    const nam = (
      await db.query(
        `SELECT id FROM organization_members WHERE display_name = 'Lê Thị Năm' LIMIT 1`,
      )
    ).rows[0]
    if (nam) {
      const slip = await page(`/slip?member=${nam.id}`, token)
      const st = textOf(slip.html)
      // Chị này có 2 bản ghi `standard_hours = 0` → phải hiện DẤU GẠCH, không phải `0`.
      ok('bản ghi không quy đổi được → hiện dấu gạch', st.includes('—'), 'thiếu dấu gạch')
    }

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
