BEGIN;
-- Desempate estable al paginar/exportar movimientos con misma fecha.
-- search_transactions se reemplaza abajo con su misma firma.

-- Una sola fila JSON evita truncamiento del agregado por el límite de filas de
-- PostgREST. SUM y COUNT ocurren en PostgreSQL, con RLS del usuario que llama.
CREATE FUNCTION public.budget_category_totals(p_group_id uuid, p_budget_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(totals)), '[]'::jsonb)
  FROM (
    SELECT t.category_id, t.type, sum(t.amount) AS amount, count(*) AS count,
      jsonb_build_object('name', c.name, 'color', c.color, 'icon', c.icon) AS categories
    FROM public.transactions t
    JOIN public.categories c ON c.id = t.category_id AND c.group_id = t.group_id
    WHERE t.group_id = p_group_id AND t.budget_id = p_budget_id
    GROUP BY t.category_id, t.type, c.name, c.color, c.icon
    ORDER BY t.category_id, t.type
  ) totals;
$$;
REVOKE ALL ON FUNCTION public.budget_category_totals(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.budget_category_totals(uuid, uuid) TO authenticated;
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
  ORDER BY t.date DESC, t.created_at DESC, t.id DESC
  LIMIT p_limit OFFSET p_offset;
$$;

REVOKE ALL ON FUNCTION public.search_transactions(uuid, uuid, text, uuid[], date, date, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_transactions(uuid, uuid, text, uuid[], date, date, text, integer, integer) TO authenticated;
COMMIT;
