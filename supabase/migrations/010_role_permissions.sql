-- ============================================================
-- SQL Script: Permisos por rol (admin / editor / viewer)
-- Run this in the Supabase SQL Editor
--
-- Hasta ahora los roles de family_members eran decorativos: todas las
-- policies usaban user_belongs_to_group(), así que un "viewer" podía crear,
-- editar y borrar movimientos, presupuestos, categorías y sobres. Este script
-- separa lectura de escritura:
--   viewer -> sólo SELECT
--   editor -> SELECT + escritura de datos financieros
--   admin  -> todo, incluidos ajustes del grupo y miembros
-- ============================================================

-- 1. Helpers de rol
CREATE OR REPLACE FUNCTION user_role_in_group(check_group_id UUID)
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM family_members
  WHERE group_id = check_group_id AND user_id = auth.uid()
  LIMIT 1;
$$;

-- Puede escribir datos financieros (movimientos, presupuestos, sobres, metas)
CREATE OR REPLACE FUNCTION user_can_edit(check_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(user_role_in_group(check_group_id) IN ('admin', 'editor'), false);
$$;

-- Puede administrar el grupo (ajustes, miembros)
CREATE OR REPLACE FUNCTION user_is_admin(check_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(user_role_in_group(check_group_id) = 'admin', false);
$$;

-- ensure_user_group sin ORDER BY podía devolver cualquiera de los grupos del
-- usuario; se vuelve determinista (el más antiguo) para que el grupo y el rol
-- que ve la app siempre sean el mismo par.
CREATE OR REPLACE FUNCTION ensure_user_group()
RETURNS UUID AS $$
DECLARE
  v_group_id UUID;
BEGIN
  SELECT group_id INTO v_group_id
  FROM family_members
  WHERE user_id = auth.uid()
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_group_id IS NOT NULL THEN
    RETURN v_group_id;
  END IF;

  INSERT INTO family_groups (name)
  VALUES ('Presupuesto Personal')
  RETURNING id INTO v_group_id;

  -- El trigger after_family_group_insert agrega a auth.uid() como admin.
  RETURN v_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Grupo + rol del usuario actual en una sola llamada (crea el grupo personal
-- si aún no existe). La UI la usa para esconder acciones de escritura.
CREATE OR REPLACE FUNCTION ensure_user_membership()
RETURNS TABLE (group_id UUID, role TEXT) AS $$
DECLARE
  v_group_id UUID;
BEGIN
  v_group_id := ensure_user_group();

  RETURN QUERY
  SELECT fm.group_id, fm.role
  FROM family_members fm
  WHERE fm.user_id = auth.uid() AND fm.group_id = v_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Escritura de datos financieros: sólo admin y editor
--    (las policies de SELECT se quedan como están: cualquier miembro lee)

-- budgets
DROP POLICY IF EXISTS "budgets_insert" ON budgets;
CREATE POLICY "budgets_insert" ON budgets
  FOR INSERT WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "budgets_update" ON budgets;
CREATE POLICY "budgets_update" ON budgets
  FOR UPDATE USING (user_can_edit(group_id))
  WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "budgets_delete" ON budgets;
CREATE POLICY "budgets_delete" ON budgets
  FOR DELETE USING (user_can_edit(group_id));

-- categories
DROP POLICY IF EXISTS "categories_insert" ON categories;
CREATE POLICY "categories_insert" ON categories
  FOR INSERT WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "categories_update" ON categories;
CREATE POLICY "categories_update" ON categories
  FOR UPDATE USING (user_can_edit(group_id))
  WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "categories_delete" ON categories;
CREATE POLICY "categories_delete" ON categories
  FOR DELETE USING (user_can_edit(group_id));

-- transactions
DROP POLICY IF EXISTS "transactions_insert" ON transactions;
CREATE POLICY "transactions_insert" ON transactions
  FOR INSERT WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "transactions_update" ON transactions;
CREATE POLICY "transactions_update" ON transactions
  FOR UPDATE USING (user_can_edit(group_id))
  WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "transactions_delete" ON transactions;
CREATE POLICY "transactions_delete" ON transactions
  FOR DELETE USING (user_can_edit(group_id));

-- savings_goals
DROP POLICY IF EXISTS "savings_goals_insert" ON savings_goals;
CREATE POLICY "savings_goals_insert" ON savings_goals
  FOR INSERT WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "savings_goals_update" ON savings_goals;
CREATE POLICY "savings_goals_update" ON savings_goals
  FOR UPDATE USING (user_can_edit(group_id))
  WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "savings_goals_delete" ON savings_goals;
CREATE POLICY "savings_goals_delete" ON savings_goals
  FOR DELETE USING (user_can_edit(group_id));

-- savings_contributions
DROP POLICY IF EXISTS "savings_contributions_insert" ON savings_contributions;
CREATE POLICY "savings_contributions_insert" ON savings_contributions
  FOR INSERT WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "savings_contributions_update" ON savings_contributions;
CREATE POLICY "savings_contributions_update" ON savings_contributions
  FOR UPDATE USING (user_can_edit(group_id))
  WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "savings_contributions_delete" ON savings_contributions;
CREATE POLICY "savings_contributions_delete" ON savings_contributions
  FOR DELETE USING (user_can_edit(group_id));

-- budget_envelopes
DROP POLICY IF EXISTS "budget_envelopes_insert" ON budget_envelopes;
CREATE POLICY "budget_envelopes_insert" ON budget_envelopes
  FOR INSERT WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "budget_envelopes_update" ON budget_envelopes;
CREATE POLICY "budget_envelopes_update" ON budget_envelopes
  FOR UPDATE USING (user_can_edit(group_id))
  WITH CHECK (user_can_edit(group_id));

DROP POLICY IF EXISTS "budget_envelopes_delete" ON budget_envelopes;
CREATE POLICY "budget_envelopes_delete" ON budget_envelopes
  FOR DELETE USING (user_can_edit(group_id));

-- 3. Administración del grupo: sólo admin

-- Ajustes del grupo (moneda, decimales)
DROP POLICY IF EXISTS "family_groups_update" ON family_groups;
CREATE POLICY "family_groups_update" ON family_groups
  FOR UPDATE USING (user_is_admin(id))
  WITH CHECK (user_is_admin(id));

-- Agregar miembros: antes cualquier miembro del grupo podía insertar filas en
-- family_members (incluso con rol 'admin' para otra persona). El trigger
-- after_family_group_insert y los RPC de invitación son SECURITY DEFINER, así
-- que siguen funcionando sin pasar por esta policy.
DROP POLICY IF EXISTS "family_members_insert" ON family_members;
CREATE POLICY "family_members_insert" ON family_members
  FOR INSERT WITH CHECK (user_is_admin(group_id));
