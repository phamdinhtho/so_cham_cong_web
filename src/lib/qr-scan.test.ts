import { describe, expect, it } from 'vitest'

import { classifyScanned } from './qr-scan'

/**
 * Test cho `qr-scan.ts` — nhận dạng loại mã QR.
 *
 * ⚠️ Bản Dart tương ứng (`scan_classifier_test.dart`) phải phủ **cùng bộ chuỗi** — soát chéo hai bên.
 */

const CODE = 'A'.repeat(43)
const LOGIN = `sccqr:login:v1:${CODE}`

describe('mã đăng nhập', () => {
  it('đúng định dạng -> login, giữ NGUYÊN chuỗi để gửi lên server', () => {
    expect(classifyScanned(LOGIN)).toEqual({ kind: 'login', payload: LOGIN })
  })

  it('có khoảng trắng đầu/cuối -> vẫn nhận, payload đã trim', () => {
    expect(classifyScanned(`  ${LOGIN}\n`)).toEqual({ kind: 'login', payload: LOGIN })
  })

  it('thiếu hoặc thừa 1 ký tự của mã -> KHÔNG phải mã đăng nhập', () => {
    expect(classifyScanned(`sccqr:login:v1:${'A'.repeat(42)}`).kind).not.toBe('login')
    expect(classifyScanned(`sccqr:login:v1:${'A'.repeat(44)}`).kind).not.toBe('login')
  })

  it('phiên bản lạ -> unknown', () => {
    expect(classifyScanned(`sccqr:login:v2:${CODE}`)).toEqual({ kind: 'unknown' })
  })

  it('ký tự ngoài bảng base64url -> unknown', () => {
    expect(classifyScanned(`sccqr:login:v1:${'+'.repeat(43)}`)).toEqual({ kind: 'unknown' })
  })
})

describe('mã chấm công', () => {
  it('SCC1.* -> attendance (nói rõ, không "không nhận ra")', () => {
    expect(classifyScanned('SCC1.abc.def')).toEqual({ kind: 'attendance' })
  })

  it('SCC1.* KHÔNG bao giờ thành mã mời', () => {
    expect(classifyScanned('SCC1.ABCDEF1')).not.toMatchObject({ kind: 'invite' })
  })
})

describe('mã mời — dạng URL', () => {
  it('link của web -> invite, code in hoa', () => {
    expect(classifyScanned('https://so-cham-cong-web.vercel.app/org?code=abcd1234')).toEqual({
      kind: 'invite',
      code: 'ABCD1234',
    })
  })

  it('có tiền tố locale /en/org', () => {
    expect(classifyScanned('https://x.example/en/org?code=ABC123')).toEqual({ kind: 'invite', code: 'ABC123' })
  })

  it('host KHÁC vẫn nhận (ta không đi theo URL, chỉ trích code)', () => {
    expect(classifyScanned('http://localhost:3000/org?code=ABC123')).toEqual({ kind: 'invite', code: 'ABC123' })
  })

  it('đúng path nhưng code sai độ dài -> unknown', () => {
    expect(classifyScanned('https://x.example/org?code=ABC12').kind).toBe('unknown')
    expect(classifyScanned('https://x.example/org?code=ABC123456').kind).toBe('unknown')
  })

  it('thiếu tham số code, hoặc path khác /org -> unknown', () => {
    expect(classifyScanned('https://x.example/org').kind).toBe('unknown')
    expect(classifyScanned('https://x.example/other?code=ABC123').kind).toBe('unknown')
  })

  it('code có ký tự lạ -> unknown', () => {
    expect(classifyScanned('https://x.example/org?code=ABC-123').kind).toBe('unknown')
  })
})

describe('mã mời — dạng mã trần', () => {
  it('6–8 ký tự chữ-số hợp lệ -> invite, in hoa', () => {
    expect(classifyScanned('abc123')).toEqual({ kind: 'invite', code: 'ABC123' })
    expect(classifyScanned('ABCD1234')).toEqual({ kind: 'invite', code: 'ABCD1234' })
  })

  it('sai độ dài -> unknown', () => {
    expect(classifyScanned('ABC12').kind).toBe('unknown')
    expect(classifyScanned('ABCDEFGHI').kind).toBe('unknown')
  })
})

describe('đầu vào rác', () => {
  it('rỗng / chỉ khoảng trắng -> unknown', () => {
    expect(classifyScanned('')).toEqual({ kind: 'unknown' })
    expect(classifyScanned('   ')).toEqual({ kind: 'unknown' })
  })

  it('quá 512 ký tự -> unknown, kể cả khi bắt đầu bằng tiền tố hợp lệ', () => {
    expect(classifyScanned('x'.repeat(10_000))).toEqual({ kind: 'unknown' })
    expect(classifyScanned(`${LOGIN}${'A'.repeat(600)}`)).toEqual({ kind: 'unknown' })
  })

  it('javascript: / data: / ftp: -> unknown, không phải invite', () => {
    expect(classifyScanned('javascript:alert(1)').kind).toBe('unknown')
    expect(classifyScanned('data:text/html,<b>hi</b>').kind).toBe('unknown')
    expect(classifyScanned('ftp://x.example/org?code=ABC123').kind).toBe('unknown')
  })

  it('QR lạ (link menu quán, danh thiếp) -> unknown', () => {
    expect(classifyScanned('https://quan-an.example/menu').kind).toBe('unknown')
    expect(classifyScanned('BEGIN:VCARD\nFN:Nguyen Van A\nEND:VCARD').kind).toBe('unknown')
  })
})
