-- Each assignment occurrence has its own identity, including assignment back to a previous crew.
CREATE TABLE visit_assignment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id text NOT NULL REFERENCES service_jobs ON DELETE CASCADE,
  crew_id text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE visit_assignment_recipients (
  event_id uuid NOT NULL REFERENCES visit_assignment_events ON DELETE CASCADE,
  actor text NOT NULL,
  PRIMARY KEY (event_id,actor)
);
CREATE FUNCTION record_visit_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_id uuid;
BEGIN
  IF NEW.assigned_crew_id IS NULL OR NEW.status='completed' THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND NEW.assigned_crew_id IS NOT DISTINCT FROM OLD.assigned_crew_id THEN RETURN NEW; END IF;
  INSERT INTO visit_assignment_events(job_id,crew_id) VALUES(NEW.id,NEW.assigned_crew_id) RETURNING id INTO event_id;
  INSERT INTO visit_assignment_recipients
    SELECT DISTINCT event_id,user_id FROM organization_memberships
    WHERE organization_id=NEW.organization_id AND scope_id=NEW.assigned_crew_id AND scope_type='crew'
      AND role IN ('crew_lead','crew_member') AND status='active';
  RETURN NEW;
END $$;
CREATE TRIGGER notify_assignment AFTER INSERT OR UPDATE OF assigned_crew_id ON service_jobs
  FOR EACH ROW EXECUTE FUNCTION record_visit_assignment();

CREATE VIEW notification_inbox AS
SELECT f.event_key AS id,f.actor,n.job_id,f.property,f.occurred_at,'completion'::text AS category
FROM job_completion_feed f JOIN job_completion_notices n ON n.notice_id::text=f.event_key
UNION ALL
SELECT e.id::text,r.actor,j.id,j.property_address,e.occurred_at,'assignment'::text
FROM visit_assignment_events e JOIN visit_assignment_recipients r ON r.event_id=e.id
JOIN service_jobs j ON j.id=e.job_id AND j.assigned_crew_id=e.crew_id
JOIN organizations o ON o.id=j.organization_id AND o.status='active'
WHERE EXISTS (SELECT 1 FROM organization_memberships m WHERE m.user_id=r.actor AND m.status='active'
  AND m.organization_id=j.organization_id AND m.scope_type='crew' AND m.scope_id=e.crew_id
  AND m.role IN ('crew_lead','crew_member'));
CREATE TABLE notification_reads (
  actor text NOT NULL, event_id text NOT NULL, PRIMARY KEY(actor,event_id)
);
CREATE TABLE notification_phone_preferences (
  actor text PRIMARY KEY, completion boolean NOT NULL DEFAULT true, assignment boolean NOT NULL DEFAULT true
);
ALTER TABLE phone_push_subscriptions ADD COLUMN client_key text, ADD COLUMN auth_secret text;
ALTER TABLE notification_phone_preferences
  ADD COLUMN quiet_start time,
  ADD COLUMN quiet_end time,
  ADD COLUMN zone text NOT NULL DEFAULT 'UTC',
  ADD CHECK ((quiet_start IS NULL) = (quiet_end IS NULL)),
  ADD CHECK (quiet_start <> quiet_end);
