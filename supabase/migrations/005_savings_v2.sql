-- ============================================================
-- SQL Script: Savings Goals V2 — Contributions + Status
-- Run this in the Supabase SQL Editor
-- ============================================================

-- 1. Add status column to savings_goals (active, completed, archived)
ALTER TABLE savings_goals
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
  CHECK (status IN ('active', 'completed', 'archived'));

-- 2. Create savings_contributions table
CREATE TABLE savings_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  amount DECIMAL(12, 2) NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Enable RLS
ALTER TABLE savings_contributions ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies
CREATE POLICY "savings_contributions_select" ON savings_contributions
  FOR SELECT USING (user_belongs_to_group(group_id));

CREATE POLICY "savings_contributions_insert" ON savings_contributions
  FOR INSERT WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "savings_contributions_update" ON savings_contributions
  FOR UPDATE USING (user_belongs_to_group(group_id))
  WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "savings_contributions_delete" ON savings_contributions
  FOR DELETE USING (user_belongs_to_group(group_id));
