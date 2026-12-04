-- A completion notice carries no report, photo, customer contact or invoice.
CREATE TABLE job_completion_notices (
    job_id text PRIMARY KEY REFERENCES service_jobs(id) ON DELETE CASCADE,
    notice_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    completed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE job_completion_recipients (
    job_id text REFERENCES job_completion_notices ON DELETE CASCADE,
    actor text NOT NULL,
    PRIMARY KEY(job_id, actor)
);
CREATE INDEX job_completion_recipients_actor ON job_completion_recipients(actor,job_id);

CREATE VIEW eligible_completion_recipients AS
SELECT j.id AS job_id,m.user_id AS actor,j.property_address AS property
FROM service_jobs j
JOIN organizations org ON org.id=j.organization_id AND org.status='active'
JOIN organization_memberships m ON m.organization_id=j.organization_id AND m.status='active'
 AND m.role IN ('crew_lead','crew_member') AND m.scope_type='crew' AND m.scope_id=j.assigned_crew_id
UNION ALL
SELECT j.id,g.user_id,p.display_name
FROM service_jobs j
JOIN owner_provider_service_releases r ON r.service_job_id=j.id AND r.organization_id=j.organization_id
 AND r.customer_account_id=j.customer_account_id
JOIN owner_provider_active_relationships rel ON rel.activation_id=r.activation_id AND rel.status='active'
 AND rel.organization_id=r.organization_id AND rel.customer_account_id=r.customer_account_id
 AND rel.customer_property_id=r.customer_property_id
JOIN owner_provider_relationship_activations a ON a.id=r.activation_id
JOIN organizations org ON org.id=r.organization_id AND org.status='active'
JOIN organization_customer_accounts accounts ON accounts.organization_id=r.organization_id
 AND accounts.account_id=r.customer_account_id AND accounts.status='active'
JOIN customer_properties p ON p.id=r.customer_property_id AND p.organization_id=r.organization_id AND p.account_id=r.customer_account_id AND p.status<>'archived'
JOIN customer_portal_access_grants g ON g.activation_id=r.activation_id AND g.status='active' AND g.user_id=a.owner_user_id
 AND g.access_role='property_owner' AND g.delegation_invitation_id IS NULL AND g.organization_id=r.organization_id
 AND g.account_id=r.customer_account_id AND g.property_id=p.id
JOIN organization_memberships m ON m.organization_id=g.organization_id AND m.user_id=g.user_id AND m.status='active'
 AND m.role=g.access_role AND m.scope_type=g.scope_type AND m.scope_id=g.scope_id
WHERE (g.scope_type='property' AND g.scope_id=p.id) OR (g.scope_type='customer_account' AND g.scope_id=g.account_id);

CREATE FUNCTION notify_job_completion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO job_completion_notices(job_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
    IF FOUND THEN
        INSERT INTO job_completion_recipients(job_id,actor)
        SELECT DISTINCT job_id, actor FROM eligible_completion_recipients WHERE job_id=NEW.id;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER job_completed_notice AFTER UPDATE OF status ON service_jobs
FOR EACH ROW WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION notify_job_completion();
CREATE TRIGGER job_inserted_completed_notice AFTER INSERT ON service_jobs
FOR EACH ROW WHEN (NEW.status='completed') EXECUTE FUNCTION notify_job_completion();

CREATE VIEW job_completion_feed AS
SELECT n.notice_id::text AS event_key, r.actor, min(scope.property) AS property, n.completed_at AS occurred_at
FROM job_completion_notices n JOIN job_completion_recipients r USING(job_id)
JOIN eligible_completion_recipients scope ON scope.job_id=r.job_id AND scope.actor=r.actor
JOIN service_jobs j ON j.id=n.job_id AND j.status='completed'
GROUP BY n.job_id,r.actor,n.completed_at;
CREATE TABLE phone_push_subscriptions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text NOT NULL,
    endpoint text NOT NULL UNIQUE, enabled_at timestamptz NOT NULL DEFAULT now(),
    last_test_at timestamptz
);
CREATE TABLE phone_push_deliveries (
    subscription_id bigint REFERENCES phone_push_subscriptions ON DELETE CASCADE,
    event_key text NOT NULL, retry_at timestamptz NOT NULL DEFAULT now(),
    delivered boolean NOT NULL DEFAULT false, PRIMARY KEY(subscription_id,event_key)
);
