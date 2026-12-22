// ============================================
// OPTIMAL BREAKS — Direct Google OAuth (0 €/mes, propio dominio)
// Inicia OAuth contra Google usando https://www.optimalbreaks.com/api/auth/google
// como redirect_uri (así en la pantalla de Google aparece optimalbreaks.com en
// lugar de <ref>.supabase.co) y crea la sesión en Supabase Auth mediante
// signInWithIdToken + nonce SHA-256.
// ============================================

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { i18n, type Locale } from '@/lib/i18n-config'
import { appPathOnly, isSafeAppPath, normalizeRelativeNext } from '@/lib/auth-callback'
import { getSupabaseEnv } from '@/lib/supabase'
import type { Database } from '@/types/database'

const OAUTH_COOKIE = 'ob_google_oauth'
const OAUTH_PATH = '/api/auth/google'
const PROD_ORIGIN = 'https://www.optimalbreaks.com'

interface OAuthStateCookie {
  state: string
  rawNonce: string
  lang: Locale
  next: string
}

function resolveLang(raw: string | null | undefined): Locale {
  if (raw && (i18n.locales as readonly string[]).includes(raw)) {
    return raw as Locale
  }
  return i18n.defaultLocale
}

function resolveSafeNext(raw: string | null | undefined, lang: Locale): string {
  const normalized = normalizeRelativeNext(raw ?? null)
  const pathOnly = normalized ? appPathOnly(normalized) : null
  return pathOnly && isSafeAppPath(pathOnly) ? pathOnly : `/${lang}/dashboard`
}

function resolveOrigin(request: NextRequest): string {
  const { hostname, origin } = request.nextUrl
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return origin
  }
  return PROD_ORIGIN
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

function clearOAuthCookie(response: NextResponse, secure: boolean) {
  response.cookies.set(OAUTH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: OAUTH_PATH,
    maxAge: 0,
  })
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const origin = resolveOrigin(request)
  const secure = origin.startsWith('https://')
  const redirectUri = `${origin}${OAUTH_PATH}`

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim()

  const isCallback =
    searchParams.has('code') || searchParams.has('error') || searchParams.has('state')

  // ── 1. Inicio del flujo OAuth ─────────────────────────────────────────────
  if (!isCallback) {
    const lang = resolveLang(searchParams.get('lang'))
    const next = resolveSafeNext(searchParams.get('next'), lang)

    if (!clientId || !clientSecret) {
      console.error('[OB] Missing GOOGLE_OAUTH_CLIENT_ID or GOOGLE_OAUTH_CLIENT_SECRET')
      return NextResponse.redirect(`${origin}/${lang}/login?auth_error=oauth`)
    }

    const state = randomBytes(32).toString('base64url')
    const rawNonce = randomBytes(32).toString('base64url')
    const hashedNonce = createHash('sha256').update(rawNonce).digest('hex')

    const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    googleAuthUrl.searchParams.set('client_id', clientId)
    googleAuthUrl.searchParams.set('redirect_uri', redirectUri)
    googleAuthUrl.searchParams.set('response_type', 'code')
    googleAuthUrl.searchParams.set('scope', 'openid email profile')
    googleAuthUrl.searchParams.set('state', state)
    googleAuthUrl.searchParams.set('nonce', hashedNonce)
    googleAuthUrl.searchParams.set('prompt', 'select_account')

    const response = NextResponse.redirect(googleAuthUrl.toString())
    const payload: OAuthStateCookie = { state, rawNonce, lang, next }
    response.cookies.set(OAUTH_COOKIE, JSON.stringify(payload), {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: OAUTH_PATH,
      maxAge: 600,
    })
    return response
  }

  // ── 2. Callback de Google ─────────────────────────────────────────────────
  let stored: OAuthStateCookie | null = null
  const rawCookie = request.cookies.get(OAUTH_COOKIE)?.value
  if (rawCookie) {
    try {
      const parsed = JSON.parse(rawCookie) as Partial<OAuthStateCookie>
      if (
        typeof parsed.state === 'string' &&
        typeof parsed.rawNonce === 'string' &&
        typeof parsed.lang === 'string' &&
        typeof parsed.next === 'string'
      ) {
        stored = {
          state: parsed.state,
          rawNonce: parsed.rawNonce,
          lang: resolveLang(parsed.lang),
          next: resolveSafeNext(parsed.next, resolveLang(parsed.lang)),
        }
      }
    } catch {
      stored = null
    }
  }

  const lang: Locale = stored?.lang ?? i18n.defaultLocale
  const nextPath = stored?.next ?? `/${lang}/dashboard`

  const fail = (authError: string) => {
    const res = NextResponse.redirect(`${origin}/${lang}/login?auth_error=${authError}`)
    clearOAuthCookie(res, secure)
    return res
  }

  const oauthError = searchParams.get('error')
  if (oauthError) {
    return fail(oauthError === 'access_denied' ? 'cancelled' : 'oauth')
  }

  if (!clientId || !clientSecret) {
    console.error('[OB] Missing GOOGLE_OAUTH_CLIENT_ID or GOOGLE_OAUTH_CLIENT_SECRET on callback')
    return fail('oauth')
  }

  const code = searchParams.get('code')
  const returnedState = searchParams.get('state')

  if (!code || !returnedState || !stored || !safeEqual(returnedState, stored.state)) {
    return fail('exchange')
  }

  // Intercambiar code por id_token en Google
  let idToken: string | undefined
  let accessToken: string | undefined
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(10_000),
    })

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text().catch(() => '')
      console.error('[OB] Google token exchange failed:', tokenRes.status, errBody)
      return fail('exchange')
    }

    const tokenJson = (await tokenRes.json()) as {
      id_token?: string
      access_token?: string
    }
    idToken = tokenJson.id_token
    accessToken = tokenJson.access_token
  } catch (err) {
    console.error('[OB] Google token fetch error:', err)
    return fail('exchange')
  }

  if (!idToken) {
    console.error('[OB] Google token response missing id_token')
    return fail('exchange')
  }

  // Crear sesión en Supabase Auth con signInWithIdToken y fijar cookies en el redirect
  const response = NextResponse.redirect(`${origin}${nextPath}`)
  clearOAuthCookie(response, secure)

  const { url, key } = getSupabaseEnv()
  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options)
        })
      },
    },
  })

  const { error: signInError } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
    access_token: accessToken,
    nonce: stored.rawNonce,
  })

  if (signInError) {
    console.error('[OB] Supabase signInWithIdToken failed:', signInError.message)
    return fail('exchange')
  }

  return response
}
