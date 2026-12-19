'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createBrowserSupabase } from '@/lib/supabase'
import {
  isSafeAppPath,
  normalizeRelativeNext,
  parseOtpFromAuthCallbackParams,
  appPathOnly,
  resetPasswordUrlWithRecoveryFlag,
} from '@/lib/auth-callback'
import { i18n, type Locale } from '@/lib/i18n-config'

function AuthCallbackInner({ lang }: { lang: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [note, setNote] = useState('')
  const handled = useRef(false)

  const validLang = i18n.locales.includes(lang as Locale) ? lang : i18n.defaultLocale

  useEffect(() => {
    if (handled.current) return
    handled.current = true

    // Cancelación o error devuelto por el proveedor OAuth (p. ej. usuario cancela Google).
    const oauthError = searchParams.get('error')
    if (oauthError) {
      const code = oauthError === 'access_denied' ? 'cancelled' : 'oauth'
      router.replace(`/${validLang}/login?auth_error=${code}`)
      return
    }

    const code = searchParams.get('code')
    const otpFromUrl = parseOtpFromAuthCallbackParams((k) => searchParams.get(k))

    // Recovery / email sin ?code=: Supabase mete token_hash dentro de ?next=…; el cliente PKCE nunca recibe code → timeout.
    if (!code && otpFromUrl) {
      const u = new URL(`/${validLang}/auth/confirm`, window.location.origin)
      u.searchParams.set('token_hash', otpFromUrl.token_hash)
      u.searchParams.set('type', otpFromUrl.type)
      window.location.replace(u.toString())
      return
    }

    const rawNext = normalizeRelativeNext(searchParams.get('next'))
    const pathOnly = rawNext ? appPathOnly(rawNext) : null
    const fallbackDest = code ? `/${validLang}/dashboard` : `/${validLang}/login`
    const nextParam =
      pathOnly && isSafeAppPath(pathOnly) ? pathOnly : fallbackDest
    const isRecoveryFlow = searchParams.get('type') === 'recovery'

    setNote(validLang === 'es' ? 'Confirmando sesión…' : 'Confirming session…')

    const supabase = createBrowserSupabase()
    let finished = false
    let subscriptionRef: { unsubscribe: () => void } | null = null

    const finish = (target: string) => {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      subscriptionRef?.unsubscribe()
      router.replace(target)
    }

    const timeout = setTimeout(() => {
      finish(`/${validLang}/login?auth_error=timeout`)
    }, 10000)

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        finish(resetPasswordUrlWithRecoveryFlag(validLang))
        return
      }

      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') &&
        session
      ) {
        finish(isRecoveryFlow ? resetPasswordUrlWithRecoveryFlag(validLang) : nextParam)
      }
    })
    subscriptionRef = subscription

    // En @supabase/ssr el cliente singleton puede haber intercambiado ya ?code= automáticamente
    // (detectSessionInUrl). Comprobamos sesión existente antes y después de exchangeCodeForSession
    // para evitar redirigir a auth_error=exchange cuando el login en realidad ya tuvo éxito.
    void (async () => {
      const { data: initial } = await supabase.auth.getSession()
      if (initial.session) {
        finish(isRecoveryFlow ? resetPasswordUrlWithRecoveryFlag(validLang) : nextParam)
        return
      }

      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code)
        if (data?.session) {
          finish(isRecoveryFlow ? resetPasswordUrlWithRecoveryFlag(validLang) : nextParam)
          return
        }
        if (error) {
          const { data: after } = await supabase.auth.getSession()
          if (after.session) {
            finish(isRecoveryFlow ? resetPasswordUrlWithRecoveryFlag(validLang) : nextParam)
          } else {
            finish(`/${validLang}/login?auth_error=exchange`)
          }
        }
      }
    })()

    return () => {
      finished = true
      clearTimeout(timeout)
      subscription.unsubscribe()
    }
  }, [router, searchParams, validLang])

  return (
    <div className="lined min-h-screen flex items-center justify-center px-4 py-16">
      <p style={{ fontFamily: "'Special Elite', monospace", fontSize: '15px', color: 'var(--text-muted)' }}>
        {note || (validLang === 'es' ? 'Cargando…' : 'Loading…')}
      </p>
    </div>
  )
}

export default function AuthCallbackClient({ lang }: { lang: string }) {
  return (
    <Suspense
      fallback={
        <div className="lined min-h-screen flex items-center justify-center px-4 py-16">
          <p style={{ fontFamily: "'Special Elite', monospace", fontSize: '15px' }}>…</p>
        </div>
      }
    >
      <AuthCallbackInner lang={lang} />
    </Suspense>
  )
}
