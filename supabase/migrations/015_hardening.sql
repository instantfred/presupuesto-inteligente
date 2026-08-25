-- ============================================================
-- SQL Script: Endurecer la creación de grupos
-- Run this in the Supabase SQL Editor
--
-- La policy de INSERT en family_groups era WITH CHECK (true): cualquier
-- petición con la anon key, incluso sin sesión, podía intentar crear grupos.
-- Hoy el trigger after_family_group_insert las frena de rebote (auth.uid()
-- sería NULL y family_members.user_id es NOT NULL), pero conviene que la
-- policy lo diga en vez de depender de ese efecto secundario.
--
-- ensure_user_group() es SECURITY DEFINER, así que sigue creando el grupo
-- personal sin pasar por esta policy.
-- ============================================================

DROP POLICY IF EXISTS "family_groups_insert" ON family_groups;
CREATE POLICY "family_groups_insert" ON family_groups
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
