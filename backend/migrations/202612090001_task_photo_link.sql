ALTER TABLE job_checklist_items ADD UNIQUE (job_id, id);
ALTER TABLE job_photos ADD COLUMN checklist_item_id TEXT,
    ADD FOREIGN KEY (job_id, checklist_item_id) REFERENCES job_checklist_items(job_id, id);
CREATE INDEX job_photos_by_task ON job_photos(job_id, checklist_item_id) WHERE checklist_item_id IS NOT NULL;
CREATE TABLE missed_task_photos (
    job_id TEXT NOT NULL,
    checklist_item_id TEXT NOT NULL,
    phase TEXT NOT NULL CHECK (phase IN ('before','after')),
    reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 500),
    recorded_by TEXT NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (job_id, checklist_item_id, phase),
    FOREIGN KEY (job_id, checklist_item_id) REFERENCES job_checklist_items(job_id, id) ON DELETE CASCADE
);

CREATE VIEW task_photo_writers AS
SELECT DISTINCT j.id AS job_id, m.user_id
FROM service_jobs j
JOIN organization_memberships m ON m.organization_id = j.organization_id
WHERE j.status <> 'completed' AND m.status = 'active'
  AND ((m.scope_type = 'crew' AND m.scope_id = j.assigned_crew_id AND m.role IN ('crew_lead', 'crew_member'))
    OR (m.scope_type = 'organization' AND m.role IN ('manager', 'organization_owner', 'support_admin')))
  AND NOT EXISTS (SELECT 1 FROM job_completion_reports r WHERE r.job_id = j.id AND r.report_status = 'delivered');
