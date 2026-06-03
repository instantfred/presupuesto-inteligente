-- Add notes field to budget envelopes for tracking amount reasoning
ALTER TABLE budget_envelopes ADD COLUMN notes TEXT DEFAULT NULL;
