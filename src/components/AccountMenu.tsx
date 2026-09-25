'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, useTransition } from 'react'
import { setAppMode } from '@/app/[locale]/(app)/mode-actions'
import { Link, useRouter } from '@/i18n/navigation'
import { http } from '@/lib/http'
import type { AppMode } from '@/lib/mode'
import type { OrgMembershipSummary } from '@/lib/org'
import { MODE_COOKIE } from '@/lib/mode'
import { ORG_COOKIE } from '@/lib/org-select'
import { ButtonSpinner } from '@/components/Spinner'
import s from './AccountMenu.module.css'
import { OrgSwitcher } from './OrgSwitcher'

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
  mode,
  orgName,
  memberships,
  selectedOrgId,
}: {
  userName: string
  email: string
  avatarUrl: string | null
  /**
   * Chế độ đang bật, đọc từ cookie ở `(app)/layout.tsx`.
   *
   * Truyền xuống qua prop chứ **không** để component này tự đọc
   * `document.cookie`: server đã đọc nó để render đúng bảng điều khiển, nên đọc
   * lần thứ hai ở client là tạo nguồn sự thật thứ hai — và nó sẽ lệch đúng trong
   * một nhịp sau khi bấm công tắc.
   */
  mode: AppMode
  /**
   * Tên tổ chức, `null` nếu tài khoản chưa thuộc tổ chức nào.
   *
   * Dùng để nói trước hệ quả: bật chế độ Tổ chức khi chưa có tổ chức sẽ dẫn tới
   * màn tạo/tham gia, không phải một bảng điều khiển. Nói ra ngay trên công tắc thì
   * người dùng không phải bấm để biết.
   */
  orgName: string | null
  /**
   * Danh sách công ty của tài khoản — rbac_tenant REQ-4.1. Rỗng khi ở chế độ
   * Cá nhân hoặc khi lời gọi `/organizations/memberships` lỗi (tiện ích hỏng
   * thì ẩn, không làm vỡ menu).
   */
  memberships: OrgMembershipSummary[]
  /** Cookie `scc_org_id` đọc ở layout; `null` = chưa chọn bao giờ. */
  selectedOrgId: string | null
}) {
  const t = useTranslations('common')
  const tAccount = useTranslations('account')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [switching, startSwitching] = useTransition()
  /** Chế độ vừa bấm — hai mục dùng chung `switching`, không có nó thì cả hai cùng quay. */
  const [busyKey, setBusyKey] = useState<AppMode | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  /**
   * Đổi chế độ (yêu cầu chủ dự án 2026-07-30).
   *
   * `router.refresh()` sau action là **bắt buộc**, không phải cho chắc: Server
   * Action đã `revalidatePath`, nhưng cây React đang hiển thị vẫn là cây cũ cho tới
   * khi có một lượt refresh. Thiếu nó thì cookie đã đổi mà bảng điều khiển vẫn là
   * bảng cũ đến lần điều hướng kế tiếp — trông y như công tắc bị hỏng.
   */
  function switchMode(next: AppMode) {
    if (next === mode) {
      setOpen(false)
      return
    }
    setBusyKey(next)
    startSwitching(async () => {
      await setAppMode(next)
      router.refresh()
      setOpen(false)
    })
  }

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

    /*
     * 🔴 Xoá cookie chế độ + công ty đang chọn NGAY TẠI ĐÂY.
     *
     * `/auth/logout` là endpoint của BACKEND, nó chỉ xoá cookie session của
     * chính nó — `scc_mode`/`scc_org_id` do WEB đặt nên backend không biết mà
     * xoá. Thiếu đoạn này thì hai cookie đó sống sót qua logout và **người dùng
     * kế tiếp trên cùng máy thừa hưởng chế độ của người trước**: một tài khoản
     * chỉ có Cá nhân đăng nhập sau một tài khoản Tổ chức sẽ bị đẩy vào màn
     * "chưa thuộc tổ chức nào" thay vì bảng điều khiển của họ. Đo 08/09/2026.
     *
     * `scc_org_id` còn có chốt an toàn riêng (`isStaleOrgSelection` →
     * `OrgContextBanner`); `scc_mode` thì KHÔNG có gì bắt, nên đây là chỗ duy
     * nhất chặn được nó.
     */
    for (const name of [MODE_COOKIE, ORG_COOKIE]) {
      document.cookie = name + '=; Max-Age=0; path=/'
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

          {/*
            ── Công tắc Cá nhân / Tổ chức (yêu cầu chủ dự án 2026-07-30) ──

            Đặt ở ĐẦU menu, trên các mục hồ sơ/mật khẩu: nó không phải một tiện ích
            thỉnh thoảng dùng như những mục kia — nó quyết định **toàn bộ** phần còn
            lại của app hiển thị cái gì. Để nó lẫn dưới "Đổi mật khẩu" là xếp thứ tự
            theo cấu trúc dữ liệu chứ không theo tầm quan trọng.

            `role="menuitemradio"` + `aria-checked` chứ không phải 2 nút thường: đây
            là chọn MỘT trong hai trạng thái loại trừ nhau, và trình đọc màn hình cần
            biết cái nào đang bật. Hai `<button>` trơn sẽ được đọc thành hai hành
            động không liên quan.
          */}
          <li className={s.sectionLabel} role="presentation">
            {tAccount('modeLabel')}
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={mode === 'personal'}
              className={mode === 'personal' ? s.modeItemOn : s.modeItem}
              disabled={switching}
              aria-busy={switching && busyKey === 'personal'}
              onClick={() => switchMode('personal')}
            >
              {/* Vòng quay NẰM TRONG dòng tên: `.modeItem` xếp dọc, để ngoài là nó
                  chiếm riêng một dòng và đẩy cả mục cao lên. */}
              <span className={s.modeName}>
                {switching && busyKey === 'personal' ? <ButtonSpinner /> : null}
                {tAccount('modePersonal')}
              </span>
              <span className={s.modeHint}>{tAccount('modePersonalHint')}</span>
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={mode === 'org'}
              className={mode === 'org' ? s.modeItemOn : s.modeItem}
              disabled={switching}
              aria-busy={switching && busyKey === 'org'}
              onClick={() => switchMode('org')}
            >
              <span className={s.modeName}>
                {switching && busyKey === 'org' ? <ButtonSpinner /> : null}
                {tAccount('modeOrg')}
              </span>
              {/*
                Nói trước hệ quả: chưa có tổ chức thì bật chế độ này sẽ ra màn
                tạo/tham gia, không phải một bảng điều khiển. Nói ở đây thì người
                dùng không phải bấm để biết.

                `orgName` chỉ có giá trị khi ĐANG ở chế độ Tổ chức (layout không gọi
                API tổ chức ở chế độ Cá nhân, để không bắt người dùng cá nhân trả
                thêm một lượt gọi ở mọi trang) — nên ở chế độ Cá nhân luôn hiện câu
                chung, không phải câu "chưa có tổ chức".
              */}
              <span className={s.modeHint}>
                {mode === 'org' ? (orgName ?? tAccount('modeOrgNone')) : tAccount('modeOrgHint')}
              </span>
            </button>
          </li>

          {/*
            Bộ chọn công ty (rbac_tenant REQ-4.1) — ngay DƯỚI công tắc chế độ:
            cùng một lớp "ngữ cảnh làm việc". Đúng 1 công ty ⇒ không render gì;
            luật đó quyết định ở ĐÂY để component con không phải biết cách menu
            này muốn hiển thị.
          */}
          {memberships.length >= 2 && (
            <OrgSwitcher
              memberships={memberships}
              selectedOrgId={selectedOrgId}
              onSwitched={() => setOpen(false)}
            />
          )}

          {/*
            Link nhanh “Thiết lập tổ chức” — chỉ hiện khi đang ở chế độ Doanh nghiệp.
            Đặt đây (cùng cụm ngữ cảnh làm việc) để mọi người đã chọn chế độ Doanh nghiệp
            có thể vào cài đặt tổ chức chỉ bằng một nhịp, không cần mò tìm.
          */}
          {mode === 'org' && (
            <li role="none">
              <Link
                className={s.itemOrg}
                href="/org?tab=settings"
                role="menuitem"
                onClick={() => setOpen(false)}
              >
                {tAccount('navOrgSettings')}
              </Link>
            </li>
          )}

          <li className={s.divider} role="separator" />

          {/*
            Hướng dẫn sử dụng đứng ĐẦU nhóm link, trước cả "Thông tin": đây là menu
            duy nhất người đã đăng nhập mở ra trên mọi trang, và hướng dẫn là thứ
            người mới cần nhất. Xếp nó dưới ba mục tài khoản là chôn nó lại đúng
            chỗ vừa gỡ ra.

            📌 Dùng `common.nav.guide` — cùng nhãn với chân trang và `NAV`, không
            khai khoá thứ hai cho cùng một đích.
          */}
          <li role="none">
            <Link className={s.item} href="/guide" role="menuitem" onClick={() => setOpen(false)}>
              {t('nav.guide')}
            </Link>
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
              aria-busy={loggingOut}
            >
              {loggingOut ? <ButtonSpinner /> : null}
              {t('logout')}
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  )
}
