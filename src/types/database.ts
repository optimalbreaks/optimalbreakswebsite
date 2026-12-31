// ============================================
// OPTIMAL BREAKS — Database Types
// ============================================

/** Matches @supabase Supabase `GenericRelationship` so `Relationships` is not inferred as `[]`. */
type DbRelationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne?: boolean
  referencedRelation: string
  referencedColumns: string[]
}

/** Chart tables (sin `extends Record<…>`: evita inferencia rota en el cliente Supabase). */
export interface ChartTrackArtist {
  name: string
  beatport_url?: string
}

export type ChartEdition = {
  id: string
  created_at: string
  week_date: string
  title: string
  description_en: string
  description_es: string
  is_published: boolean
  published_at: string | null
  sources: string[]
}

/** Picks editoriales «New releases» (metadatos pegados a mano; sin scrape). */
export interface ChartFeaturedArtist {
  name: string
  url?: string
}

export type ChartFeaturedTrack = {
  id: string
  chart_edition_id: string
  sort_order: number
  title: string
  mix_name: string
  artists: ChartFeaturedArtist[]
  label: string
  platform: string
  link_url: string
  link_label: string
  artwork_url: string | null
  sample_url: string | null
  bpm: number | null
  music_key: string
  release_year: number | null
  /** Fecha de lanzamiento Beatport (YYYY-MM-DD). Null si no hay dato. */
  release_date: string | null
  /** Enlace verificado al track en Spotify (matching batch); null = sin match. */
  spotify_url: string | null
  /** Enlace verificado al track en TIDAL (matching batch); el botón solo sale con match. */
  tidal_url: string | null
  /** Ficha de Bandcamp del mismo corte, cuando la tienda principal es otra (Beatport). */
  bandcamp_url?: string | null
  /**
   * Audio completo alojado por Optimal Breaks (MP3/WebM).
   * Nulo / ausente = solo preview de Beatport/Bandcamp.
   * Cuando está relleno se muestra el badge "FULL AUDIO" y el player reproduce el tema entero.
   * platform = 'hosted' indica que el link_url también apunta a nuestro hosting (no Beatport/tienda).
   */
  full_audio_url?: string | null
  note_en: string
  note_es: string
}

/** Cola admin: tema de Beatport aún no publicado ni descartado. */
export type ChartImportStatus = 'pending' | 'approved' | 'discarded'
export type ChartImportVia = 'auto_top100' | 'admin'

export type ChartImportQueueRow = {
  id: string
  beatport_track_id: string
  link_url: string
  title: string
  mix_name: string
  artists: ChartFeaturedArtist[]
  label: string
  artwork_url: string | null
  sample_url: string | null
  bpm: number | null
  music_key: string
  release_date: string | null
  release_year: number | null
  status: ChartImportStatus
  via: ChartImportVia | null
  decided_at: string | null
  decided_by: string | null
  created_at: string
}

/** Enlace de Beatport que el chat deja para que lo lea el pase de las 12. */
export type ChartImportLinkRow = {
  id: string
  link_url: string
  beatport_id: string
  kind: 'track' | 'release'
  status: 'pending' | 'done'
  error: string | null
  created_at: string
  read_at: string | null
}

export type ChartImportRunRow = {
  id: string
  started_at: string
  finished_at: string | null
  trigger: string
  ok: boolean
  seen: number
  queued: number
  auto_approved: number
  skipped_known: number
  error: string | null
  /** breaks = listado de las 9:00; artists = fichas de los 140 a las 9:30; full = las dos. Null = pase anterior a la columna. */
  scope?: string | null
}

/** Columna en BD: `music_key` (antes `key`; la palabra `key` rompía los genéricos de @supabase/supabase-js). */
export type ChartTrack = {
  id: string
  chart_edition_id: string
  position: number
  title: string
  mix_name: string
  artists: ChartTrackArtist[]
  label: string
  bpm: number | null
  music_key: string
  /** Año de publicación en Beatport (lanzamiento), null si no hay dato. */
  release_year: number | null
  /** Fecha completa de release según Beatport (YYYY-MM-DD). */
  release_date: string | null
  beatport_url: string | null
  /** Enlace verificado al track en Spotify (matching batch); null = sin match. */
  spotify_url: string | null
  /** Enlace verificado al track en TIDAL (matching batch); el botón solo sale con match. */
  tidal_url: string | null
  artwork_url: string | null
  sample_url: string | null
  waveform_url: string | null
  previous_position: number | null
  weeks_in_chart: number
}

/** Fuente de una pista en charts, NR, vinilo o Top 10 Beatport (guardados, plays, community top). */
export type ChartTrackSource = 'chart' | 'featured' | 'vinyl' | 'beatport_top'

/** Vinilos semanales curados desde Discogs (preview vía YouTube embed). */
export interface ChartVinylArtist {
  name: string
  url?: string
}

export type ChartVinylTrack = {
  id: string
  chart_edition_id: string
  sort_order: number
  title: string
  mix_name: string
  artists: ChartVinylArtist[]
  label: string
  catalog_number: string
  year: number | null
  format: string
  discogs_url: string
  youtube_url: string | null
  artwork_url: string | null
  note_en: string
  note_es: string
}

/** JSONB-safe (evitar `unknown`: rompe inferencia de `@supabase/supabase-js`). */
export type AdminChatJson =
  | string
  | number
  | boolean
  | null
  | { [key: string]: AdminChatJson | undefined }
  | AdminChatJson[]

/** Sin `extends Record` (igual que chart tables) para no romper el cliente tipado. */
export type AdminChatThreadRow = {
  id: string
  user_id: string
  title: string | null
  intent: string | null
  created_at: string
  updated_at: string
}

export type AdminChatMessageRow = {
  id: string
  thread_id: string
  role: string
  content: string
  pending_ops: AdminChatJson
  tool_trace: AdminChatJson
  attached_urls: string[] | null
  created_at: string
}

export type ArtistNetworkKind = 'dm' | 'group'

export type ArtistNetworkThreadRow = {
  id: string
  kind: ArtistNetworkKind
  title: string | null
  dm_key: string | null
  created_by: string
  last_message_at: string | null
  last_message_preview: string
  last_sender_id: string | null
  created_at: string
  updated_at: string
}

export type ArtistNetworkMemberRow = {
  thread_id: string
  user_id: string
  artist_id: string | null
  last_read_at: string | null
  joined_at: string
}

export type ArtistNetworkMessageRow = {
  id: string
  thread_id: string
  sender_id: string
  body: string
  created_at: string
}

export interface Database {
  public: {
    Tables: {
      artists: {
        Row: Artist
        Insert: Omit<Artist, 'id' | 'created_at'>
        Update: Partial<Omit<Artist, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      labels: {
        Row: Label
        Insert: Omit<Label, 'id' | 'created_at'>
        Update: Partial<Omit<Label, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      organizations: {
        Row: Organization
        Insert: Omit<Organization, 'id' | 'created_at'>
        Update: Partial<Omit<Organization, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      events: {
        Row: BreakEvent
        Insert: Omit<BreakEvent, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<BreakEvent, 'id' | 'created_at' | 'updated_at'>>
        Relationships: DbRelationship[]
      }
      blog_posts: {
        Row: BlogPost
        Insert: Omit<BlogPost, 'id' | 'created_at'>
        Update: Partial<Omit<BlogPost, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      gift_download_requests: {
        Row: GiftDownloadRequestRow
        Insert: Omit<GiftDownloadRequestRow, 'id' | 'created_at'>
        Update: Partial<Omit<GiftDownloadRequestRow, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      scenes: {
        Row: Scene
        Insert: Omit<Scene, 'id' | 'created_at'>
        Update: Partial<Omit<Scene, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      mixes: {
        Row: Mix
        Insert: Omit<Mix, 'id' | 'created_at'>
        Update: Partial<Omit<Mix, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      parkineo_sessions: {
        Row: ParkineoSession
        Insert: Omit<
          ParkineoSession,
          'id' | 'created_at' | 'updated_at' | 'reject_reason' | 'published_at' | 'decided_at' | 'decided_by' | 'status'
        > & {
          id?: string
          created_at?: string
          updated_at?: string
          status?: ParkineoStatus
          reject_reason?: string | null
          published_at?: string | null
          decided_at?: string | null
          decided_by?: string | null
        }
        Update: Partial<Omit<ParkineoSession, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      parkineo_tracks: {
        Row: ParkineoTrack
        Insert: Omit<
          ParkineoTrack,
          'id' | 'created_at' | 'updated_at' | 'reject_reason' | 'published_at' | 'decided_at' | 'decided_by' | 'status' | 'cycle'
        > & {
          id?: string
          created_at?: string
          updated_at?: string
          status?: ParkineoStatus
          reject_reason?: string | null
          published_at?: string | null
          decided_at?: string | null
          decided_by?: string | null
          cycle?: string | null
          contest_phase?: number | null
        }
        Update: Partial<Omit<ParkineoTrack, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      parkineo_contest_state: {
        Row: ParkineoContestStateRow
        Insert: Partial<ParkineoContestStateRow>
        Update: Partial<ParkineoContestStateRow>
        Relationships: DbRelationship[]
      }
      parkineo_contest_advances: {
        Row: ParkineoContestAdvanceRow
        Insert: Pick<ParkineoContestAdvanceRow, 'user_id' | 'phase'>
        Update: never
        Relationships: DbRelationship[]
      }
      parkineo_contest_jury: {
        Row: ParkineoContestJuryRow
        Insert: Pick<ParkineoContestJuryRow, 'seat'> & Partial<Pick<ParkineoContestJuryRow, 'user_id' | 'updated_at'>>
        Update: Partial<Pick<ParkineoContestJuryRow, 'user_id' | 'updated_at'>>
        Relationships: DbRelationship[]
      }
      parkineo_track_votes: {
        Row: ParkineoTrackVoteRow
        Insert: Pick<ParkineoTrackVoteRow, 'user_id' | 'track_id'> & Partial<Pick<ParkineoTrackVoteRow, 'rating'>>
        Update: Partial<Pick<ParkineoTrackVoteRow, 'user_id' | 'track_id' | 'rating'>>
        Relationships: DbRelationship[]
      }
      history_entries: {
        Row: HistoryEntry
        Insert: Omit<HistoryEntry, 'id' | 'created_at'>
        Update: Partial<Omit<HistoryEntry, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      favorite_artists: {
        Row: FavoriteArtistRow
        Insert: Pick<FavoriteArtistRow, 'user_id' | 'artist_id'>
        Update: Partial<Pick<FavoriteArtistRow, 'user_id' | 'artist_id'>>
        Relationships: DbRelationship[]
      }
      favorite_labels: {
        Row: FavoriteLabelRow
        Insert: Pick<FavoriteLabelRow, 'user_id' | 'label_id'>
        Update: Partial<Pick<FavoriteLabelRow, 'user_id' | 'label_id'>>
        Relationships: DbRelationship[]
      }
      saved_mixes: {
        Row: SavedMixRow
        Insert: Pick<SavedMixRow, 'user_id' | 'mix_id'>
        Update: Partial<Pick<SavedMixRow, 'user_id' | 'mix_id'>>
        Relationships: DbRelationship[]
      }
      saved_chart_tracks: {
        Row: SavedChartTrackRow
        Insert: Pick<SavedChartTrackRow, 'user_id' | 'track_source' | 'track_id'> & {
          canonical_url?: string | null
          snapshot?: SavedChartTrackSnapshot | null
        }
        Update: Partial<Pick<SavedChartTrackRow, 'user_id' | 'track_source' | 'track_id' | 'canonical_url' | 'snapshot'>>
        Relationships: DbRelationship[]
      }
      favorite_events: {
        Row: FavoriteEventRow
        Insert: Pick<FavoriteEventRow, 'user_id' | 'event_id'>
        Update: Partial<Pick<FavoriteEventRow, 'user_id' | 'event_id'>>
        Relationships: DbRelationship[]
      }
      favorite_parkineo: {
        Row: FavoriteParkineoRow
        Insert: Pick<FavoriteParkineoRow, 'user_id' | 'session_id'>
        Update: Partial<Pick<FavoriteParkineoRow, 'user_id' | 'session_id'>>
        Relationships: DbRelationship[]
      }
      parkineo_play_events: {
        Row: ParkineoPlayEventRow
        Insert: Pick<ParkineoPlayEventRow, 'kind'> &
          Partial<Pick<ParkineoPlayEventRow, 'session_id' | 'track_id' | 'user_id'>>
        Update: never
        Relationships: DbRelationship[]
      }
      parkineo_track_listens: {
        Row: ParkineoTrackListenRow
        Insert: Pick<ParkineoTrackListenRow, 'user_id' | 'track_id'> & Partial<Pick<ParkineoTrackListenRow, 'seconds'>>
        Update: Partial<Pick<ParkineoTrackListenRow, 'seconds' | 'updated_at'>>
        Relationships: DbRelationship[]
      }
      event_attendance: {
        Row: EventAttendanceRow
        Insert: Pick<EventAttendanceRow, 'user_id' | 'event_id' | 'status'>
        Update: Partial<Pick<EventAttendanceRow, 'status'>>
        Relationships: DbRelationship[]
      }
      artist_sightings: {
        Row: ArtistSightingRow
        Insert: Omit<ArtistSightingRow, 'id' | 'created_at'>
        Update: Partial<Omit<ArtistSightingRow, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      event_ratings: {
        Row: EventRatingRow
        Insert: Pick<
          EventRatingRow,
          'user_id' | 'event_id' | 'rating' | 'review' | 'attended_at' | 'venue' | 'city' | 'country'
        >
        Update: Partial<Pick<EventRatingRow, 'rating' | 'review' | 'attended_at' | 'venue' | 'city' | 'country'>>
        Relationships: DbRelationship[]
      }
      profiles: {
        Row: ProfileRow
        Insert: Omit<ProfileRow, 'created_at' | 'updated_at'>
        Update: Partial<Omit<ProfileRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: DbRelationship[]
      }
      breakbeat_profiles: {
        Row: BreakbeatProfileRow
        Insert: Omit<BreakbeatProfileRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<BreakbeatProfileRow, 'id' | 'user_id' | 'created_at' | 'updated_at'>>
        Relationships: DbRelationship[]
      }
      chart_editions: {
        Row: ChartEdition
        Insert: Omit<ChartEdition, 'id' | 'created_at'>
        Update: Partial<Omit<ChartEdition, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      chart_tracks: {
        Row: ChartTrack
        Insert: Omit<ChartTrack, 'id'>
        Update: Partial<Omit<ChartTrack, 'id'>>
        Relationships: DbRelationship[]
      }
      chart_featured_tracks: {
        Row: ChartFeaturedTrack
        Insert: Omit<ChartFeaturedTrack, 'id'>
        Update: Partial<Omit<ChartFeaturedTrack, 'id'>>
        Relationships: DbRelationship[]
      }
      chart_import_queue: {
        Row: ChartImportQueueRow
        Insert: Omit<ChartImportQueueRow, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: Partial<Omit<ChartImportQueueRow, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      chart_import_links: {
        Row: ChartImportLinkRow
        Insert: Omit<ChartImportLinkRow, 'id' | 'created_at' | 'read_at' | 'error'> & {
          id?: string
          created_at?: string
          read_at?: string | null
          error?: string | null
        }
        Update: Partial<Omit<ChartImportLinkRow, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      chart_import_runs: {
        Row: ChartImportRunRow
        Insert: Pick<ChartImportRunRow, 'trigger'> & Partial<Omit<ChartImportRunRow, 'id' | 'trigger'>>
        Update: Partial<Omit<ChartImportRunRow, 'id'>>
        Relationships: DbRelationship[]
      }
      chart_vinyl_tracks: {
        Row: ChartVinylTrack
        Insert: Omit<ChartVinylTrack, 'id'>
        Update: Partial<Omit<ChartVinylTrack, 'id'>>
        Relationships: DbRelationship[]
      }
      mix_play_events: {
        Row: MixPlayEventRow
        Insert: Pick<MixPlayEventRow, 'mix_id'> & Partial<Pick<MixPlayEventRow, 'user_id'>>
        Update: never
        Relationships: DbRelationship[]
      }
      track_play_events: {
        Row: TrackPlayEventRow
        Insert: Pick<TrackPlayEventRow, 'canonical_key'> & Partial<Pick<TrackPlayEventRow, 'user_id'>>
        Update: never
        Relationships: DbRelationship[]
      }
      player_diagnostics: {
        Row: PlayerDiagnosticRow
        Insert: Omit<PlayerDiagnosticRow, 'id' | 'received_at'>
        Update: never
        Relationships: DbRelationship[]
      }
      user_active_days: {
        Row: UserActiveDayRow
        Insert: Pick<UserActiveDayRow, 'user_id' | 'day'>
        Update: never
        Relationships: DbRelationship[]
      }
      user_listen_days: {
        Row: UserListenDayRow
        Insert: Pick<UserListenDayRow, 'user_id' | 'day'> & Partial<Pick<UserListenDayRow, 'seconds'>>
        Update: never
        Relationships: DbRelationship[]
      }
      share_events: {
        Row: ShareEventRow
        Insert: Pick<ShareEventRow, 'user_id' | 'day' | 'kind' | 'target'>
        Update: never
        Relationships: DbRelationship[]
      }
      user_league_months: {
        Row: UserLeagueMonthRow
        Insert: Pick<UserLeagueMonthRow, 'month' | 'total_users'>
        Update: never
        Relationships: DbRelationship[]
      }
      user_league_results: {
        Row: UserLeagueResultRow
        Insert: Omit<UserLeagueResultRow, 'created_at'>
        Update: never
        Relationships: DbRelationship[]
      }
      share_segment_starts: {
        Row: ShareSegmentStartRow
        Insert: Pick<ShareSegmentStartRow, 'key' | 'start_sec'> & Partial<Pick<ShareSegmentStartRow, 'updated_by' | 'updated_at'>>
        Update: Partial<Pick<ShareSegmentStartRow, 'start_sec' | 'updated_by' | 'updated_at'>>
        Relationships: DbRelationship[]
      }
      day_reels: {
        Row: DayReelRow
        Insert: Pick<DayReelRow, 'day'> & Partial<Omit<DayReelRow, 'day'>>
        Update: Partial<Omit<DayReelRow, 'day'>>
        Relationships: DbRelationship[]
      }
      page_reels: {
        Row: PageReelRow
        Insert: Pick<PageReelRow, 'slug'> & Partial<Omit<PageReelRow, 'slug'>>
        Update: Partial<Omit<PageReelRow, 'slug'>>
        Relationships: DbRelationship[]
      }
      track_reels: {
        Row: TrackReelRow
        Insert: Pick<TrackReelRow, 'track_id'> & Partial<Omit<TrackReelRow, 'track_id'>>
        Update: Partial<Omit<TrackReelRow, 'track_id'>>
        Relationships: DbRelationship[]
      }
      top_freezes: {
        Row: TopFreezeRow
        Insert: Pick<TopFreezeRow, 'until'> & Partial<Pick<TopFreezeRow, 'frozen_at' | 'note'>>
        Update: Partial<Pick<TopFreezeRow, 'until' | 'ended_at' | 'note'>>
        Relationships: DbRelationship[]
      }
      article_freezes: {
        Row: ArticleFreezeRow
        Insert: Pick<ArticleFreezeRow, 'slug' | 'until'> & Partial<Pick<ArticleFreezeRow, 'frozen_at' | 'note'>>
        Update: Partial<Pick<ArticleFreezeRow, 'until' | 'ended_at' | 'note'>>
        Relationships: DbRelationship[]
      }
      public_freeze_snapshots: {
        Row: PublicFreezeSnapshotRow
        Insert: Omit<PublicFreezeSnapshotRow, 'captured_at'>
        Update: never
        Relationships: DbRelationship[]
      }
      admin_chat_threads: {
        Row: AdminChatThreadRow
        Insert: Omit<AdminChatThreadRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<AdminChatThreadRow, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      admin_chat_messages: {
        Row: AdminChatMessageRow
        Insert: Omit<AdminChatMessageRow, 'id' | 'created_at'>
        Update: Partial<Omit<AdminChatMessageRow, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      artist_claims: {
        Row: ArtistClaimRow
        Insert: Pick<ArtistClaimRow, 'user_id' | 'kind'> &
          Partial<Pick<
            ArtistClaimRow,
            | 'artist_id'
            | 'proposed_name'
            | 'beatport_url'
            | 'youtube_url'
            | 'soundcloud_url'
            | 'instagram_url'
            | 'message'
            | 'contact_phone'
            | 'contact_email'
            | 'relationship'
            | 'status'
          >>
        Update: Partial<Pick<
          ArtistClaimRow,
          'status' | 'admin_notes' | 'artist_id' | 'resolved_at' | 'resolved_by'
        >>
        Relationships: DbRelationship[]
      }
      booking_requests: {
        Row: BookingRequestRow
        Insert: Pick<
          BookingRequestRow,
          'artist_id' | 'sender_id' | 'city' | 'message' | 'contact_email'
        > &
          Partial<Pick<
            BookingRequestRow,
            'event_date' | 'venue' | 'event_type' | 'budget_range' | 'contact_phone' | 'status'
          >>
        Update: Partial<Pick<BookingRequestRow, 'status' | 'hidden_by_admin' | 'admin_notes'>>
        Relationships: DbRelationship[]
      }
      booking_sender_bans: {
        Row: BookingSenderBanRow
        Insert: Pick<BookingSenderBanRow, 'user_id'> &
          Partial<Pick<BookingSenderBanRow, 'reason' | 'created_by'>>
        Update: Partial<Pick<BookingSenderBanRow, 'reason'>>
        Relationships: DbRelationship[]
      }
      editorial_artist_marks: {
        Row: EditorialArtistMarkRow
        Insert: Pick<EditorialArtistMarkRow, 'user_id' | 'artist_key'> &
          Partial<Pick<EditorialArtistMarkRow, 'artist_name' | 'artist_id' | 'created_by'>>
        Update: Partial<Pick<EditorialArtistMarkRow, 'artist_key' | 'artist_name' | 'artist_id'>>
        Relationships: DbRelationship[]
      }
      editorial_label_marks: {
        Row: EditorialLabelMarkRow
        Insert: Pick<EditorialLabelMarkRow, 'user_id' | 'label_key'> &
          Partial<Pick<EditorialLabelMarkRow, 'label_name' | 'label_id' | 'created_by'>>
        Update: Partial<Pick<EditorialLabelMarkRow, 'label_key' | 'label_name' | 'label_id'>>
        Relationships: DbRelationship[]
      }
      editorial_family_marks: {
        Row: EditorialFamilyMarkRow
        Insert: Pick<EditorialFamilyMarkRow, 'user_id' | 'artist_key'> &
          Partial<Pick<EditorialFamilyMarkRow, 'artist_name' | 'artist_id' | 'created_by'>>
        Update: Partial<Pick<EditorialFamilyMarkRow, 'artist_key' | 'artist_name' | 'artist_id'>>
        Relationships: DbRelationship[]
      }
      artist_network_threads: {
        Row: ArtistNetworkThreadRow
        Insert: Pick<ArtistNetworkThreadRow, 'kind' | 'created_by'> &
          Partial<Omit<ArtistNetworkThreadRow, 'id' | 'kind' | 'created_by'>>
        Update: Partial<Omit<ArtistNetworkThreadRow, 'id' | 'created_at' | 'created_by'>>
        Relationships: DbRelationship[]
      }
      artist_network_members: {
        Row: ArtistNetworkMemberRow
        Insert: Pick<ArtistNetworkMemberRow, 'thread_id' | 'user_id'> &
          Partial<Pick<ArtistNetworkMemberRow, 'artist_id' | 'last_read_at' | 'joined_at'>>
        Update: Partial<Pick<ArtistNetworkMemberRow, 'last_read_at'>>
        Relationships: DbRelationship[]
      }
      artist_network_messages: {
        Row: ArtistNetworkMessageRow
        Insert: Omit<ArtistNetworkMessageRow, 'id' | 'created_at'>
        Update: never
        Relationships: DbRelationship[]
      }
      mail_dispatches: {
        Row: MailDispatchRow
        Insert: Pick<MailDispatchRow, 'kind' | 'status' | 'to_email'> &
          Partial<Omit<MailDispatchRow, 'id' | 'kind' | 'status' | 'to_email'>>
        Update: never
        Relationships: DbRelationship[]
      }
      mail_campaigns: {
        Row: MailCampaignRow
        Insert: Pick<MailCampaignRow, 'subject'> &
          Partial<Omit<MailCampaignRow, 'id' | 'subject'>>
        Update: Partial<Omit<MailCampaignRow, 'id' | 'created_at'>>
        Relationships: DbRelationship[]
      }
      mail_campaign_recipients: {
        Row: MailCampaignRecipientRow
        Insert: Pick<MailCampaignRecipientRow, 'campaign_id' | 'email'> &
          Partial<Omit<MailCampaignRecipientRow, 'id' | 'campaign_id' | 'email'>>
        Update: Partial<Pick<MailCampaignRecipientRow, 'status' | 'error_message' | 'sent_at' | 'display_name' | 'save_count'>>
        Relationships: DbRelationship[]
      }
      mail_suppressions: {
        Row: MailSuppressionRow
        Insert: Pick<MailSuppressionRow, 'email'> & Partial<Pick<MailSuppressionRow, 'reason'>>
        Update: Partial<Pick<MailSuppressionRow, 'reason'>>
        Relationships: DbRelationship[]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      event_engaged_user_count: {
        Args: { eid: string }
        Returns: number
      }
      admin_engagement_stats: {
        Args: { p_limit?: number }
        Returns: Record<string, unknown>
      }
      track_play_counts_for_keys: {
        Args: { p_keys: string[] }
        Returns: { canonical_key: string; play_count: number }[]
      }
      track_play_user_counts_for_keys: {
        Args: { p_keys: string[] }
        Returns: { canonical_key: string; user_id: string | null; play_count: number }[]
      }
      track_play_user_counts_until: {
        Args: { p_keys: string[]; p_until: string }
        Returns: { canonical_key: string; user_id: string | null; play_count: number }[]
      }
      increment_blog_post_view: {
        Args: { p_slug: string }
        Returns: null
      }
      add_user_listen_seconds: {
        Args: { p_user: string; p_day: string; p_seconds: number }
        Returns: null
      }
      parkineo_add_listen: {
        Args: { p_user: string; p_track: string; p_seconds: number }
        Returns: number
      }
    }
  }
}

export interface FavoriteArtistRow extends Record<string, unknown> {
  id: string
  user_id: string
  artist_id: string
  created_at: string
}

export interface FavoriteLabelRow extends Record<string, unknown> {
  id: string
  user_id: string
  label_id: string
  created_at: string
}

export interface SavedMixRow extends Record<string, unknown> {
  id: string
  user_id: string
  mix_id: string
  created_at: string
}

export interface SavedChartTrackSnapshot {
  title?: string
  mix_name?: string | null
  artists?: string
  label?: string | null
  year?: number | null
  /** Fecha de lanzamiento cuando existe (YYYY-MM-DD). */
  release_date?: string | null
  bpm?: number | null
  music_key?: string | null
  artwork_url?: string | null
  sample_url?: string | null
  /** Audio completo alojado en Optimal Breaks (capturado en snapshot para "Mis Tracks"). */
  full_audio_url?: string | null
  beatport_url?: string | null
  /** Enlaces de streaming verificados capturados al guardar (beatport_top). */
  spotify_url?: string | null
  tidal_url?: string | null
  /** Ficha de Bandcamp del mismo corte, si la tienda principal es otra. */
  bandcamp_url?: string | null
  // Contexto opcional (desde dónde se guardó)
  origin?: {
    kind: 'artist' | 'label'
    id: string
    slug?: string
    name?: string
  }
}

export interface SavedChartTrackRow extends Record<string, unknown> {
  id: string
  user_id: string
  track_source: 'chart' | 'featured' | 'vinyl' | 'beatport_top'
  track_id: string
  canonical_url: string | null
  snapshot: SavedChartTrackSnapshot | null
  created_at: string
}

export interface MixPlayEventRow extends Record<string, unknown> {
  id: string
  mix_id: string
  user_id: string | null
  created_at: string
}

export interface TrackPlayEventRow extends Record<string, unknown> {
  id: string
  canonical_key: string
  user_id: string | null
  created_at: string
}

/** Diagnóstico temporal del reproductor (migración 096). Anónimo. */
/** Arranque (s) del fragmento de audio de IG/R/F (migración 109). */
export interface ShareSegmentStartRow extends Record<string, unknown> {
  key: string
  start_sec: number
  updated_by: string | null
  updated_at: string
}

/** Reel de la fábrica de una página fija, p. ej. el concurso (migración 129). Solo service role. */
export interface PageReelRow extends Record<string, unknown> {
  slug: string
  reel_status: string | null
  reel_url: string | null
  reel_updated_at: string
}

/** Reel de la fábrica del artículo del día (migración 125). Solo service role. */
export interface DayReelRow extends Record<string, unknown> {
  day: string
  reel_status: string | null
  reel_url: string | null
  /** Selección con la que se grabó. Si cambia, hay que rehacerlo. */
  picks_key: string | null
  reel_updated_at: string
}

/** Reel de la fábrica de un tema de `chart_featured_tracks` (migración 128). Solo service role. */
export interface TrackReelRow extends Record<string, unknown> {
  track_id: string
  /** pedir · en_cola · hecho · fallo · omitido */
  reel_status: string | null
  reel_url: string | null
  /** Lo que dice el vídeo del tema: soon · new · archive · full · none. */
  tone: string | null
  /** Día en que hay que volver a grabarlo (el adelanto, el día que sale). */
  redo_on: string | null
  reel_updated_at: string
}

export interface PlayerDiagnosticRow extends Record<string, unknown> {
  id: number
  received_at: string
  session_id: string
  seq: number
  client_ts: string
  event: string
  platform: 'ios' | 'android' | 'desktop' | 'other'
  standalone: boolean
  hidden: boolean
  ua: string | null
  data: Record<string, string | number | boolean | null>
}

/** Liga de usuarios (migración 123): día de Madrid en que la cuenta abrió la web. */
export interface UserActiveDayRow extends Record<string, unknown> {
  user_id: string
  day: string
  created_at: string
}

/** Liga de usuarios (migración 123): segundos escuchados por cuenta y día de Madrid. */
export interface UserListenDayRow extends Record<string, unknown> {
  user_id: string
  day: string
  seconds: number
  updated_at: string
}

/** Liga de usuarios (migración 123): una fila por cuenta, día, tipo y destino compartido. */
export interface ShareEventRow extends Record<string, unknown> {
  id: number
  user_id: string
  day: string
  kind: string
  target: string
  created_at: string
}

/**
 * Liga de usuarios (migración 124): un mes de Madrid ya cerrado (`YYYY-MM`).
 * Ganador (migración 125): lo escribe `scripts/top-users-winner.mjs` cuando
 * Narciso lo confirma. `winner_named_at` null = por anunciar.
 */
export interface UserLeagueMonthRow extends Record<string, unknown> {
  month: string
  total_users: number
  closed_at: string
  winner_user_id: string | null
  winner_name: string | null
  winner_avatar_url: string | null
  winner_named_at: string | null
}

/** Liga de usuarios (migración 124): puesto y notas finales de una cuenta en un mes cerrado. */
export interface UserLeagueResultRow extends Record<string, unknown> {
  month: string
  user_id: string
  rank: number
  total: number
  scores: {
    fidelity: number
    votes: number
    listens: number
    time: number
    taste: number
    fresh: number
    shares: number
  }
  created_at: string
}

/** «Congela los tops» (migración 097). Activa = `ended_at` null y ahora < `until`. */
export interface TopFreezeRow extends Record<string, unknown> {
  id: number
  frozen_at: string
  until: string
  ended_at: string | null
  note: string | null
}

/** Un artículo concreto (migración 104). El Top 100 no se entera. */
export interface ArticleFreezeRow extends Record<string, unknown> {
  id: number
  slug: string
  frozen_at: string
  until: string
  ended_at: string | null
  note: string | null
}

export type FreezeJson = string | number | boolean | null | FreezeJson[] | { [key: string]: FreezeJson }

/** Foto fija de un ranking: `page:<id>` (congelación) o `article:<slug>` (72 h del artículo). */
export interface PublicFreezeSnapshotRow extends Record<string, unknown> {
  freeze_key: string
  item_key: string
  data: FreezeJson
  captured_at: string
}

export interface FavoriteEventRow extends Record<string, unknown> {
  id: string
  user_id: string
  event_id: string
  created_at: string
}

export interface FavoriteParkineoRow extends Record<string, unknown> {
  id: string
  user_id: string
  session_id: string
  created_at: string
}

/** Escucha pública de Parkineo (migración 107). No se enseña en /parkineo. */
export interface ParkineoPlayEventRow extends Record<string, unknown> {
  id: string
  kind: 'session' | 'track'
  session_id: string | null
  track_id: string | null
  user_id: string | null
  created_at: string
}

/** Segundos escuchados de un tema de Parkineo por cuenta (migración 126). Para puntuar hacen falta 30. */
export interface ParkineoTrackListenRow extends Record<string, unknown> {
  user_id: string
  track_id: string
  seconds: number
  created_at: string
  updated_at: string
}

export interface EventAttendanceRow extends Record<string, unknown> {
  id: string
  user_id: string
  event_id: string
  created_at: string
  status: 'wishlist' | 'attending' | 'attended'
}

export interface ArtistSightingRow extends Record<string, unknown> {
  id: string
  user_id: string
  artist_id: string
  created_at: string
  seen_at: string
  venue: string
  city: string
  country: string
  event_name: string
  notes: string
  rating: number | null
}

export interface EventRatingRow extends Record<string, unknown> {
  id: string
  user_id: string
  event_id: string
  created_at: string
  rating: number
  review: string | null
  attended_at: string | null
  venue: string
  city: string
  country: string
}

export type MailDispatchKind = 'claim_approved' | 'booking_new' | 'parkineo_published' | 'parkineo_contest'
export type MailDispatchStatus = 'sent' | 'failed' | 'skipped'

export type MailCampaignPreset = 'top10' | 'octubre' | 'montar' | 'funciones' | 'libre'
export type MailCampaignAudience = 'confirmed' | 'sin_lista' | 'lista_corta' | 'con_lista'
export type MailCampaignStatus = 'draft' | 'sending' | 'sent' | 'archived'
export type MailRecipientStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'skipped'

/** Sin index signature / `unknown`: rompe el cliente tipado de Supabase (build Vercel → `never`). */
export type MailDispatchMetadata = {
  source?: string
  note?: string
  skip_reason?: string
  draft?: boolean
  session_id?: string
  session_slug?: string
  track_id?: string
  contest_phase?: number
}

export type MailDispatchRow = {
  id: string
  created_at: string
  updated_at: string
  sent_at: string
  kind: MailDispatchKind
  status: MailDispatchStatus
  to_email: string
  cc_email: string | null
  subject: string
  user_id: string | null
  artist_id: string | null
  claim_id: string | null
  booking_request_id: string | null
  smtp_message_id: string | null
  error_message: string | null
  metadata: MailDispatchMetadata
}

export type MailCampaignRow = {
  id: string
  created_at: string
  updated_at: string
  created_by: string | null
  preset: MailCampaignPreset
  subject: string
  briefing: string
  html_content: string
  audience: MailCampaignAudience
  status: MailCampaignStatus
  is_paused: boolean
  started_at: string | null
  completed_at: string | null
}

export type MailCampaignRecipientRow = {
  id: string
  campaign_id: string
  user_id: string | null
  email: string
  display_name: string
  save_count: number
  status: MailRecipientStatus
  error_message: string | null
  sent_at: string | null
  created_at: string
}

export type MailSuppressionRow = {
  email: string
  reason: string
  created_at: string
}

export type ArtistClaimKind = 'claim_existing' | 'request_new'
export type ArtistClaimRelationship = 'artist' | 'manager' | 'agency'
export type ArtistClaimStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'revoked' | 'superseded'

export interface ArtistClaimRow extends Record<string, unknown> {
  id: string
  created_at: string
  updated_at: string
  user_id: string
  kind: ArtistClaimKind
  artist_id: string | null
  proposed_name: string
  beatport_url: string
  youtube_url: string
  soundcloud_url: string
  instagram_url: string
  message: string
  /** Teléfono de contacto para la verificación por llamada (solo admin). */
  contact_phone: string
  /** Email de contacto opcional (si difiere del email de la cuenta). */
  contact_email: string
  relationship: ArtistClaimRelationship
  status: ArtistClaimStatus
  admin_notes: string
  resolved_at: string | null
  resolved_by: string | null
}

export type BookingRequestStatus =
  | 'new'
  | 'read'
  | 'replied'
  | 'accepted'
  | 'declined'
  | 'closed'

export interface BookingRequestRow extends Record<string, unknown> {
  id: string
  created_at: string
  updated_at: string
  artist_id: string
  sender_id: string
  event_date: string | null
  city: string
  venue: string
  event_type: string
  budget_range: string
  message: string
  contact_email: string
  contact_phone: string
  status: BookingRequestStatus
  hidden_by_admin: boolean
  admin_notes: string
}

export interface BookingSenderBanRow extends Record<string, unknown> {
  user_id: string
  reason: string
  created_at: string
  created_by: string | null
}

export interface EditorialArtistMarkRow extends Record<string, unknown> {
  id: string
  created_at: string
  user_id: string
  artist_key: string
  artist_name: string
  artist_id: string | null
  created_by: string | null
}

export interface EditorialLabelMarkRow extends Record<string, unknown> {
  id: string
  created_at: string
  user_id: string
  label_key: string
  label_name: string
  label_id: string | null
  created_by: string | null
}

export interface EditorialFamilyMarkRow extends Record<string, unknown> {
  id: string
  created_at: string
  user_id: string
  artist_key: string
  artist_name: string
  artist_id: string | null
  created_by: string | null
}

export interface ProfileRow extends Record<string, unknown> {
  id: string
  created_at: string
  updated_at: string
  username: string | null
  display_name: string | null
  avatar_url: string | null
  bio: string
  country: string
  favorite_genre: string
  total_favorites: number
  total_events_attended: number
  total_events_wishlist: number
  role: 'user' | 'admin' | 'collaborator'
  /**
   * Si TRUE, los saves del usuario en `saved_chart_tracks` se utilizan al
   * calcular Almas Gemelas y aparecen en el Top de la Comunidad.
   * Si FALSE, su lista no se cruza con nadie. La página pública
   * `/[lang]/u/<id>/tracks` sigue siendo accesible vía link directo.
   */
  is_tracks_public: boolean
}

export interface BreakbeatProfileRow extends Record<string, unknown> {
  id: string
  user_id: string
  created_at: string
  updated_at: string
  analysis_text_en: string
  analysis_text_es: string
  archetype_en: string
  archetype_es: string
  stats: BreakbeatProfileStats
  input_hash: string
  generated_by: 'rules' | 'openai' | 'manual'
}

export interface BreakbeatProfileStats {
  top_styles: { name: string; count: number; pct: number }[]
  top_countries: { name: string; count: number; pct: number }[]
  era_distribution: Record<string, number>
  /** Pesos por año calendario (0–1). Artistas → año centro de década; sellos y mixes → año exacto. */
  year_distribution?: Record<string, number>
  category_breakdown: Record<string, number>
  event_profile: { festivals: number; club_nights: number; countries: string[] }
  mix_taste: Record<string, number>
  label_decades: Record<string, number>
  total_data_points: number
  sample_artists?: string[]
  sample_labels?: string[]
  sample_events?: string[]
  sample_mixes?: string[]
  sample_tracks?: string[]
  /** Tracks que el usuario ha guardado explícitamente en "Mis Tracks"
   *  (chart | featured | vinyl | beatport_top), formateadas
   *  como "Artista — Título (año) [fuente]". */
  sample_saved_chart_tracks?: string[]
  /** Sellos que aparecen en las tracks guardadas del usuario, con conteo. */
  saved_track_labels?: { name: string; count: number }[]
  /** Artistas que aparecen en las tracks guardadas del usuario, con conteo. */
  saved_track_artists?: { name: string; count: number }[]
  /** Total de tracks guardadas en "Mis Tracks". */
  saved_chart_tracks_count?: number
  sample_artist_releases?: string[]
  sample_label_releases?: string[]
  sample_label_artists?: string[]
  sample_recommended_mixes?: string[]
  sample_event_lineup?: string[]
  sample_event_contexts?: string[]
  sample_mix_contexts?: string[]
  dominant_eras?: { name: string; pct: number }[]
  dominant_years?: { year: string; pct: number }[]
  scene_hints?: string[]
  /**
   * Conducta de la cuenta, aparte del canon de las fichas favoritas.
   * Favoritos, tamaño del cajón, asistencia real a festivales/clubes
   * y ritmo de escucha en la web. Las lecturas ya vienen en prosa
   * para que el modelo no contradiga los ceros.
   */
  behavior?: BreakbeatProfileBehavior
}

export type BreakbeatListeningCadence =
  | 'none'
  | 'dormant'
  | 'occasional'
  | 'regular'
  | 'habitual'
  | 'unknown'

export interface BreakbeatProfileBehavior {
  favorite_artists: number
  favorite_labels: number
  favorite_events: number
  saved_mixes: number
  saved_tracks: number
  saves_last_30d: number
  saves_last_90d: number
  festivals_attended: number
  festivals_going: number
  festivals_wishlist: number
  club_attended: number
  club_going: number
  club_wishlist: number
  sightings: number
  track_plays: number
  mix_plays: number
  plays_last_30d: number
  plays_last_90d: number
  active_days_90d: number
  last_play_at: string | null
  listening_cadence: BreakbeatListeningCadence
  crate_styles: { name: string; count: number; pct: number }[]
  crate_countries: { name: string; count: number; pct: number }[]
  favorites_reading_es: string
  favorites_reading_en: string
  crate_reading_es: string
  crate_reading_en: string
  live_reading_es: string
  live_reading_en: string
  listening_reading_es: string
  listening_reading_en: string
}

export interface ArtistKeyRelease {
  title: string
  year: number
  note?: string
}

export interface BeatportTopTrack {
  position: number
  title: string
  mix_name: string
  artists: { name: string; beatport_url: string }[]
  label: string
  bpm: number | null
  key: string
  beatport_url: string
  artwork_url: string | null
  sample_url: string | null
  release_year: number | null
  /** Fecha de release Beatport cuando está disponible (YYYY-MM-DD). */
  release_date: string | null
  /** Enlace verificado al track en Spotify (opcional; el botón cae a búsqueda). */
  spotify_url?: string | null
  /** Enlace verificado al track en TIDAL (matching batch); el botón solo sale con match. */
  tidal_url?: string | null
  /** Ficha de Bandcamp del mismo corte. La ficha la cruza con New Releases; no vive en el JSONB. */
  bandcamp_url?: string | null
  /** Exclusiva cedida (`chart_featured_tracks.full_audio_url`), la pone la ficha al pintar; no vive en el JSONB. */
  full_audio_url?: string | null
  /** `hosted` esconde la búsqueda de Spotify y el botón de tienda. */
  platform?: string | null
}

export interface Artist extends Record<string, unknown> {
  id: string
  created_at: string
  slug: string
  name: string
  name_display: string
  real_name: string | null
  country: string
  bio_en: string
  bio_es: string
  category: 'pioneer' | 'uk_legend' | 'us_artist' | 'andalusian' | 'current' | 'crew'
  styles: string[]
  era: string
  /** Año del primer tema publicado. Null = aún no consta. Revelación lee este campo. */
  founded_year: number | null
  image_url: string | null
  og_image_url: string | null
  essential_tracks: string[]
  recommended_mixes: string[]
  related_artists: string[]
  labels_founded: string[]
  key_releases: ArtistKeyRelease[]
  website: string | null
  socials: Record<string, string>
  is_featured: boolean
  sort_order: number
  beatport_id: number | null
  beatport_url: string | null
  beatport_top_tracks: BeatportTopTrack[]
  beatport_top_tracks_updated_at: string | null
  /**
   * Usuario verificado que recibe las solicitudes de booking de esta ficha
   * (bookings, migración 068). Fuente de verdad del vínculo. NO exponer en
   * superficies públicas (se filtra en los selects de la ficha).
   */
  claimed_by: string | null
  /** Si TRUE (implica claim aprobado), la ficha muestra SOLICITAR BOOKING. */
  accepts_bookings: boolean
}

export interface Label extends Record<string, unknown> {
  id: string
  created_at: string
  slug: string
  name: string
  country: string
  founded_year: number | null
  description_en: string
  description_es: string
  image_url: string | null
  og_image_url: string | null
  website: string | null
  socials: Record<string, string>
  key_artists: string[]
  key_releases: string[]
  is_active: boolean
  is_featured: boolean
  organization_id: string | null
  beatport_id: number | null
  beatport_url: string | null
  beatport_top_tracks: BeatportTopTrack[]
  beatport_top_tracks_updated_at: string | null
  discogs_id: number | null
  discogs_url: string | null
}

export type OrganizationRole = 'label' | 'promoter' | 'booking' | 'media' | 'community'

export interface Organization extends Record<string, unknown> {
  id: string
  created_at: string
  slug: string
  name: string
  country: string
  base_city: string | null
  founded_year: number | null
  description_en: string
  description_es: string
  image_url: string | null
  website: string | null
  socials: Record<string, string>
  roles: OrganizationRole[]
  is_active: boolean
  is_featured: boolean
}

export interface EventStage {
  name: string
  description_en?: string
  description_es?: string
  lineup?: string[]
}

export interface EventScheduleSlot {
  time: string
  artist: string
  stage?: string
  duration_min?: number
  is_b2b?: boolean
  note?: string
}

export interface BreakEvent extends Record<string, unknown> {
  id: string
  created_at: string
  /** Trigger `events_updated_at`: versión de caché del cartel (OG `?v=`). */
  updated_at: string
  slug: string
  name: string
  description_en: string
  description_es: string
  event_type: 'festival' | 'club_night' | 'past_iconic' | 'upcoming'
  date_start: string | null
  date_end: string | null
  location: string
  city: string
  country: string
  venue: string | null
  image_url: string | null
  /** Flyers extra (horario, hoja de info…). El cartel de portada es `image_url`. */
  gallery_urls: string[]
  og_image_url: string | null
  website: string | null
  lineup: string[]
  is_featured: boolean
  promoter_organization_id: string | null
  stages: EventStage[]
  schedule: EventScheduleSlot[]
  tickets_url: string | null
  socials: Record<string, string>
  capacity: number | null
  age_restriction: string | null
  tags: string[]
  doors_open: string | null
  doors_close: string | null
  address: string | null
  coords: { lat: number; lng: number } | null
}

/** URLs extra de un evento, sin vacíos ni duplicados ni el cartel de portada. */
export function normalizeEventGalleryUrls(
  urls: unknown,
  coverUrl?: string | null,
): string[] {
  if (!Array.isArray(urls)) return []
  const cover = typeof coverUrl === 'string' ? coverUrl.trim() : ''
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of urls) {
    const u = typeof raw === 'string' ? raw.trim() : ''
    if (!u || u === cover || seen.has(u)) continue
    seen.add(u)
    out.push(u)
  }
  return out
}

function normalizeEventTag(tag: string): string {
  return String(tag)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

/** Tag editorial `cancelado` / `cancelled` / `canceled`. Sin columna de estado. */
export function isEventCancelled(event: { tags?: string[] | null } | null | undefined): boolean {
  const tags = event?.tags
  if (!tags?.length) return false
  return tags.some((tag) => {
    const n = normalizeEventTag(tag)
    return n === 'cancelado' || n === 'cancelled' || n === 'canceled'
  })
}

/** Tag editorial `aplazado` / `postponed` / `rescheduled`. El evento sigue en pie. */
export function isEventPostponed(event: { tags?: string[] | null } | null | undefined): boolean {
  const tags = event?.tags
  if (!tags?.length) return false
  return tags.some((tag) => {
    const n = normalizeEventTag(tag)
    return n === 'aplazado' || n === 'postponed' || n === 'rescheduled' || n === 'reprogramado'
  })
}

export type EventNoticeKind = 'cancelled' | 'postponed' | null

/** Cancelación gana si hay las dos marcas. */
export function eventNoticeKind(event: { tags?: string[] | null } | null | undefined): EventNoticeKind {
  if (isEventCancelled(event)) return 'cancelled'
  if (isEventPostponed(event)) return 'postponed'
  return null
}

/** Créditos del cartel: `lineup` y, si hay escenarios, el de cada uno. Sin duplicar. */
export function eventLineupNames(event: {
  lineup?: string[] | null
  stages?: { lineup?: string[] | null }[] | null
} | null | undefined): string[] {
  const names: string[] = []
  const seen = new Set<string>()
  const push = (raw: unknown) => {
    const t = String(raw ?? '').trim()
    if (!t || seen.has(t.toLowerCase())) return
    seen.add(t.toLowerCase())
    names.push(t)
  }
  for (const n of event?.lineup ?? []) push(n)
  for (const st of event?.stages ?? []) {
    for (const n of st?.lineup ?? []) push(n)
  }
  return names
}

export interface GiftDownloadRequestRow extends Record<string, unknown> {
  id: string
  created_at: string
  updated_at: string
  gift_slug: string
  user_id: string
  status: 'pending' | 'approved' | 'rejected'
  shot_site_path: string
  shot_artist_path: string
  note: string | null
  decided_at: string | null
  decided_by: string | null
}

export interface BlogPost extends Record<string, unknown> {
  id: string
  created_at: string
  slug: string
  title_en: string
  title_es: string
  excerpt_en: string
  excerpt_es: string
  content_en: string
  content_es: string
  category: 'article' | 'ranking' | 'retrospective' | 'interview' | 'review' | 'opinion'
  tags: string[]
  image_url: string | null
  og_image_url: string | null
  author: string
  published_at: string
  is_published: boolean
  is_featured: boolean
  /** Lecturas de la ficha pública. No se pisa en UPSERT editorial. */
  view_count?: number
  /** Cortes Beatport para previews en el artículo (álbum / EP). Vacío = sin lista. */
  beatport_tracks?: BeatportTopTrack[] | null
  /** URL del release en Beatport cuando el artículo cubre un álbum o EP. */
  beatport_release_url?: string | null
  /** Quincena, trimestre o agenda: la ficha lo pinta en vez del cuerpo. */
  digest?: FortnightDigest | AgendaDigest | null
  /** Reel vertical de la fábrica (MP4 en Storage). Lo descarga la R del admin. */
  reel_url?: string | null
  reel_status?: string | null
}

export interface AgendaDigestCopy {
  intro: string
  nights: string
}

/** Artículo de las próximas dos semanas de eventos. Las citas se leen en vivo. */
export interface AgendaDigest {
  kind: 'agenda'
  from: string
  until: string
  copy: { es: AgendaDigestCopy; en: AgendaDigestCopy }
  /** Ciudad|país → coordenadas, geocodificadas por el generador para el mapa (events.coords suele ir vacío). */
  places?: Record<string, { lat: number; lng: number }>
}

export interface FortnightDigestTrack {
  title: string
  mix_name: string | null
  artists: string
  artwork_url: string | null
  label: string | null
  release_date: string | null
  /** Escuchas o votos, según el bloque. */
  value: number
  featured_id: string | null
  week_date: string | null
  external_url: string | null
  /** Fuente del ▶ (preview proxificada, Bandcamp o tema completo). */
  audio_src?: string | null
  bpm?: number | null
  music_key?: string | null
  spotify_url?: string | null
  tidal_url?: string | null
  /** Ficha de Bandcamp del mismo corte, además de Beatport. */
  bandcamp_url?: string | null
  /** `hosted`: exclusiva sin tienda. No abre la búsqueda de Spotify. */
  platform?: string | null
}

export interface FortnightDigestName {
  name: string
  slug: string | null
}

export interface FortnightDigestCopy {
  intro: string
  released: string
  played: string
  voted: string
  artists: string
  top100: string
  labels: string
  sound: string
  debut: string
  /** Solo `semana`: la selección de la casa. */
  picks?: string
  /** Solo `anio`: el bloque de festivales. */
  festivals?: string
}

/** Festival del año (`kind: 'anio'`): cuántos artistas del Top 100 de artistas llevaba el cartel. */
export interface FortnightDigestFestival {
  slug: string
  name: string
  date: string | null
  date_end: string | null
  city: string | null
  country: string | null
  image_url: string | null
  lineup: number
  top100: number
  best_rank: number
}

export interface FortnightDigest {
  /** Ausente = quincena. `mes` = mes natural (desde oct 2026). `semana` = lo que sale la semana que viene (adelantos). `anio` = el año natural en cifras (dic 2026); vive en /blog. */
  kind?: 'quincena' | 'mes' | 'trimestre' | 'semana' | 'anio'
  /** Solo `anio`: los diez festivales con más artistas del Top 100 en el cartel. */
  festivals?: FortnightDigestFestival[]
  /** Pie de Instagram del reel que va con el artículo, con los @ ya puestos (`caption_es` / `caption_en` del JSON de --textos). La R lo copia tal cual. */
  caption?: { es?: string; en?: string }
  /** Solo `semana`: temas con el «+» de la cuenta editorial, por orden de salida. */
  picks?: FortnightDigestTrack[]
  /** Solo `semana`: foto fija. Momento del recuento; la ficha no lo recalcula. */
  as_of?: string
  /** Solo `semana`: artistas por escuchas, congelados con el resto. */
  played_artists?: { name: string; plays: number; tracks: number }[]
  from: string
  until: string
  totals: { tracks: number; artists: number; labels: number; releases: number; prev_tracks: number }
  covers: string[]
  copy: { es: FortnightDigestCopy; en: FortnightDigestCopy }
  /** Un tema por disco de la quincena; `value` = temas del disco. */
  released: FortnightDigestTrack[]
  top100: { rank: number; name: string; slug: string | null; image_url: string | null; tracks: FortnightDigestTrack[] }[]
  played: FortnightDigestTrack[]
  voted: FortnightDigestTrack[]
  votes_total: number
  voters_total: number
  artists: { name: string; slug: string | null; tracks: number; releases: number }[]
  labels: { name: string; slug: string | null; tracks: number }[]
  sound: {
    avg_bpm: number | null
    prev_avg_bpm: number | null
    bands: { band: string; count: number }[]
    keys: { key: string; count: number }[]
  }
  debut: FortnightDigestName[]
  debut_total: number
}

export interface Scene extends Record<string, unknown> {
  id: string
  created_at: string
  slug: string
  name_en: string
  name_es: string
  country: string
  region: string | null
  description_en: string
  description_es: string
  key_artists: string[]
  key_labels: string[]
  key_venues: string[]
  era: string
  image_url: string | null
  og_image_url: string | null
  is_featured: boolean
}

export interface Mix extends Record<string, unknown> {
  id: string
  created_at: string
  slug: string
  title: string
  artist_name: string
  artist_id: string | null
  description_en: string
  description_es: string
  mix_type: 'essential_mix' | 'classic_set' | 'radio_show' | 'youtube_session' | 'podcast'
  year: number | null
  duration_minutes: number | null
  embed_url: string | null
  video_url: string | null
  platform: 'soundcloud' | 'youtube' | 'mixcloud' | 'other'
  image_url: string | null
  is_featured: boolean
  /** Fecha de publicación en la plataforma (p. ej. YouTube); ordenación principal en /mixes */
  published_at?: string | null
  /** URL directa a un archivo de audio (MP3) para reproducción nativa */
  audio_url?: string | null
  /** Evento donde se grabó la sesión (migración 083). Lo listan /events/<slug> y /festivals/<serie>. */
  event_id?: string | null
  /** MP3 descargable cedido por el artista o la promotora (migración 084). Botón en /mixes/<slug>. */
  download_url?: string | null
}

export type ParkineoPlatform = 'soundcloud' | 'youtube' | 'mixcloud'
export type ParkineoStatus = 'pending' | 'published' | 'rejected'

/** Sesión de un DJ sin ficha. `user_id` no se lee en la página pública. */
export interface ParkineoSession extends Record<string, unknown> {
  id: string
  created_at: string
  updated_at: string
  user_id: string
  dj_name: string
  city: string
  title: string
  source_url: string
  source_key: string
  platform: ParkineoPlatform
  embed_url: string | null
  video_url: string | null
  image_url: string | null
  duration_minutes: number | null
  slug: string
  status: ParkineoStatus
  reject_reason: string | null
  published_at: string | null
  decided_at: string | null
  decided_by: string | null
  /** Móvil para WhatsApp. No entra en la lectura pública. */
  contact_phone: string | null
}

/** Tema propio mandado a Parkineo. `user_id` y `storage_path` no se leen en la página pública. */
export interface ParkineoTrack extends Record<string, unknown> {
  id: string
  created_at: string
  updated_at: string
  user_id: string
  artist_name: string
  title: string
  storage_path: string
  duration_seconds: number
  slug: string
  status: ParkineoStatus
  reject_reason: string | null
  published_at: string | null
  decided_at: string | null
  decided_by: string | null
  cycle: string | null
  contest_phase: number | null
}

export interface ParkineoContestStateRow extends Record<string, unknown> {
  id: number
  phase: number
  submissions_open: boolean
  voting_open: boolean
  updated_at: string
}

export interface ParkineoContestAdvanceRow extends Record<string, unknown> {
  user_id: string
  phase: number
  created_at: string
}

export interface ParkineoContestJuryRow extends Record<string, unknown> {
  seat: 'optimal' | 'godino' | 'janb' | 'samay' | 'frequency' | 'dkr'
  user_id: string | null
  updated_at: string
}

export interface ParkineoTrackVoteRow extends Record<string, unknown> {
  id: string
  user_id: string
  track_id: string
  rating: number
  created_at: string
}

export interface HistoryEntry extends Record<string, unknown> {
  id: string
  created_at: string
  slug: string
  title_en: string
  title_es: string
  content_en: string
  content_es: string
  section: 'origins' | 'uk_breakbeat' | 'us_breaks' | 'andalusian' | 'australian' | 'rise_decline_revival' | 'digital_era'
  year_start: number
  year_end: number | null
  image_url: string | null
  sort_order: number
}
