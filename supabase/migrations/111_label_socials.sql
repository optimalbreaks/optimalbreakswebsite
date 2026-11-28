-- ============================================
-- OPTIMAL BREAKS — Redes sociales de sellos
-- Cada sello conserva su web oficial y puede guardar, por separado,
-- su perfil de Instagram para las menciones de los copies R/F.
-- ============================================

ALTER TABLE public.labels
  ADD COLUMN IF NOT EXISTS socials JSONB NOT NULL DEFAULT '{}'::jsonb;

