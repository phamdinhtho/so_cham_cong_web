'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { IconArrowUp } from './icons'
import s from './BackToTop.module.css'

export function BackToTop() {
  const t = useTranslations('common')
  const [show, setShow] = useState(false)

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 500)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <button
      type="button"
      className={`${s.backtotop}${show ? ` ${s.show}` : ''}`}
      aria-label={t('backToTopLabel')}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <IconArrowUp />
    </button>
  )
}
