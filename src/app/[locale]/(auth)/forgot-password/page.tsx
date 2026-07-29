import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { AuthShell } from '@/components/AuthShell'
import { ForgotPasswordForm } from '@/components/ForgotPasswordForm'
import { Link } from '@/i18n/navigation'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'auth.forgotPassword' })
  return { title: t('metaTitle') }
}

export const dynamic = 'error'

export default async function ForgotPasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'auth.forgotPassword' })
  const shared = await getTranslations({ locale, namespace: 'auth.shared' })

  return (
    <AuthShell
      locale={locale}
      title={t('title')}
      footer={<Link href="/login">{shared('backToLogin')}</Link>}
    >
      <ForgotPasswordForm />
    </AuthShell>
  )
}
