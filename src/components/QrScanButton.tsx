'use client'

import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { IconScanQr } from './icons'
import s from './QrScanButton.module.css'

/*
 * Bộ giải mã (`jsqr`) + camera chỉ tải khi người dùng bấm nút — không đưa vào bundle của MỌI trang `(app)`.
 * `ssr: false`: dialog dùng `getUserMedia`/`<dialog>`, không có gì để render ở server.
 */
const QrScanDialog = dynamic(() => import('./QrScanDialog').then((m) => m.QrScanDialog), { ssr: false })

/**
 * Nút "Quét mã QR" ở header `AppShell` — `../../../specs/login_approval_via_app/design.web.md` mục "Đợt QR (bổ sung)".
 *
 * Nằm ở `AppShell` (khu đã đăng nhập), KHÔNG phải `TopBar` (thanh của trang giới thiệu): REQ-18 đòi *"đã đăng nhập"*, và ở
 * đây nút xuất hiện ở mọi trang `(app)`. Hiện ở CẢ chế độ Cá nhân và Tổ chức — đăng nhập QR không phụ thuộc chế độ.
 *
 * `hasOrg` để `QrScanDialog` biết quét mã mời có dùng được không: ở web ô nhập mã mời chỉ nằm trong `OrgOnboarding`
 * (người CHƯA thuộc tổ chức nào).
 */
export function QrScanButton({ hasOrg }: { hasOrg: boolean }) {
  const t = useTranslations('qrScan')
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" className={s.scanBtn} aria-label={t('button')} title={t('button')} onClick={() => setOpen(true)}>
        <IconScanQr />
      </button>
      {/* Chỉ mount khi mở: camera bật ở lần mount, và unmount là một lối tắt camera. */}
      {open ? <QrScanDialog hasOrg={hasOrg} onClose={() => setOpen(false)} /> : null}
    </>
  )
}
