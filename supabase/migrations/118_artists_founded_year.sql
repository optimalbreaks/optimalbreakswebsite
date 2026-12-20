-- Año de inicio de andadura del artista (primer tema real, no el primero del catálogo).
-- Revelación lee esta columna. NULL = aún no lo sabemos: no entra en el premio.
-- El backfill solo copia era cuando empieza por un año concreto (2025-present, 2006-present, c. 2015-present).
-- Una década (2000s-present, 2020s-present) se deja en NULL: no inventamos 2000 ni 2020.

ALTER TABLE public.artists
  ADD COLUMN IF NOT EXISTS founded_year integer;

ALTER TABLE public.artists
  DROP CONSTRAINT IF EXISTS artists_founded_year_range;

ALTER TABLE public.artists
  ADD CONSTRAINT artists_founded_year_range
  CHECK (founded_year IS NULL OR (founded_year >= 1950 AND founded_year <= 2100));

COMMENT ON COLUMN public.artists.founded_year IS
  'Año del primer tema publicado. No es el primer corte que hay en Optimal Breaks. Revelación exige este año.';

UPDATE public.artists
SET founded_year = CAST(substring(era FROM '^(?:c\.\s*)?((?:19|20)[0-9]{2})') AS integer)
WHERE founded_year IS NULL
  AND era ~ '^(?:c\.\s*)?(?:19|20)[0-9]{2}([^0-9s]|$)';

