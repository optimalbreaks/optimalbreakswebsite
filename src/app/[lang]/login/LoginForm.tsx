// ============================================
// OPTIMAL BREAKS — Login Form (Client)
// ============================================

'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/components/AuthProvider'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { isSafeAppPath, normalizeRelativeNext, appPathOnly } from '@/lib/auth-callback'

function authErrorMessage(code: string | null | undefined, es: boolean): string {
  if (!code) return ''
  switch (code) {
    case 'cancelled':
      return es
        ? 'Has cancelado el acceso con Google.'
        : 'Google sign-in was cancelled.'
    case 'exchange':
      return es
        ? 'No se pudo completar el inicio de sesión con Google. Inténtalo de nuevo.'
        : 'Could not complete Google sign-in. Please try again.'
    case 'timeout':
      return es
        ? 'La verificación tardó demasiado. Inténtalo de nuevo.'
        : 'Sign-in verification timed out. Please try again.'
    default:
      return es
        ? 'Error al iniciar sesión con Google. Inténtalo de nuevo.'
        : 'Google sign-in failed. Please try again.'
  }
}

export default function LoginForm({
  lang,
  nextPath = null,
  authError = null,
}: {
  lang: string
  nextPath?: string | null
  authError?: string | null
}) {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, resetPasswordForEmail, user, loading } = useAuth()
  const router = useRouter()
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [isArtist, setIsArtist] = useState(false)
  const es = lang === 'es'
  const [error, setError] = useState(() => authErrorMessage(authError, es))
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const afterLogin = safeNext(lang, nextPath)

  // Redirect if already logged in
  useEffect(() => {
    if (!loading && user) {
      router.replace(afterLogin)
    }
  }, [loading, user, router, afterLogin])

  if (!loading && user) {
    return null
  }

  const handleGoogleSignIn = async () => {
    setError('')
    setSuccess('')
    setGoogleLoading(true)
    if (mode === 'signup') {
      try {
        if (isArtist) localStorage.setItem('ob_artist_intent', '1')
        else localStorage.removeItem('ob_artist_intent')
      } catch {
        /* localStorage no disponible */
      }
    }
    const { error: err } = await signInWithGoogle(afterLogin)
    if (err) {
      setError(err)
      setGoogleLoading(false)
    }
  }

  const handleSubmit = async () => {
    setError('')
    setSuccess('')
    setSubmitting(true)

    if (mode === 'forgot') {
      const { error: err } = await resetPasswordForEmail(email.trim())
      if (err) setError(err)
      else {
        setSuccess(
          es
            ? 'Si ese email está registrado, recibirás un enlace para restablecer la contraseña.'
            : 'If that email is registered, you will receive a link to reset your password.'
        )
      }
    } else if (mode === 'login') {
      const { error: err } = await signInWithEmail(email, password)
      if (err) setError(err)
      else router.push(afterLogin)
    } else {
      if (password.length < 6) {
        setError(es ? 'La contraseña debe tener al menos 6 caracteres' : 'Password must be at least 6 characters')
        setSubmitting(false)
        return
      }
      const { error: err } = await signUpWithEmail(email, password, name)
      if (err) setError(err)
      else {
        // Recordamos la intención de artista para llevarle al onboarding
        // (Mi cuenta → Artista) cuando confirme el email y entre.
        try {
          if (isArtist) localStorage.setItem('ob_artist_intent', '1')
        } catch {
          /* localStorage no disponible */
        }
        setSuccess(es ? 'Revisa tu email para confirmar tu cuenta' : 'Check your email to confirm your account')
      }
    }
    setSubmitting(false)
  }

  return (
    <div className="lined min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-[420px]">
        {/* Title */}
        <div className="text-center mb-8">
          <div className="sec-tag">{es ? 'TU CUENTA' : 'YOUR ACCOUNT'}</div>
          <h1 className="mt-4" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(28px, 6vw, 44px)', textTransform: 'uppercase', lineHeight: 0.9 }}>
            {mode === 'forgot' ? (
              <><span className="hl">{es ? 'RECUPERAR CONTRASEÑA' : 'RESET PASSWORD'}</span></>
            ) : mode === 'login' ? (
              <><span className="hl">{es ? 'ENTRAR' : 'LOG IN'}</span></>
            ) : (
              <><span className="hl">{es ? 'CREAR CUENTA' : 'SIGN UP'}</span></>
            )}
          </h1>
        </div>

        {/* Google OAuth */}
        {mode !== 'forgot' && (
          <div className="mb-5">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={submitting || googleLoading}
              className="w-full py-3 px-4 bg-[var(--paper)] text-[var(--ink)] border-[3px] border-[var(--ink)] hover:bg-[var(--yellow)] transition-colors flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
              style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '13px', letterSpacing: '1.5px', textTransform: 'uppercase' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z" />
                <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.96 6.72-4.96z" />
              </svg>
              <span>
                {googleLoading
                  ? (es ? 'CONECTANDO...' : 'CONNECTING...')
                  : (es ? 'CONTINUAR CON GOOGLE' : 'CONTINUE WITH GOOGLE')}
              </span>
            </button>

            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 border-t-2 border-[var(--ink)]/20" />
              <span
                className="uppercase tracking-widest"
                style={{ fontFamily: "'Courier Prime', monospace", fontSize: '11px', color: 'var(--dim)' }}
              >
                {es ? 'O CON EMAIL' : 'OR WITH EMAIL'}
              </span>
              <div className="flex-1 border-t-2 border-[var(--ink)]/20" />
            </div>
          </div>
        )}

        {/* Email form */}
        <div className="space-y-3">
          {mode === 'signup' && (
            <input
              type="text"
              placeholder={es ? 'Nombre' : 'Name'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 border-[3px] border-[var(--ink)] bg-[var(--paper)] outline-none focus:border-[var(--red)] transition-colors"
              style={{ fontFamily: "'Special Elite', monospace", fontSize: '15px' }}
            />
          )}
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => mode !== 'signup' && e.key === 'Enter' && handleSubmit()}
            className="w-full px-4 py-3 border-[3px] border-[var(--ink)] bg-[var(--paper)] outline-none focus:border-[var(--red)] transition-colors"
            style={{ fontFamily: "'Special Elite', monospace", fontSize: '15px' }}
          />
          {mode !== 'forgot' && (
            <input
              type="password"
              placeholder={es ? 'Contraseña' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              className="w-full px-4 py-3 border-[3px] border-[var(--ink)] bg-[var(--paper)] outline-none focus:border-[var(--red)] transition-colors"
              style={{ fontFamily: "'Special Elite', monospace", fontSize: '15px' }}
            />
          )}

          {mode === 'signup' && (
            <label className="flex items-start gap-3 cursor-pointer select-none py-1">
              <input
                type="checkbox"
                checked={isArtist}
                onChange={(e) => setIsArtist(e.target.checked)}
                className="mt-1 w-5 h-5 accent-[var(--red)] cursor-pointer shrink-0"
              />
              <span>
                <span className="block font-black" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '13px' }}>
                  {es ? 'Soy artista de break' : "I'm a break artist"}
                </span>
                <span className="block text-[12px] text-[var(--ink)]/60 mt-0.5" style={{ fontFamily: "'Courier Prime', monospace" }}>
                  {es
                    ? 'Podrás reclamar tu ficha y recibir solicitudes de booking.'
                    : 'You’ll be able to claim your profile and receive booking requests.'}
                </span>
              </span>
            </label>
          )}

          {error && (
            <div className="p-3 bg-[var(--red)] text-white" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '12px' }}>
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 bg-[var(--acid)] text-white" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '12px' }}>
              {success}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={submitting || googleLoading}
            className="w-full py-3 bg-[var(--red)] text-white border-[3px] border-[var(--red)] hover:bg-[var(--ink)] hover:border-[var(--ink)] transition-all disabled:opacity-50"
            style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '14px', letterSpacing: '2px', textTransform: 'uppercase' }}
          >
            {submitting
              ? '...'
              : mode === 'forgot'
                ? (es ? 'ENVIAR ENLACE' : 'SEND LINK')
                : mode === 'login'
                  ? (es ? 'ENTRAR' : 'LOG IN')
                  : (es ? 'CREAR CUENTA' : 'SIGN UP')
            }
          </button>
        </div>

        {mode === 'login' && (
          <div className="text-center mt-3">
            <button
              type="button"
              onClick={() => {
                setMode('forgot')
                setError('')
                setSuccess('')
              }}
              className="bg-transparent border-none cursor-pointer underline"
              style={{ fontFamily: "'Special Elite', monospace", fontSize: '14px', color: 'var(--dim)' }}
            >
              {es ? '¿Olvidaste tu contraseña?' : 'Forgot your password?'}
            </button>
          </div>
        )}

        {/* Toggle mode */}
        <div className="text-center mt-6">
          <button
            onClick={() => {
              if (mode === 'forgot') setMode('login')
              else setMode(mode === 'login' ? 'signup' : 'login')
              setError('')
              setSuccess('')
            }}
            className="bg-transparent border-none cursor-pointer underline"
            style={{ fontFamily: "'Special Elite', monospace", fontSize: '14px', color: 'var(--dim)' }}
          >
            {mode === 'forgot'
              ? (es ? 'Volver al inicio de sesión' : 'Back to log in')
              : mode === 'login'
                ? (es ? '¿No tienes cuenta? Crear una' : "Don't have an account? Create one")
                : (es ? '¿Ya tienes cuenta? Entrar' : 'Already have an account? Log in')
            }
          </button>
        </div>

        <div className="text-center mt-4">
          <Link href={`/${lang}`} className="cutout outline no-underline">
            ← {es ? 'VOLVER' : 'BACK'}
          </Link>
        </div>
      </div>
    </div>
  )
}

function safeNext(lang: string, nextPath: string | null | undefined): string {
  const n = normalizeRelativeNext(nextPath ?? null)
  if (!n) return `/${lang}/dashboard`
  const path = appPathOnly(n)
  return isSafeAppPath(path) ? path : `/${lang}/dashboard`
}
