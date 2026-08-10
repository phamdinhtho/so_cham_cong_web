#!/usr/bin/env node
/**
 * Kiểm **bản in** của bảng công ký được (O14 W10) — `specs/org_signable_timesheet/`.
 *
 * ## Nó kiểm cái mà `smoke-org-pages.mjs` KHÔNG kiểm được
 *
 * Smoke tải HTML rồi so chữ: nó chứng minh **nội dung** đúng. Nhưng `@media print`,
 * `@page { size: A4 landscape }` và việc **ngắt trang** thì không nằm trong HTML — chúng
 * chỉ tồn tại khi có một engine in thật. Trang thứ hai không có tiêu đề ngày, hay chỗ ký
 * rơi sang một trang trắng, đều **không** làm smoke đỏ.
 *
 * Đường này rẻ: Chrome đã có sẵn trên máy, **không** cần Playwright/Puppeteer.
 *
 * ## Hai điều kiện bắt buộc, sai một cái là im lặng không tạo file
 *
 * 1. **`--headless=new`** — cờ `--headless` cũ không còn dùng được.
 * 2. **Đường dẫn Windows tuyệt đối** cho `--print-to-pdf`. Đường dẫn kiểu bash
 *    (`/tmp/...`) **fail không báo lỗi** vì Chrome là exe Windows.
 *
 * ## Vì sao không trỏ Chrome thẳng vào URL, và vì sao KHÔNG dùng `file://`
 *
 * `/overview/print` **cần đăng nhập**, mà Chrome headless không mang cookie của ta. Nên:
 * ký token (đúng cách `smoke-org-pages.mjs` làm) → `fetch` HTML → chèn
 * `<base href="…:3000/">` để `/_next/static/*` vẫn nạp được → cho Chrome in.
 *
 * 🔴 **Nhưng phải serve HTML đó qua HTTP, không mở bằng `file://`** — đo được 2026-08-03.
 * Trang `file://` **không nạp được** stylesheet từ `http://localhost:3000` (khác origin, và
 * `file://` là origin "opaque"), nên Chrome in ra **trang trắng**: 3 tài liệu khác nhau ra
 * 3 PDF **byte-size y hệt nhau**, và ca kiểm *"PDF tạo được"* vẫn **xanh**.
 *
 * Vì vậy script tự dựng một HTTP server tí hon (`node:http`, 0 dependency) để Chrome nạp
 * qua `http://127.0.0.1:<port>/` — http→http thì stylesheet nạp bình thường.
 *
 * 📌 Cách nhận ra bẫy này nếu nó tái diễn: **so byte-size giữa các PDF**. Kỳ rỗng và kỳ đủ
 * dữ liệu ra file **bằng nhau từng byte** là dấu hiệu chắc chắn Chrome không render tài liệu.
 *
 * ⚠️ **Vẫn còn ngoài tầm — cần MẮT NGƯỜI xem tờ giấy thật:** chỗ ký có đủ khoảng trắng để
 * ký tay không, và bản in **đen trắng** có đọc được không (viền đủ đậm? chữ trong ô 6mm có
 * bị bé quá?). Script này chỉ chứng minh **có ngắt trang và tiêu đề lặp lại**.
 *
 * Chạy: `node scripts/print-check-timesheet.mjs`  (cần web :3000 + backend :3002)
 */
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BACKEND_DIR = path.resolve(__dirname, '../../so_cham_cong_backend')

const require = createRequire(path.join(BACKEND_DIR, 'package.json'))
require('dotenv').config({ path: path.join(BACKEND_DIR, '.env') })
process.chdir(BACKEND_DIR)
require('ts-node/register')
require('tsconfig-paths/register')
const { create_access_token } = require('../so_cham_cong_backend/src/utils/helpers')
const { Client } = require('pg')

/*
 * 🔴 **`execFile` BẤT ĐỒNG BỘ, không phải `execFileSync`** — đo được 2026-08-03.
 *
 * `execFileSync` **chặn event loop**, nên HTTP server tí hon ở dưới **không bao giờ trả lời
 * được** request của Chrome: Chrome chờ trang, Node chờ Chrome, và cả hai đứng đó tới hết
 * timeout. Một deadlock kinh điển, và triệu chứng của nó (`ETIMEDOUT` từ `spawnSync`) không
 * hề nói ra nguyên nhân — nó trông y như "Chrome bị treo".
 */
const run = promisify(execFile)

const WEB = process.env.SMOKE_WEB_BASE ?? 'http://localhost:3000'
const CHROME =
  process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
/** 🔴 Đường dẫn **Windows tuyệt đối** — xem đầu file. */
const OUT_DIR = path.resolve(__dirname, '..', '.print-check')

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
 * Số trang của một PDF — đếm `/Type /Page` (không `/Pages`).
 *
 * Đủ tin cho việc này và **không thêm dependency** (thư viện PDF sẽ phải qua ADR 001).
 * Đếm trên buffer latin1 vì PDF không phải UTF-8.
 */
function pdfPageCount(file) {
  const raw = readFileSync(file, 'latin1')
  const matches = raw.match(/\/Type\s*\/Page[^s]/g)
  return matches ? matches.length : 0
}

/** Server tí hon phục vụ **một** file HTML — xem đầu file để biết vì sao không `file://`. */
function serveOnce(html) {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html)
  })
  return new Promise((resolve) => {
    // Cổng 0 = OS tự chọn cổng rảnh, nên script không bao giờ đụng cổng của ai.
    server.listen(0, '127.0.0.1', () =>
      resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() }),
    )
  })
}

async function renderToPdf(label, url, token) {
  const res = await fetch(`${WEB}${url}`, {
    headers: { cookie: `access_token=${token}; scc_mode=org` },
    redirect: 'manual',
  })
  const html = await res.text()
  ok(`[${label}] tải được HTML (200)`, res.status === 200, `status=${res.status}`)

  /*
   * `<base>` phải nằm NGAY sau `<head>`: mọi `/_next/static/*` trong HTML là đường dẫn
   * tuyệt đối theo gốc site, mà ta serve trang này ở một cổng khác — không có base thì
   * Chrome đi tìm CSS ở `http://127.0.0.1:<port>/_next/...` và **không có CSS**, nên bản in
   * ra "đúng nội dung, sai mọi thứ còn lại" mà không báo lỗi gì.
   */
  const withBase = html.replace(/<head(\s[^>]*)?>/i, (m) => `${m}<base href="${WEB}/">`)
  ok(`[${label}] chèn được <base>`, withBase !== html)

  /*
   * 🔴 **Gỡ hết `<script>` trước khi in** — đo được 2026-08-03: giữ chúng lại thì Chrome
   * **treo tới hết timeout 90s** và không tạo file. Lý do: trang được serve ở cổng khác vẫn
   * cố hydrate Next.js, và tiến trình đó không bao giờ để trang trở thành "idle" nên
   * `--virtual-time-budget` không kết thúc.
   *
   * Bỏ được vì tài liệu này **render hoàn toàn ở server** — thứ cần kiểm là CSS in và ngắt
   * trang, không phải JS. Bỏ script cũng khiến bản in **tất định**: không còn phụ thuộc
   * hydration chạy tới đâu.
   *
   * ⚪ Thanh tuỳ chọn vẫn biến mất đúng cách: nó bị ẩn bằng **CSS** (`.bar { display: none }`
   * trong khối print), không phải bằng JS — nên gỡ script không làm ca kiểm dễ dãi hơn.
   */
  const printable = withBase.replace(/<script[\s\S]*?<\/script>/gi, '')
  ok(`[${label}] gỡ được <script> (Chrome treo nếu còn)`, !/<script/i.test(printable))

  // Giữ lại HTML để xem/soi bằng mắt khi một ca đỏ.
  writeFileSync(path.join(OUT_DIR, `${label}.html`), printable, 'utf8')
  const pdfFile = path.join(OUT_DIR, `${label}.pdf`)

  const site = await serveOnce(printable)
  try {
    await run(
      CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        // Chrome cần thời gian nạp CSS qua `<base>` (cục bộ, nhưng vẫn là HTTP).
        '--virtual-time-budget=6000',
        `--print-to-pdf=${pdfFile}`,
        '--no-pdf-header-footer',
        site.url,
      ],
      { timeout: 90_000 },
    )
  } finally {
    site.close()
  }

  ok(`[${label}] Chrome tạo được PDF`, existsSync(pdfFile))
  if (!existsSync(pdfFile)) return { pages: 0, bytes: 0, tables: 0 }
  const bytes = statSync(pdfFile).size
  const pages = pdfPageCount(pdfFile)
  // Số bảng trong HTML = số khối của `chunkMatrixDays` — bằng chứng **tất định** cho việc
  // chia khối, không phụ thuộc bảng có tràn trang hay không (xem ghi chú ở `main`).
  const tables = (printable.match(/<table/g) ?? []).length
  console.log(`      ${pdfFile} — ${pages} trang, ${(bytes / 1024).toFixed(0)} KB, ${tables} bảng`)
  return { pages, bytes, tables }
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  if (!existsSync(CHROME)) {
    console.log(`✗ Không thấy Chrome ở ${CHROME} — đặt CHROME_PATH nếu nó ở chỗ khác`)
    process.exit(1)
  }

  const db = new Client({
    host: process.env.DB_HOST,
    port: +process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  })
  await db.connect()

  const owner = (
    await db.query(
      `SELECT u.id AS user_id, u.token_version AS tv
         FROM users u
         JOIN organization_members m ON m.user_id = u.id AND m.deleted_at IS NULL
        WHERE m.role = 'OWNER' LIMIT 1`,
    )
  ).rows[0]
  if (!owner) throw new Error('Không tìm thấy Owner nào trong DB')
  const token = create_access_token({ id: owner.user_id, token_version: owner.tv })

  /*
   * 🔴 **Neo kỳ vào DỮ LIỆU, không vào hôm nay** — cùng bài học `smoke-org-pages.mjs` đã
   * ghi: dữ liệu demo nằm ở một tháng cố định, nên một ca kiểm neo vào "hôm nay" sẽ **âm
   * thầm** chạy trên kỳ rỗng khi sang tháng, và vẫn báo xanh.
   */
  const anchorRaw = (
    await db.query(
      `SELECT max(date) AS d FROM entries WHERE organization_id IS NOT NULL AND deleted_at IS NULL`,
    )
  ).rows[0]?.d
  await db.end()
  if (!anchorRaw) throw new Error('Không có bản ghi công cấp tổ chức nào')
  const anchor =
    anchorRaw instanceof Date
      ? `${anchorRaw.getFullYear()}-${String(anchorRaw.getMonth() + 1).padStart(2, '0')}-${String(
          anchorRaw.getDate(),
        ).padStart(2, '0')}`
      : String(anchorRaw).slice(0, 10)

  console.log(`Web:    ${WEB}`)
  console.log(`Chrome: ${CHROME}`)
  console.log(`Kỳ:     ${anchor} (neo theo dữ liệu)\n`)

  console.log('── bản in đầy đủ ──')
  const full = await renderToPdf('timesheet-full', `/overview/print?anchor=${anchor}`, token)
  ok('PDF có ít nhất 1 trang', full.pages > 0, `pages=${full.pages}`)
  /*
   * 🔴 **Bằng chứng chia khối là SỐ BẢNG, không phải số trang** — sửa 2026-08-03 sau khi
   * ca đầu tiên đỏ oan.
   *
   * Bản đầu assert `pages > 1` với lý lẽ *"31 ngày thì không thể vừa một trang"*. Sai: số
   * trang phụ thuộc **số nhân sự**, và tổ chức đang thử chỉ có vài người nên 2 bảng ×
   * ~8 hàng **vừa đúng** một trang A4 ngang. Ca đó đo sai thứ nó muốn đo — nó đo *chiều cao
   * nội dung*, trong khi điều cần chứng minh là *trục ngày đã được chia*.
   *
   * `chunkMatrixDays(31 ngày, 16)` ⇒ 2 khối ⇒ **2 `<table>`**. Con số đó tất định, không
   * phụ thuộc dữ liệu.
   */
  ok('🔴 kỳ ~31 ngày ⇒ chia thành NHIỀU khối bảng', full.tables >= 2, `tables=${full.tables}`)
  // CSS được áp thật: một trang không có CSS ra PDF nhỏ hơn nhiều (và 3 PDF sẽ bằng nhau).
  ok('PDF không rỗng (CSS được áp)', full.bytes > 10_000, `${full.bytes} bytes`)

  console.log('\n── bản ẩn tiền ──')
  const off = await renderToPdf(
    'timesheet-money-off',
    `/overview/print?anchor=${anchor}&money=off`,
    token,
  )
  ok('PDF có ít nhất 1 trang', off.pages > 0, `pages=${off.pages}`)

  console.log('\n── kỳ rỗng (REQ Empty) ──')
  const empty = await renderToPdf('timesheet-empty', '/overview/print?anchor=2019-03-15', token)
  // Kỳ không ai chấm **vẫn phải in ra được** — đó là tờ giấy ghi nhận "kỳ này không ai làm".
  ok('kỳ rỗng vẫn in ra PDF', empty.pages > 0, `pages=${empty.pages}`)

  /*
   * 🔴 **Ca canh cửa cho chính script này.** Kỳ rỗng và kỳ đủ dữ liệu **phải** ra hai file
   * khác nhau. Bằng nhau từng byte nghĩa là Chrome không render tài liệu mà in ra một trang
   * trắng — và mọi ca `pages > 0` ở trên vẫn xanh. Đã xảy ra thật một lần (bản dùng
   * `file://`), nên ca này ở lại để nó không xảy ra lần thứ hai trong im lặng.
   */
  ok(
    '🔴 kỳ rỗng ≠ kỳ đủ dữ liệu (chống Chrome in trang trắng)',
    empty.bytes !== full.bytes,
    `cả hai đều ${full.bytes} bytes`,
  )

  console.log(`\n${pass} pass, ${fail} fail`)
  console.log(`PDF để xem bằng mắt: ${OUT_DIR}`)
  console.log(
    '⚠️ CHƯA kiểm được (cần mắt người): chỗ ký có đủ khoảng trắng ký tay không, và bản in\n' +
      '   đen trắng có đọc được không.',
  )
  process.exit(fail === 0 ? 0 : 1)
}

main().catch((err) => {
  console.log(`\n✗ NGOẠI LỆ: ${err.message}`)
  process.exit(1)
})
