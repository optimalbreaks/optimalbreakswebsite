/**
 * Ganador del mes de Top Users (22 dic 2026, migraciones 124 y 125).
 *
 *   node scripts/top-users-winner.mjs status            → meses cerrados y su ganador
 *   node scripts/top-users-winner.mjs status 2026-12    → los 5 primeros de ese mes cerrado
 *   node scripts/top-users-winner.mjs name 2026-12 [--rank=1] [--name="…"] [--no-photo]
 *   node scripts/top-users-winner.mjs unname 2026-12
 *
 * El mes se cierra solo: la primera visita a /topusers tras el cambio de mes
 * guarda la tabla final. Este script no cierra nada.
 * name: nombra al ganador (por defecto el puesto 1). No se lanza sin que
 * Narciso lo diga: antes de anunciar se mira la tabla con él. El nombre que
 * sale en la web es el del perfil si la cuenta tiene la lista pública; si la
 * tiene apagada hace falta --name="…" (o sale «Ganador anónimo»). --no-photo
 * deja la inicial en vez de la foto del perfil. La web tarda ≤ 5 min.
 * unname: vuelve a «por anunciar».
 */
import { readFileSync, existsSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { createClient } from '@supabase/supabase-js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

for (const file of ['.env', '.env.local']) {
  const p = join(ROOT, file)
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

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim()
if (!url || !key) {
  console.error('Falta NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env.local')
  process.exit(1)
}
const sb = createClient(url, key, { auth: { persistSession: false } })

const [cmd = 'status', ...rest] = process.argv.slice(2)
const month = rest.find((a) => /^\d{4}-(0[1-9]|1[0-2])$/.test(a))
const flag = (name) => rest.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const has = (name) => rest.includes(`--${name}`)
const madrid = (iso) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short' })
const nameOf = (p) => {
  const n = (p?.display_name || '').trim() || (p?.username || '').trim()
  return n.includes('@') ? '' : n
}

async function closedMonth(m) {
  const { data, error } = await sb.from('user_league_months').select('*').eq('month', m).maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

async function profilesOf(ids) {
  const map = new Map()
  if (!ids.length) return map
  const { data, error } = await sb
    .from('profiles')
    .select('id, display_name, username, avatar_url, is_tracks_public')
    .in('id', ids)
  if (error) throw new Error(error.message)
  for (const p of data ?? []) map.set(p.id, p)
  return map
}

async function status() {
  if (!month) {
    const { data, error } = await sb.from('user_league_months').select('*').order('month')
    if (error) throw new Error(error.message)
    if (!data?.length) {
      console.log('Todavía no hay ningún mes cerrado. El primero (2026-12) se cierra solo con la primera visita a /topusers a partir del 1 de enero.')
      return
    }
    for (const m of data) {
      const who = m.winner_named_at
        ? `ganador: ${m.winner_name || '(anónimo)'} · nombrado el ${madrid(m.winner_named_at)}`
        : 'ganador por anunciar'
      console.log(`${m.month} · ${m.total_users} cuentas · cerrado el ${madrid(m.closed_at)} · ${who}`)
    }
    return
  }
  const head = await closedMonth(month)
  if (!head) {
    console.log(`${month} no está cerrado. Se cierra solo con la primera visita a /topusers tras acabar el mes.`)
    return
  }
  const { data: rows, error } = await sb
    .from('user_league_results')
    .select('user_id, rank, total, scores')
    .eq('month', month)
    .order('rank')
    .limit(5)
  if (error) throw new Error(error.message)
  const profs = await profilesOf((rows ?? []).map((r) => r.user_id))
  console.log(`${month} · ${head.total_users} cuentas · cerrado el ${madrid(head.closed_at)}`)
  console.log(
    head.winner_named_at
      ? `Ganador nombrado: ${head.winner_name || '(anónimo)'} · ${madrid(head.winner_named_at)}`
      : 'Ganador por anunciar.',
  )
  for (const r of rows ?? []) {
    const p = profs.get(r.user_id)
    const { data: au } = await sb.auth.admin.getUserById(r.user_id)
    const s = r.scores || {}
    console.log(
      `#${r.rank} · ${nameOf(p) || '(sin nombre)'} · ${au?.user?.email || '—'} · lista ${p?.is_tracks_public === false ? 'privada' : 'pública'} · ` +
        `total ${Number(r.total).toFixed(2)} · fid ${s.fidelity} · votos ${s.votes} · escucha ${s.listens} · tiempo ${s.time} · ` +
        `criterio ${s.taste} · al día ${s.fresh} · compartir ${s.shares}`,
    )
  }
}

async function name() {
  if (!month) throw new Error('Falta el mes: name YYYY-MM')
  const head = await closedMonth(month)
  if (!head) throw new Error(`${month} no está cerrado todavía.`)
  const rank = Number(flag('rank') || 1)
  const { data: row, error } = await sb
    .from('user_league_results')
    .select('user_id, rank, total')
    .eq('month', month)
    .eq('rank', rank)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) throw new Error(`No hay puesto ${rank} en ${month}.`)
  const p = (await profilesOf([row.user_id])).get(row.user_id)
  const isPublic = p?.is_tracks_public !== false
  const given = (flag('name') || '').trim()
  const shown = given || (isPublic ? nameOf(p) : '')
  if (!shown) {
    console.log('Aviso: la cuenta tiene la lista pública apagada o no tiene nombre. Saldrá «Ganador anónimo». Con --name="…" se pone el nombre que él autorice.')
  }
  const avatar = !has('no-photo') && (isPublic || given) ? (p?.avatar_url || '').trim() : ''
  const { error: upErr } = await sb
    .from('user_league_months')
    .update({
      winner_user_id: row.user_id,
      winner_name: shown.slice(0, 80) || null,
      winner_avatar_url: avatar && avatar.length <= 600 ? avatar : null,
      winner_named_at: new Date().toISOString(),
    })
    .eq('month', month)
  if (upErr) throw new Error(upErr.message)
  console.log(`Ganador de ${month}: ${shown || '(anónimo)'} · puesto ${row.rank} · total ${Number(row.total).toFixed(2)} · ${avatar ? 'con foto' : 'sin foto'}.`)
  console.log('La web lo enseña en menos de 5 minutos (https://www.optimalbreaks.com/es/topusers).')
}

async function unname() {
  if (!month) throw new Error('Falta el mes: unname YYYY-MM')
  const { error } = await sb
    .from('user_league_months')
    .update({ winner_user_id: null, winner_name: null, winner_avatar_url: null, winner_named_at: null })
    .eq('month', month)
  if (error) throw new Error(error.message)
  console.log(`${month} vuelve a «por anunciar».`)
}

const run = { status, name, unname }[cmd]
if (!run) {
  console.error('Uso: status [YYYY-MM] | name YYYY-MM [--rank=1] [--name="…"] [--no-photo] | unname YYYY-MM')
  process.exit(1)
}
run().catch((e) => {
  console.error(e.message || e)
  process.exit(1)
})
