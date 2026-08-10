'use client'

import { type ReactNode, useEffect, useState } from 'react'
import { http } from '@/lib/http'
import s from './HomeAuthCta.module.css'

/**
 * Cụm nút CTA của trang chủ, đổi theo việc người xem **đã đăng nhập chưa**.
 *
 * Vì sao phải là Client Component: trang chủ có `export const dynamic = 'error'`
 * nên nó prerender **một lần lúc build** và không bao giờ đọc được cookie —
 * "Đăng nhập" là chuỗi **tĩnh** nằm trong HTML. Chủ dự án báo bug 2026-08-03:
 * chưa đăng xuất, bấm logo về trang chủ thì vẫn thấy nút Đăng nhập.
 *
 * Cách sửa đã chọn (B, xem `docs/feature-status.md`): giữ nguyên SSG của trang
 * bán sản phẩm, hỏi `/bff/auth/me` sau khi hydrate rồi đổi cụm nút. Hai cách bị
 * loại: bỏ `dynamic = 'error'` (mất SSG của trang quan trọng nhất về tốc độ
 * tải) và middleware redirect `/` → `/overview` (người đã đăng nhập **vẫn có
 * quyền** xem trang chủ). Tiền lệ cùng kiểu: `ContactForm` đọc `/bff/auth/me` ở
 * client để điền sẵn email, cũng để giữ `/contact` ở dạng SSG.
 *
 * 🔴 **Trạng thái `unknown` KHÔNG được render nhánh `anonymous`.** Render "Đăng
 * nhập" rồi đổi sang "Vào ứng dụng" là tạo ra bug thứ hai: người đã đăng nhập
 * thấy đúng cái nút sai nhấp nháy một nhịp, và ai đang bấm sẽ bấm vào nút vừa
 * biến mất. Trong lúc chờ, cụm nút được render **vô hình mà vẫn chiếm chỗ**
 * (xem `.pending`) — ẩn hẳn thì hero co lại rồi giãn ra khi câu trả lời về.
 *
 * ⚠️ Cả hai nhánh đều đã được render ở **server** và truyền xuống bằng prop, nên
 * component này không cần `useTranslations` — namespace `home` **cố tình không
 * nằm** trong `clientMessages` của `[locale]/layout.tsx` (nó sẽ nhồi payload vào
 * MỌI trang). Cùng lý do với `NewsletterForm`.
 */
export function HomeAuthCta({
  anonymous,
  signedIn,
}: {
  /** Cụm nút cho người chưa đăng nhập — thường là Đăng nhập + Tạo tài khoản. */
  anonymous: ReactNode
  /** Cụm nút cho người đã đăng nhập — "Vào ứng dụng". */
  signedIn: ReactNode
}) {
  const [state, setState] = useState<'unknown' | 'anonymous' | 'signedIn'>('unknown')

  useEffect(() => {
    let cancelled = false

    async function detectSession() {
      try {
        const res = await http.get('/auth/me')
        // Chỉ tin khi body đúng shape `ApiSuccess`: BFF cũng trả 200 cho vài lỗi
        // của chính nó, và đoán sai theo hướng "đã đăng nhập" thì người chưa
        // đăng nhập mất luôn đường vào (nút Đăng nhập biến mất).
        if (!cancelled) setState(res.data?.success === true ? 'signedIn' : 'anonymous')
      } catch {
        // 401 = chưa đăng nhập, ca **bình thường** và là phần lớn lượt xem trang
        // chủ. 429/5xx/mạng đứt cũng rơi vào đây — cố ý: mặc định an toàn là cụm
        // nút gốc của trang marketing, không phải màn trắng.
        //
        // ⚠️ 429 có thật ở đây: `auth_rate_limiter` của backend là 30 req/15 phút
        // theo IP và `/auth/me` nằm trong đó, nên nhiều người sau cùng một NAT có
        // thể chạm hạn mức. Hậu quả tối đa là họ thấy nút Đăng nhập như trước khi
        // có bản sửa này — không phải trang lỗi.
        if (!cancelled) setState('anonymous')
      }
    }

    void detectSession()
    return () => {
      cancelled = true
    }
  }, [])

  if (state === 'unknown') {
    return (
      <span className={s.pending} aria-hidden="true">
        {anonymous}
      </span>
    )
  }

  return <>{state === 'signedIn' ? signedIn : anonymous}</>
}
