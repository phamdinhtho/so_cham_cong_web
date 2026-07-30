#!/usr/bin/env node
/**
 * Kiểm tính toàn vẹn của `src/messages/{vi,en}.json`.
 *
 * Vì sao cần: **next-intl resolve khoá message lúc CHẠY, không lúc build.** Một
 * khoá bị xoá mà code còn dùng sẽ khiến `npm run build` **pass** rồi trang lỗi
 * `MISSING_MESSAGE` ngay khi người dùng mở. Đã xảy ra thật 2026-07-30: gộp 3
 * trang thành `/reconcile` làm xoá `common.nav.stats`, trong khi trang chủ vẫn
 * `common('nav.stats')` — build sạch, trang chủ vỡ.
 *
 * Bốn kiểm tra:
 *   1. **vi và en có cùng tập khoá** (đệ quy). Lệch là lỗi runtime ở đúng locale
 *      thiếu khoá — thứ rất dễ lọt vì ta hầu như chỉ mở tiếng Việt.
 *   2. **Mọi `nav.<key>` dùng trong `src/` đều tồn tại** ở cả 2 locale. Giới hạn ở
 *      `nav.*` có chủ đích: đó là chỗ khoá bị xoá khi đổi cấu trúc màn hình, và
 *      quét mọi lời gọi `t('...')` cần phân giải namespace theo ngữ cảnh — phức
 *      tạp hơn nhiều mà bắt được ít hơn.
 *   3. **Mọi mục trong `NAV`/`APP_NAV` của `src/lib/nav.ts` có copy.** Thêm
 *      2026-07-30 vì kiểm tra 2 có lỗ: nav được render bằng template literal
 *      `t(\`nav.${item.key}\`)`, mà kiểm tra 2 chỉ thấy chuỗi hằng.
 *   4. **Namespace mà Client Component dùng đều có trong `clientMessages`** của
 *      `[locale]/layout.tsx`. Thêm 2026-07-30 sau lỗi runtime `Could not resolve
 *      'org'`: layout cố ý chỉ gửi một allowlist namespace sang client, nên khoá
 *      **có tồn tại** ở cả 2 locale mà vẫn thiếu **chỉ ở phía client** — kiểm tra
 *      1–3 đều pass, `npm run build` cũng pass.
 *
 * 📌 Cả 3 kiểm tra thêm sau đều ra đời từ **một lỗi runtime thật đã xảy ra**, không
 * phải từ suy đoán. Mỗi lần là cùng một kiểu: khoá message giải quyết lúc CHẠY, nên
 * `build` xanh không nói gì về việc trang có mở được hay không.
 *
 * Chạy: `npm run check:messages`
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const MESSAGES_DIR = 'src/messages'
const SRC_DIR = 'src'
const LOCALES = ['vi', 'en']

function flattenKeys(value, prefix = '') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  )
}

function walkFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return walkFiles(full)
    return ['.ts', '.tsx'].includes(extname(name)) ? [full] : []
  })
}

const messages = Object.fromEntries(
  LOCALES.map((locale) => [
    locale,
    JSON.parse(readFileSync(join(MESSAGES_DIR, `${locale}.json`), 'utf8')),
  ]),
)

const problems = []

// ── 1. vi/en cùng tập khoá ────────────────────────────────────────────────
const keySets = Object.fromEntries(
  LOCALES.map((locale) => [locale, new Set(flattenKeys(messages[locale]))]),
)
for (const locale of LOCALES) {
  const other = LOCALES.find((l) => l !== locale)
  for (const key of keySets[locale]) {
    if (!keySets[other].has(key)) {
      problems.push(`Khoá \`${key}\` có ở ${locale}.json nhưng THIẾU ở ${other}.json`)
    }
  }
}

// ── 2. mọi `nav.<key>` dùng trong src đều tồn tại ─────────────────────────
/**
 * Bỏ comment trước khi quét, và chỉ nhận dạng **lời gọi hàm** `xxx('nav.key')`.
 *
 * Hai bước này đều cần, học từ 2 false positive của bản đầu:
 *   - Comment giải thích chứa nguyên văn `common('nav.stats')` → báo lỗi cho một
 *     khoá không còn được dùng thật.
 *   - `src/lib/contact.ts` nhắc tên file `nav.ts` trong comment → tưởng là khoá
 *     message `nav.ts`.
 *
 * Một cái quét thô hơn sẽ ồn tới mức người ta bỏ qua nó — mà công cụ bị bỏ qua
 * thì tệ hơn không có.
 */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

const navReferences = new Map()
for (const file of walkFiles(SRC_DIR)) {
  const source = stripComments(readFileSync(file, 'utf8'))
  for (const match of source.matchAll(/[A-Za-z_$][\w$]*\(\s*['"`]nav\.([A-Za-z0-9_]+)['"`]/g)) {
    if (!navReferences.has(match[1])) navReferences.set(match[1], file)
  }
}
for (const [key, file] of navReferences) {
  for (const locale of LOCALES) {
    if (!keySets[locale].has(`common.nav.${key}`)) {
      problems.push(
        `\`nav.${key}\` dùng ở ${file} nhưng THIẾU \`common.nav.${key}\` ở ${locale}.json`,
      )
    }
  }
}

// ── 3. mọi key trong `NAV`/`APP_NAV` của nav.ts đều có copy ───────────────
/**
 * 🔴 Lỗ của kiểm tra 2, bít ngày 2026-07-30 khi thêm mục nav `org`.
 *
 * `AppShell`/`Footer` render nav bằng **`t(\`nav.${item.key}\`)`** — một template
 * literal. Kiểm tra 2 chỉ nhận chuỗi hằng, nên nó **không thấy** các khoá này:
 * thêm một mục vào `APP_NAV` mà quên copy sẽ lọt qua cả `build`, cả
 * `check:messages`, rồi vỡ lúc chạy — đúng loại lỗi mà file này tồn tại để chặn.
 *
 * Đọc thẳng `nav.ts` bằng regex thay vì import: script là ESM thuần, không có
 * bước biên dịch TS, nên `import('@/lib/nav')` không chạy được ở đây.
 */
const navSource = readFileSync(join(SRC_DIR, 'lib/nav.ts'), 'utf8')
const navKeysFromArrays = new Set(
  [...stripComments(navSource).matchAll(/\{\s*key:\s*'([A-Za-z0-9_]+)'/g)].map((m) => m[1]),
)
if (navKeysFromArrays.size === 0) {
  // Không tìm thấy gì nghĩa là regex đã lệch khỏi cấu trúc `nav.ts` — báo lỗi
  // thay vì im lặng "OK", vì im lặng ở đây là mất hẳn kiểm tra 3.
  problems.push('Không đọc được key nào từ src/lib/nav.ts — regex của kiểm tra 3 đã lỗi thời')
}
for (const key of navKeysFromArrays) {
  for (const locale of LOCALES) {
    if (!keySets[locale].has(`common.nav.${key}`)) {
      problems.push(
        `\`${key}\` có trong mảng nav ở src/lib/nav.ts nhưng THIẾU \`common.nav.${key}\` ở ${locale}.json`,
      )
    }
  }
}

// ── 4. namespace của Client Component phải có trong `clientMessages` ──────
/**
 * 🔴 Thêm 2026-07-30 sau một lỗi runtime thật: `MISSING_MESSAGE: Could not resolve
 * 'org'`. Màn `/org` thêm namespace `org` + 2 Client Component dùng nó, nhưng
 * không thêm vào danh sách `clientMessages` ở `[locale]/layout.tsx`.
 *
 * `npm run build` pass, kiểm tra 1–3 pass — vì khoá **có tồn tại** ở cả 2 locale.
 * Thứ thiếu là ở chỗ khác: layout cố ý **chỉ gửi một allowlist namespace** sang
 * client (để không nhồi nguyên văn chính sách quyền riêng tư vào payload mọi
 * trang), nên một namespace ngoài allowlist là `undefined` **chỉ ở phía client**.
 *
 * Layout đã có sẵn một comment cảnh báo đúng điều này. Nó không đủ — người sửa
 * (chính tôi) đọc rồi vẫn bỏ sót. Nên chuyển nó thành kiểm tra máy chạy.
 *
 * Cách nhận biết Client Component: file có `'use client'` ở đầu. Chỉ quét file có
 * chỉ thị đó, vì Server Component đọc thẳng từ `getTranslations` và **không** đi
 * qua allowlist — bắt chúng vào đây sẽ đòi gửi cả `privacy`/`terms` sang client,
 * đúng thứ allowlist tồn tại để tránh.
 */
const LAYOUT = 'src/app/[locale]/layout.tsx'
const layoutSource = readFileSync(LAYOUT, 'utf8')
const clientBlock = layoutSource.match(/const clientMessages = \{([\s\S]*?)\n {2}\}/)
if (!clientBlock) {
  // Không đọc được allowlist = mất hẳn kiểm tra 4. Báo lỗi thay vì im lặng "OK".
  problems.push(
    `Không đọc được \`const clientMessages = {...}\` trong ${LAYOUT} — regex của kiểm tra 4 đã lỗi thời`,
  )
}
const allowlist = new Set(
  clientBlock
    ? [...stripComments(clientBlock[1]).matchAll(/^\s*([A-Za-z0-9_]+)\s*:/gm)].map((m) => m[1])
    : [],
)

for (const file of walkFiles(SRC_DIR)) {
  const raw = readFileSync(file, 'utf8')
  // `'use client'` phải ở đầu file mới có hiệu lực — kiểm 3 dòng đầu, không phải
  // cả file (một chuỗi `'use client'` nằm trong comment giữa file không tính).
  const isClient = /^\s*(['"])use client\1/.test(raw)
  if (!isClient) continue
  const source = stripComments(raw)
  for (const m of source.matchAll(/useTranslations\(\s*['"`]([A-Za-z0-9_]+)['"`]/g)) {
    const ns = m[1]
    if (!allowlist.has(ns)) {
      problems.push(
        `\`${file}\` là Client Component dùng useTranslations('${ns}') nhưng '${ns}' KHÔNG có trong clientMessages ở ${LAYOUT}`,
      )
    }
  }
}

if (problems.length > 0) {
  console.error(`check-messages: ${problems.length} vấn đề\n`)
  for (const problem of problems) console.error(`  ✗ ${problem}`)
  console.error('\nnext-intl resolve khoá LÚC CHẠY — những lỗi này build sẽ không bắt được.')
  process.exit(1)
}

const total = keySets[LOCALES[0]].size
console.log(
  `check-messages: OK — ${total} khoá khớp giữa ${LOCALES.join('/')}, ` +
    `${navReferences.size} tham chiếu nav hằng + ${navKeysFromArrays.size} mục nav + ${allowlist.size} namespace client`,
)
