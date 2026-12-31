/** @type {import('next').NextConfig} */
const nextConfig = {
  // Chromium del pase diario de Beatport: el binario no va dentro del bundle.
  serverExternalPackages: ['playwright-core', '@sparticuz/chromium'],
  // Audio completo alojado (exclusivas): los MP3 viven fuera de public/ y los
  // sirve /api/audio/[file] con URL firmada + Referer. Hay que incluirlos en el
  // trace de esa lambda o en Vercel el fs.stat devuelve ENOENT.
  // El Chromium de @sparticuz se lee por fs; si no se traza, «Traer ahora» no
  // arranca. El pase diario de las 12:05 corre en GitHub Actions, no en Vercel.
  outputFileTracingIncludes: {
    '/api/audio/*': ['./private/music/*.mp3'],
    // Solo el MP3. El WAV del regalo está en el bucket privado gift-masters, en dos trozos.
    '/api/gifts/*/file': ['./private/music/woter-gone-gone-gone.mp3'],
    // Chromium (~63 MB) solo en «Traer ahora». El chat y featured-import
    // en Vercel no abren navegador (`browser: !process.env.VERCEL`).
    '/api/admin/imports': ['./node_modules/@sparticuz/chromium/**/*'],
  },
  // El mismo módulo de Beatport importa Chromium: sin este recorte el
  // trazado lo mete también en el chat y en featured-import.
  outputFileTracingExcludes: {
    '/api/admin/featured-import': [
      './node_modules/@sparticuz/chromium/**/*',
      './node_modules/playwright-core/**/*',
    ],
    '/api/admin/agent': [
      './node_modules/@sparticuz/chromium/**/*',
      './node_modules/playwright-core/**/*',
    ],
    '/api/admin/agent/*': [
      './node_modules/@sparticuz/chromium/**/*',
      './node_modules/playwright-core/**/*',
    ],
  },

  images: {
    // Carteles/retratos vía next/image (CardThumbnail): las variantes
    // optimizadas se quedan en el edge 31 días (tope de caché local de
    // Vercel). Un STALE diario volvía a cobrar transformación (factura
    // dic 2026: 222k transforms). Los carteles de eventos van versionados
    // (?v=updated_at), así que un reemplazo no se queda atrapado.
    minimumCacheTTL: 2678400,
    formats: ['image/webp'],
    // El sitio no pinta a 2048/3840: esas anchuras solo multiplicaban variantes.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    // 160 cubre miniaturas de 80 px a 2× sin saltar a 256.
    imageSizes: [48, 64, 96, 128, 160, 256, 384],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'geo-media.beatport.com',
      },
      {
        protocol: 'https',
        hostname: 'f4.bcbits.com',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
      },
      {
        protocol: 'https',
        hostname: '*.sndcdn.com',
      },
      {
        protocol: 'https',
        hostname: '*.mzstatic.com',
      },
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
      },
      {
        protocol: 'https',
        hostname: 'i.discogs.com',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },

  // Redirección de dominio raíz a www (canonical)
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: 'optimalbreaks.com',
          },
        ],
        destination: 'https://www.optimalbreaks.com/:path*',
        permanent: true,
      },
      /** Top histórico: la URL pública pasó de /top100 a /topalltimes. */
      {
        source: '/:lang(es|en)/top100',
        destination: '/:lang/topalltimes',
        permanent: true,
      },
      /** El top actual es la pestaña con la que abre /topoptimal; /topactual duró unas horas (22 dic 2026). */
      {
        source: '/:lang(es|en)/topactual',
        destination: '/:lang/topoptimal',
        permanent: true,
      },
      /** Octubre de 2026 pasó de quincenas a mes entero (29 oct 2026). */
      {
        source: '/:lang(es|en)/:section(topreleases|blog)/quincena-breakbeat-2026-10-03-2026-10-16',
        destination: '/:lang/topreleases/mes-breakbeat-2026-10-01-2026-10-31',
        permanent: true,
      },
      /** Slug antiguo del perfil Masterblaster (rebrand a nombre real Aquasky Vs Masterblaster) */
      {
        source: '/:lang/artists/master-blaster',
        destination: '/:lang/artists/aquasky-vs-masterblaster',
        permanent: true,
      },
      /** Nitro (ESP) es DJ Nitro (27 dic 2026). */
      {
        source: '/:lang/artists/nitro-esp',
        destination: '/:lang/artists/dj-nitro',
        permanent: true,
      },
      /** Digital Base y Andy Vibes: un solo perfil (22 dic 2026). */
      {
        source: '/:lang/artists/digital-base',
        destination: '/:lang/artists/digital-base-andy-vibes',
        permanent: true,
      },
      {
        source: '/:lang/artists/andy-vibes',
        destination: '/:lang/artists/digital-base-andy-vibes',
        permanent: true,
      },
      /** José Rodríguez se publica como DJ Superbreak (24 oct 2026). */
      {
        source: '/:lang/artists/jose-rodriguez',
        destination: '/:lang/artists/dj-superbreak',
        permanent: true,
      },
      /** Ilusión Breaks XMAX, 24 dic 2026: el chat leyó Illusion y abrió otra ficha. */
      {
        source: '/:lang/events/illusion-breaks-xmas',
        destination: '/:lang/events/ilusion-breaks-xmax',
        permanent: true,
      },
      /** Heat Future Xmas, 24 dic 2026: el mismo cartel se guardó como Heart y como Beat. */
      {
        source: '/:lang/events/heart-future-xmas-nochebuena-2026',
        destination: '/:lang/events/heat-future-xmas-nochebuena-2026',
        permanent: true,
      },
      {
        source: '/:lang/events/beat-future-xmas-nochebuena-2026',
        destination: '/:lang/events/heat-future-xmas-nochebuena-2026',
        permanent: true,
      },
      /** El chat leyó CIRCUS como CIRKUS. Es el 13º aniversario de FunkTasty, 16 ene 2027. */
      {
        source: '/:lang/events/cirkus-rave-aniversario',
        destination: '/:lang/events/circus-by-funktasty-13-aniversario-2027',
        permanent: true,
      },
      /** Breakbeat Sin Límites, 26 dic 2026: el chat abrió otra ficha con el versus Nokaut vs Blessed. */
      {
        source: '/:lang/events/nokaut-vs-blessed',
        destination: '/:lang/events/breakbeat-sin-limites',
        permanent: true,
      },
      /** Madrid Breaks, 12 dic 2026: el mismo cartel se guardó dos veces. Invasion era Next; la otra decía Nox. */
      {
        source: '/:lang/events/madrid-breaks-invasion',
        destination: '/:lang/events/madrid-breaks-madrid',
        permanent: true,
      },
      /** RitMika x ARÁ: el chat leyó el adhesivo AKA de Instagram. Es RITMIKA XXL, 21 nov 2026. */
      {
        source: '/:lang/events/ritmika-x-ara',
        destination: '/:lang/events/ritmika',
        permanent: true,
      },
      /** Retro Halloween 2026: Raveart cambió Málaga Forum (31 oct) por Complejo Embrujo (1 nov) */
      {
        source: '/:lang/events/raveart-retro-halloween-2026-malaga-forum',
        destination: '/:lang/events/raveart-retro-halloween-2026',
        permanent: true,
      },
      /** Olibass 2026: ficha aplazada (15 ago) duplicaba la cita del 19 sept */
      {
        source: '/:lang/events/olibass-music-festival-2026-torredonjimeno',
        destination: '/:lang/events/olibass-music-festival-open-air',
        permanent: true,
      },
      /** Duplicado 2027 que creó el chat con el cartel de la Snow Edition de feb 2026 */
      {
        source: '/:lang/events/olibass-snow-edition',
        destination: '/:lang/events/olibass-music-festival-snow-edition-2026',
        permanent: true,
      },
      /**
       * SEO fase 2: el post «qué es el breakbeat» competía con la home,
       * /history y su propia versión /en. Ahora hay UNA página pilar:
       * /:lang/breakbeat (src/content/breakbeat-guide.ts). Despublicar el post
       * en el admin es opcional; esta redirección ya consolida la fuerza.
       */
      {
        source: '/:lang(es|en)/blog/que-es-el-breakbeat-guia-clara-para-entender-el-genero-sus-raices-y-su-evolucion',
        destination: '/:lang/breakbeat',
        statusCode: 301,
      },
    ]
  },

  // Security headers
  async headers() {
    // (sep 2026) Eliminado el `Cache-Control: no-store` de /:lang/artists*:
    // contradecía la Data Cache (revalidate 300 s, ver artists/layout.tsx),
    // impedía la caché de CDN y desactivaba el back/forward cache del
    // navegador (volver atrás recargaba la ficha entera).
    return [
      {
        source: '/(.*)',
        headers: [
          // Prevent clickjacking
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          // Prevent MIME-type sniffing
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          // Enable XSS protection (legacy browsers)
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          // Control referrer info
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // Permissions policy — restrict browser features
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
          // Strict Transport Security (HTTPS only)
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          // Content Security Policy
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // w.soundcloud.com: el reproductor oculto carga player/api.js para mover la barra.
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://w.soundcloud.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: https: https://www.googletagmanager.com",
              "media-src 'self' https: blob:",
              "connect-src 'self' https://*.supabase.co https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://w.soundcloud.com https://api.soundcloud.com",
              "frame-src 'self' https://www.youtube.com https://w.soundcloud.com https://www.mixcloud.com https://open.spotify.com",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ]
  },

  // Disable x-powered-by header
  poweredByHeader: false,

  // Next 16: Turbopack por defecto. El import de .woff2 (Unbounded 900) iba
  // por una regla webpack; aquí el equivalente.
  turbopack: {
    rules: {
      '*.woff2': {
        type: 'asset',
      },
    },
  },
}

module.exports = nextConfig
