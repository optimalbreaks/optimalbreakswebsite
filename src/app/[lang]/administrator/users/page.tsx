'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { adminListUsers, type AdminUserRow } from '@/lib/admin-api'
import AdminTable from '@/components/admin/AdminTable'
import AdminUserEngagementDrawer from '@/components/admin/AdminUserEngagementDrawer'
import { MIN_SAVES_TO_UNLOCK } from '@/lib/saves-gate'

type DrawerTab = 'favorites' | 'mixes' | 'tracks'

function fmtDate(iso: string | null) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return iso
  }
}

const HOVER_DELAY_MS = 600

function MarkHint({ text, names, accent }: { text: string; names: string[]; accent?: boolean }) {
  const btnRef = useRef<HTMLButtonElement>(null)
  const timer = useRef<number | null>(null)
  const openedBy = useRef<'hover' | 'click' | null>(null)
  const [open, setOpen] = useState(false)
  const [box, setBox] = useState<{ top: number; left: number } | null>(null)
  const label = names.map((n) => n.trim()).filter(Boolean).join(' · ') || '—'

  const clearTimer = () => {
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = null
  }

  const place = () => {
    const el = btnRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const left = Math.min(r.left, window.innerWidth - 220)
    setBox({ top: r.bottom + 6, left: Math.max(8, left) })
  }

  const show = (via: 'hover' | 'click') => {
    openedBy.current = via
    place()
    setOpen(true)
  }

  const hide = () => {
    clearTimer()
    openedBy.current = null
    setOpen(false)
  }

  useEffect(() => () => clearTimer(), [])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (btnRef.current?.contains(e.target as Node)) return
      hide()
    }
    const onScroll = () => hide()
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`font-bold bg-transparent border-0 p-0 cursor-pointer ${accent ? 'text-[var(--red)]' : 'text-[var(--ink)]'}`}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse') return
          clearTimer()
          timer.current = window.setTimeout(() => show('hover'), HOVER_DELAY_MS)
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'mouse') return
          if (openedBy.current === 'click') return
          hide()
        }}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          clearTimer()
          if (open) hide()
          else show('click')
        }}
      >
        {text}
      </button>
      {open && box ? (
        <span
          role="tooltip"
          className="fixed z-[80] max-w-[220px] border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-2 py-1 text-xs font-bold text-[var(--ink)] shadow-[3px_3px_0_var(--ink)]"
          style={{ top: box.top, left: box.left, fontFamily: "'Courier Prime', monospace" }}
        >
          {label}
        </span>
      ) : null}
    </>
  )
}

function CountCell({
  value,
  onOpen,
  label,
}: {
  value: number | null | undefined
  onOpen: () => void
  label: string
}) {
  const v = typeof value === 'number' ? value : 0
  if (v === 0) {
    return (
      <span
        className="text-[var(--text-muted)]"
        style={{ fontFamily: "'Courier Prime', monospace" }}
      >
        0
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`Ver ${label}`}
      className="font-bold text-[var(--ink)] hover:text-[var(--red)] underline decoration-2 underline-offset-2 decoration-[var(--ink)]/30 hover:decoration-[var(--red)] transition-colors cursor-pointer bg-transparent border-0 p-0"
      style={{ fontFamily: "'Courier Prime', monospace", fontSize: '13px' }}
    >
      {v}
    </button>
  )
}

export default function AdminUsersPage() {
  const { lang } = useParams<{ lang: string }>()
  const [data, setData] = useState<AdminUserRow[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<string | null>('last_activity_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [drawer, setDrawer] = useState<{ user: AdminUserRow; tab: DrawerTab } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loadSeq = useRef(0)
  const limit = 20

  const load = useCallback(() => {
    const seq = ++loadSeq.current
    setError(null)
    adminListUsers({
      page,
      limit,
      search,
      order: sortKey ?? undefined,
      dir: sortKey ? sortDir : undefined,
    })
      .then((res) => {
        if (seq !== loadSeq.current) return
        setData(res.data)
        setCount(res.count)
      })
      .catch((e) => {
        if (seq !== loadSeq.current) return
        setError(e instanceof Error ? e.message : 'Error al cargar usuarios')
      })
  }, [page, search, sortKey, sortDir])

  useEffect(() => {
    load()
  }, [load])

  const openDrawer = useCallback((user: AdminUserRow, tab: DrawerTab) => {
    setDrawer({ user, tab })
  }, [])

  const columns = [
    { key: 'email', label: 'Email', sortDefault: 'asc' as const },
    { key: 'display_name', label: 'Nombre', sortDefault: 'asc' as const },
    { key: 'username', label: 'Usuario', sortDefault: 'asc' as const },
    {
      key: 'role',
      label: 'Rol',
      sortDefault: 'asc' as const,
      render: (v: string) => (
        <span className={v === 'admin' ? 'font-bold text-[var(--red)]' : v === 'collaborator' ? 'font-bold' : ''}>
          {v === 'admin' ? 'Admin' : v === 'collaborator' ? 'Colaborador' : 'Usuario'}
        </span>
      ),
    },
    {
      key: 'artist_level',
      label: 'Artista',
      render: (_: unknown, row: AdminUserRow) => {
        const level = row.artist_level || 'user'
        if (level === 'claimed') {
          const names = row.claimed_artist_names?.length ? row.claimed_artist_names : row.artist_mark_names ?? []
          return <MarkHint text="Reclamado" names={names} accent />
        }
        if (level === 'marked') {
          return <MarkHint text="Marcado" names={row.artist_mark_names ?? []} />
        }
        return <span className="text-[var(--text-muted)]">—</span>
      },
    },
    {
      key: 'label_marked',
      label: 'Sello',
      render: (_: unknown, row: AdminUserRow) =>
        row.label_marked ? (
          <MarkHint text="Marcado" names={row.label_mark_names ?? []} />
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        ),
    },
    {
      key: 'family_marked',
      label: 'Familiar',
      render: (_: unknown, row: AdminUserRow) =>
        row.family_marked ? (
          <MarkHint text="Marcado" names={row.family_mark_names ?? []} />
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        ),
    },
    {
      key: 'favorites_count',
      label: 'Favoritos',
      sortDefault: 'desc' as const,
      render: (_: unknown, row: AdminUserRow) => (
        <CountCell
          value={row.favorites_count}
          onOpen={() => openDrawer(row, 'favorites')}
          label="favoritos"
        />
      ),
    },
    {
      key: 'mixes_count',
      label: 'Mixes',
      sortDefault: 'desc' as const,
      render: (_: unknown, row: AdminUserRow) => (
        <CountCell value={row.mixes_count} onOpen={() => openDrawer(row, 'mixes')} label="mixes guardados" />
      ),
    },
    {
      key: 'tracks_count',
      label: 'Tracks',
      sortDefault: 'desc' as const,
      render: (_: unknown, row: AdminUserRow) => (
        <CountCell value={row.tracks_count} onOpen={() => openDrawer(row, 'tracks')} label="tracks guardadas" />
      ),
    },
    {
      key: 'recent_saves_count',
      label: 'Ult. 30',
      sortDefault: 'desc' as const,
      render: (_: unknown, row: AdminUserRow) => (
        <span
          title={
            (row.recent_saves_count ?? 0) >= MIN_SAVES_TO_UNLOCK
              ? 'Abierta: 20 o más votos en los últimos 30 días'
              : 'Bloqueada: menos de 20 votos en los últimos 30 días'
          }
          className="inline-block min-w-[44px] px-2 py-1 text-center border-2"
          style={
            (row.recent_saves_count ?? 0) >= MIN_SAVES_TO_UNLOCK
              ? { fontWeight: 700, background: 'rgba(141,182,0,0.25)', borderColor: 'var(--acid)', color: '#3d5200' }
              : { fontWeight: 700, background: 'rgba(214,40,40,0.15)', borderColor: 'var(--red)', color: 'var(--red)' }
          }
        >
          {row.recent_saves_count ?? 0}
        </span>
      ),
    },
    {
      key: 'last_activity_at',
      label: 'Última actividad',
      sortDefault: 'desc' as const,
      render: (_: unknown, row: AdminUserRow) => fmtDate(row.last_activity_at),
    },
  ]

  return (
    <div>
      <h1 className="admin-page-title">Usuarios</h1>
      <p className="admin-muted mb-6 max-w-2xl">
        Cuentas registradas (Auth + perfil). Puedes asignar o quitar el rol de administrador. La búsqueda filtra por
        email, nombre visible o nombre de usuario. <strong>Favoritos</strong> = artistas + sellos + eventos con
        corazón; <strong>Mixes</strong> = mixes guardados; <strong>Tracks</strong> = canciones
        únicas en su lista My Tracks (la misma pista no se cuenta dos veces si la guardó desde
        varias listas).
        Pulsa sobre cualquiera de esos números para ver el detalle. Pulsa el
        encabezado de una columna para ordenar (el segundo clic invierte el
        sentido).{' '}
        <strong>Artista</strong> = <em>Marcado</em> (fichaje editorial) o <em>Reclamado</em> (claim
        aprobado). Un «+» en un tema donde sale <em>él</em> no sube esa canción ni suma a su
        nombre en el Top de artistas; sigue en Mis Tracks. Los otros nombres del tema sí
        cobran en el tablero. Un «+» en un tema de otra gente sí sube esa canción. Editar la
        fila para marcar o quitar.{' '}
        <strong>Sello</strong> = fichaje de conducta sobre un catálogo (dueño, roster o dumping
        errático): esos «+» en temas de ese sello no suman a <em>nadie</em> en el Top de artistas.
        El Top 100 de canciones y Mis Tracks no cambian.{' '}
        <strong>Familiar</strong> = cuenta del círculo de un artista ya fichado o reclamado
        (primo, pareja). Sus «+» no suman a <em>ese</em> nombre en el Top de artistas ni suben
        esa canción en el Top 100; los créditos de otros en el mismo tema sí. Mis Tracks no cambia.{' '}
        <strong>Ult. 30</strong> = «+» de los últimos 30 días, contados como en el bloqueo:
        verde con 20 o más (abierta), rojo por debajo (bloqueada).{' '}
        <strong>Última actividad</strong> = la fecha más reciente entre inicio de sesión, edición de
        perfil y acciones en el sitio (favoritos, tracks guardados, mixes, valoraciones, etc.).
      </p>
      {error ? (
        <p className="text-[var(--red)] mb-4" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '13px' }}>
          {error}
        </p>
      ) : null}
      <AdminTable
        columns={columns}
        data={data}
        count={count}
        page={page}
        limit={limit}
        onPageChange={setPage}
        onSearch={(term) => {
          setSearch(term)
          setPage(1)
        }}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={(key, dir) => {
          setSortKey(key)
          setSortDir(dir)
          setPage(1)
        }}
        editHref={(row) => `/${lang}/administrator/users/${row.id}`}
        searchPlaceholder="Buscar por email, nombre o usuario…"
      />
      {drawer ? (
        <AdminUserEngagementDrawer
          userId={drawer.user.id}
          userLabel={
            drawer.user.display_name ||
            drawer.user.username ||
            drawer.user.email ||
            drawer.user.id
          }
          initialTab={drawer.tab}
          lang={lang}
          onClose={() => setDrawer(null)}
        />
      ) : null}
    </div>
  )
}
