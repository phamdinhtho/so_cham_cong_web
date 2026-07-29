'use client'

import { useTranslations } from 'next-intl'
import { applyTheme, resolvedTheme } from '@/lib/prefs'
import { IconMoon, IconSun } from './icons'
import s from './ThemeToggle.module.css'

/**
 * Nút đổi sáng/tối. Cả 2 icon đều nằm trong DOM, CSS chọn icon theo
 * `data-theme` trên <html> — nên không cần state phía client, không lệch
 * hydration và không nháy icon sai khi tải trang.
 */
export function ThemeToggle() {
  const t = useTranslations('common')

  return (
    <button
      type="button"
      className={`pillbtn ${s.btn}`}
      aria-label={t('themeToggleLabel')}
      onClick={() => applyTheme(resolvedTheme() === 'dark' ? 'light' : 'dark')}
    >
      <IconMoon className={s.moon} />
      <IconSun className={s.sun} />
    </button>
  )
}
