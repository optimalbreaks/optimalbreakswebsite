'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { openAdminChat } from '@/components/AdminCaptureFab'

interface AdminSidebarProps {
  lang: string
  /** Drawer abierto en móvil (por debajo del breakpoint `md`) */
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

const NAV_ITEMS = [
  { key: 'agent', label: 'Agentes IA', icon: '⚙', path: '/agent' },
  { key: 'artists', label: 'Artistas', icon: '♫', path: '/artists' },
  { key: 'awards', label: 'Awards', icon: '★', path: '/awards' },
  { key: 'blog', label: 'Blog', icon: '✎', path: '/blog' },
  { key: 'bookings', label: 'Bookings', icon: '✉', path: '/bookings' },
  { key: 'chat', label: 'Chat', icon: '💬', path: '/chat', openWidget: true },
  { key: 'collaborators', label: 'Colaboradores', icon: '☺', path: '/colaboradores' },
  { key: 'dashboard', label: 'Dashboard', icon: '◉', path: '' },
  { key: 'scenes', label: 'Escenas', icon: '☰', path: '/scenes' },
  { key: 'escuchas', label: 'Escuchas', icon: '▶', path: '/escuchas' },
  { key: 'stats', label: 'Estadísticas', icon: '▤', path: '/stats' },
  { key: 'events', label: 'Eventos', icon: '⚡', path: '/events' },
  { key: 'history', label: 'Historia', icon: '↻', path: '/history' },
  { key: 'imports', label: 'Imports', icon: '✚', path: '/imports' },
  { key: 'mailing', label: 'Mailing', icon: '📨', path: '/mailing' },
  { key: 'mails', label: 'Mails', icon: '@', path: '/mails' },
  { key: 'mixes', label: 'Mixes', icon: '▶', path: '/mixes' },
  { key: 'concurso', label: 'Parkineo Concurso', icon: 'C', path: '/concurso' },
  { key: 'parkineo', label: 'Parkineo Sesiones', icon: 'P', path: '/parkineo' },
  { key: 'red', label: 'Red artistas', icon: '💬', path: '/red' },
  { key: 'gifts', label: 'Regalos', icon: '⬇', path: '/regalos' },
  { key: 'tracks', label: 'Saved Tracks', icon: '♪', path: '/tracks' },
  { key: 'labels', label: 'Sellos', icon: '◈', path: '/labels' },
  { key: 'trampas', label: 'Trampas', icon: '⚑', path: '/trampas' },
  { key: 'users', label: 'Usuarios', icon: '☻', path: '/users' },
  { key: 'claims', label: 'Verificaciones', icon: '✔', path: '/claims' },
]

export default function AdminSidebar({
  lang,
  mobileOpen = false,
  onCloseMobile,
}: AdminSidebarProps) {
  const pathname = usePathname()
  const base = `/${lang}/administrator`

  return (
    <aside
      id="admin-sidebar-nav"
      className={`flex w-[15.5rem] shrink-0 min-h-0 flex-col border-r-4 border-[var(--ink)] bg-[var(--paper)] py-5 pb-32 scroll-pb-32 transition-transform duration-200 ease-out max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:h-full max-md:min-h-0 max-md:overflow-y-auto max-md:shadow-[6px_0_0_var(--ink)] md:relative md:z-20 md:h-full md:overflow-y-auto md:translate-x-0 ${
        mobileOpen ? 'max-md:translate-x-0' : 'max-md:-translate-x-full'
      }`}
    >
      <div className="mb-6 flex items-start justify-between gap-2 px-4">
        <Link
          href={base}
          onClick={onCloseMobile}
          className="inline-block no-underline border-[3px] border-[var(--ink)] bg-[var(--red)] text-white px-3 py-2"
          style={{
            fontFamily: "'Darker Grotesque', sans-serif",
            fontWeight: 900,
            fontSize: '17px',
            letterSpacing: '-0.02em',
          }}
        >
          OB // ADMIN
        </Link>
        {onCloseMobile ? (
          <button
            type="button"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--yellow)] text-[var(--ink)] md:hidden"
            style={{
              fontFamily: "'Courier Prime', monospace",
              fontWeight: 700,
              fontSize: '14px',
            }}
            aria-label="Cerrar menú"
            onClick={onCloseMobile}
          >
            ✕
          </button>
        ) : null}
      </div>
      <nav className="flex flex-col gap-0.5 px-2" aria-label="Administración">
        {NAV_ITEMS.map((item) => {
          const href = `${base}${item.path}`
          const isExact = item.path === ''
          const isActive = isExact
            ? pathname === href || pathname === `${href}/`
            : pathname === href || pathname.startsWith(`${href}/`)
          const className = `flex w-full items-center gap-2.5 px-3 py-2.5 no-underline border-l-[3px] transition-colors duration-100 text-left ${
            isActive
              ? 'border-[var(--red)] bg-[var(--red)] text-white'
              : 'border-transparent text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--yellow)]'
          }`
          const style = {
            fontFamily: "'Courier Prime', monospace",
            fontWeight: 700,
            fontSize: '11px',
            letterSpacing: '1.5px',
            textTransform: 'uppercase' as const,
          }

          if ('openWidget' in item && item.openWidget) {
            return (
              <button
                key={item.key}
                type="button"
                className={className}
                style={style}
                onClick={() => {
                  openAdminChat()
                  onCloseMobile?.()
                }}
              >
                <span className="w-5 text-center text-sm leading-none">{item.icon}</span>
                {item.label}
              </button>
            )
          }

          return (
            <Link
              key={item.key}
              href={href}
              onClick={onCloseMobile}
              className={className}
              style={style}
            >
              <span className="w-5 text-center text-sm leading-none">{item.icon}</span>
              {item.label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
