-- Permite marcar un sobre como "terminado" (no habrá más gastos)
-- para evaluar si la meta del presupuesto fue cumplida.
ALTER TABLE budget_envelopes ADD COLUMN closed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE budget_envelopes ADD COLUMN closed_at TIMESTAMPTZ DEFAULT NULL;
