-- Run this in your Supabase SQL Editor
-- Adds archive support to budgets

ALTER TABLE budgets
ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT false;
