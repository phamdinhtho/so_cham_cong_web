'use client'

import { applyLang, currentLang } from '@/lib/prefs'
import { T } from './T'

/** Nhãn nút là ngôn ngữ sẽ chuyển sang, hiển thị bằng chính cơ chế song ngữ. */
export function LangToggle() {
  return (
    <button
      type="button"
      className="pillbtn"
      onClick={() => applyLang(currentLang() === 'vi' ? 'en' : 'vi')}
    >
      <T vi="EN" en="VI" />
    </button>
  )
}
