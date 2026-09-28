import type { PropsWithChildren } from 'react'

/** Icon 24x24 stroke, dùng chung class `.icon` khai báo ở globals.css. */
type IconProps = { className?: string }

function Svg({ children, className }: PropsWithChildren<IconProps>) {
  return (
    <svg className={`icon${className ? ` ${className}` : ''}`} viewBox="0 0 24 24" aria-hidden>
      {children}
    </svg>
  )
}

export function IconLock(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Svg>
  )
}

export function IconDoc(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <line x1="10" y1="9" x2="8" y2="9" />
    </Svg>
  )
}

export function IconTrash(p: IconProps) {
  return (
    <Svg {...p}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
    </Svg>
  )
}

export function IconArrowRight(p: IconProps) {
  return (
    <Svg {...p}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </Svg>
  )
}

export function IconArrowUp(p: IconProps) {
  return (
    <Svg {...p}>
      <line x1="12" y1="19" x2="12" y2="5" />
      <polyline points="5 12 12 5 19 12" />
    </Svg>
  )
}

export function IconMenu(p: IconProps) {
  return (
    <Svg {...p}>
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </Svg>
  )
}

export function IconSun(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </Svg>
  )
}

export function IconMoon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </Svg>
  )
}

export function IconInfo(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </Svg>
  )
}

export function IconClock(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </Svg>
  )
}

export function IconCloud(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
    </Svg>
  )
}

/** Loại công — 4 ô, ám chỉ "nhiều hạng mục do bạn tự đặt". */
export function IconCategory(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </Svg>
  )
}

/** Chấm công trong ngày — lịch có dấu tích. */
export function IconCalendarCheck(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="8" y1="3" x2="8" y2="6" />
      <line x1="16" y1="3" x2="16" y2="6" />
      <polyline points="9 15 11 17 15 13" />
    </Svg>
  )
}

/** Thống kê — cột biểu đồ. */
export function IconChart(p: IconProps) {
  return (
    <Svg {...p}>
      <line x1="4" y1="20" x2="20" y2="20" />
      <line x1="8" y1="20" x2="8" y2="13" />
      <line x1="12" y1="20" x2="12" y2="8" />
      <line x1="16" y1="20" x2="16" y2="11" />
    </Svg>
  )
}

export function IconMonitor(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="2" y="4" width="20" height="13" rx="2" />
      <line x1="9" y1="21" x2="15" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </Svg>
  )
}

export function IconSmartphone(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <line x1="10.5" y1="18.5" x2="13.5" y2="18.5" />
    </Svg>
  )
}

export function IconCheck(p: IconProps) {
  return (
    <Svg {...p}>
      <polyline points="4 12 9 17 20 6" />
    </Svg>
  )
}

export function IconChevronRight(p: IconProps) {
  return (
    <Svg {...p}>
      <polyline points="9 5 16 12 9 19" />
    </Svg>
  )
}

/** Bảo mật/xác minh — khiên. Dùng ở panel thương hiệu của trang auth. */
export function IconShield(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3l7 3v6c0 4-3 7.5-7 9-4-1.5-7-5-7-9V6z" />
      <polyline points="9 12 11 14 15 10" />
    </Svg>
  )
}

/** Trang không tìm thấy — la bàn, "bạn đang lạc đường" chứ không phải "hỏng". */
export function IconCompass(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5" />
    </Svg>
  )
}

export function IconHome(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M9.5 21v-6h5v6" />
    </Svg>
  )
}

export function IconArrowLeft(p: IconProps) {
  return (
    <Svg {...p}>
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 5 5 12 12 19" />
    </Svg>
  )
}

export function IconLogIn(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M14 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <polyline points="9 8 13 12 9 16" />
      <line x1="13" y1="12" x2="3" y2="12" />
    </Svg>
  )
}

export function IconUserPlus(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="10" cy="8" r="3.5" />
      <path d="M3.5 20a6.5 6.5 0 0 1 13 0" />
      <line x1="19" y1="7" x2="19" y2="13" />
      <line x1="16" y1="10" x2="22" y2="10" />
    </Svg>
  )
}

export function IconMail(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <polyline points="3.5 6.5 12 13 20.5 6.5" />
    </Svg>
  )
}

/** Không có mạng — đường wifi bị gạch chéo. */
export function IconWifiOff(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 12.5a9.5 9.5 0 0 1 4-2.3" />
      <path d="M15 10.2a9.5 9.5 0 0 1 4 2.3" />
      <path d="M8.5 16a5.5 5.5 0 0 1 7 0" />
      <line x1="12" y1="20" x2="12.01" y2="20" />
      <line x1="3" y1="3" x2="21" y2="21" />
    </Svg>
  )
}

/** Phụ cấp / khoản trừ — tờ tiền. */
export function IconPayments(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="2" y="6" width="16" height="11" rx="2" />
      <circle cx="10" cy="11.5" r="2.5" />
      <path d="M21 9v9a2 2 0 0 1-2 2H6" />
    </Svg>
  )
}

export function IconDownload(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3v11" />
      <polyline points="7.5 10 12 14.5 16.5 10" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </Svg>
  )
}

export function IconBell(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 10a6 6 0 0 1 12 0c0 4 1.5 5.5 1.5 5.5H4.5S6 14 6 10z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </Svg>
  )
}

/** Nhiều người — dùng cho khối tổ chức/đội. */
export function IconUsers(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.2a3.5 3.5 0 0 1 0 5.6" />
      <path d="M17.5 14.2A6.5 6.5 0 0 1 21.5 20" />
    </Svg>
  )
}

export function IconQrCode(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <line x1="14" y1="14" x2="14" y2="14.01" />
      <line x1="18" y1="14" x2="21" y2="14" />
      <line x1="14" y1="18" x2="14" y2="21" />
      <line x1="18" y1="18" x2="21" y2="21" />
    </Svg>
  )
}

/**
 * Quét mã QR — bốn góc khung ngắm + vạch giữa. Khác `IconQrCode` (hình MÃ QR, nghĩa là "hiện mã"): hai việc
 * ngược nhau nên không dùng chung biểu tượng.
 */
export function IconScanQr(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3 8V5a2 2 0 0 1 2-2h3" />
      <path d="M16 3h3a2 2 0 0 1 2 2v3" />
      <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
      <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
      <line x1="7" y1="12" x2="17" y2="12" />
    </Svg>
  )
}

/** Phân quyền — huy hiệu người có dấu tích. */
export function IconBadgeCheck(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 2.5l2.2 1.6 2.7-.2 1 2.5 2.3 1.4-.7 2.6.7 2.6-2.3 1.4-1 2.5-2.7-.2L12 18.5l-2.2-1.6-2.7.2-1-2.5L3.8 13l.7-2.6L3.8 7.8 6.1 6.4l1-2.5 2.7.2z" />
      <polyline points="9 10.8 11.2 13 15 9" />
    </Svg>
  )
}

export function IconChevronDown(p: IconProps) {
  return (
    <Svg {...p}>
      <polyline points="5 9 12 16 19 9" />
    </Svg>
  )
}

export function IconXCircle(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </Svg>
  )
}

export function IconPhone(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L8.1 9.5a16 16 0 0 0 6 6l1.1-1.1a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z" />
    </Svg>
  )
}

export function IconChat(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
    </Svg>
  )
}

export function IconCheckCircle(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M22 11.1V12a10 10 0 1 1-5.9-9.1" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </Svg>
  )
}

export function IconAlertTriangle(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </Svg>
  )
}

export function IconRefresh(p: IconProps) {
  return (
    <Svg {...p}>
      <polyline points="21 4 21 10 15 10" />
      <path d="M19.42 15a8 8 0 1 1-1.9-8.36L21 10" />
    </Svg>
  )
}

/**
 * Bánh răng — mục "Thiết lập" của thanh nav.
 *
 * Thêm 08/09/2026 cho thanh tab dưới đáy: bộ icon trước đó không có cái nào
 * đọc ra là "cài đặt" (`IconCategory` là lưới, `IconMonitor` là màn hình), mà
 * một mục nav không có icon giữa bốn mục có icon thì đọc như lỗi.
 */
export function IconSettings(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Svg>
  )
}

/**
 * Bong bóng thoại CÓ BA CHẤM — nút nổi mở trợ lý (`ai_assistant` REQ-1).
 *
 * ⚠️ Gần trùng `IconChat` ở trên và đó là CÓ CHỦ ĐÍCH, đừng "dọn trùng lặp":
 * `IconChat` đang đánh dấu **liên hệ với người thật** (`ContactChannels`,
 * trang chủ). Dùng chung một hình cho "nhắn cho đội hỗ trợ" và "hỏi trợ lý" là
 * làm hai tính năng khác hẳn nhau đọc thành một. Ba chấm bên trong là thứ phân
 * biệt: nó nói "đang trả lời", việc mà một kênh liên hệ không làm.
 *
 * Cố ý KHÔNG vẽ hình người máy: bộ icon của repo là nét mảnh 24x24, một con
 * robot ở cỡ đó thành một khối đặc không đọc ra hình gì.
 */
export function IconAssistant(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
      <line x1="8.5" y1="10.5" x2="8.51" y2="10.5" />
      <line x1="12" y1="10.5" x2="12.01" y2="10.5" />
      <line x1="15.5" y1="10.5" x2="15.51" y2="10.5" />
    </Svg>
  )
}

/** Gửi câu hỏi. */
export function IconSend(p: IconProps) {
  return (
    <Svg {...p}>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </Svg>
  )
}

/** Dừng câu trả lời đang chạy (REQ-2.1). */
export function IconStop(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </Svg>
  )
}

/** Dấu X — đóng cửa sổ nổi. Khác `IconXCircle` (có vòng tròn, dùng cho trạng thái lỗi). */
export function IconClose(p: IconProps) {
  return (
    <Svg {...p}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </Svg>
  )
}

export function IconEye(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  )
}

export function IconEyeOff(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </Svg>
  )
}

