-- Ejecutar una sola vez, después de 016, antes de desplegar la aplicación.
-- Transacción atómica: si hay datos históricos inválidos, falla sin borrarlos.
BEGIN;

ALTER TABLE budgets ADD CONSTRAINT budgets_group_id_id_key UNIQUE (group_id, id);
ALTER TABLE categories ADD CONSTRAINT categories_group_id_id_key UNIQUE (group_id, id);
ALTER TABLE savings_goals ADD CONSTRAINT savings_goals_group_id_id_key UNIQUE (group_id, id);

ALTER TABLE transactions
  DROP CONSTRAINT transactions_budget_id_fkey,
  DROP CONSTRAINT transactions_category_id_fkey,
  ADD CONSTRAINT transactions_budget_group_fkey FOREIGN KEY (group_id, budget_id) REFERENCES budgets(group_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT transactions_category_group_fkey FOREIGN KEY (group_id, category_id) REFERENCES categories(group_id, id),
  ADD CONSTRAINT transactions_amount_positive CHECK (amount > 0 AND amount < 'Infinity'::numeric AND amount <> 'NaN'::numeric),
  ADD CONSTRAINT transactions_detail_length CHECK (char_length(detail) <= 2000);

ALTER TABLE budget_envelopes
  DROP CONSTRAINT budget_envelopes_budget_id_fkey,
  DROP CONSTRAINT budget_envelopes_category_id_fkey,
  ADD CONSTRAINT envelopes_budget_group_fkey FOREIGN KEY (group_id, budget_id) REFERENCES budgets(group_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT envelopes_category_group_fkey FOREIGN KEY (group_id, category_id) REFERENCES categories(group_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT envelopes_amount_nonnegative CHECK (assigned_amount >= 0 AND assigned_amount < 'Infinity'::numeric AND assigned_amount <> 'NaN'::numeric),
  ADD CONSTRAINT envelopes_notes_length CHECK (char_length(notes) <= 2000);

ALTER TABLE categories
  DROP CONSTRAINT categories_parent_id_fkey,
  ADD CONSTRAINT categories_parent_group_fkey FOREIGN KEY (group_id, parent_id) REFERENCES categories(group_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT categories_not_own_parent CHECK (parent_id IS DISTINCT FROM id),
  ADD CONSTRAINT categories_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 200);

ALTER TABLE savings_contributions
  DROP CONSTRAINT savings_contributions_goal_id_fkey,
  ADD CONSTRAINT contributions_goal_group_fkey FOREIGN KEY (group_id, goal_id) REFERENCES savings_goals(group_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT contributions_amount_positive CHECK (amount > 0 AND amount < 'Infinity'::numeric AND amount <> 'NaN'::numeric),
  ADD CONSTRAINT contributions_note_length CHECK (char_length(note) <= 2000);

ALTER TABLE budgets
  ADD CONSTRAINT budgets_date_order CHECK (end_date >= start_date),
  ADD CONSTRAINT budgets_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 200);
ALTER TABLE savings_goals
  ADD CONSTRAINT goals_target_positive CHECK (target_amount > 0 AND target_amount < 'Infinity'::numeric AND target_amount <> 'NaN'::numeric),
  ADD CONSTRAINT goals_capacity_positive CHECK (periodic_capacity IS NULL OR (periodic_capacity > 0 AND periodic_capacity < 'Infinity'::numeric AND periodic_capacity <> 'NaN'::numeric)),
  ADD CONSTRAINT goals_mode_fields CHECK ((mode = 1 AND deadline IS NOT NULL) OR (mode = 2 AND periodic_capacity IS NOT NULL)),
  ADD CONSTRAINT goals_frequency_required CHECK (frequency IS NOT NULL),
  ADD CONSTRAINT goals_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 200);
ALTER TABLE family_groups
  ADD CONSTRAINT groups_currency_supported CHECK (currency IS NOT NULL AND currency IN ('USD', 'CRC')),
  ADD CONSTRAINT groups_decimals_supported CHECK (decimals IS NOT NULL AND decimals IN (0, 2)),
  ADD CONSTRAINT groups_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 200);

-- Índices de las relaciones para evitar escaneos durante borrados y consultas.
CREATE INDEX IF NOT EXISTS categories_group_parent_idx ON categories(group_id, parent_id);
CREATE INDEX IF NOT EXISTS contributions_group_goal_idx ON savings_contributions(group_id, goal_id);
CREATE INDEX IF NOT EXISTS envelopes_group_budget_idx ON budget_envelopes(group_id, budget_id);

-- En Supabase estas funciones pueden llamarse directamente por la Data API.
-- No depender de las comprobaciones de Next.js.
DROP FUNCTION IF EXISTS public.invite_user_by_email(text, uuid, text);
CREATE FUNCTION public.invite_user_by_email(invitee_email text, target_group_id uuid, new_role text DEFAULT 'editor')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_user uuid;
BEGIN
  PERFORM 1 FROM public.family_members
    WHERE group_id = target_group_id AND user_id = auth.uid() AND role = 'admin' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501'; END IF;
  IF new_role IS NULL OR new_role NOT IN ('editor', 'viewer') THEN
    RAISE EXCEPTION 'Rol inválido' USING ERRCODE = '22023';
  END IF;
  IF invitee_email IS NULL OR char_length(invitee_email) > 254 THEN
    RAISE EXCEPTION 'Correo inválido' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(btrim(invitee_email));
  IF v_user IS NULL THEN RAISE EXCEPTION 'No se pudo agregar el miembro'; END IF;
  INSERT INTO public.family_members(group_id, user_id, role) VALUES (target_group_id, v_user, new_role);
END;
$$;

-- Clonar es una única transacción: cualquier error revierte también el presupuesto.
CREATE FUNCTION public.clone_budget(p_group_id uuid, p_source_id uuid, p_name text, p_start_date date, p_end_date date)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE v_budget uuid; v_frequency text; v_count integer;
BEGIN
  IF NOT public.user_can_edit(p_group_id) THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE = '42501'; END IF;
  SELECT frequency INTO v_frequency FROM public.budgets WHERE id = p_source_id AND group_id = p_group_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Presupuesto no disponible' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.budgets(group_id, name, frequency, start_date, end_date)
    VALUES (p_group_id, p_name, v_frequency, p_start_date, p_end_date) RETURNING id INTO v_budget;
  INSERT INTO public.budget_envelopes(group_id, budget_id, category_id, assigned_amount, notes)
    SELECT p_group_id, v_budget, category_id, assigned_amount, notes
    FROM public.budget_envelopes WHERE budget_id = p_source_id AND group_id = p_group_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Esquemas de confianza; no permitir que clientes creen objetos usados por DEFINER.
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;
-- TRUNCATE no está protegido por RLS. Tampoco se necesitan permisos de DDL
-- (REFERENCES/TRIGGER) para operar desde la aplicación.
REVOKE ALL ON TABLE family_groups, family_members, profiles, budgets, categories,
  transactions, budget_envelopes, savings_goals, savings_contributions FROM PUBLIC, anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE family_groups, family_members, profiles,
  budgets, categories, transactions, budget_envelopes, savings_goals, savings_contributions FROM authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature, p.prorettype = 'trigger'::regtype AS is_trigger
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = ANY (ARRAY[
      'user_belongs_to_group', 'after_family_group_insert', 'ensure_user_group',
      'handle_new_user', 'get_group_members', 'update_member_role', 'remove_group_member',
      'user_role_in_group', 'user_can_edit', 'user_is_admin', 'ensure_user_membership',
      'list_my_groups', 'set_active_group', 'forbid_admin_promotion',
      'update_envelope_timestamp', 'invite_user_by_email', 'clone_budget',
      'search_transactions', 'frequent_expense_categories', 'monthly_totals'
    ])
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', f.signature);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.signature);
    IF NOT f.is_trigger THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.signature);
    END IF;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.suggest_category_for_detail(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.suggest_category_for_detail(uuid, text, text) TO authenticated;
COMMIT;
