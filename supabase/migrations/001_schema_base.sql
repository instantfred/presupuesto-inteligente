-- Run this in your Supabase SQL Editor

-- 1. Create family_groups table
CREATE TABLE family_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Create family_members table
CREATE TABLE family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')) DEFAULT 'editor',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(group_id, user_id)
);

-- 3. Create budgets table
CREATE TABLE budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  frequency TEXT NOT NULL CHECK (frequency IN ('monthly', 'bi-weekly')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Create categories table
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  parent_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Create transactions table
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  budget_id UUID REFERENCES budgets(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES categories(id),
  amount DECIMAL(12, 2) NOT NULL,
  date DATE NOT NULL,
  detail TEXT,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 6. Create savings_goals table
CREATE TABLE savings_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_amount DECIMAL(12, 2) NOT NULL,
  mode INTEGER NOT NULL CHECK (mode IN (1, 2)), -- 1: target date, 2: periodic capacity
  deadline DATE,
  periodic_capacity DECIMAL(12, 2),
  frequency TEXT CHECK (frequency IN ('monthly', 'bi-weekly')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS (Row Level Security) Policies
-- Enable RLS for all tables
ALTER TABLE family_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_goals ENABLE ROW LEVEL SECURITY;

-- Helper function to check if user belongs to group
CREATE OR REPLACE FUNCTION user_belongs_to_group(check_group_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM family_members 
    WHERE group_id = check_group_id AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Family Groups Policies
CREATE POLICY "Users can view their groups" ON family_groups
  FOR SELECT USING (
    id IN (SELECT group_id FROM family_members WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can create groups" ON family_groups
  FOR INSERT WITH CHECK (true); -- Requires trigger to add creator to family_members

-- Trigger to automatically add creator to family_members
CREATE OR REPLACE FUNCTION after_family_group_insert()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO family_members (group_id, user_id, role)
  VALUES (NEW.id, auth.uid(), 'admin');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_family_group_created
  AFTER INSERT ON family_groups
  FOR EACH ROW EXECUTE FUNCTION after_family_group_insert();

-- Other tables policies (Simplified: read/write if member of group)
CREATE POLICY "Member access" ON family_members
  FOR ALL USING (user_belongs_to_group(group_id));

CREATE POLICY "Member access" ON budgets
  FOR ALL USING (user_belongs_to_group(group_id));

CREATE POLICY "Member access" ON categories
  FOR ALL USING (user_belongs_to_group(group_id));

CREATE POLICY "Member access" ON transactions
  FOR ALL USING (user_belongs_to_group(group_id));

CREATE POLICY "Member access" ON savings_goals
  FOR ALL USING (user_belongs_to_group(group_id));
