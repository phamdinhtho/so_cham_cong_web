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
 * Hai kiểm tra:
 *   1. **vi và en có cùng tập khoá** (đệ quy). Lệch là lỗi runtime ở đúng locale
 *      thiếu khoá — thứ rất dễ lọt vì ta hầu như chỉ mở tiếng Việt.
 *   2. **Mọi `nav.<key>` dùng trong `src/` đều tồn tại** ở cả 2 locale. Giới hạn ở
 *      `nav.*` có chủ đích: đó là chỗ khoá bị xoá khi đổi cấu trúc màn hình, và
 *      quét mọi lời gọi `t('...')` cần phân giải namespace theo ngữ cảnh — phức
 *      tạp hơn nhiều mà bắt được ít hơn.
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
      problems.push(`\`nav.${key}\` dùng ở ${file} nhưng THIẾU \`common.nav.${key}\` ở ${locale}.json`)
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
console.log(`check-messages: OK — ${total} khoá khớp giữa ${LOCALES.join('/')}, ${navReferences.size} tham chiếu nav hợp lệ`)
