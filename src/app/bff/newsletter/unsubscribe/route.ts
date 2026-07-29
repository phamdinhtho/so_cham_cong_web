import type { NextRequest } from 'next/server'
import { proxyBackendRequest } from '@/lib/auth-proxy'

/**
 * `POST /newsletter/unsubscribe` — huỷ nhận tin bằng token trong thư.
 * Contract: `../../../../../../specs/newsletter/design.api.md`.
 *
 * ⚠️ Chỉ `POST`, **không** export `GET`. Đây chính là ca mà `design.api.md`
 * § "Vì sao huỷ nhận là POST" mô tả: máy chủ thư tự nạp trước link để quét, nên
 * một `GET` huỷ nhận sẽ gỡ người dùng khỏi danh sách khi họ **chưa bấm gì** — và
 * không ai biết vì sao danh sách teo dần.
 *
 * 📌 Đây là route cho NGƯỜI (mở trang web rồi trang tự gọi). Bot huỷ nhận của
 * Gmail/Yahoo gọi thẳng `POST /newsletter/unsubscribe/one-click` ở backend, không
 * đi qua đây — nên **không** cần route BFF thứ tư.
 */
export function POST(req: NextRequest) {
  return proxyBackendRequest(req, '/newsletter/unsubscribe')
}
