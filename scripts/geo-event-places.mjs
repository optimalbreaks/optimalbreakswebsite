/**
 * OPTIMAL BREAKS — Coordenadas por ciudad para el mapa de /events/map
 *
 *   npm run geo:event-places            → geocodifica las ciudades nuevas
 *   npm run geo:event-places -- --todo  → vuelve a pedirlas todas
 *
 * Lee los eventos futuros (clave pública de .env.local), pide a Nominatim la
 * ciudad de cada uno que no tenga `events.coords` (1 petición/s) y guarda el
 * resultado en data/geo/event-places.json. `events.coords` NO se toca: la
 * ficha del evento la usa para el enlace a Google Maps del local.
 *
 * El mapa funciona sin este paso: una ciudad que no esté en el JSON se pide
 * en el servidor al pintar /events/map (src/lib/events-map.ts) y queda en caché.
 * Esto solo deja las habituales resueltas de antemano.
 */

import { existsSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'data', 'geo', 'event-places.json')

function loadEnvLocal() {
  const file = join(ROOT, '.env.local')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (!m || process.env[m[1]] != null) continue
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

// Misma normalización que `normalizePlace` (src/lib/spain-map.ts).
function normalizePlace(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Misma clave que `eventPlaceKey` (src/lib/events-map.ts).
const placeKey = (city, country) => `${normalizePlace(city)}|${normalizePlace(country)}`

async function main() {
  loadEnvLocal()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim()
  if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local')

  const redo = process.argv.includes('--todo')
  const today = new Date().toISOString().slice(0, 10)
  const res = await fetch(
    `${url}/rest/v1/events?select=city,country,coords&or=(date_start.gte.${today},date_end.gte.${today})&order=date_start.asc`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  )
  if (!res.ok) throw new Error(`Supabase respondió ${res.status}`)
  const events = await res.json()

  const places = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {}
  let added = 0
  for (const e of events) {
    const city = String(e.city || '').trim()
    const country = String(e.country || '').trim()
    if (!city || (e.coords && typeof e.coords.lat === 'number')) continue
    const k = placeKey(city, country)
    if (places[k] && !redo) continue
    const q = [city, country].filter(Boolean).join(', ')
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, {
        headers: { 'User-Agent': 'OptimalBreaks/1.0 (contacto@eskaladigital.com)', 'Accept-Language': 'es' },
      })
      const hit = r.ok ? (await r.json())[0] : null
      if (hit) {
        places[k] = { lat: Math.round(Number(hit.lat) * 1e4) / 1e4, lng: Math.round(Number(hit.lon) * 1e4) / 1e4 }
        added++
        console.log(`[geo] ${q} → ${places[k].lat}, ${places[k].lng}  (${hit.display_name})`)
      } else {
        console.warn(`[geo] Sin coordenadas para «${q}»`)
      }
    } catch (err) {
      console.warn(`[geo] Falló «${q}»: ${err.message}`)
    }
    await new Promise((done) => setTimeout(done, 1100))
  }

  const sorted = Object.fromEntries(Object.entries(places).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(OUT, `${JSON.stringify(sorted, null, 2)}\n`)
  console.log(`[geo] ${added} ciudades nuevas · ${Object.keys(sorted).length} en total → data/geo/event-places.json`)
}

main().catch((err) => {
  console.error(`[geo] ${err.message}`)
  process.exit(1)
})
