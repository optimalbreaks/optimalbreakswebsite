// ============================================
// OPTIMAL BREAKS — Correos transaccionales (SMTP OVH)
// Solo servidor. No importar desde componentes cliente.
// Diseño: docs/GUIA_MAILS.md (fanzine / Outlook-first).
// ============================================

import nodemailer from 'nodemailer'
import { createServiceSupabase } from './supabase-admin'
import { parkineoContestPhaseLabel } from './parkineo-tracks'
import type { MailDispatchKind, MailDispatchMetadata, MailDispatchStatus } from '@/types/database'

const SITE_URL = 'https://www.optimalbreaks.com'

type BookingNotice = {
  claimedByUserId: string
  artistName: string
  city: string
  eventDate: string | null
  artistId?: string | null
  bookingRequestId?: string | null
  source?: string
}

type ClaimApprovedNotice = {
  userId: string
  artistName: string
  artistSlug: string
  /** Solo a contacto@, con barra BORRADOR. No manda al artista. */
  draft?: boolean
  artistId?: string | null
  claimId?: string | null
  source?: string
}

function uuidOrNull(value?: string | null): string | null {
  const v = (value || '').trim()
  return v || null
}

export function smtpReady(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())
}

function createTransport() {
  const host = process.env.SMTP_HOST || 'ssl0.ovh.net'
  const port = Number(process.env.SMTP_PORT || 465)
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465 || process.env.SMTP_SECURE === '1',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
    tls: { rejectUnauthorized: process.env.NODE_TLS_REJECT_UNAUTHORIZED !== '0' },
  })
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function draftBarHtml() {
  return `<tr><td bgcolor="#f7e733" style="padding:10px 16px;border-bottom:3px solid #1a1a1a;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#1a1a1a;">
        <strong>BORRADOR</strong> — mismo mail que iría al artista. Solo va a contacto@optimalbreaks.com.
      </td></tr>`
}

async function confirmedAccountEmail(userId: string): Promise<string | null> {
  const svc = createServiceSupabase()
  const { data, error } = await svc.auth.admin.getUserById(userId)
  if (error || !data.user?.email) {
    console.warn('[mail] Sin email de cuenta', error?.message)
    return null
  }
  if (!data.user.email_confirmed_at) {
    console.warn('[mail] Email de artista sin confirmar: aviso no enviado')
    return null
  }
  return data.user.email
}

export type TransactionalMailResult = 'sent' | 'skipped_no_smtp' | 'skipped_no_email' | 'failed'

async function sendTransactional(opts: {
  to: string
  subject: string
  html: string
  text: string
}): Promise<{ messageId: string | null; cc: string | null }> {
  const transport = createTransport()
  const cc = editorialCopy(opts.to) ?? null
  const info = await transport.sendMail({
    from: process.env.SMTP_FROM || `Optimal Breaks <${process.env.SMTP_USER}>`,
    to: opts.to,
    cc: cc || undefined,
    replyTo: process.env.SMTP_USER,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
  })
  return { messageId: info.messageId || null, cc }
}

async function recordMailDispatch(row: {
  kind: MailDispatchKind
  status: MailDispatchStatus
  toEmail: string
  ccEmail?: string | null
  subject: string
  userId?: string | null
  artistId?: string | null
  claimId?: string | null
  bookingRequestId?: string | null
  smtpMessageId?: string | null
  errorMessage?: string | null
  metadata?: MailDispatchMetadata
}): Promise<void> {
  try {
    const svc = createServiceSupabase()
    const { error } = await svc.from('mail_dispatches').insert({
      kind: row.kind,
      status: row.status,
      to_email: row.toEmail,
      cc_email: row.ccEmail ?? null,
      subject: row.subject,
      user_id: uuidOrNull(row.userId),
      artist_id: uuidOrNull(row.artistId),
      claim_id: uuidOrNull(row.claimId),
      booking_request_id: uuidOrNull(row.bookingRequestId),
      smtp_message_id: row.smtpMessageId ?? null,
      error_message: row.errorMessage ?? null,
      metadata: row.metadata ?? {},
      sent_at: new Date().toISOString(),
    })
    if (error) console.warn('[mail] no se pudo registrar el envío', error.message)
  } catch (err) {
    console.warn('[mail] no se pudo registrar el envío', err)
  }
}

/** Copia a contacto@ en todo mail a un usuario. Si el To ya es contacto, no duplicar. */
export function editorialCopy(to: string): string | undefined {
  const cc = (process.env.SMTP_USER || 'contacto@optimalbreaks.com').trim()
  if (!cc) return undefined
  if (to.trim().toLowerCase() === cc.toLowerCase()) return undefined
  return cc
}

function bookingNoticeHtml(opts: {
  artistName: string
  city: string
  eventDate: string | null
  draft?: boolean
}) {
  const name = escapeHtml(opts.artistName)
  const city = escapeHtml(opts.city)
  const dateLine = opts.eventDate
    ? ` · ${escapeHtml(opts.eventDate)}`
    : ''
  const inboxEs = `${SITE_URL}/es/mi-cuenta/artista`
  const inboxEn = `${SITE_URL}/en/mi-cuenta/artista`
  const draftBar = opts.draft ? draftBarHtml() : ''

  // Outlook no tiene Unbounded / Special Elite. Misma pila que campañas y Auth:
  // Arial Black en marca y botones, Arial en el cuerpo, Courier New en metadatos.
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Optimal Breaks</title>
</head>
<body style="margin:0;padding:0;background:#d4c9b8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#d4c9b8">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" bgcolor="#e8dcc8" style="max-width:600px;border:4px solid #1a1a1a;">
          ${draftBar}
          <tr>
            <td bgcolor="#1a1a1a" style="padding:12px 16px;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#ffffff;">OPTIMAL</span>
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#d62828;">BREAKS</span>
            </td>
          </tr>
          <tr>
            <td bgcolor="#f7e733" style="padding:8px 16px;border-top:3px solid #1a1a1a;border-bottom:3px solid #1a1a1a;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.5px;color:#1a1a1a;text-transform:uppercase;">Nueva solicitud de booking</span>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 20px 8px 20px;" id="mail-es">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hola, <strong>${name}</strong>. Tienes una solicitud nueva en tu bandeja.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                ${city}${dateLine}. El detalle y el contacto están en Mi cuenta → Artista — no respondas a este correo.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#d62828" style="border:3px solid #1a1a1a;">
                    <a href="${inboxEs}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#ffffff;text-decoration:none;text-transform:uppercase;">Abrir bandeja</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ddd3c2" style="padding:18px 20px 22px 20px;border-top:3px solid #1a1a1a;" id="mail-en">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hi, <strong>${name}</strong>. You have a new booking request in your inbox.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                ${city}${dateLine}. Details and contact live in My account → Artist — don’t reply to this email.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#1a1a1a" style="border:3px solid #1a1a1a;">
                    <a href="${inboxEn}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#f7e733;text-decoration:none;text-transform:uppercase;">Open inbox</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * Aviso al artista verificado: hay una solicitud nueva.
 * No incluye el mensaje ni el contacto del remitente (la bandeja es el registro).
 * Si falta SMTP o el envío falla, no tira la creación de la solicitud.
 */
export async function notifyArtistOfNewBooking(opts: BookingNotice): Promise<void> {
  const subject = `Nueva solicitud de booking / New booking request — ${opts.artistName}`
  const dateBit = opts.eventDate ? ` · ${opts.eventDate}` : ''
  const meta = { source: opts.source || 'booking_create' }
  const ids = {
    userId: opts.claimedByUserId,
    artistId: opts.artistId,
    bookingRequestId: opts.bookingRequestId,
  }

  if (!smtpReady()) {
    console.warn('[mail] SMTP no configurado: aviso de booking no enviado')
    const to = (await confirmedAccountEmail(opts.claimedByUserId)) || '(sin-smtp)'
    await recordMailDispatch({
      kind: 'booking_new',
      status: 'skipped',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: 'smtp_not_configured',
      metadata: { ...meta, skip_reason: 'smtp_not_configured' },
      ...ids,
    })
    return
  }

  const to = await confirmedAccountEmail(opts.claimedByUserId)
  if (!to) {
    await recordMailDispatch({
      kind: 'booking_new',
      status: 'skipped',
      toEmail: '(sin-email-confirmado)',
      subject,
      errorMessage: 'email_unconfirmed',
      metadata: { ...meta, skip_reason: 'email_unconfirmed' },
      ...ids,
    })
    return
  }

  try {
    const html = bookingNoticeHtml(opts)
    const sent = await sendTransactional({
      to,
      subject,
      html,
      text: [
        `Hola, ${opts.artistName}. Tienes una solicitud nueva (${opts.city}${dateBit}).`,
        `Bandeja: ${SITE_URL}/es/mi-cuenta/artista`,
        '',
        `Hi, ${opts.artistName}. You have a new booking request (${opts.city}${dateBit}).`,
        `Inbox: ${SITE_URL}/en/mi-cuenta/artista`,
      ].join('\n'),
    })
    await recordMailDispatch({
      kind: 'booking_new',
      status: 'sent',
      toEmail: to,
      ccEmail: sent.cc,
      subject,
      smtpMessageId: sent.messageId,
      metadata: meta,
      ...ids,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn('[mail] aviso de booking falló', message)
    await recordMailDispatch({
      kind: 'booking_new',
      status: 'failed',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: message.slice(0, 500),
      metadata: meta,
      ...ids,
    })
  }
}

function claimApprovedHtml(opts: {
  artistName: string
  artistSlug: string
  draft?: boolean
}) {
  const name = escapeHtml(opts.artistName)
  const slug = encodeURIComponent(opts.artistSlug).replace(/%2F/gi, '/')
  const inboxEs = `${SITE_URL}/es/mi-cuenta/artista`
  const inboxEn = `${SITE_URL}/en/mi-cuenta/artista`
  const pageEs = `${SITE_URL}/es/artists/${slug}`
  const pageEn = `${SITE_URL}/en/artists/${slug}`
  const draftBar = opts.draft ? draftBarHtml() : ''

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Optimal Breaks</title>
</head>
<body style="margin:0;padding:0;background:#d4c9b8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#d4c9b8">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" bgcolor="#e8dcc8" style="max-width:600px;border:4px solid #1a1a1a;">
          ${draftBar}
          <tr>
            <td bgcolor="#1a1a1a" style="padding:12px 16px;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#ffffff;">OPTIMAL</span>
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#d62828;">BREAKS</span>
            </td>
          </tr>
          <tr>
            <td bgcolor="#f7e733" style="padding:8px 16px;border-top:3px solid #1a1a1a;border-bottom:3px solid #1a1a1a;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.5px;color:#1a1a1a;text-transform:uppercase;">Ficha verificada</span>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 20px 8px 20px;" id="mail-es">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hola, <strong>${name}</strong>. Ya hemos verificado tu ficha.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                A partir de ahora puedes recibir solicitudes de booking. El interruptor nace cerrado: en Mi cuenta → Artista enciende «Abierto» cuando quieras que el botón salga en tu página. Cada solicitud llega a tu bandeja (y te avisamos por correo). También tienes la red de artistas: el icono 💬 abajo a la izquierda abre la agenda de fichas reclamadas para escribirles, da igual si los bookings están cerrados. No respondas a este mensaje.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#d62828" style="border:3px solid #1a1a1a;">
                    <a href="${inboxEs}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#ffffff;text-decoration:none;text-transform:uppercase;">Abrir Mi cuenta</a>
                  </td>
                </tr>
              </table>
              <p style="margin:14px 0 0 0;font-family:Courier New,Courier,monospace;font-size:12px;line-height:1.5;color:#4a4238;">
                Tu ficha: <a href="${pageEs}" style="color:#d62828;">${pageEs}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ddd3c2" style="padding:18px 20px 22px 20px;border-top:3px solid #1a1a1a;" id="mail-en">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hi, <strong>${name}</strong>. Your profile is verified.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                You can now receive booking requests. The switch starts off: in My account → Artist turn on «Open» when you want the button on your page. Each request lands in your inbox (we email you too). You also get the artist network: the 💬 icon at the bottom left opens the directory of claimed profiles so you can message them, whether bookings are open or not. Don’t reply to this message.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#1a1a1a" style="border:3px solid #1a1a1a;">
                    <a href="${inboxEn}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#f7e733;text-decoration:none;text-transform:uppercase;">Open My account</a>
                  </td>
                </tr>
              </table>
              <p style="margin:14px 0 0 0;font-family:Courier New,Courier,monospace;font-size:12px;line-height:1.5;color:#4a4238;">
                Your page: <a href="${pageEn}" style="color:#d62828;">${pageEn}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * Aviso al aprobar un claim: ficha verificada, bookings con interruptor (nace cerrado).
 * `draft: true` manda solo a contacto@ con barra BORRADOR.
 */
export async function notifyArtistOfClaimApproved(opts: ClaimApprovedNotice): Promise<TransactionalMailResult> {
  const prefix = opts.draft ? '[BORRADOR] ' : ''
  const subject = `${prefix}Ficha verificada / Profile verified — ${opts.artistName}`
  const meta: MailDispatchMetadata = {
    source: opts.source || (opts.draft ? 'claim_draft' : 'claim_approve'),
    draft: Boolean(opts.draft),
  }
  const ids = {
    userId: opts.userId,
    artistId: opts.artistId,
    claimId: opts.claimId,
  }

  if (!smtpReady()) {
    console.warn('[mail] SMTP no configurado: aviso de ficha verificada no enviado')
    const to = opts.draft
      ? (process.env.SMTP_USER || '').trim() || '(sin-smtp)'
      : (await confirmedAccountEmail(opts.userId)) || '(sin-smtp)'
    await recordMailDispatch({
      kind: 'claim_approved',
      status: 'skipped',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: 'smtp_not_configured',
      metadata: { ...meta, skip_reason: 'smtp_not_configured' },
      ...ids,
    })
    return 'skipped_no_smtp'
  }

  const to = opts.draft
    ? (process.env.SMTP_USER || '').trim()
    : await confirmedAccountEmail(opts.userId)
  if (!to) {
    if (opts.draft) console.warn('[mail] SMTP_USER vacío: no hay destino para el borrador')
    await recordMailDispatch({
      kind: 'claim_approved',
      status: 'skipped',
      toEmail: opts.draft ? '(sin-smtp-user)' : '(sin-email-confirmado)',
      subject,
      errorMessage: opts.draft ? 'smtp_user_empty' : 'email_unconfirmed',
      metadata: { ...meta, skip_reason: opts.draft ? 'smtp_user_empty' : 'email_unconfirmed' },
      ...ids,
    })
    return 'skipped_no_email'
  }

  try {
    const html = claimApprovedHtml(opts)
    const sent = await sendTransactional({
      to,
      subject,
      html,
      text: [
        `Hola, ${opts.artistName}. Ya hemos verificado tu ficha.`,
        `Puedes recibir solicitudes de booking. Enciende «Abierto» en Mi cuenta → Artista.`,
        `La red de artistas está en el icono 💬 (abajo a la izquierda), aunque los bookings estén cerrados.`,
        `Mi cuenta: ${SITE_URL}/es/mi-cuenta/artista`,
        `Ficha: ${SITE_URL}/es/artists/${opts.artistSlug}`,
        '',
        `Hi, ${opts.artistName}. Your profile is verified.`,
        `You can receive booking requests. Turn on «Open» in My account → Artist.`,
        `The artist network is the 💬 icon (bottom left), even if bookings are closed.`,
        `My account: ${SITE_URL}/en/mi-cuenta/artista`,
        `Page: ${SITE_URL}/en/artists/${opts.artistSlug}`,
      ].join('\n'),
    })
    await recordMailDispatch({
      kind: 'claim_approved',
      status: 'sent',
      toEmail: to,
      ccEmail: sent.cc,
      subject,
      smtpMessageId: sent.messageId,
      metadata: meta,
      ...ids,
    })
    return 'sent'
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn('[mail] aviso de ficha verificada falló', message)
    await recordMailDispatch({
      kind: 'claim_approved',
      status: 'failed',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: message.slice(0, 500),
      metadata: meta,
      ...ids,
    })
    return 'failed'
  }
}

/** HTML del mail de ficha verificada (preview en disco / tests). */
export function renderClaimApprovedHtml(opts: {
  artistName: string
  artistSlug: string
  draft?: boolean
}) {
  return claimApprovedHtml(opts)
}

type ParkineoPublishedNotice = {
  userId: string
  djName: string
  title: string
  slug: string
  sessionId: string
}

function parkineoPublishedHtml(opts: { djName: string; title: string; slug: string }) {
  const name = escapeHtml(opts.djName)
  const title = escapeHtml(opts.title)
  const slug = encodeURIComponent(opts.slug)
  const pageEs = `${SITE_URL}/es/parkineo/${slug}`
  const pageEn = `${SITE_URL}/en/parkineo/${slug}`
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Optimal Breaks</title>
</head>
<body style="margin:0;padding:0;background:#d4c9b8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#d4c9b8">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" bgcolor="#e8dcc8" style="max-width:600px;border:4px solid #1a1a1a;">
          <tr>
            <td bgcolor="#1a1a1a" style="padding:12px 16px;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#ffffff;">OPTIMAL</span>
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#d62828;">BREAKS</span>
            </td>
          </tr>
          <tr>
            <td bgcolor="#f7e733" style="padding:8px 16px;border-top:3px solid #1a1a1a;border-bottom:3px solid #1a1a1a;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.5px;color:#1a1a1a;text-transform:uppercase;">Parkineo</span>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 20px 8px 20px;">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hola, <strong>${name}</strong>. Ya está publicada tu sesión <strong>${title}</strong>.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                Sale en Parkineo, la lista de sesiones de quien aún no tiene ficha de artista. No respondas a este mensaje.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#d62828" style="border:3px solid #1a1a1a;">
                    <a href="${pageEs}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#ffffff;text-decoration:none;text-transform:uppercase;">Ver la sesión</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ddd3c2" style="padding:18px 20px 22px 20px;border-top:3px solid #1a1a1a;">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hi, <strong>${name}</strong>. Your session <strong>${title}</strong> is now published.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                It is on Parkineo, the list of sessions from DJs who do not have an artist profile yet. Don’t reply to this email.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#1a1a1a" style="border:3px solid #1a1a1a;">
                    <a href="${pageEn}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#f7e733;text-decoration:none;text-transform:uppercase;">See the session</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/** Aviso a la cuenta cuando una sesión de Parkineo pasa a publicada. No tumba la publicación si el correo falla. */
export async function notifyParkineoPublished(opts: ParkineoPublishedNotice): Promise<TransactionalMailResult> {
  const subject = `Tu sesión ya está en Parkineo / Your session is on Parkineo — ${opts.title}`
  const meta: MailDispatchMetadata = {
    source: 'parkineo_publish',
    session_id: opts.sessionId,
    session_slug: opts.slug,
  }
  const ids = { userId: opts.userId }

  if (!smtpReady()) {
    console.warn('[mail] SMTP no configurado: aviso de Parkineo no enviado')
    const to = (await confirmedAccountEmail(opts.userId)) || '(sin-smtp)'
    await recordMailDispatch({
      kind: 'parkineo_published',
      status: 'skipped',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: 'smtp_not_configured',
      metadata: { ...meta, skip_reason: 'smtp_not_configured' },
      ...ids,
    })
    return 'skipped_no_smtp'
  }

  const to = await confirmedAccountEmail(opts.userId)
  if (!to) {
    await recordMailDispatch({
      kind: 'parkineo_published',
      status: 'skipped',
      toEmail: '(sin-email-confirmado)',
      subject,
      errorMessage: 'email_unconfirmed',
      metadata: { ...meta, skip_reason: 'email_unconfirmed' },
      ...ids,
    })
    return 'skipped_no_email'
  }

  try {
    const sent = await sendTransactional({
      to,
      subject,
      html: parkineoPublishedHtml(opts),
      text: `Hola, ${opts.djName}. Ya está publicada tu sesión «${opts.title}» en Parkineo: ${SITE_URL}/es/parkineo/${encodeURIComponent(opts.slug)}\n\nHi. Your session is now on Parkineo: ${SITE_URL}/en/parkineo/${encodeURIComponent(opts.slug)}`,
    })
    await recordMailDispatch({
      kind: 'parkineo_published',
      status: 'sent',
      toEmail: to,
      ccEmail: sent.cc,
      subject,
      smtpMessageId: sent.messageId,
      metadata: meta,
      ...ids,
    })
    return 'sent'
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn('[mail] aviso de Parkineo falló', message)
    await recordMailDispatch({
      kind: 'parkineo_published',
      status: 'failed',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: message.slice(0, 500),
      metadata: meta,
      ...ids,
    })
    return 'failed'
  }
}

type ParkineoContestNotice = {
  userId: string
  artistName: string
  title: string
  phase: number
  trackId: string
  /** Solo a contacto@, con barra BORRADOR. No manda al productor. */
  draft?: boolean
}

function parkineoContestHtml(opts: { artistName: string; title: string; phase: number; draft?: boolean }) {
  const name = escapeHtml(opts.artistName)
  const title = escapeHtml(opts.title)
  const phaseEs = escapeHtml(parkineoContestPhaseLabel(opts.phase, true))
  const phaseEn = escapeHtml(parkineoContestPhaseLabel(opts.phase, false))
  const pageEs = `${SITE_URL}/es/parkineo/concurso`
  const pageEn = `${SITE_URL}/en/parkineo/concurso`
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Optimal Breaks</title>
</head>
<body style="margin:0;padding:0;background:#d4c9b8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#d4c9b8">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" bgcolor="#e8dcc8" style="max-width:600px;border:4px solid #1a1a1a;">
          <tr>
            <td bgcolor="#1a1a1a" style="padding:12px 16px;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#ffffff;">OPTIMAL</span>
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#d62828;">BREAKS</span>
            </td>
          </tr>
          ${opts.draft ? draftBarHtml() : ''}
          <tr>
            <td bgcolor="#f7e733" style="padding:8px 16px;border-top:3px solid #1a1a1a;border-bottom:3px solid #1a1a1a;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.5px;color:#1a1a1a;text-transform:uppercase;">Concurso de productores</span>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 20px 8px 20px;">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hola, <strong>${name}</strong>. Tu tema <strong>${title}</strong> ya está en el concurso, fase ${opts.phase} (${phaseEs}).
              </p>
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Suena en la clasificación y se vota con cuenta. Ahora ayúdanos a difundirlo: pásale este enlace a quien escuche breakbeat para que entre y vote. Cuantos más votos, más opciones de pasar de fase.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                <a href="${pageEs}" style="color:#d62828;">${pageEs}</a>
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#d62828" style="border:3px solid #1a1a1a;">
                    <a href="${pageEs}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#ffffff;text-decoration:none;text-transform:uppercase;">Ver la clasificación</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ddd3c2" style="padding:18px 20px 22px 20px;border-top:3px solid #1a1a1a;">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                Hi, <strong>${name}</strong>. Your track <strong>${title}</strong> is in the contest, phase ${opts.phase} (${phaseEn}).
              </p>
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                It plays on the standings and people vote with an account. Help us spread it: send this link to anyone who listens to breakbeat so they can sign in and vote. More votes, a better chance of making the next phase.
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                <a href="${pageEn}" style="color:#d62828;">${pageEn}</a>
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#1a1a1a" style="border:3px solid #1a1a1a;">
                    <a href="${pageEn}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:#f7e733;text-decoration:none;text-transform:uppercase;">See the standings</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

type ParkineoContestAdvanceNotice = {
  userId: string
  artistName: string
  /** Tema con el que pasó el corte. */
  title: string
  trackId: string
  /** Fase a la que pasa (2 a 5). */
  phase: number
  /** Puesto en la fase que se cierra y cuántos temas competían en ella. */
  rank: number
  total: number
  /** Solo a contacto@, con barra BORRADOR. No manda al productor. */
  draft?: boolean
}

/** Texto del correo «has pasado el corte». `b` marca el nombre y el título (negrita en HTML, tal cual en texto). */
function parkineoContestAdvanceCopy(opts: ParkineoContestAdvanceNotice, b: (value: string) => string) {
  const prev = opts.phase - 1
  return {
    es: {
      paragraphs: [
        `Hola, ${b(opts.artistName)}. Has pasado el corte de la fase ${prev} (${parkineoContestPhaseLabel(prev, true)}): tu tema ${b(opts.title)} quedó en el puesto ${opts.rank} de ${opts.total}.`,
        `Estás en la fase ${opts.phase} (${parkineoContestPhaseLabel(opts.phase, true)}). Ahora toca mandar un tema nuevo: otro tema inédito, no el mismo. El anterior se queda en la tabla de su fase, con sus votos.`,
        'Súbelo con esta misma cuenta. Lo escuchamos y, cuando lo publiquemos, te llega otro correo y empieza a votarse. Cuanto antes lo mandes, más días tiene para sumar votos.',
      ],
      small: 'Mismas bases: breakbeat, producido por ti, inédito y sin voces ni samples de otros sin permiso. MP3, WAV o M4A, de 1 a 15 minutos.',
      href: `${SITE_URL}/es/parkineo#tema`,
      button: 'Mandar mi tema',
    },
    en: {
      paragraphs: [
        `Hi, ${b(opts.artistName)}. You made the cut in phase ${prev} (${parkineoContestPhaseLabel(prev, false)}): your track ${b(opts.title)} finished in position ${opts.rank} of ${opts.total}.`,
        `You are in phase ${opts.phase} (${parkineoContestPhaseLabel(opts.phase, false)}). Now send a new track: another unreleased one, not the same. The previous one stays on its phase table, with its votes.`,
        'Upload it with this same account. We listen and, once it is published, you get another email and voting starts. The sooner you send it, the more days it has to collect votes.',
      ],
      small: 'Same rules: breakbeat, produced by you, unreleased and with no vocals or samples from other people without permission. MP3, WAV or M4A, 1 to 15 minutes.',
      href: `${SITE_URL}/en/parkineo#tema`,
      button: 'Send my track',
    },
  }
}

function parkineoContestAdvanceHtml(opts: ParkineoContestAdvanceNotice) {
  const copy = parkineoContestAdvanceCopy(opts, (value) => `<strong>${escapeHtml(value)}</strong>`)
  const block = (part: typeof copy.es, button: { bg: string; color: string }) => `
              ${part.paragraphs.map((text) => `<p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;">
                ${text}
              </p>`).join('\n              ')}
              <p style="margin:0 0 12px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                ${part.small}
              </p>
              <p style="margin:0 0 16px 0;font-family:Courier New,Courier,monospace;font-size:13px;line-height:1.5;color:#4a4238;">
                <a href="${part.href}" style="color:#d62828;">${part.href}</a>
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="${button.bg}" style="border:3px solid #1a1a1a;">
                    <a href="${part.href}" style="display:inline-block;padding:12px 18px;font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1px;color:${button.color};text-decoration:none;text-transform:uppercase;">${part.button}</a>
                  </td>
                </tr>
              </table>`
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Optimal Breaks</title>
</head>
<body style="margin:0;padding:0;background:#d4c9b8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#d4c9b8">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" bgcolor="#e8dcc8" style="max-width:600px;border:4px solid #1a1a1a;">
          <tr>
            <td bgcolor="#1a1a1a" style="padding:12px 16px;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#ffffff;">OPTIMAL</span>
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;color:#d62828;">BREAKS</span>
            </td>
          </tr>
          ${opts.draft ? draftBarHtml() : ''}
          <tr>
            <td bgcolor="#f7e733" style="padding:8px 16px;border-top:3px solid #1a1a1a;border-bottom:3px solid #1a1a1a;">
              <span style="font-family:Arial Black,Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.5px;color:#1a1a1a;text-transform:uppercase;">Concurso de productores · pasas a la fase ${opts.phase}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 20px 8px 20px;">${block(copy.es, { bg: '#d62828', color: '#ffffff' })}
            </td>
          </tr>
          <tr>
            <td bgcolor="#ddd3c2" style="padding:18px 20px 22px 20px;border-top:3px solid #1a1a1a;">${block(copy.en, { bg: '#1a1a1a', color: '#f7e733' })}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * Aviso a quien pasa un corte: está en la fase siguiente y tiene que mandar un tema nuevo.
 * Mismo registro que el de admisión (`parkineo_contest`), con `metadata.source = parkineo_contest_advance`.
 */
export async function notifyParkineoContestAdvanced(opts: ParkineoContestAdvanceNotice): Promise<TransactionalMailResult> {
  const prefix = opts.draft ? '[BORRADOR] ' : ''
  const copy = parkineoContestAdvanceCopy(opts, (value) => value)
  const part = (block: typeof copy.es) => [...block.paragraphs, block.small, block.href]
  return deliverParkineoContestMail({
    userId: opts.userId,
    draft: opts.draft,
    subject: `${prefix}Has pasado a la fase ${opts.phase} del concurso / You are through to phase ${opts.phase} of the contest`,
    meta: {
      source: opts.draft ? 'parkineo_contest_advance_draft' : 'parkineo_contest_advance',
      draft: Boolean(opts.draft),
      track_id: opts.trackId,
      contest_phase: opts.phase,
    },
    html: parkineoContestAdvanceHtml(opts),
    text: [...part(copy.es), '', ...part(copy.en)].join('\n'),
  })
}

/** Aviso al productor cuando su tema entra en una fase. No tumba la publicación si el correo falla. */
export async function notifyParkineoContestAdmitted(opts: ParkineoContestNotice): Promise<TransactionalMailResult> {
  const prefix = opts.draft ? '[BORRADOR] ' : ''
  const subject = `${prefix}Tu tema ya está en el concurso / Your track is in the contest — ${opts.title}`
  const meta: MailDispatchMetadata = {
    source: opts.draft ? 'parkineo_contest_draft' : 'parkineo_contest_admit',
    draft: Boolean(opts.draft),
    track_id: opts.trackId,
    contest_phase: opts.phase,
  }
  return deliverParkineoContestMail({
    userId: opts.userId,
    draft: opts.draft,
    subject,
    meta,
    html: parkineoContestHtml(opts),
    text: [
      `Hola, ${opts.artistName}. Tu tema «${opts.title}» ya está en el concurso, fase ${opts.phase} (${parkineoContestPhaseLabel(opts.phase, true)}).`,
      'Suena en la clasificación y se vota con cuenta. Ahora ayúdanos a difundirlo: pásale este enlace a quien escuche breakbeat para que entre y vote.',
      `${SITE_URL}/es/parkineo/concurso`,
      '',
      `Hi, ${opts.artistName}. Your track “${opts.title}” is in the contest, phase ${opts.phase} (${parkineoContestPhaseLabel(opts.phase, false)}).`,
      'It plays on the standings and people vote with an account. Help us spread it: send this link to anyone who listens to breakbeat so they can sign in and vote.',
      `${SITE_URL}/en/parkineo/concurso`,
    ].join('\n'),
  })
}

/** Envío y registro (`parkineo_contest`) de los correos del concurso. El borrador va solo a contacto@. */
async function deliverParkineoContestMail(opts: {
  userId: string
  draft?: boolean
  subject: string
  meta: MailDispatchMetadata
  html: string
  text: string
}): Promise<TransactionalMailResult> {
  const { subject, meta } = opts
  const ids = { userId: opts.userId }

  if (!smtpReady()) {
    console.warn('[mail] SMTP no configurado: aviso del concurso no enviado')
    const to = opts.draft
      ? (process.env.SMTP_USER || '').trim() || '(sin-smtp)'
      : (await confirmedAccountEmail(opts.userId)) || '(sin-smtp)'
    await recordMailDispatch({
      kind: 'parkineo_contest',
      status: 'skipped',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: 'smtp_not_configured',
      metadata: { ...meta, skip_reason: 'smtp_not_configured' },
      ...ids,
    })
    return 'skipped_no_smtp'
  }

  const to = opts.draft
    ? (process.env.SMTP_USER || '').trim()
    : await confirmedAccountEmail(opts.userId)
  if (!to) {
    if (opts.draft) console.warn('[mail] SMTP_USER vacío: no hay destino para el borrador del concurso')
    await recordMailDispatch({
      kind: 'parkineo_contest',
      status: 'skipped',
      toEmail: opts.draft ? '(sin-smtp-user)' : '(sin-email-confirmado)',
      subject,
      errorMessage: opts.draft ? 'smtp_user_empty' : 'email_unconfirmed',
      metadata: { ...meta, skip_reason: opts.draft ? 'smtp_user_empty' : 'email_unconfirmed' },
      ...ids,
    })
    return 'skipped_no_email'
  }

  try {
    const sent = await sendTransactional({
      to,
      subject,
      html: opts.html,
      text: opts.text,
    })
    await recordMailDispatch({
      kind: 'parkineo_contest',
      status: 'sent',
      toEmail: to,
      ccEmail: sent.cc,
      subject,
      smtpMessageId: sent.messageId,
      metadata: meta,
      ...ids,
    })
    return 'sent'
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn('[mail] aviso del concurso falló', message)
    await recordMailDispatch({
      kind: 'parkineo_contest',
      status: 'failed',
      toEmail: to,
      ccEmail: editorialCopy(to) ?? null,
      subject,
      errorMessage: message.slice(0, 500),
      metadata: meta,
      ...ids,
    })
    return 'failed'
  }
}
