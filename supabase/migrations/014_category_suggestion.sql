-- ============================================================
-- SQL Script: Categoría sugerida a partir del detalle
-- Run this in the Supabase SQL Editor
--
-- Aprende de lo que ya registraste: si escribís "auto mercado" y esos gastos
-- siempre fueron a Supermercado, la captura rápida elige esa categoría sola.
-- No hay tabla de reglas que mantener — el historial ES la regla.
-- ============================================================

-- unaccent para que "super" encuentre "Súper" (en el teléfono se escribe sin
-- tildes). Supabase instala las extensiones en el esquema "extensions".
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

-- SECURITY INVOKER (el default): sólo mira lo que RLS deja leer.
--
-- El detalle se parte en palabras de 3+ letras y se busca cada una en los
-- detalles anteriores; gana la categoría con más coincidencias y, a igualdad,
-- la usada más recientemente. Ventana de un año para que las categorías que
-- ya no usás no arrastren la sugerencia.
--
-- Si algún día crece mucho el historial, el paso siguiente es un índice
-- pg_trgm sobre lower(unaccent(detail)).
CREATE OR REPLACE FUNCTION suggest_category_for_detail(
  p_group_id uuid,
  p_detail text,
  p_type text DEFAULT 'expense'
)
RETURNS TABLE (
  category_id uuid,
  matches bigint,
  sample_detail text
)
LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  WITH terms AS (
    SELECT DISTINCT term
    FROM unnest(
      string_to_array(
        regexp_replace(lower(unaccent(coalesce(p_detail, ''))), '[^a-z0-9]+', ' ', 'g'),
        ' '
      )
    ) AS term
    WHERE length(term) >= 3
  )
  SELECT
    t.category_id,
    count(*) AS matches,
    (array_agg(t.detail ORDER BY t.date DESC))[1] AS sample_detail
  FROM transactions t
  JOIN terms ON lower(unaccent(t.detail)) LIKE '%' || terms.term || '%'
  WHERE t.group_id = p_group_id
    AND t.type = p_type
    AND t.detail IS NOT NULL
    AND t.date >= current_date - 365
  GROUP BY t.category_id
  ORDER BY count(*) DESC, max(t.date) DESC
  LIMIT 1;
$$;
