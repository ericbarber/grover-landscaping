-- Repair open visits with an accepted photo filed under any task or the visit.
-- Keep historical reports and manually completed legacy steps intact.
WITH repaired AS (
    UPDATE job_checklist_items step SET completed = true
    FROM service_jobs job
    WHERE job.id = step.job_id AND job.status <> 'completed' AND NOT step.completed
      AND EXISTS (
        SELECT 1 FROM job_photos photo WHERE photo.job_id = step.job_id
          AND photo.status IN ('uploaded', 'processed') AND photo.photo_type IN ('before', 'after')
          AND step.id = step.job_id || '_' || photo.photo_type || '_photos'
      )
    RETURNING step.job_id
)
UPDATE service_jobs job SET completed_checklist_items = (
    SELECT COUNT(*) FROM job_checklist_items step WHERE step.job_id = job.id AND step.completed
) + (SELECT COUNT(*) FROM repaired WHERE repaired.job_id = job.id)
WHERE job.id IN (SELECT job_id FROM repaired);
