import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { Link } from '@/i18n/navigation'
import { BackToTop } from '@/components/BackToTop'
import { Footer } from '@/components/Footer'
import { Hero } from '@/components/Hero'
import { IconArrowRight, IconDoc, IconLock, IconTrash } from '@/components/icons'
import { TopBar } from '@/components/TopBar'
import s from '@/styles/home.module.css'

interface DocCard {
  href: string
  icon: ReactNode
  key: 'privacy' | 'terms' | 'deleteAccount'
}

const CARDS: DocCard[] = [
  { href: '/privacy', icon: <IconLock />, key: 'privacy' },
  { href: '/terms', icon: <IconDoc />, key: 'terms' },
  { href: '/delete-account', icon: <IconTrash />, key: 'deleteAccount' },
]

export const dynamic = 'error'

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  const t = await getTranslations({ locale, namespace: 'home' })
  const common = await getTranslations({ locale, namespace: 'common' })

  return (
    <>
      <TopBar current="home" subtitle={t('subtitle')} />

      <div id="top" />
      <Hero badge={{ icon: <IconLock />, label: t('badge') }} title={t('title')} lead={t('lead')} />

      <div className={s.linkgrid}>
        {CARDS.map((card) => (
          <Link key={card.href} className={s.linkcard} href={card.href}>
            <span className={s.linkcardIcon}>{card.icon}</span>
            <h3>{t(`cards.${card.key}.title`)}</h3>
            <p>{t(`cards.${card.key}.desc`)}</p>
            <span className={s.linkcardArrow}>
              {common('readMore')}
              <IconArrowRight className={s.arrowIcon} />
            </span>
          </Link>
        ))}
      </div>

      <Footer />
      <BackToTop />
    </>
  )
}
