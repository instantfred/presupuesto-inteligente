-- ============================================================
-- SQL Script: Búsqueda paginada de movimientos
-- Run this in the Supabase SQL Editor
--
-- La lista de movimientos traía TODAS las transacciones históricas del grupo
-- (con sus joins) y filtraba en memoria. Este RPC hace el filtrado y la
-- paginación en Postgres y, con funciones de ventana, devuelve además el
-- conteo y los totales del set filtrado completo — no sólo de la página.
-- ============================================================

-- 1. Índices para los patrones de consulta de la lista
--    (la tabla no tenía ninguno más allá de la PK)
CREATE INDEX IF NOT EXISTS transactions_group_date_idx
  ON transactions (group_id, date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS transactions_budget_idx
  ON transactions (budget_id);

CREATE INDEX IF NOT EXISTS transactions_category_idx
  ON transactions (category_id);

-- 2. Búsqueda paginada
--    SECURITY INVOKER (el default): las policies de RLS de transactions,
--    categories y budgets siguen aplicando para quien llama.
--
--    p_budget_id NULL      -> todos los presupuestos no archivados
--    p_type NULL           -> ingresos y gastos
--    p_category_ids NULL   -> todas las categorías (el cliente manda la
--                             categoría elegida junto con sus subcategorías)
--    p_limit NULL          -> sin límite (lo usa la exportación a CSV)
CREATE OR REPLACE FUNCTION search_transactions(
  p_group_id uuid,
  p_budget_id uuid DEFAULT NULL,
  p_type text DEFAULT NULL,
  p_category_ids uuid[] DEFAULT NULL,
  p_date_from date DEFAULT NULL,
  p_date_to date DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  date date,
  type text,
  amount numeric,
  detail text,
  category_id uuid,
  budget_id uuid,
  budget_name text,
  total_count bigint,
  total_income numeric,
  total_expense numeric
)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT
    t.id,
    t.date,
    t.type,
    t.amount,
    t.detail,
    t.category_id,
    t.budget_id,
    b.name AS budget_name,
    count(*) OVER () AS total_count,
    coalesce(sum(t.amount) FILTER (WHERE t.type = 'income') OVER (), 0) AS total_income,
    coalesce(sum(t.amount) FILTER (WHERE t.type = 'expense') OVER (), 0) AS total_expense
  FROM transactions t
  JOIN categories c ON c.id = t.category_id
  LEFT JOIN budgets b ON b.id = t.budget_id
  WHERE t.group_id = p_group_id
    AND CASE
          WHEN p_budget_id IS NOT NULL THEN t.budget_id = p_budget_id
          ELSE coalesce(b.archived, false) = false
        END
    AND (p_type IS NULL OR t.type = p_type)
    AND (p_category_ids IS NULL OR t.category_id = ANY (p_category_ids))
    AND (p_date_from IS NULL OR t.date >= p_date_from)
    AND (p_date_to IS NULL OR t.date <= p_date_to)
    AND (
      p_search IS NULL
      OR p_search = ''
      OR t.detail ILIKE '%' || p_search || '%'
      OR c.name ILIKE '%' || p_search || '%'
    )
  ORDER BY t.date DESC, t.created_at DESC
  LIMIT p_limit OFFSET p_offset;
$$;
