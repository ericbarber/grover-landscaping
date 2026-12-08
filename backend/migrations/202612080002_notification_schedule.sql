-- The dispatch workflow may reschedule a visit without changing its crew.
CREATE TABLE visit_reschedule_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id text NOT NULL REFERENCES service_jobs ON DELETE CASCADE,
    occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE visit_reschedule_recipients (
    event_id uuid NOT NULL REFERENCES visit_reschedule_events ON DELETE CASCADE,
    actor text NOT NULL,
    PRIMARY KEY (event_id,actor)
);
CREATE FUNCTION record_visit_reschedule() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE new_event uuid;
BEGIN
    INSERT INTO visit_reschedule_events(job_id) VALUES(NEW.id) RETURNING id INTO new_event;
    INSERT INTO visit_reschedule_recipients
        SELECT DISTINCT new_event, actor FROM eligible_completion_recipients WHERE job_id=NEW.id;
    RETURN NEW;
END $$;
CREATE TRIGGER notify_reschedule AFTER UPDATE OF scheduled_date ON service_jobs
FOR EACH ROW WHEN (NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date AND NEW.status='scheduled')
EXECUTE FUNCTION record_visit_reschedule();

ALTER VIEW notification_inbox RENAME TO notification_service_inbox;
CREATE VIEW notification_inbox AS
SELECT * FROM notification_service_inbox
UNION ALL
SELECT e.id::text,r.actor,e.job_id,min(scope.property),e.occurred_at,'schedule'::text
FROM visit_reschedule_events e JOIN visit_reschedule_recipients r ON r.event_id=e.id
JOIN eligible_completion_recipients scope ON scope.job_id=e.job_id AND scope.actor=r.actor
GROUP BY e.id,r.actor;
ALTER TABLE notification_phone_preferences ADD COLUMN schedule boolean NOT NULL DEFAULT true;
