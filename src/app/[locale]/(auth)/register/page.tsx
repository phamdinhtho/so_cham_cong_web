import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { AuthShell } from '@/components/AuthShell'
import { RegisterForm } from '@/components/RegisterForm'
import { Link } from '@/i18n/navigation'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'auth.register' })
  return { title: t('metaTitle') }
}

export const dynamic = 'error'

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'auth.register' })

  return (
    <AuthShell
      locale={locale}
      title={t('title')}
      lead={t('lead')}
      footer={
        <span>
          {t('haveAccount')} <Link href="/login">{t('loginLink')}</Link>
        </span>
      }
    >
      <RegisterForm />
    </AuthShell>
  )
}
