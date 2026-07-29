import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { AuthShell } from '@/components/AuthShell'
import { LoginForm } from '@/components/LoginForm'
import { QuickLogin } from '@/components/QuickLogin'
import { Link } from '@/i18n/navigation'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'auth.login' })
  return { title: t('metaTitle') }
}

// Trang này không đọc cookie → giữ được prerender tĩnh. `dynamic = 'error'`
// làm build fail nếu ai đó vô tình thêm `cookies()`/`headers()` vào đây, thay
// vì âm thầm mất static rendering (xem CLAUDE.md Rule 7).
export const dynamic = 'error'

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'auth.login' })

  return (
    <AuthShell
      locale={locale}
      title={t('title')}
      lead={t('lead')}
      footer={
        <>
          <Link href="/forgot-password">{t('forgotPassword')}</Link>
          <span>
            {t('noAccount')} <Link href="/register">{t('registerLink')}</Link>
          </span>
        </>
      }
    >
      <QuickLogin />
      <LoginForm />
    </AuthShell>
  )
}
