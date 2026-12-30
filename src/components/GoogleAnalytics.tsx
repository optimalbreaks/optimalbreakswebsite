'use client'

import { useLayoutEffect } from 'react'
import { usePathname } from 'next/navigation'
import { GoogleAnalytics as NextGoogleAnalytics } from '@next/third-parties/google'

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID

function isAdminPath(pathname: string | null) {
  return Boolean(pathname && /\/administrator(?:\/|$)/.test(pathname))
}

/**
 * Consent Mode v2 lives in [lang]/layout.tsx (first HTML).
 * CookieBanner updates gtag on accept/reject.
 * App Router pageviews: GA4 Enhanced Measurement (history changes).
 * /administrator never sends hits (ga-disable + layout gate script).
 */
export default function GoogleAnalytics() {
  const pathname = usePathname()
  const admin = isAdminPath(pathname)

  useLayoutEffect(() => {
    if (!GA_ID) return
    const flag = `ga-disable-${GA_ID}`
    const w = window as unknown as Record<string, unknown>
    w[flag] = admin

    if (w.__obGaAdminGate) return
    w.__obGaAdminGate = 1
    const sync = (path: string) => {
      w[flag] = /\/administrator(?:\/|$)/.test(path)
    }
    const wrap = (fn: History['pushState']) =>
      function (this: History, state: unknown, title: string, url?: string | URL | null) {
        try {
          const path =
            url != null && url !== ''
              ? new URL(String(url), window.location.href).pathname
              : window.location.pathname
          sync(path)
        } catch {
          /* keep navigation */
        }
        return fn.call(this, state, title, url)
      }
    history.pushState = wrap(history.pushState.bind(history))
    history.replaceState = wrap(history.replaceState.bind(history))
    window.addEventListener('popstate', () => sync(window.location.pathname))
  }, [admin])

  if (!GA_ID) return null
  return <NextGoogleAnalytics gaId={GA_ID} />
}
