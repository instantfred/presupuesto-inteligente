BEGIN;
CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  actor_id uuid,
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  operation text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE')),
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_group_created_idx ON public.audit_log(group_id, created_at DESC);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_log TO authenticated;
CREATE POLICY audit_log_admin_read ON public.audit_log FOR SELECT TO authenticated USING (public.user_is_admin(group_id));

CREATE FUNCTION public.record_audit_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE row_data jsonb;
BEGIN
  row_data := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  INSERT INTO public.audit_log(group_id,actor_id,table_name,record_id,operation,old_data,new_data)
    VALUES (
      CASE WHEN TG_TABLE_NAME = 'family_groups' THEN (row_data->>'id')::uuid ELSE (row_data->>'group_id')::uuid END,
      auth.uid(), TG_TABLE_NAME, (row_data->>'id')::uuid, TG_OP,
      CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
      CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
    );
  RETURN NULL; -- AFTER trigger
END;
$$;
REVOKE ALL ON FUNCTION public.record_audit_change() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.forbid_group_reassignment()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.group_id IS DISTINCT FROM OLD.group_id THEN
    RAISE EXCEPTION 'No se puede mover un registro entre grupos' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.forbid_group_reassignment() FROM PUBLIC, anon, authenticated;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','budgets','categories','budget_envelopes','savings_goals','savings_contributions','family_members','family_groups'] LOOP
    EXECUTE format('CREATE TRIGGER security_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.record_audit_change()',t);
    IF t <> 'family_groups' THEN
      EXECUTE format('CREATE TRIGGER immutable_group BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.forbid_group_reassignment()',t);
    END IF;
  END LOOP;
END;
$$;
COMMIT;
