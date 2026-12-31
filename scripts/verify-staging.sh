#!/usr/bin/env bash
# Read-only smoke of the dedicated loopback staging instance. Never target production.
set -euo pipefail

origin=http://127.0.0.1:8445
ready=''
for ((attempt=1; attempt<=60; attempt++)); do
  if ready="$(curl -fsS --max-time 5 "$origin/health/ready" 2>/dev/null)" &&
     jq -e '.status == "ok" and .persistence == "postgres" and .database_name == "yardfolio_staging"' <<<"$ready" >/dev/null; then
    break
  fi
  if ((attempt == 60)); then
    echo "Staging readiness failed or database identity is not yardfolio_staging." >&2
    exit 1
  fi
  sleep 2
done

curl -fsS --max-time 10 "$origin/auth/config" |
  jq -e '.mode == "local_review"' >/dev/null
echo "PASS: local-review auth and isolated PostgreSQL readiness"

curl -fsS --max-time 10 "$origin/" > /dev/null
curl -fsS --max-time 10 "$origin/for-yard-owners" > /dev/null
curl -fsS --max-time 10 "$origin/app/yard-owner" > /dev/null
echo "PASS: homepage, public owner entry and owner workspace HTTP responses"

curl -fsS --max-time 10 -H 'x-yardfolio-local-reviewer: property-owner' "$origin/me/access" |
  jq -e '.user_id | type == "string" and length > 0' >/dev/null
status="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -H 'x-yardfolio-local-reviewer: not-a-configured-reviewer' "$origin/me/access")"
case "$status" in
  401|403) ;;
  *) echo "Invalid reviewer was not rejected: HTTP $status" >&2; exit 1 ;;
esac
echo "PASS: known synthetic owner access and invalid reviewer rejection"
