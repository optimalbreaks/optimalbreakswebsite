// ============================================
// OPTIMAL BREAKS — Login Page
// ============================================

import type { Locale } from '@/lib/i18n-config'
import type { Metadata } from 'next'
import LoginForm from './LoginForm'

export const metadata: Metadata = {
  title: 'Login',
  robots: { index: false, follow: true },
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: Locale }>
  searchParams: Promise<{ next?: string | string[]; auth_error?: string | string[] }>
}) {
  const { lang } = await params
  const { next, auth_error } = await searchParams
  const raw = Array.isArray(next) ? next[0] : next
  const rawError = Array.isArray(auth_error) ? auth_error[0] : auth_error
  return <LoginForm lang={lang} nextPath={raw ?? null} authError={rawError ?? null} />
}
