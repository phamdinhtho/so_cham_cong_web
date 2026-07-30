'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { Link, useRouter } from '@/i18n/navigation'
import { http } from '@/lib/http'
import s from './AccountMenu.module.css'

/**
 * Menu **Tài khoản** trên header: avatar + tên, mở ra `<ul>` chứa các tiện ích
 * bảo mật (theo yêu cầu 2026-07-30).
 *
 * Vì sao gom vào đây thay vì để rời trên header: hồ sơ / đổi mật khẩu / xoá tài
 * khoản / đăng xuất đều là việc **thỉnh thoảng** mới làm. Để chúng nằm ngoài thì
 * header lúc nào cũng đông, mà nav chính (3 mục) mới là thứ dùng hằng ngày.
 *
 * Đăng xuất **không** phải `<Link>`: nó là hành động có side effect (gọi
 * `/auth/logout` để xoá cookie), nên là `<button>`. Dùng `<a>` cho hành động phá
 * huỷ trạng thái là sai về mặt ngữ nghĩa và làm nó bị prefetch/mở tab mới được.
 */
export function AccountMenu({
  userName,
  email,
  avatarUrl,
}: {
  userName: string
  email: string
  avatarUrl: string | null
}) {
  const t = useTranslations('common')
  const tAccount = useTranslations('account')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  // Đóng khi bấm ra ngoài hoặc bấm Esc — hai đường thoát tối thiểu của một menu
  // mở bằng click. Thiếu chúng thì menu "dính" và người dùng phải bấm lại đúng
  // cái nút vừa mở.
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  async function logout() {
    setLoggingOut(true)
    try {
      await http.post('/auth/logout')
    } catch {
      // Logout lỗi (mạng/backend) vẫn đưa người dùng về trang đăng nhập: cookie
      // có thể đã bị xoá, và giữ họ ở lại trong app là tệ hơn.
    }
    router.push('/login')
    router.refresh()
  }

  const initial = (userName.trim()[0] ?? '?').toUpperCase()

  return (
    <div className={s.wrap} ref={wrapRef}>
      <button
        type="button"
        className={s.trigger}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
      >
        {/*
          `<img>` thô chứ không `next/image`: avatar là URL do người dùng cung cấp
          (host bất kỳ), mà `next/image` đòi khai trước `remotePatterns` trong
          `next.config.ts` — khai `**` là mở cửa cho SSRF qua bộ tối ưu ảnh.
          Không có avatar thì hiện chữ cái đầu, không hiện ảnh vỡ.
        */}
        {avatarUrl ? (
          /* `next/image` đòi khai trước `remotePatterns` cho mọi host; avatar là URL
             người dùng tự nhập nên host là bất kỳ, và khai `**` là mở cửa SSRF qua
             bộ tối ưu ảnh. Ảnh 28×28 nên lợi ích tối ưu gần bằng 0 — đánh đổi có ý
             thức. Directive phải nằm SÁT dòng `<img>`: `eslint-disable-next-line`
             chỉ áp cho đúng dòng kế tiếp, đặt trước một comment khác là vô hiệu. */
          // eslint-disable-next-line @next/next/no-img-element
          <img className={s.avatar} src={avatarUrl} alt="" width={28} height={28} />
        ) : (
          <span className={s.avatarFallback} aria-hidden="true">
            {initial}
          </span>
        )}
        <span className={s.name}>{userName}</span>
        <span className={s.caret} aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <ul className={s.menu} role="menu">
          <li className={s.identity} role="presentation">
            <span className={s.identityName}>{userName}</span>
            <span className={s.identityEmail}>{email}</span>
          </li>

          <li role="none">
            <Link className={s.item} href="/account" role="menuitem" onClick={() => setOpen(false)}>
              {tAccount('navProfile')}
            </Link>
          </li>
          <li role="none">
            {/*
              Đổi mật khẩu và xoá tài khoản đều nằm TRONG `/account` (cùng một màn,
              theo nguyên tắc "ít màn hình"). Dùng hash để nhảy đúng khối thay vì
              tạo thêm 2 trang chỉ chứa 1 form.
            */}
            <Link
              className={s.item}
              href="/account#password"
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              {tAccount('navPassword')}
            </Link>
          </li>
          <li role="none">
            <Link
              className={s.itemDanger}
              href="/account#danger"
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              {tAccount('navDelete')}
            </Link>
          </li>

          <li className={s.separator} role="separator" />

          <li role="none">
            <button
              type="button"
              className={s.item}
              role="menuitem"
              onClick={logout}
              disabled={loggingOut}
            >
              {t('logout')}
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  )
}
