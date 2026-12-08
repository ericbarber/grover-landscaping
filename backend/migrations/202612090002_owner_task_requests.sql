CREATE TABLE owner_task_requests (
    id UUID PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES owner_workspaces(owner_user_id),
    property_id TEXT NOT NULL REFERENCES owner_properties(id),
    activation_id TEXT NOT NULL REFERENCES owner_provider_relationship_activations(id),
    media_id TEXT NOT NULL REFERENCES owner_intake_media(id),
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
    checklist_item_id TEXT UNIQUE REFERENCES job_checklist_items(id),
    accepted_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX owner_task_requests_by_activation ON owner_task_requests(activation_id);
-- A customer account can own several yards. Recurring jobs need the exact property.
ALTER TABLE service_jobs ADD COLUMN customer_property_id TEXT,
    ADD FOREIGN KEY (customer_property_id, organization_id, customer_account_id)
    REFERENCES customer_properties(id, organization_id, account_id);
UPDATE service_jobs j SET customer_property_id = r.customer_property_id
FROM owner_provider_service_releases r WHERE r.service_job_id = j.id;
