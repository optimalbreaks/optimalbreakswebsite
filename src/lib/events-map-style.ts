// ============================================
// OPTIMAL BREAKS — Mapa de eventos: colores y nombres
// Lo comparten el mapa (EventsMap, cliente) y el anuncio de la cabecera de
// /events (EventsMapTeaser, servidor). Sin dependencias: vale en los dos.
// ============================================

export const MAP_SEA = '#c9dbd8'
export const MAP_LAND_FAR = '#e3dccb'
export const MAP_LAND = '#efe6d3'
export const MAP_LINE = '#a89f8c'
export const MAP_PALE = '#fbf3a0'

/** Color de una provincia según sus fechas. */
export const MAP_SCALE: { min: number; label: string; fill: string }[] = [
  { min: 1, label: '1', fill: MAP_PALE },
  { min: 2, label: '2–3', fill: 'var(--yellow)' },
  { min: 4, label: '4–5', fill: 'var(--orange)' },
  { min: 6, label: '6+', fill: 'var(--red)' },
]
export const mapFillFor = (count: number) => MAP_SCALE.reduce((fill, step) => (count >= step.min ? step.fill : fill), MAP_PALE)
export const mapInkFor = (count: number) => (count >= 4 ? '#fff' : 'var(--ink)')

const COUNTRY_ES: Record<string, string> = {
  Spain: 'España', 'United Kingdom': 'Reino Unido', 'United States': 'Estados Unidos', Australia: 'Australia',
  Germany: 'Alemania', France: 'Francia', Italy: 'Italia', Netherlands: 'Países Bajos', Belgium: 'Bélgica',
  Ireland: 'Irlanda', Switzerland: 'Suiza', Poland: 'Polonia', Czechia: 'Chequia', Hungary: 'Hungría',
  Japan: 'Japón', Mexico: 'México', Brazil: 'Brasil', Canada: 'Canadá', 'New Zealand': 'Nueva Zelanda',
  'South Africa': 'Sudáfrica', Russia: 'Rusia',
}
const COUNTRY_EN: Record<string, string> = { Rusia: 'Russia' }

/** `country` es el canónico en inglés (normalizeEventCountry). */
export function mapCountryLabel(country: string, es: boolean): string {
  if (!country) return es ? 'Sin país' : 'No country'
  return es ? COUNTRY_ES[country] ?? country : COUNTRY_EN[country] ?? country
}
