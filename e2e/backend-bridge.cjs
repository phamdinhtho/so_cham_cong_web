#!/usr/bin/env node
/**
 * Cầu nối duy nhất từ bộ e2e sang **repo backend** — chạy như một TIẾN TRÌNH CON.
 *
 * ## Vì sao tiến trình con, không `require` thẳng trong `fixtures.ts`
 *
 * Đúc token phải dùng `create_access_token` **thật** của backend (TypeScript), tức phải
 * nạp `ts-node/register`. Nhưng Playwright **cũng** cài một hook `require` cho `.ts` để
 * biên dịch chính các file spec. Cắm ts-node đè lên trong cùng tiến trình là đặt hai bộ
 * biên dịch lên cùng một phần mở rộng — hỏng thì hỏng ở chỗ không liên quan gì.
 *
 * Tách ra tiến trình con là hết chuyện: ts-node sống trọn trong `node` này rồi chết.
 *
 * ## Vì sao KHÔNG chép hằng `JWT_SECRET` sang repo web
 *
 * Chép là nhân bản một bí mật sang repo thứ hai và đưa nó vào git. Nạp qua backend thì
 * bí mật ở nguyên một chỗ, và token luôn khớp với thứ server đang kiểm — kể cả khi
 * backend đổi cách ký.
 *
 * ## Dùng
 *
 * ```bash
 * node e2e/backend-bridge.cjs token <user_id> <token_version>
 * node e2e/backend-bridge.cjs sql '<câu SQL>' '<mảng tham số JSON>'
 * ```
 *
 * Kết quả in ra **stdout dạng JSON một dòng**. Mọi log khác đi stderr.
 */
const path = require('node:path')
const fs = require('node:fs')
const { createRequire } = require('node:module')

function findBackendDir() {
  let dir = __dirname
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, 'so_cham_cong_backend')
    if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate
    dir = path.dirname(dir)
  }
  throw new Error(
    'Không thấy `so_cham_cong_backend` ở cây thư mục cha. Bộ e2e cần cả hai repo nằm cạnh nhau.',
  )
}

const BACKEND_DIR = findBackendDir()
const backendRequire = createRequire(path.join(BACKEND_DIR, 'package.json'))
backendRequire('dotenv').config({ path: path.join(BACKEND_DIR, '.env') })

function mintToken(userId, tokenVersion) {
  // `tsconfig-paths` phân giải alias theo **cwd** — phải đứng trong backend lúc đăng ký.
  process.chdir(BACKEND_DIR)
  backendRequire('ts-node/register')
  backendRequire('tsconfig-paths/register')
  const { create_access_token } = backendRequire(path.join(BACKEND_DIR, 'src/utils/helpers'))
  return create_access_token({ id: userId, token_version: Number(tokenVersion) })
}

async function sql(text, params) {
  const { Client } = backendRequire('pg')
  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  })
  await client.connect()
  try {
    const res = await client.query(text, params)
    return res.rows
  } finally {
    await client.end()
  }
}

async function main() {
  const [command, a, b] = process.argv.slice(2)
  if (command === 'token') {
    process.stdout.write(JSON.stringify({ token: mintToken(a, b) }))
    return
  }
  if (command === 'sql') {
    process.stdout.write(JSON.stringify({ rows: await sql(a, b ? JSON.parse(b) : []) }))
    return
  }
  throw new Error(`Lệnh không biết: ${command}`)
}

main().catch((error) => {
  process.stderr.write(String(error?.stack ?? error))
  process.exit(1)
})
