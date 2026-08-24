-- ============================================================
-- SQL Script: Categorías más usadas (captura rápida de gastos)
-- Run this in the Supabase SQL Editor
--
-- Alimenta los "chips" de la captura rápida: las categorías de gasto que el
-- grupo usa más seguido en los últimos meses, para registrar un gasto en dos
-- o tres toques en vez de recorrer todo el formulario.
-- ============================================================

-- SECURITY INVOKER (el default): sólo agrupa lo que RLS deja leer.
CREATE OR REPLACE FUNCTION frequent_expense_categories(
  p_group_id uuid,
  p_limit integer DEFAULT 8,
  p_since_days integer DEFAULT 90
)
RETURNS TABLE (
  category_id uuid,
  uses bigint,
  last_used date
)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT
    t.category_id,
    count(*) AS uses,
    max(t.date) AS last_used
  FROM transactions t
  WHERE t.group_id = p_group_id
    AND t.type = 'expense'
    AND t.date >= current_date - p_since_days
  GROUP BY t.category_id
  ORDER BY count(*) DESC, max(t.date) DESC
  LIMIT p_limit;
$$;
