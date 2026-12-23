/**
 * Dos pases, los dos cada día (desde 21 dic 2026).
 *   9:00 Madrid — listado de Breaks (y los enlaces del chat). pg_cron, migración 121.
 *   9:30 Madrid — fichas de los 140 primeros, cualquier género. `--artists-only`.
 *     pg_cron, migración 121. Un tema que sale hoy, sin adelanto, entra hoy.
 * El schedule de GitHub es el repuesto: si llega tarde y el pase de ese tipo no está, entra igual.
 *   npx tsx scripts/beatport-daily-import.ts
 *   npx tsx scripts/beatport-daily-import.ts --force
 *   npx tsx scripts/beatport-daily-import.ts --artists-only
 *   npx tsx scripts/beatport-daily-import.ts --artists-only --force --artist-all-pages --artist-ids=1,2
 *   npx tsx scripts/beatport-daily-import.ts --artists
 *   npx tsx scripts/beatport-daily-import.ts --if-needed
 *     Repaso del PC (23 dic 2026): si hoy falta el ok de Breaks o de fichas, cierra
 *     un pase colgado y lanza lo que falte. Si las dos ya están, no relanza.
 */
import { existsSync, readFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
for (const file of ['.env', '.env.local']) {
  const p = join(root, file)
  if (!existsSync(p)) continue
  let text = readFileSync(p, 'utf8')
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  for (const line of text.split('\n')) {
    let t = line.trim()
    if (t.startsWith('export ')) t = t.slice(7).trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq === -1) continue
    const k = t.slice(0, eq).trim()
    let v = t.slice(eq + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (process.env[k] === undefined) process.env[k] = v
  }
}

async function main() {
  const {
    closeHungBeatportRuns,
    hasLiveBeatportRun,
    hasOkArtistsRunToday,
    hasOkImportRunToday,
    madridClockMinutes,
    madridHour,
    runBeatportGenreImport,
  } = await import('../src/lib/beatport-genre-import')

  if (process.argv.includes('--if-needed')) {
    const mins = madridClockMinutes()
    if (mins < 9 * 60 + 30) {
      console.log('Aún no son las 9:30 en Madrid. El repaso espera media hora tras el pase de las 9:00.')
      return
    }
    const closed = await closeHungBeatportRuns()
    if (closed) console.log(`Cerrados ${closed} pase(s) colgado(s).`)
    if (await hasLiveBeatportRun()) {
      console.log('Hay un pase en marcha. No se lanza otro.')
      return
    }
    const needBreaks = !(await hasOkImportRunToday())
    const needArtists = mins >= 10 * 60 && !(await hasOkArtistsRunToday())
    if (!needBreaks && !needArtists) {
      console.log(mins < 10 * 60
        ? 'El listado de Breaks de hoy ya está. Las fichas se miran a las 10:00.'
        : 'Breaks y fichas de hoy ya están. No se relanza.')
      return
    }
    const artists = needBreaks && needArtists ? true : undefined
    const artistsOnly = !needBreaks && needArtists
    console.log(
      needBreaks && needArtists
        ? 'Faltan Breaks y fichas. Se lanza el pase completo desde el PC.'
        : needBreaks
          ? 'Falta el listado de Breaks. Se lanza desde el PC.'
          : 'Faltan las fichas. Se lanzan desde el PC.',
    )
    const result = await runBeatportGenreImport({
      trigger: 'manual',
      ...(artistsOnly ? { artistsOnly: true } : {}),
      ...(artists ? { artists } : {}),
    })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exit(1)
    return
  }

  const force = process.argv.includes('--force')
  const idsArgEarly = process.argv.some((a) => a.startsWith('--artist-ids='))
  const artistsOnly = process.argv.includes('--artists-only') || idsArgEarly
  // `--artists` lee las dos vías ahora (listado y fichas). El cron de las 9:00 no lo pone.
  const artists = process.argv.includes('--artists') ? true : undefined
  const sinceArg = process.argv.find((a) => a.startsWith('--artist-since='))
  const artistSince = sinceArg?.split('=')[1]
  const artistAllPages = process.argv.includes('--artist-all-pages')
  const idsArg = process.argv.find((a) => a.startsWith('--artist-ids='))
  const artistIds = idsArg
    ?.split('=')[1]
    ?.split(/[,;]/)
    .map((id) => id.replace(/\D/g, ''))
    .filter(Boolean)
  const hour = madridHour()
  /** Hora de Madrid del listado de Breaks (pg_cron 9:00). */
  const breaksHour = 9
  /** Hora de Madrid de las fichas (pg_cron 9:30 → la puerta mira la hora entera). */
  const artistsHour = 9

  if (artistsOnly) {
    // 9:30 Madrid. El otro aviso UTC (verano/invierno) no repite las fichas.
    // Si llega antes de las 9, sale sin fila. Si llega tarde y hoy no hay pase de fichas, entra.
    if (!force && hour !== artistsHour) {
      const done = await hasOkArtistsRunToday()
      if (done) {
        console.log('Fuera de las 9 en Madrid y las fichas de hoy ya están leídas. No se repite.')
        return
      }
      if (hour < artistsHour) {
        console.log('Aún no son las 9 en Madrid. Las fichas de los 140 se leen a las 9:30.')
        return
      }
      console.log('El aviso de las fichas ha llegado tarde y hoy no hay pase de artistas. Se lanza ahora.')
    }
    if (!force && hour === artistsHour && await hasOkArtistsRunToday()) {
      console.log('Las fichas de hoy ya están leídas. No se repite.')
      return
    }
    const result = await runBeatportGenreImport({
      trigger: force ? 'manual' : 'cron',
      artistsOnly: true,
      ...(artistSince ? { artistSince } : {}),
      ...(artistIds?.length ? { artistIds } : {}),
      ...(artistAllPages ? { artistAllPages: true } : {}),
    })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exit(1)
    return
  }

  // GitHub retrasa el cron (el 9 oct el de las 11:05 UTC arrancó a las 19:25).
  // Si ya no son las 9 y hoy no hay pase de Breaks, se lanza igual: si no, el día se pierde.
  // La otra hora UTC (verano/invierno) no repite el pase cuando el de las 9 ya terminó.
  // Un pase solo de fichas (9:30) no cuenta como el listado de las 9.
  if (!force && hour !== breaksHour) {
    const done = await hasOkImportRunToday()
    if (done) {
      console.log('Fuera de las 9 en Madrid y el pase de hoy ya está hecho. No se repite.')
      return
    }
    console.log('El horario de GitHub ha llegado fuera de las 9 en Madrid y hoy no hay pase. Se lanza ahora.')
  }
  const result = await runBeatportGenreImport({
    trigger: force ? 'manual' : 'cron',
    ...(artistSince ? { artistSince } : {}),
    ...(artists ? { artists } : {}),
  })
  console.log(JSON.stringify(result, null, 2))
  if (!result.ok) process.exit(1)
}

main()
