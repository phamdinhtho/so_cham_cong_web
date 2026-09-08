import { describe, expect, it } from 'vitest'
import {
  cookieValueFromSetCookies,
  firstPathSegment,
  isAuthScreen,
  needsRefresh,
  secondsUntilExpiry,
} from './session-refresh'

/**
 * Làm mới phiên ở `src/proxy.ts` — xem docblock của `session-refresh.ts`.
 *
 * ⚠️ **Không** kiểm được ở đây (đã đo bằng HTTP thật trên cổng admin
 * 2026-09-08, xem mô tả commit): cookie mới có tới được Server Component của
 * chính lượt render đó không, và next-intl có forward header đã patch không.
 * Hai thứ đó cần `NextRequest` + một server đang chạy.
 *
 * File này khoá lại phần **thuần** — cũng là phần dễ sai im lặng nhất: đọc
 * `exp` của JWT và bóc đúng cookie ra khỏi mảng `Set-Cookie`.
 */

/** JWT giả — chỉ phần payload là thật, chữ ký không ai kiểm ở tầng này. */
function jwt(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `header.${body}.signature`
}

const NOW_MS = 1_757_000_000_000
const NOW_S = Math.floor(NOW_MS / 1000)

describe('secondsUntilExpiry', () => {
  it('đọc được số giây còn lại', () => {
    expect(secondsUntilExpiry(jwt({ exp: NOW_S + 900 }), NOW_MS)).toBe(900)
  })

  it('trả số âm cho token đã hết hạn', () => {
    expect(secondsUntilExpiry(jwt({ exp: NOW_S - 30 }), NOW_MS)).toBe(-30)
  })

  it('payload base64url có ký tự `-`/`_` vẫn đọc được', () => {
    // Dựng có chủ đích thay vì tin một payload "thường" sẽ sinh ra `-`/`_`:
    // bảng chữ base64 phụ thuộc giá trị byte, nên payload ASCII thường KHÔNG
    // chắc có chúng (bản đầu của ca này assert như vậy và đỏ ngay).
    const standard = Buffer.from(JSON.stringify({ u: '???', exp: NOW_S + 60 }), 'utf8').toString(
      'base64',
    )
    expect(standard).toMatch(/[+/]/)
    const urlSafe = standard.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
    expect(secondsUntilExpiry(`header.${urlSafe}.sig`, NOW_MS)).toBe(60)
  })

  it('trả null khi không phải JWT 3 phần', () => {
    expect(secondsUntilExpiry('khong-phai-jwt', NOW_MS)).toBeNull()
    expect(secondsUntilExpiry('', NOW_MS)).toBeNull()
  })

  it('trả null khi payload không giải mã / không có `exp` dạng số', () => {
    expect(secondsUntilExpiry('a.!!!khong-base64!!!.c', NOW_MS)).toBeNull()
    expect(secondsUntilExpiry(jwt({ user_id: 'u1' }), NOW_MS)).toBeNull()
    expect(secondsUntilExpiry(jwt({ exp: 'muoi-lam-phut' }), NOW_MS)).toBeNull()
  })
})

describe('needsRefresh', () => {
  it('thiếu cookie thì phải refresh — đây là ca 15 phút thường gặp', () => {
    expect(needsRefresh(undefined, NOW_MS)).toBe(true)
    expect(needsRefresh('', NOW_MS)).toBe(true)
  })

  it('token còn nhiều thời gian thì KHÔNG gọi backend', () => {
    expect(needsRefresh(jwt({ exp: NOW_S + 900 }), NOW_MS)).toBe(false)
  })

  it('refresh sớm khi còn <= 60 giây — bịt khe lệch giờ máy khách/server', () => {
    expect(needsRefresh(jwt({ exp: NOW_S + 61 }), NOW_MS)).toBe(false)
    expect(needsRefresh(jwt({ exp: NOW_S + 60 }), NOW_MS)).toBe(true)
    expect(needsRefresh(jwt({ exp: NOW_S - 1 }), NOW_MS)).toBe(true)
  })

  it('🔴 token không đọc được thì KHÔNG refresh', () => {
    // Nghiêng về "đừng gọi" là có chủ ý: nghiêng ngược lại thì một bug parse
    // nhỏ thành lượt gọi backend ở MỌI request, đốt sạch 30 req/15 phút của
    // `auth_rate_limiter`. Sai hướng này thì tệ nhất là về hành vi cũ.
    expect(needsRefresh('rac-ruoi', NOW_MS)).toBe(false)
    expect(needsRefresh(jwt({ user_id: 'u1' }), NOW_MS)).toBe(false)
  })
})

describe('cookieValueFromSetCookies', () => {
  const setCookies = [
    'access_token=AAA.BBB.CCC; Max-Age=900; Path=/; HttpOnly; Secure; SameSite=Strict',
    'refresh_token=deadbeef; Max-Age=604800; Path=/; HttpOnly',
  ]

  it('bóc đúng cookie theo tên', () => {
    expect(cookieValueFromSetCookies(setCookies, 'access_token')).toBe('AAA.BBB.CCC')
    expect(cookieValueFromSetCookies(setCookies, 'refresh_token')).toBe('deadbeef')
  })

  it('🔴 khớp tên TRỌN vẹn, không phải theo tiền tố', () => {
    // `startsWith('access_token')` sẽ nhận cookie này và gán sai giá trị —
    // phiên "có token" nhưng token không dùng được, sai kiểu im lặng.
    expect(cookieValueFromSetCookies(['access_token_v2=XYZ; Path=/'], 'access_token')).toBeNull()
  })

  it('cookie bị xoá (`name=`) trả null, không phải chuỗi rỗng', () => {
    expect(cookieValueFromSetCookies(['access_token=; Max-Age=0; Path=/'], 'access_token')).toBeNull()
  })

  it('không có cookie cần tìm thì null', () => {
    expect(cookieValueFromSetCookies(['NEXT_LOCALE=vi; Path=/'], 'access_token')).toBeNull()
    expect(cookieValueFromSetCookies([], 'access_token')).toBeNull()
  })
})

describe('isAuthScreen', () => {
  it('nhận cả URL không prefix và URL có prefix locale', () => {
    // `localePrefix: 'as-needed'` nên một màn có 2 dạng URL — so chuỗi thô là
    // bỏ sót đúng một nửa.
    expect(isAuthScreen('/login')).toBe(true)
    expect(isAuthScreen('/en/login')).toBe(true)
    expect(isAuthScreen('/register')).toBe(true)
    expect(isAuthScreen('/en/verify-device')).toBe(true)
  })

  it('trang thường thì KHÔNG bỏ qua refresh', () => {
    expect(isAuthScreen('/')).toBe(false)
    expect(isAuthScreen('/en')).toBe(false)
    expect(isAuthScreen('/entries')).toBe(false)
    expect(isAuthScreen('/en/org/shifts')).toBe(false)
  })
})

describe('firstPathSegment', () => {
  it('bỏ prefix locale, giữ đoạn đầu thật', () => {
    expect(firstPathSegment('/en/org/shifts')).toBe('org')
    expect(firstPathSegment('/org/shifts')).toBe('org')
    expect(firstPathSegment('/en')).toBe('')
    expect(firstPathSegment('/')).toBe('')
  })

  it('không nhầm một đoạn trùng tên locale ở vị trí khác', () => {
    expect(firstPathSegment('/guide/en')).toBe('guide')
  })
})
