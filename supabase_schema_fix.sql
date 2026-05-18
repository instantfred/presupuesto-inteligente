-- ============================================================
-- SUPABASE FIX: Run this in the Supabase SQL Editor
-- This fixes all the RLS policies that were blocking writes.
-- ============================================================

-- Step 1: Drop ALL existing policies (they are broken)
DROP POLICY IF EXISTS "Users can view their groups" ON family_groups;
DROP POLICY IF EXISTS "Users can create groups" ON family_groups;
DROP POLICY IF EXISTS "Member access" ON family_members;
DROP POLICY IF EXISTS "Member access" ON budgets;
DROP POLICY IF EXISTS "Member access" ON categories;
DROP POLICY IF EXISTS "Member access" ON transactions;
DROP POLICY IF EXISTS "Member access" ON savings_goals;

-- Step 1.5: Drop the new policies in case this script is run multiple times
DROP POLICY IF EXISTS "family_groups_select" ON family_groups;
DROP POLICY IF EXISTS "family_groups_insert" ON family_groups;
DROP POLICY IF EXISTS "family_members_select" ON family_members;
DROP POLICY IF EXISTS "family_members_insert" ON family_members;
DROP POLICY IF EXISTS "budgets_select" ON budgets;
DROP POLICY IF EXISTS "budgets_insert" ON budgets;
DROP POLICY IF EXISTS "budgets_update" ON budgets;
DROP POLICY IF EXISTS "budgets_delete" ON budgets;
DROP POLICY IF EXISTS "categories_select" ON categories;
DROP POLICY IF EXISTS "categories_insert" ON categories;
DROP POLICY IF EXISTS "categories_update" ON categories;
DROP POLICY IF EXISTS "categories_delete" ON categories;
DROP POLICY IF EXISTS "transactions_select" ON transactions;
DROP POLICY IF EXISTS "transactions_insert" ON transactions;
DROP POLICY IF EXISTS "transactions_update" ON transactions;
DROP POLICY IF EXISTS "transactions_delete" ON transactions;
DROP POLICY IF EXISTS "savings_goals_select" ON savings_goals;
DROP POLICY IF EXISTS "savings_goals_insert" ON savings_goals;
DROP POLICY IF EXISTS "savings_goals_update" ON savings_goals;
DROP POLICY IF EXISTS "savings_goals_delete" ON savings_goals;

-- Step 2: Recreate family_groups policies
CREATE POLICY "family_groups_select" ON family_groups
  FOR SELECT USING (
    id IN (SELECT group_id FROM family_members WHERE user_id = auth.uid())
  );

CREATE POLICY "family_groups_insert" ON family_groups
  FOR INSERT WITH CHECK (true);

-- Step 3: Recreate family_members policies
-- SELECT: can see members of your group
CREATE POLICY "family_members_select" ON family_members
  FOR SELECT USING (user_belongs_to_group(group_id));

-- INSERT: the trigger inserts via SECURITY DEFINER, so we also allow 
-- admins to insert (for invitations). The trigger bypasses RLS anyway.
CREATE POLICY "family_members_insert" ON family_members
  FOR INSERT WITH CHECK (
    user_belongs_to_group(group_id)
  );

-- Step 4: Budgets — separate SELECT, INSERT, UPDATE, DELETE
CREATE POLICY "budgets_select" ON budgets
  FOR SELECT USING (user_belongs_to_group(group_id));

CREATE POLICY "budgets_insert" ON budgets
  FOR INSERT WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "budgets_update" ON budgets
  FOR UPDATE USING (user_belongs_to_group(group_id))
  WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "budgets_delete" ON budgets
  FOR DELETE USING (user_belongs_to_group(group_id));

-- Step 5: Categories — same pattern
CREATE POLICY "categories_select" ON categories
  FOR SELECT USING (user_belongs_to_group(group_id));

CREATE POLICY "categories_insert" ON categories
  FOR INSERT WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "categories_update" ON categories
  FOR UPDATE USING (user_belongs_to_group(group_id))
  WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "categories_delete" ON categories
  FOR DELETE USING (user_belongs_to_group(group_id));

-- Step 6: Transactions — same pattern
CREATE POLICY "transactions_select" ON transactions
  FOR SELECT USING (user_belongs_to_group(group_id));

CREATE POLICY "transactions_insert" ON transactions
  FOR INSERT WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "transactions_update" ON transactions
  FOR UPDATE USING (user_belongs_to_group(group_id))
  WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "transactions_delete" ON transactions
  FOR DELETE USING (user_belongs_to_group(group_id));

-- Step 7: Savings Goals — same pattern
CREATE POLICY "savings_goals_select" ON savings_goals
  FOR SELECT USING (user_belongs_to_group(group_id));

CREATE POLICY "savings_goals_insert" ON savings_goals
  FOR INSERT WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "savings_goals_update" ON savings_goals
  FOR UPDATE USING (user_belongs_to_group(group_id))
  WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "savings_goals_delete" ON savings_goals
  FOR DELETE USING (user_belongs_to_group(group_id));

-- ============================================================
-- Step 8: Auto-create User Group RPC
-- This ensures users always have a personal group (transparent multi-tenancy)
-- ============================================================
CREATE OR REPLACE FUNCTION ensure_user_group()
RETURNS UUID AS $$
DECLARE
  v_group_id UUID;
BEGIN
  -- Check if user already has a group
  SELECT group_id INTO v_group_id
  FROM family_members
  WHERE user_id = auth.uid()
  LIMIT 1;

  IF v_group_id IS NOT NULL THEN
    RETURN v_group_id;
  END IF;

  -- Create a new personal group
  INSERT INTO family_groups (name)
  VALUES ('Presupuesto Personal')
  RETURNING id INTO v_group_id;

  -- The trigger after_family_group_insert will automatically
  -- add auth.uid() to family_members for this new group.

  RETURN v_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
