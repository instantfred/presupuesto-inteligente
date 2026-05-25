-- Run this in your Supabase SQL Editor
-- Creates a public profiles table synced with auth.users

-- 1. Create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can read profiles of their group members
CREATE POLICY "Users can view profiles of group members" ON profiles
  FOR SELECT USING (
    id IN (
      SELECT fm2.user_id FROM family_members fm1
      JOIN family_members fm2 ON fm1.group_id = fm2.group_id
      WHERE fm1.user_id = auth.uid()
    )
  );

-- Users can update their own profile
CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (id = auth.uid());

-- 2. Trigger to create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- 3. Backfill profiles for existing users
INSERT INTO profiles (id, full_name, email)
SELECT id, COALESCE(raw_user_meta_data->>'full_name', ''), email
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- 4. RPC to get group members with profile info
CREATE OR REPLACE FUNCTION get_group_members(target_group_id UUID)
RETURNS TABLE (
  member_id UUID,
  user_id UUID,
  role TEXT,
  full_name TEXT,
  email TEXT,
  joined_at TIMESTAMPTZ
) AS $$
BEGIN
  -- Verify caller belongs to the group
  IF NOT user_belongs_to_group(target_group_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    fm.id AS member_id,
    fm.user_id,
    fm.role,
    COALESCE(p.full_name, '') AS full_name,
    COALESCE(p.email, '') AS email,
    fm.created_at AS joined_at
  FROM family_members fm
  LEFT JOIN profiles p ON p.id = fm.user_id
  WHERE fm.group_id = target_group_id
  ORDER BY fm.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. RPC to update a member's role (admin only)
CREATE OR REPLACE FUNCTION update_member_role(
  target_group_id UUID,
  target_user_id UUID,
  new_role TEXT
)
RETURNS VOID AS $$
DECLARE
  caller_role TEXT;
BEGIN
  -- Check caller is admin of the group
  SELECT role INTO caller_role
  FROM family_members
  WHERE group_id = target_group_id AND user_id = auth.uid();

  IF caller_role IS NULL OR caller_role != 'admin' THEN
    RAISE EXCEPTION 'Solo los administradores pueden cambiar roles';
  END IF;

  -- Prevent changing own role
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'No puedes cambiar tu propio rol';
  END IF;

  -- Validate new role
  IF new_role NOT IN ('admin', 'editor', 'viewer') THEN
    RAISE EXCEPTION 'Rol no válido';
  END IF;

  UPDATE family_members
  SET role = new_role
  WHERE group_id = target_group_id AND user_id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. RPC to remove a member from group (admin only)
CREATE OR REPLACE FUNCTION remove_group_member(
  target_group_id UUID,
  target_user_id UUID
)
RETURNS VOID AS $$
DECLARE
  caller_role TEXT;
BEGIN
  -- Check caller is admin of the group
  SELECT role INTO caller_role
  FROM family_members
  WHERE group_id = target_group_id AND user_id = auth.uid();

  IF caller_role IS NULL OR caller_role != 'admin' THEN
    RAISE EXCEPTION 'Solo los administradores pueden remover miembros';
  END IF;

  -- Prevent removing yourself
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'No puedes removerte a ti mismo del grupo';
  END IF;

  DELETE FROM family_members
  WHERE group_id = target_group_id AND user_id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
