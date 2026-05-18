-- ============================================================
-- SQL Update Script: Run this in the Supabase SQL Editor
-- This adds new features to the existing schema
-- ============================================================

-- 1. Add settings to family_groups
ALTER TABLE public.family_groups
ADD COLUMN IF NOT EXISTS currency VARCHAR(3) DEFAULT 'USD',
ADD COLUMN IF NOT EXISTS decimals INT DEFAULT 2;

-- 2. Add icon to categories
ALTER TABLE public.categories
ADD COLUMN IF NOT EXISTS icon VARCHAR(50);

-- 3. Add UPDATE policy for family_groups so users can save settings
DROP POLICY IF EXISTS "family_groups_update" ON family_groups;
CREATE POLICY "family_groups_update" ON family_groups
  FOR UPDATE USING (
    id IN (
      SELECT group_id FROM family_members WHERE user_id = auth.uid()
    )
  ) WITH CHECK (
    id IN (
      SELECT group_id FROM family_members WHERE user_id = auth.uid()
    )
  );
