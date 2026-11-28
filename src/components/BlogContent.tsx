'use client'

// ============================================
// OPTIMAL BREAKS — Cuerpo del artículo con vídeos de YouTube
// El saneado del blog (sanitizeHtml) borra los <iframe>, así que los vídeos
// se escriben en el contenido como atajos de texto y aquí se convierten en
// reproductores reales (los mismos de /mixes y /voices):
//   [yt:VIDEOID|Título]          → vídeo horizontal (el largo)
//   [short:VIDEOID|Título]       → short vertical; los consecutivos se juntan
//                                  en una rejilla con emergente 9:16
// Sin atajos, el render es idéntico al de siempre (un solo <article>).
// ============================================

import { LazyYouTubeEmbed, YouTubeClipGrid } from '@/components/YouTubeEmbed'

type Node =
  | { t: 'html'; html: string }
  | { t: 'yt'; id: string; title: string }
  | { t: 'shorts'; clips: { id: string; title: string }[] }

export default function BlogContent({ html, lang }: { html: string; lang: 'es' | 'en' }) {
  // Quita el <p> que envuelve uno o varios atajos solos, para no partir el HTML a medias.
  const cleaned = html.replace(
    /<p>\s*((?:\[(?:yt|short):[A-Za-z0-9_-]{11}(?:\|[^\]]*)?\]\s*)+)<\/p>/gi,
    '$1',
  )

  const token = /\[(yt|short):([A-Za-z0-9_-]{11})(?:\|([^\]]*))?\]/g
  const raw: Node[] = []
  let last = 0
  let m: RegExpExecArray | null
  while ((m = token.exec(cleaned))) {
    if (m.index > last) raw.push({ t: 'html', html: cleaned.slice(last, m.index) })
    const title = (m[3] || '').trim()
    if (m[1] === 'yt') raw.push({ t: 'yt', id: m[2]!, title })
    else raw.push({ t: 'shorts', clips: [{ id: m[2]!, title: title || 'Short' }] })
    last = token.lastIndex
  }
  if (last < cleaned.length) raw.push({ t: 'html', html: cleaned.slice(last) })

  // Junta shorts consecutivos (saltando huecos de texto en blanco) en una sola rejilla.
  const nodes: Node[] = []
  for (const n of raw) {
    if (n.t === 'html' && !n.html.trim()) continue
    const prev = nodes[nodes.length - 1]
    if (n.t === 'shorts' && prev && prev.t === 'shorts') {
      prev.clips.push(...n.clips)
    } else {
      nodes.push(n.t === 'shorts' ? { t: 'shorts', clips: [...n.clips] } : n)
    }
  }

  return (
    <>
      {nodes.map((n, i) => {
        if (n.t === 'html') {
          return n.html.trim() ? (
            <article
              key={i}
              className="prose-ob prose-ob-blog"
              dangerouslySetInnerHTML={{ __html: n.html }}
            />
          ) : null
        }
        if (n.t === 'yt') {
          return (
            <div key={i} className="my-8">
              <LazyYouTubeEmbed videoId={n.id} title={n.title || 'Optimal Breaks'} />
            </div>
          )
        }
        return (
          <div key={i} className="my-8">
            <YouTubeClipGrid clips={n.clips} lang={lang} />
          </div>
        )
      })}
    </>
  )
}
