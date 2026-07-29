'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FacebookMark, GoogleMark, ZaloMark } from './BrandMarks'
import { IconClock } from './icons'
import s from './QuickLogin.module.css'

/**
 * Hàng đăng nhập nhanh Google / Zalo / Facebook ở trang đăng nhập.
 *
 * `'use client'` vì cần `useState` + `onClick`: cả 3 nút hiện đều ở trạng thái
 * "sắp ra mắt" và bấm vào phải hiện ra dòng giải thích.
 *
 * ⚠️ **Cả 3 CHƯA được nối vào backend, và đó là lựa chọn có chủ đích** — xem
 * `specs/social_login/requirements.md`:
 *
 * - **Facebook**: REQ-9 — chưa có `POST /auth/facebook` trong backend (grep cả
 *   repo: 0 kết quả). Spec chốt hiện nút nhưng ở trạng thái "sắp ra mắt", và
 *   *"bấm vào SHALL nói rõ là chưa có, không phải im lặng"*.
 * - **Google/Zalo**: backend đã SẴN SÀNG (REQ-1 → REQ-3 làm xong 2026-07-28:
 *   `SocialIdentityVerifier` xác minh `id_token` Google phía server — chữ ký,
 *   `iss`, `exp`, `aud` — và gọi API Zalo để xác minh `access_token`). Nhưng
 *   web vẫn còn thiếu 2 thứ trước khi nối được:
 *   1. **Luồng lấy token phía client** (Google Identity Services / SDK Zalo) +
 *      route BFF tương ứng ở `src/app/bff/auth/` — chưa có cái nào.
 *   2. **Credential**: `GOOGLE_OAUTH_CLIENT_IDS`/`ZALO_APP_ID`/
 *      `ZALO_APP_SECRET` mặc định rỗng trong `validateEnv.ts`, nên endpoint
 *      trả 503 "not configured" cho tới khi chủ dự án cấp (Open Question #1–#3
 *      của spec, vẫn đang treo).
 *
 * Ngoài ra `specs/social_login/` mới chỉ phủ `backend` + `app`, **chưa phủ
 * web** → cần `/spec-design social_login web` ở root trước khi viết wiring.
 * Vì vậy chỗ này cố ý chỉ dựng giao diện, không gọi API.
 */
export function QuickLogin() {
  const t = useTranslations('auth.quickLogin')
  const [notice, setNotice] = useState<string | null>(null)

  const providers = [
    { key: 'google', label: t('google'), Mark: GoogleMark },
    { key: 'zalo', label: t('zalo'), Mark: ZaloMark },
    { key: 'facebook', label: t('facebook'), Mark: FacebookMark },
  ] as const

  return (
    <div className={s.wrap}>
      <div className={s.row}>
        {providers.map(({ key, label, Mark }) => (
          <button
            key={key}
            className={s.btn}
            type="button"
            // Cố ý `aria-disabled` chứ không `disabled`: nút `disabled` không
            // nhận click nên không thể "nói rõ là chưa có" như REQ-9 yêu cầu.
            aria-disabled="true"
            aria-label={label}
            title={label}
            onClick={() => setNotice(t('comingSoon', { provider: label }))}
          >
            <span className={s.chip}>
              <Mark className={s.mark} />
            </span>
          </button>
        ))}
      </div>

      {notice ? (
        <p className={s.notice} role="status">
          <IconClock />
          {notice}
        </p>
      ) : null}

      <div className={s.divider}>{t('divider')}</div>
    </div>
  )
}
