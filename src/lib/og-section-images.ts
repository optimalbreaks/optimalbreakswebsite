// ============================================
// OPTIMAL BREAKS — Open Graph estático por sección (listados)
// Imágenes en public/images/opengraph/sections/*.png
// Generación: npm run og:sections (arte IA) · npm run og:screenshot (mixes)
// charts-catalog.png no sale de esos scripts: es la tarjeta «más de 22.000».
// ============================================

import type { Locale } from '@/lib/i18n-config'

export const SECTION_OG_BASE = '/images/opengraph/sections' as const

/** Mayoría de PNG generados por el script: 1200×1000. */
export const SECTION_OG_PIXEL_WIDTH = 1200 as const
export const SECTION_OG_PIXEL_HEIGHT = 1000 as const

export const SECTION_OG_KEYS = [
  'artists',
  'labels',
  'events',
  'scenes',
  'blog',
  'mixes',
  'charts',
  'top100',
  'about',
  'install',
  'voices',
] as const

export type SectionOgKey = (typeof SECTION_OG_KEYS)[number]

/**
 * Archivo por sección (about/events: arte manual `*-og-alternate.png`; mixes: screenshot).
 * charts: tarjeta de catálogo (`charts-catalog.png`). Suelo editorial el 15 oct 2026:
 * más de 22.000 temas públicos (semanas + archivo). Subir el suelo al cruzar 23.000.
 */
const SECTION_OG_FILE: Record<SectionOgKey, string> = {
  artists: 'artists.png',
  labels: 'labels.png',
  events: 'events-og-alternate.png',
  scenes: 'scenes.png',
  blog: 'blog.png',
  mixes: 'mixes-screenshot.png',
  charts: 'charts-catalog.png',
  top100: 'top100.png',
  about: 'about-og-alternate.png',
  install: 'install.png',
  voices: 'voices.png',
}

/**
 * Variantes en inglés (sufijo `-en` antes de la extensión). Si la entrada
 * existe (generada por `npm run og:promo`), se sirve en `/en/<sección>`;
 * si no, se cae al archivo principal (compatibilidad con assets antiguos).
 *
 * El runtime no comprueba existencia (los meta tags se construyen estáticos):
 * es responsabilidad del script de generación dejar siempre las dos variantes
 * cuando un asset se actualiza al nuevo flujo bilingüe.
 */
const SECTION_OG_LANG_OVERRIDES: Partial<Record<SectionOgKey, true>> = {
  charts: true,
  top100: true,
  install: true,
}

/** Dimensiones reales del PNG servido (Meta og:image width/height). */
export const SECTION_OG_PIXELS: Record<SectionOgKey, { width: number; height: number }> = {
  artists: { width: SECTION_OG_PIXEL_WIDTH, height: SECTION_OG_PIXEL_HEIGHT },
  labels: { width: SECTION_OG_PIXEL_WIDTH, height: SECTION_OG_PIXEL_HEIGHT },
  events: { width: 1764, height: 1264 },
  scenes: { width: SECTION_OG_PIXEL_WIDTH, height: SECTION_OG_PIXEL_HEIGHT },
  blog: { width: SECTION_OG_PIXEL_WIDTH, height: SECTION_OG_PIXEL_HEIGHT },
  mixes: { width: 1200, height: 630 },
  charts: { width: 1200, height: 630 },
  top100: { width: 1200, height: 630 },
  about: { width: 1764, height: 1264 },
  install: { width: 1200, height: 630 },
  voices: { width: SECTION_OG_PIXEL_WIDTH, height: SECTION_OG_PIXEL_HEIGHT },
}

const ALTS: Record<SectionOgKey, { es: string; en: string }> = {
  artists: {
    es: 'Optimal Breaks — Artistas: DJs, productores y archivo del breakbeat',
    en: 'Optimal Breaks — Artists: DJs, producers and breakbeat archive',
  },
  labels: {
    es: 'Optimal Breaks — Sellos: sellos e imprints de breakbeat',
    en: 'Optimal Breaks — Labels: breakbeat labels and imprints',
  },
  events: {
    es: 'Optimal Breaks — Eventos: festivales y noches',
    en: 'Optimal Breaks — Events: festivals and club nights',
  },
  scenes: {
    es: 'Optimal Breaks — Escenas: ciudades y colectivos',
    en: 'Optimal Breaks — Scenes: cities and crews',
  },
  blog: {
    es: 'Optimal Breaks — Blog: artículos y ensayos',
    en: 'Optimal Breaks — Blog: articles and essays',
  },
  mixes: {
    es: 'Optimal Breaks — Tu página de sesiones breaks favorita',
    en: 'Optimal Breaks — Your favorite breaks sessions page',
  },
  charts: {
    es: 'Optimal Breaks — más de 22.000 canciones de breakbeat',
    en: 'Optimal Breaks — more than 22,000 breakbeat tracks',
  },
  top100: {
    es: 'Optimal Breaks — Top histórico: las canciones de breakbeat más guardadas',
    en: 'Optimal Breaks — All-time top: the most-saved breakbeat tracks',
  },
  about: {
    es: 'Optimal Breaks — Sobre el proyecto',
    en: 'Optimal Breaks — About the project',
  },
  install: {
    es: 'Optimal Breaks — Instala la app en tu móvil: Android e iPhone',
    en: 'Optimal Breaks — Install the app on your phone: Android and iPhone',
  },
  voices: {
    es: 'Optimal Breaks — Voces: el breakbeat no es solo la música',
    en: 'Optimal Breaks — Voices: breakbeat is not just the music',
  },
}

export function sectionOgImagePath(key: SectionOgKey, lang?: Locale): string {
  const file = SECTION_OG_FILE[key]
  if (lang === 'en' && SECTION_OG_LANG_OVERRIDES[key]) {
    const dot = file.lastIndexOf('.')
    if (dot > 0) {
      return `${SECTION_OG_BASE}/${file.slice(0, dot)}-en${file.slice(dot)}`
    }
  }
  return `${SECTION_OG_BASE}/${file}`
}

/**
 * Marca una sección como "tiene variante EN ya generada". El script
 * `generar-og-promo.mjs` añadirá la sección aquí mediante codemod cuando
 * exporte la versión EN; por ahora se gestiona manualmente.
 */
export function hasEnglishVariant(key: SectionOgKey): boolean {
  return Boolean(SECTION_OG_LANG_OVERRIDES[key])
}

export function sectionOgImageAlt(key: SectionOgKey, lang: Locale): string {
  return lang === 'es' ? ALTS[key].es : ALTS[key].en
}

/**
 * Concurso de productores (Parkineo): tarjeta 1200×630 por idioma.
 * Generación: `npm run og:concurso` (scripts/generar-og-concurso.mjs).
 * La usan /parkineo/concurso y /parkineo/detalles-concurso.
 */
export function parkineoContestOgImage(lang: Locale) {
  const file = lang === 'en' ? 'parkineo-concurso-en.png' : 'parkineo-concurso.png'
  // El archivo se pisa al rehacer la tarjeta. Facebook guarda la imagen por URL:
  // al cambiar el dibujo hay que subir este número o sigue saliendo la anterior.
  const bust = '20261229'
  return {
    url: `https://www.optimalbreaks.com${SECTION_OG_BASE}/${file}?v=${bust}`,
    width: 1200,
    height: 630,
    type: 'image/png',
    alt:
      lang === 'es'
        ? 'Optimal Breaks — Concurso de productores: un tema por fase, de 20 a 10, 5 y 3, y final con tres ganadores, todos por igual, en Dirty Kitchen Rave, Frequency Fusion y Samay Records'
        : 'Optimal Breaks — Producers contest: one track per phase, from 20 to 10, 5 and 3, then a final with three winners, all equal, on Dirty Kitchen Rave, Frequency Fusion and Samay Records',
  }
}
