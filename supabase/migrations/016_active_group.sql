-- ============================================================
-- SQL Script: Presupuesto activo por usuario + roles de invitado
-- Run this in the Supabase SQL Editor
--
-- Hasta acá la app resolvía "el presupuesto del usuario" con
-- ensure_user_group(), que devolvía uno solo: el más antiguo. Quien pertenece
-- a dos —el suyo y uno al que lo invitaron— quedaba clavado en el más viejo
-- sin ninguna forma de ver el otro, porque no hay selector en ninguna
-- pantalla. Le pasa a cualquiera que abra la app antes de ser invitado: en
-- ese primer ingreso se le crea el personal, y la invitación queda después.
--
-- Este script agrega una elección explícita, los RPC para listarla y
-- cambiarla, y cierra la puerta a que un invitado llegue a administrador.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Cuál presupuesto está usando cada quien
-- ------------------------------------------------------------
-- Va en profiles y no en localStorage porque las server actions también
-- necesitan saberlo, y ahí no hay navegador. De paso viaja entre dispositivos.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS active_group_id UUID REFERENCES family_groups(id) ON DELETE SET NULL;

-- ------------------------------------------------------------
-- 2. ensure_user_group respeta la elección
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION ensure_user_group()
RETURNS UUID AS $$
DECLARE
  v_group_id UUID;
BEGIN
  -- a) La elección explícita manda, siempre que siga siendo miembro. El JOIN
  --    con family_members es lo que hace que dejar de ser miembro no lo deje
  --    mirando un presupuesto al que ya no pertenece.
  SELECT p.active_group_id INTO v_group_id
  FROM profiles p
  JOIN family_members fm
    ON fm.group_id = p.active_group_id AND fm.user_id = p.id
  WHERE p.id = auth.uid();

  IF v_group_id IS NOT NULL THEN
    RETURN v_group_id;
  END IF;

  -- b) Sin elección: preferir uno compartido antes que uno donde está solo, y
  --    entre iguales el más antiguo. Así quien nunca pasó por Ajustes cae en
  --    el que le sirve, que es el problema que motivó todo esto.
  SELECT fm.group_id INTO v_group_id
  FROM family_members fm
  WHERE fm.user_id = auth.uid()
  ORDER BY
    ((SELECT count(*) FROM family_members m WHERE m.group_id = fm.group_id) > 1) DESC,
    fm.created_at ASC
  LIMIT 1;

  IF v_group_id IS NOT NULL THEN
    RETURN v_group_id;
  END IF;

  -- c) Primer ingreso: su presupuesto personal.
  INSERT INTO family_groups (name)
  VALUES ('Presupuesto Personal')
  RETURNING id INTO v_group_id;

  -- El trigger after_family_group_insert agrega a auth.uid() como admin.
  RETURN v_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 3. Listar los presupuestos a los que se tiene acceso
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION list_my_groups()
RETURNS TABLE (
  group_id UUID,
  name TEXT,
  role TEXT,
  members BIGINT,
  is_active BOOLEAN
) AS $$
DECLARE
  v_active UUID;
BEGIN
  v_active := ensure_user_group();

  RETURN QUERY
  SELECT
    g.id,
    g.name,
    fm.role,
    (SELECT count(*) FROM family_members m WHERE m.group_id = g.id),
    (g.id = v_active)
  FROM family_members fm
  JOIN family_groups g ON g.id = fm.group_id
  WHERE fm.user_id = auth.uid()
  ORDER BY fm.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 3b. El nombre del presupuesto activo, para poder mostrarlo
-- ------------------------------------------------------------
-- Con dos presupuestos hace falta ver en cuál estás parado sin tener que ir a
-- Ajustes. Se agrega una columna al final: quien ya lee group_id y role sigue
-- funcionando igual.
--
-- Va con DROP y no con CREATE OR REPLACE: Postgres no deja cambiarle las
-- columnas de salida a una función que ya existe (42P13). Es la única del
-- script que cambia de forma; las demás conservan su firma.
DROP FUNCTION IF EXISTS ensure_user_membership();

CREATE FUNCTION ensure_user_membership()
RETURNS TABLE (group_id UUID, role TEXT, group_name TEXT) AS $$
DECLARE
  v_group_id UUID;
BEGIN
  v_group_id := ensure_user_group();

  RETURN QUERY
  SELECT fm.group_id, fm.role, g.name
  FROM family_members fm
  JOIN family_groups g ON g.id = fm.group_id
  WHERE fm.user_id = auth.uid() AND fm.group_id = v_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 4. Cambiar de presupuesto
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_active_group(target_group_id UUID)
RETURNS VOID AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM family_members
    WHERE group_id = target_group_id AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'No perteneces a ese presupuesto';
  END IF;

  INSERT INTO profiles (id, active_group_id)
  VALUES (auth.uid(), target_group_id)
  ON CONFLICT (id) DO UPDATE SET active_group_id = EXCLUDED.active_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Un DROP se lleva los permisos que tenía la función; los nuevos quedan
-- explícitos para no depender del EXECUTE que Postgres le da a PUBLIC por
-- defecto.
GRANT EXECUTE ON FUNCTION ensure_user_membership() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_my_groups() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION set_active_group(UUID) TO anon, authenticated;

-- ------------------------------------------------------------
-- 5. Un invitado no llega a administrador
-- ------------------------------------------------------------
-- Administrador es quien creó el presupuesto. A quien se invita se le da
-- editor o lector; con eso alcanza para colaborar y nadie más puede cambiar
-- la moneda, renombrar el presupuesto ni sacar miembros.
CREATE OR REPLACE FUNCTION update_member_role(
  target_group_id UUID,
  target_user_id UUID,
  new_role TEXT
)
RETURNS VOID AS $$
DECLARE
  caller_role TEXT;
BEGIN
  SELECT role INTO caller_role
  FROM family_members
  WHERE group_id = target_group_id AND user_id = auth.uid();

  IF caller_role IS NULL OR caller_role != 'admin' THEN
    RAISE EXCEPTION 'Solo los administradores pueden cambiar roles';
  END IF;

  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'No puedes cambiar tu propio rol';
  END IF;

  IF new_role NOT IN ('editor', 'viewer') THEN
    RAISE EXCEPTION 'A un invitado sólo se le puede dar editor o lector';
  END IF;

  UPDATE family_members
  SET role = new_role
  WHERE group_id = target_group_id AND user_id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- El guardia de verdad va en la tabla, no en el RPC: invite_user_by_email vive
-- sólo en la base (no está en este repo) y es SECURITY DEFINER, así que se
-- saltea las policies. Un trigger BEFORE lo agarra igual, venga de donde venga.
CREATE OR REPLACE FUNCTION forbid_admin_promotion()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role <> 'admin' THEN
    RETURN NEW;
  END IF;

  -- Ya era admin: no es una promoción, es cualquier otro UPDATE de la fila.
  IF TG_OP = 'UPDATE' AND OLD.role = 'admin' THEN
    RETURN NEW;
  END IF;

  -- La fila que crea after_family_group_insert es la primera del grupo: ahí
  -- sí corresponde admin, porque es quien lo está creando. Se compara por
  -- user_id y no por id para no depender de cuándo se evalúa el default de la
  -- clave primaria.
  IF EXISTS (
    SELECT 1 FROM family_members
    WHERE group_id = NEW.group_id AND user_id <> NEW.user_id
  ) THEN
    RAISE EXCEPTION 'Administrador es quien crea el presupuesto; a los invitados se les da editor o lector';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS family_members_forbid_admin_promotion ON family_members;
CREATE TRIGGER family_members_forbid_admin_promotion
  BEFORE INSERT OR UPDATE ON family_members
  FOR EACH ROW EXECUTE FUNCTION forbid_admin_promotion();

-- ------------------------------------------------------------
-- 6. Opcional: bajar a editor a quien fue invitado y quedó como admin
-- ------------------------------------------------------------
-- Mirá primero a quién afecta. Deja intacto al primer miembro de cada grupo,
-- que es quien lo creó.
--
-- SELECT fm.group_id, g.name, p.email, fm.role, fm.created_at
-- FROM family_members fm
-- JOIN family_groups g ON g.id = fm.group_id
-- LEFT JOIN profiles p ON p.id = fm.user_id
-- WHERE fm.role = 'admin'
--   AND fm.created_at > (
--     SELECT min(m.created_at) FROM family_members m WHERE m.group_id = fm.group_id
--   );
--
-- UPDATE family_members fm
-- SET role = 'editor'
-- WHERE fm.role = 'admin'
--   AND fm.created_at > (
--     SELECT min(m.created_at) FROM family_members m WHERE m.group_id = fm.group_id
--   );
