-- ============================================================
-- SQL Script: Budget Envelopes (Sobres)
-- Run this in the Supabase SQL Editor
-- ============================================================

-- 1. Create budget_envelopes table
CREATE TABLE budget_envelopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  budget_id UUID NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  assigned_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(budget_id, category_id)
);

-- 2. Enable RLS
ALTER TABLE budget_envelopes ENABLE ROW LEVEL SECURITY;

-- 3. RLS Policies (same pattern as other tables)
CREATE POLICY "budget_envelopes_select" ON budget_envelopes
  FOR SELECT USING (user_belongs_to_group(group_id));

CREATE POLICY "budget_envelopes_insert" ON budget_envelopes
  FOR INSERT WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "budget_envelopes_update" ON budget_envelopes
  FOR UPDATE USING (user_belongs_to_group(group_id))
  WITH CHECK (user_belongs_to_group(group_id));

CREATE POLICY "budget_envelopes_delete" ON budget_envelopes
  FOR DELETE USING (user_belongs_to_group(group_id));

-- 4. Auto-update updated_at on changes
CREATE OR REPLACE FUNCTION update_envelope_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_envelope_updated
  BEFORE UPDATE ON budget_envelopes
  FOR EACH ROW EXECUTE FUNCTION update_envelope_timestamp();
