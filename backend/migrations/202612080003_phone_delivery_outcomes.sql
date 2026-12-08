ALTER TABLE phone_push_deliveries
  ADD COLUMN attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN last_http_status integer,
  ADD COLUMN accepted_at timestamptz,
  ADD COLUMN suppressed boolean NOT NULL DEFAULT false;
CREATE INDEX phone_push_deliveries_pending ON phone_push_deliveries(retry_at)
WHERE NOT delivered AND NOT suppressed;
