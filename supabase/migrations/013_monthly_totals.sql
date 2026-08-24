-- ============================================================
-- SQL Script: Totales por mes (gráfico de tendencia)
-- Run this in the Supabase SQL Editor
--
-- El dashboard bajaba al cliente todas las transacciones de los últimos 6
-- meses (monto, tipo y fecha) sólo para sumarlas por mes en JavaScript. Este
-- RPC devuelve 6 filas en lugar de cientos.
--
-- El mes inicial lo manda el cliente (p_from) porque se calcula con su
-- calendario local; el servidor está en UTC.
-- ============================================================

-- SECURITY INVOKER (el default): sólo suma lo que RLS deja leer.
CREATE OR REPLACE FUNCTION monthly_totals(
  p_group_id uuid,
  p_from date
)
RETURNS TABLE (
  month text,
  income numeric,
  expense numeric
)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT
    to_char(date_trunc('month', t.date), 'YYYY-MM') AS month,
    coalesce(sum(t.amount) FILTER (WHERE t.type = 'income'), 0) AS income,
    coalesce(sum(t.amount) FILTER (WHERE t.type = 'expense'), 0) AS expense
  FROM transactions t
  WHERE t.group_id = p_group_id
    AND t.date >= p_from
  GROUP BY date_trunc('month', t.date)
  ORDER BY date_trunc('month', t.date);
$$;
