'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import ParkineoPlayer, { type ParkineoPlayable } from '@/components/ParkineoPlayer'
import { parkineoWhatsAppHref } from '@/lib/parkineo'

type Row = ParkineoPlayable & {
  user_id: string
  city: string
  contact_phone: string | null
  source_url: string
  duration_minutes: number | null
  slug: string
  status: 'pending' | 'published' | 'rejected'
  reject_reason: string | null
  created_at: string
  account_name: string | null
  account_email: string | null
}

type Listen = {
  plays: number
  plays7d: number
  accounts: number
  anonymous: number
  lastAt: string | null
  hearts?: number
}

type ParkineoStats = {
  playsReady: boolean
  sessions: Listen
  tracks: Listen
  bySession: Record<string, Listen>
  byTrack: Record<string, Listen>
}

type Tab = 'pending' | 'published' | 'rejected' | 'escuchas'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif" } as const

function madridStamp(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(d)
}

function listenBits(row: Listen | undefined): string {
  const plays = row?.plays ?? 0
  const accounts = row?.accounts ?? 0
  const hearts = row?.hearts ?? 0
  const parts = [
    `${plays} ${plays === 1 ? 'escucha' : 'escuchas'}`,
    `${accounts} ${accounts === 1 ? 'cuenta' : 'cuentas'}`,
    `${hearts} ${hearts === 1 ? 'corazón' : 'corazones'}`,
  ]
  if ((row?.anonymous ?? 0) > 0) parts.push(`${row?.anonymous} anónimas`)
  const last = madridStamp(row?.lastAt)
  if (last) parts.push(`última ${last}`)
  return parts.join(' · ')
}

function sessionWhatsApp(row: Pick<Row, 'contact_phone' | 'status' | 'dj_name' | 'title' | 'slug'>): string | null {
  if (!row.contact_phone) return null
  const text =
    row.status === 'published'
      ? `Hola ${row.dj_name}, hemos publicado tu sesión «${row.title}» en Parkineo: https://www.optimalbreaks.com/es/parkineo/${row.slug}`
      : `Hola ${row.dj_name}, te escribimos de Optimal Breaks por tu sesión «${row.title}».`
  return parkineoWhatsAppHref(row.contact_phone, text)
}

function statusLabel(status: Row['status']): string {
  if (status === 'pending') return 'En cola'
  if (status === 'published') return 'Publicada'
  return 'Descartada'
}

export default function ParkineoAdminPage() {
  const params = useParams<{ lang: string }>()
  const lang = params.lang || 'es'
  const [rows, setRows] = useState<Row[] | null>(null)
  const [stats, setStats] = useState<ParkineoStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('pending')
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [tabReady, setTabReady] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    const res = await fetch('/api/admin/parkineo')
    const json = await res.json()
    if (!res.ok) {
      setError(json.error || 'No se ha podido cargar la cola')
      setRows([])
      return
    }
    setRows(json.data || [])
    setStats(json.stats || null)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const pending = (rows || []).filter((r) => r.status === 'pending')
  const published = (rows || []).filter((r) => r.status === 'published')
  const rejected = (rows || []).filter((r) => r.status === 'rejected')

  useEffect(() => {
    if (tabReady || rows === null) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab(pending.length > 0 ? 'pending' : 'published')
    setTabReady(true)
  }, [pending.length, rows, tabReady])

  const visible = tab === 'pending' ? pending : tab === 'published' ? published : tab === 'rejected' ? rejected : []

  const rankedSessions = useMemo(() => {
    return [...(rows || [])]
      .filter((row) => row.status === 'published' || (stats?.bySession[row.id]?.plays || 0) > 0)
      .sort((a, b) => {
        const pa = stats?.bySession[a.id]?.plays || 0
        const pb = stats?.bySession[b.id]?.plays || 0
        if (pb !== pa) return pb - pa
        return (stats?.bySession[b.id]?.hearts || 0) - (stats?.bySession[a.id]?.hearts || 0)
      })
  }, [rows, stats])

  const decide = async (id: string, action: 'publish' | 'reject') => {
    setBusy(id)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/parkineo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, reason: reasons[id] || '' }),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error || 'No se ha guardado')
        return
      }
      if (action === 'publish') {
        setNotice(
          json.mail === 'sent'
            ? 'Publicada. Le ha llegado un correo a su cuenta.'
            : json.mail === 'skipped_no_email'
              ? 'Publicada. Su cuenta no tiene el correo confirmado, así que el aviso no ha salido.'
              : 'Publicada. El correo no ha salido: míralo en Correos.',
        )
      } else {
        setNotice('Descartada. La nota la ve en su cuenta.')
      }
      setRejecting(null)
      await load()
    } finally {
      setBusy(null)
    }
  }

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'pending', label: 'Cola', count: pending.length },
    { id: 'published', label: 'Publicadas', count: published.length },
    { id: 'rejected', label: 'Descartadas', count: rejected.length },
    { id: 'escuchas', label: 'Escuchas' },
  ]

  return (
    <div>
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[2px]" style={MONO}>Parkineo</p>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="m-0 text-[28px] leading-none sm:text-[34px]" style={{ ...DISPLAY, fontWeight: 900, textTransform: 'uppercase' }}>
          Sesiones
        </h1>
        <Link href={`/${lang}/administrator/concurso`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">
          Ir al concurso
        </Link>
      </div>
      <p className="mb-5 max-w-[42rem] text-[13px] leading-relaxed" style={MONO}>
        Aquí se escuchan y se publican las sesiones. El concurso de temas está en Parkineo Concurso.
        Lo publicado sale en <Link href={`/${lang}/parkineo`}>/{lang}/parkineo</Link>.
      </p>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'En cola', value: String(pending.length), hint: 'Pendientes de oír' },
          { label: 'Publicadas', value: String(published.length), hint: 'Ya en la web' },
          { label: 'Escuchas', value: String(stats?.sessions.plays ?? '—'), hint: stats?.sessions.plays7d ? `${stats.sessions.plays7d} en 7 días` : 'Panel público no cuenta aquí' },
          { label: 'Corazones', value: String(stats?.sessions.hearts ?? '—'), hint: 'Solo este panel' },
        ].map((card) => (
          <div key={card.label} className="border-[3px] border-[var(--ink)] bg-[#fffef6] px-4 py-3" style={{ boxShadow: '3px 3px 0 var(--ink)' }}>
            <p className="m-0 text-[10px] font-bold uppercase tracking-wider opacity-60" style={MONO}>{card.label}</p>
            <p className="mt-1 mb-0 text-2xl font-black leading-none" style={DISPLAY}>{card.value}</p>
            <p className="mt-1 mb-0 text-[11px] opacity-70" style={MONO}>{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`admin-btn admin-btn--sm ${tab === item.id ? 'admin-btn--yellow' : 'admin-btn--ghost'}`}
          >
            {item.label}{item.count != null ? ` · ${item.count}` : ''}
          </button>
        ))}
      </div>

      {notice ? <p className="mb-4 border-[3px] border-[var(--ink)] bg-[var(--yellow)] p-3" style={MONO}>{notice}</p> : null}
      {error ? <p className="mb-4 bg-[var(--red)] p-3 text-white" style={MONO}>{error}</p> : null}
      {rows === null ? <p style={MONO}>Cargando…</p> : null}

      {tab === 'escuchas' ? (
        <section className="border-4 border-[var(--ink)] bg-[var(--paper)] p-4">
          <p className="mt-0 mb-4 text-[13px] leading-relaxed" style={MONO}>
            {stats?.playsReady
              ? 'Cada play en la web pública cuenta una vez por pestaña. Este panel no cuenta. El número empieza el 8 nov 2026.'
              : 'El recuento de escuchas aún no está en la base. Los corazones sí se leen.'}
            {' '}No se enseña en la página pública.
          </p>
          {rankedSessions.length === 0 ? (
            <p className="mb-0" style={{ ...MONO, fontSize: '13px' }}>Todavía no hay sesiones con escuchas.</p>
          ) : (
            <ol className="m-0 grid list-none gap-2 p-0">
              {rankedSessions.map((row, index) => (
                <li key={row.id} className="border-[3px] border-[var(--ink)] px-3 py-2" style={{ ...MONO, fontSize: '13px', lineHeight: 1.45 }}>
                  <span style={{ fontWeight: 700 }}>{index + 1}. {row.title}</span>
                  {' · '}
                  {row.dj_name}
                  <br />
                  {listenBits(stats?.bySession[row.id] || { plays: 0, plays7d: 0, accounts: 0, anonymous: 0, lastAt: null, hearts: 0 })}
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : (
        <div className="grid gap-4">
          {rows && visible.length === 0 ? (
            <p style={{ ...MONO, fontSize: '13px' }}>
              {tab === 'pending' ? 'No hay sesiones en cola.' : tab === 'published' ? 'Todavía no hay sesiones publicadas.' : 'No hay sesiones descartadas.'}
            </p>
          ) : null}
          {visible.map((row) => {
            const wa = sessionWhatsApp(row)
            return (
              <article key={row.id} className="overflow-hidden border-4 border-[var(--ink)] bg-[var(--paper)]" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
                <div className="grid lg:grid-cols-[minmax(0,380px)_1fr]">
                  <ParkineoPlayer session={row} />
                  <div className="p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`border-[2px] border-[var(--ink)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          row.status === 'pending' ? 'bg-[var(--yellow)]' : row.status === 'published' ? 'bg-[var(--ink)] text-white' : 'bg-[var(--paper)]'
                        }`}
                        style={MONO}
                      >
                        {statusLabel(row.status)}
                      </span>
                      <span className="text-[11px] uppercase tracking-wider opacity-70" style={MONO}>
                        {row.platform} · {row.duration_minutes != null ? `${row.duration_minutes} min` : 'sin duración'}
                        {madridStamp(row.created_at) ? ` · ${madridStamp(row.created_at)}` : ''}
                      </span>
                    </div>
                    <h2 className="mt-0 mb-1 text-[20px] leading-tight" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
                      {row.title}
                    </h2>
                    <p className="m-0 text-[13px] leading-relaxed" style={MONO}>
                      {row.dj_name} · {row.city}
                      <br />
                      {row.account_name || 'Sin nombre'}{row.account_email ? ` · ${row.account_email}` : ''}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link href={`/${lang}/administrator/users/${row.user_id}`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">Cuenta</Link>
                      {row.contact_phone ? (
                        <a href={`tel:${row.contact_phone.replace(/[^\d+]/g, '')}`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">{row.contact_phone}</a>
                      ) : null}
                      {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn--ghost admin-btn--sm no-underline">WhatsApp</a> : null}
                      <a href={row.source_url} target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn--ghost admin-btn--sm no-underline">Enlace</a>
                      {row.status === 'published' ? (
                        <Link href={`/${lang}/parkineo/${row.slug}`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">Ficha</Link>
                      ) : null}
                    </div>
                    {stats ? (
                      <p className="mt-3 mb-0 text-[12px] opacity-70" style={MONO}>
                        {listenBits(stats.bySession[row.id] || { plays: 0, plays7d: 0, accounts: 0, anonymous: 0, lastAt: null, hearts: 0 })}
                      </p>
                    ) : null}
                    {row.reject_reason ? (
                      <p className="mt-2 mb-0 text-[13px]" style={MONO}>{row.reject_reason}</p>
                    ) : null}
                    {rejecting === row.id ? (
                      <label className="mt-3 block text-[11px]" style={MONO}>
                        Nota al descartar (la ve en su cuenta)
                        <input
                          value={reasons[row.id] ?? row.reject_reason ?? ''}
                          onChange={(e) => setReasons((prev) => ({ ...prev, [row.id]: e.target.value }))}
                          maxLength={280}
                          className="mt-1 w-full border-[3px] border-[var(--ink)] bg-[var(--paper)] px-2 py-2"
                          style={{ ...MONO, fontSize: '13px' }}
                        />
                      </label>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {row.status !== 'published' ? (
                        <button type="button" disabled={busy === row.id} onClick={() => void decide(row.id, 'publish')} className="admin-btn admin-btn--yellow">
                          Publicar
                        </button>
                      ) : null}
                      {row.status !== 'rejected' ? (
                        rejecting === row.id ? (
                          <>
                            <button type="button" disabled={busy === row.id} onClick={() => void decide(row.id, 'reject')} className="admin-btn">
                              Confirmar descarte
                            </button>
                            <button type="button" onClick={() => setRejecting(null)} className="admin-btn admin-btn--ghost">
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <button type="button" disabled={busy === row.id} onClick={() => setRejecting(row.id)} className="admin-btn admin-btn--ghost">
                            Descartar
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
