/**
 * Chặn sớm: cả **hai** server phải đang chạy trước khi bộ e2e bắt đầu.
 *
 * 🔴 Thiếu một server thì **mọi** ca đỏ cùng lúc với thông báo vô nghĩa
 * ("Timeout waiting for selector"). Báo ở đây là nói đúng một lần, đúng lý do.
 */
const WEB = process.env.E2E_WEB_BASE ?? 'http://localhost:3000'
const API = process.env.E2E_API_BASE ?? 'http://localhost:3002/api'

async function alive(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { redirect: 'manual' })
    // 401/404 cũng là "có server trả lời" — chỉ ECONNREFUSED mới là chết.
    return res.status > 0
  } catch {
    return false
  }
}

export default async function globalSetup() {
  const [webUp, apiUp] = await Promise.all([
    alive(WEB),
    alive(`${API}/organizations/me`),
  ])

  const missing: string[] = []
  if (!webUp) missing.push(`web ${WEB} — chạy \`npm run dev\` trong so_cham_cong_web`)
  if (!apiUp) missing.push(`backend ${API} — chạy \`npm run dev\` trong so_cham_cong_backend`)

  if (missing.length) {
    throw new Error(
      `\n⛔ Bộ e2e cần cả hai server đang chạy:\n  - ${missing.join('\n  - ')}\n`,
    )
  }
}
