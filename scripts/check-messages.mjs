#!/usr/bin/env node
/**
 * Kiểm tính toàn vẹn của `src/messages/{vi,en}.json` **và của các lời gọi tới nó**.
 *
 * Vì sao cần: **next-intl resolve khoá message lúc CHẠY, không lúc build.** Một
 * khoá bị xoá mà code còn dùng sẽ khiến `npm run build` **pass** rồi trang lỗi
 * `MISSING_MESSAGE` ngay khi người dùng mở. Đã xảy ra thật 2026-07-30: gộp 3
 * trang thành `/reconcile` làm xoá `common.nav.stats`, trong khi trang chủ vẫn
 * `common('nav.stats')` — build sạch, trang chủ vỡ.
 *
 * Sáu kiểm tra:
 *   1. **vi và en có cùng tập khoá** (đệ quy). Lệch là lỗi runtime ở đúng locale
 *      thiếu khoá — thứ rất dễ lọt vì ta hầu như chỉ mở tiếng Việt.
 *   2. **Mọi `nav.<key>` dùng trong `src/` đều tồn tại** ở cả 2 locale. Giới hạn ở
 *      `nav.*` có chủ đích: đó là chỗ khoá bị xoá khi đổi cấu trúc màn hình.
 *      ⚠️ Bản đầu của mục này còn viết *"quét mọi lời gọi `t('...')` … bắt được ít
 *      hơn"* — **nửa sau đã sai**: kiểm tra 5 (bản tổng quát) bắt được cả 2 lỗi
 *      runtime thật trong ngày, còn kiểm tra 2 không bắt được cái nào. Nửa đầu
 *      ("phức tạp hơn nhiều") thì đúng — xem 2 chốt an toàn ở kiểm tra 5.
 *   3. **Mọi mục trong `NAV`/`APP_NAV` của `src/lib/nav.ts` có copy.** Thêm
 *      2026-07-30 vì kiểm tra 2 có lỗ: nav được render bằng template literal
 *      `t(\`nav.${item.key}\`)`, mà kiểm tra 2 chỉ thấy chuỗi hằng.
 *   4. **Namespace mà Client Component dùng đều có trong `clientMessages`** của
 *      `[locale]/layout.tsx`. Thêm 2026-07-30 sau lỗi runtime `Could not resolve
 *      'org'`: layout cố ý chỉ gửi một allowlist namespace sang client, nên khoá
 *      **có tồn tại** ở cả 2 locale mà vẫn thiếu **chỉ ở phía client** — kiểm tra
 *      1–3 đều pass, `npm run build` cũng pass.
 *
 *   5. **Mọi khoá `t('...')` dạng chuỗi hằng đều tồn tại, ở MỌI namespace.** Thêm
 *      2026-07-30 sau lỗi runtime `Could not resolve 'account.modeLabel'` — ca mà
 *      **cả 4 kiểm tra trên đều pass**: khoá thiếu ở cả 2 locale, không phải `nav.*`,
 *      không phải mục nav, và `account` **có** trong allowlist client. Thiếu là một
 *      *khoá bên trong* namespace.
 *
 *   6. 🆕 **Khoá có placeholder thì chỗ gọi phải truyền tham số.** Thêm 2026-09-02
 *      sau lỗi runtime `FORMATTING_ERROR: The intl string context variable "count"
 *      was not provided` trên `/payroll`.
 *
 *      Ca này đáng ghi vì nó là lần đầu **chính file này** có điểm mù: 5 kiểm tra
 *      trên **đều pass**, và pass *đúng* — khoá `payroll.bulkSkippedZero` **có đủ**
 *      ở cả vi và en, namespace đúng, allowlist đúng. Thứ sai không nằm ở
 *      `messages/`, nó nằm ở **chỗ gọi**: `t('bulkSkippedZero')` gọi trần một chuỗi
 *      có `{count}`.
 *
 *      Bài học rút ra: *"khoá có tồn tại"* và *"lời gọi hợp lệ"* là **hai câu hỏi
 *      khác nhau**, và trước 02/09 file này chỉ trả lời câu đầu.
 *
 *      `.raw()` được **miễn** — nó cố ý trả chuỗi chưa format nên không ném lỗi, và
 *      đó là cách hợp lệ để lấy khuôn rồi tự nội suy phía client (repo dùng cách
 *      này ở `t('newsletter.sent', { email: '{email}' })`).
 *
 * 📌 Cả 5 kiểm tra thêm sau đều ra đời từ **một lỗi runtime thật đã xảy ra**, không
 * phải từ suy đoán. Mỗi lần là cùng một kiểu: next-intl làm việc lúc CHẠY, nên
 * `build` xanh không nói gì về việc trang có mở được hay không.
 *
 * ⚠️ Kiểm tra 5 **không phủ hết**: nó bỏ qua trọn file khi không xác định tĩnh được
 * namespace của biến `t`. Số file bị bỏ qua được **in ra mỗi lần chạy** — đọc dòng
 * đó, đừng chỉ đọc chữ "OK".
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

// ── 5. mọi khoá literal `t('...')` đều tồn tại, ở MỌI namespace ───────────
/**
 * 🔴 Thêm 2026-07-30 sau lỗi runtime thứ hai trong cùng một ngày:
 * `MISSING_MESSAGE: Could not resolve 'account.modeLabel'`.
 *
 * Kiểm tra 1–4 **đều pass** với lỗi đó: khoá thiếu ở **cả hai** locale (nên kiểm 1
 * không thấy), không phải khoá `nav.*` (kiểm 2), không phải mục nav (kiểm 3), và
 * `account` **có** trong allowlist client (kiểm 4) — thứ thiếu là một *khoá bên
 * trong* namespace.
 *
 * ## Về nhận định cũ ở kiểm tra 2
 *
 * Kiểm tra 2 tự giới hạn ở `nav.*` với lý do bản tổng quát *"phức tạp hơn nhiều mà
 * bắt được ít hơn"*. Nửa sau của câu đó **đã được chứng minh sai bằng dữ liệu**: cả
 * hai lỗi MISSING_MESSAGE thật trong ngày đều bị kiểm tra 5 bắt, còn kiểm tra 2
 * không bắt được cái nào. Nhưng nửa đầu thì **đúng** — bản đầu tiên của kiểm tra 5
 * bắn ra **23 báo động sai** trong một file duy nhất. Nên nó cần 2 chốt an toàn ở
 * dưới, chứ không phải chỉ quét thô.
 *
 * ## Hai chốt an toàn, và vì sao thà bỏ sót hơn báo sai
 *
 * Chính file này đã ghi: *"một cái quét thô hơn sẽ ồn tới mức người ta bỏ qua nó —
 * mà công cụ bị bỏ qua thì tệ hơn không có"*. Nên khi **không chắc** biến `t` đang
 * thuộc namespace nào, ta **bỏ qua cả file** thay vì đoán:
 *
 * 1. **Namespace động** — `useTranslations(namespace)` với `namespace` là biến
 *    (`ForgotPasswordForm.tsx` làm đúng vậy để dùng chung một form cho 4 bước).
 *    Không thể biết lúc tĩnh.
 * 2. **Cùng tên biến, hai namespace khác nhau trong một file** — `const t` khai ở
 *    2 component trong cùng file, mỗi cái một namespace. Regex không có phạm vi
 *    (scope) nên không phân biệt được lời gọi nào thuộc cái nào.
 *
 * Số file bị bỏ qua được **in ra**, không im lặng: một lỗ đã biết và đo được thì
 * còn xử lý được, một lỗ vô hình thì không.
 *
 * 📌 Template literal (`` t(`role.${x}`) ``) và biến (`t(key)`) cũng bị bỏ qua —
 * không thể biết giá trị lúc tĩnh. Đó cũng là lý do kiểm tra 3 phải tồn tại riêng
 * cho mảng nav.
 */
const NS_LITERAL = [
  // const t = useTranslations('org')                                → client
  /const\s+([A-Za-z_$][\w$]*)\s*=\s*useTranslations\(\s*['"]([^'"]*)['"]\s*\)/g,
  // const t = await getTranslations('org')                          → server, ngắn
  /const\s+([A-Za-z_$][\w$]*)\s*=\s*await\s+getTranslations\(\s*['"]([^'"]*)['"]\s*\)/g,
  // const t = await getTranslations({ locale, namespace: 'org' })   → server
  /const\s+([A-Za-z_$][\w$]*)\s*=\s*await\s+getTranslations\(\s*\{[^}]*namespace:\s*['"]([^'"]*)['"]/g,
]

/** `useTranslations(bien)` / `getTranslations(bien)` — namespace không tĩnh được. */
const NS_DYNAMIC = /(?:useTranslations|getTranslations)\(\s*(?!['"[{)])/g

/** Giá trị chuỗi của một khoá dạng `a.b.c`, hoặc `undefined` nếu không có. */
function messageAt(locale, dottedKey) {
  let node = messages[locale]
  for (const part of dottedKey.split('.')) {
    if (node === null || typeof node !== 'object') return undefined
    node = node[part]
  }
  return typeof node === 'string' ? node : undefined
}

/**
 * Tên các placeholder trong một chuỗi ICU: `{count}`, `{count, plural, …}`.
 * Bỏ qua `{{` (thoát) — không có trong repo này nhưng rẻ để chắc.
 */
function placeholdersIn(message) {
  const names = new Set()
  for (const m of message.matchAll(/\{\s*([A-Za-z_$][\w$]*)\s*[,}]/g)) names.add(m[1])
  return names
}

let literalKeysChecked = 0
let placeholderCallsChecked = 0
const skippedFiles = []

for (const file of walkFiles(SRC_DIR)) {
  const source = stripComments(readFileSync(file, 'utf8'))

  /** biến → namespace ('' = gốc, khi `useTranslations()` không tham số) */
  const nsOf = new Map()
  let ambiguous = false
  for (const re of NS_LITERAL) {
    for (const m of source.matchAll(re)) {
      const [, varName, ns] = m
      // Chốt 2: cùng tên biến, hai namespace khác nhau → không dám đoán.
      if (nsOf.has(varName) && nsOf.get(varName) !== ns) ambiguous = true
      nsOf.set(varName, ns)
    }
  }
  if (nsOf.size === 0) continue

  // Chốt 1: file có namespace động thì mọi biến trong đó đều không đáng tin.
  if (NS_DYNAMIC.test(source)) ambiguous = true
  NS_DYNAMIC.lastIndex = 0 // regex có cờ `g` — không reset là lần test sau lệch.

  if (ambiguous) {
    skippedFiles.push(file)
    continue
  }

  for (const [varName, ns] of nsOf) {
    // `t('k')`, `t.rich('k')`, `t.raw('k')` — chỉ CHUỖI HẰNG. `\b` để `t` không
    // khớp phần cuối của một tên khác (vd. `format`).
    // Nhóm 1 = `.rich`/`.raw` (nếu có) · 2 = khoá · 3 = ký tự ngay sau chuỗi
    // khoá, dùng cho kiểm tra 6: `)` nghĩa là KHÔNG có tham số thứ hai.
    const callRe = new RegExp(
      `\\b${varName}(\\.rich|\\.raw)?\\(\\s*['"]([A-Za-z0-9_.]+)['"]\\s*(.?)`,
      'g',
    )
    for (const m of source.matchAll(callRe)) {
      const [, method, key, nextChar] = m
      const full = ns ? `${ns}.${key}` : key
      literalKeysChecked++
      for (const locale of LOCALES) {
        if (!keySets[locale].has(full)) {
          problems.push(`\`${varName}('${key}')\` ở ${file} → THIẾU \`${full}\` ở ${locale}.json`)
        }
      }

      // ── 6. khoá có placeholder thì chỗ gọi PHẢI truyền tham số ──────────
      //
      // `.raw` được miễn: nó CỐ Ý trả chuỗi chưa format (không ném lỗi), và đó
      // là cách hợp lệ để lấy khuôn rồi tự nội suy sau.
      if (method === '.raw') continue
      for (const locale of LOCALES) {
        const message = messageAt(locale, full)
        if (message === undefined) continue
        const names = placeholdersIn(message)
        if (names.size === 0) continue
        placeholderCallsChecked++
        if (nextChar === ')') {
          problems.push(
            `\`${varName}('${key}')\` ở ${file} → khoá \`${full}\` (${locale}.json) cần ` +
              `tham số {${[...names].join(', ')}} nhưng chỗ gọi KHÔNG truyền gì. ` +
              `next-intl sẽ ném FORMATTING_ERROR lúc render. ` +
              `Muốn lấy khuôn để tự nội suy thì truyền chính placeholder ` +
              `(vd. \`{ ${[...names][0]}: '{${[...names][0]}}' }\`) hoặc dùng \`${varName}.raw()\`.`,
          )
        }
        break // một locale là đủ — kiểm 1 đã bảo đảm hai bên cùng tập khoá
      }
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
    `${navReferences.size} tham chiếu nav hằng, ${navKeysFromArrays.size} mục nav, ` +
    `${allowlist.size} namespace client, ${literalKeysChecked} khoá literal, ` +
    `${placeholderCallsChecked} lời gọi có placeholder`,
)

/*
 * In ra chỗ CHƯA phủ được — không im lặng.
 *
 * Kiểm tra 5 bỏ qua trọn file khi không xác định được namespace của biến `t` (xem
 * hai chốt an toàn ở trên). Nếu không in ra, dòng "OK" phía trên sẽ đọc thành "đã
 * kiểm hết", mà thực tế có file không được kiểm khoá nào — đúng kiểu ngộ nhận mà
 * cả file này tồn tại để chống.
 */
if (skippedFiles.length > 0) {
  console.log(
    `  ↳ kiểm tra 5 bỏ qua ${skippedFiles.length} file (namespace không xác định tĩnh được): ` +
      skippedFiles.join(', '),
  )
}
