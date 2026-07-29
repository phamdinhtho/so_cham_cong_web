/**
 * Thông tin kênh liên hệ. Nguồn duy nhất cho web.
 *
 * `CONTACT_EMAIL` vẫn nằm ở `nav.ts` (đã dùng ở 6+ chỗ từ trước) và được
 * re-export ở đây, để chỗ gọi chỉ phải import từ một file.
 *
 * ⚠️ **KHÔNG đưa số điện thoại vào `messages/{vi,en}.json`.** Số không phải nội
 * dung cần dịch — chỉ *cách hiển thị* mới theo locale. Để trong file dịch là mở
 * đường cho hai bản lệch nhau, và lúc đó một trong hai bản sẽ in số sai.
 * Xem `specs/contact/requirements.md` § Business Rules.
 */

export { CONTACT_EMAIL } from './nav'

/**
 * Đích của link gọi — **luôn** dạng E.164 ở cả hai locale (REQ-14.1).
 *
 * ⚠️ Không dùng `0377987132` cho `href`: dạng nội địa chỉ gọi đúng khi máy đang ở
 * mạng Việt Nam, nên người đọc bản `en` ở nước ngoài bấm vào sẽ gọi sai số hoặc
 * gọi thất bại. Dạng `+84` gọi đúng ở mọi nơi, kể cả trong nước.
 */
export const CONTACT_PHONE_E164 = '+84377987132'

/** Cách hiển thị theo locale — chỉ khác nhau ở đây, đích gọi vẫn là E.164. */
export const CONTACT_PHONE_DISPLAY: Record<string, string> = {
  vi: '0377 987 132',
  en: '+84 377 987 132',
}

export function contactPhoneDisplay(locale: string): string {
  return CONTACT_PHONE_DISPLAY[locale] ?? CONTACT_PHONE_DISPLAY.en
}
