-- Solo lectura. Ejecutar ANTES de 017 sobre la base existente.
-- Cada conteo debe ser cero. Revisar/corregir manualmente los datos afectados;
-- la migración nunca los elimina ni cambia automáticamente.
SELECT 'transactions: referencias entre grupos' AS check_name, count(*) AS invalid_rows
FROM public.transactions t
LEFT JOIN public.budgets b ON b.id=t.budget_id
JOIN public.categories c ON c.id=t.category_id
WHERE (t.budget_id IS NOT NULL AND t.group_id<>b.group_id) OR t.group_id<>c.group_id
UNION ALL SELECT 'sobres: referencias entre grupos',count(*) FROM public.budget_envelopes e
JOIN public.budgets b ON b.id=e.budget_id JOIN public.categories c ON c.id=e.category_id
WHERE e.group_id<>b.group_id OR e.group_id<>c.group_id
UNION ALL SELECT 'categorías: padre inválido',count(*) FROM public.categories c
JOIN public.categories p ON p.id=c.parent_id WHERE c.group_id<>p.group_id OR c.id=c.parent_id
UNION ALL SELECT 'aportes: meta de otro grupo',count(*) FROM public.savings_contributions c
JOIN public.savings_goals g ON g.id=c.goal_id WHERE c.group_id<>g.group_id
UNION ALL SELECT 'movimientos: monto/detalle',count(*) FROM public.transactions
WHERE NOT (amount>0 AND amount<'Infinity'::numeric AND amount<>'NaN'::numeric) OR char_length(detail)>2000
UNION ALL SELECT 'sobres: monto/notas',count(*) FROM public.budget_envelopes
WHERE NOT (assigned_amount>=0 AND assigned_amount<'Infinity'::numeric AND assigned_amount<>'NaN'::numeric) OR char_length(notes)>2000
UNION ALL SELECT 'aportes: monto/nota',count(*) FROM public.savings_contributions
WHERE NOT (amount>0 AND amount<'Infinity'::numeric AND amount<>'NaN'::numeric) OR char_length(note)>2000
UNION ALL SELECT 'presupuestos: fechas/nombre',count(*) FROM public.budgets
WHERE end_date<start_date OR char_length(btrim(name)) NOT BETWEEN 1 AND 200
UNION ALL SELECT 'categorías: nombre',count(*) FROM public.categories
WHERE char_length(btrim(name)) NOT BETWEEN 1 AND 200
UNION ALL SELECT 'metas: campos inconsistentes',count(*) FROM public.savings_goals
WHERE NOT (target_amount>0 AND target_amount<'Infinity'::numeric AND target_amount<>'NaN'::numeric)
 OR (periodic_capacity IS NOT NULL AND NOT (periodic_capacity>0 AND periodic_capacity<'Infinity'::numeric AND periodic_capacity<>'NaN'::numeric))
 OR (mode=1 AND deadline IS NULL) OR (mode=2 AND periodic_capacity IS NULL)
 OR frequency IS NULL OR char_length(btrim(name)) NOT BETWEEN 1 AND 200
UNION ALL SELECT 'grupos: ajustes/nombre',count(*) FROM public.family_groups
WHERE currency IS NULL OR currency NOT IN ('USD','CRC') OR decimals IS NULL OR decimals NOT IN (0,2)
 OR char_length(btrim(name)) NOT BETWEEN 1 AND 200;
