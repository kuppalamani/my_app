#!/usr/bin/env bash
# Post-deploy checks. Usage: smoke.sh <execute-api URL> <public CloudFront origin> <site origin>
set -euo pipefail
API="$1"; EDGE="$2"; SITE="$3"
fail() { echo "SMOKE FAIL: $*" >&2; exit 1; }
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

[ "$(code "$API/health")" = 200 ] || fail "/health not 200"
[ "$(code "$EDGE/public/portfolio")" = 200 ] || fail "public portfolio via CloudFront not 200"

# Critical security checks: private API must refuse anonymous and forged callers.
[ "$(code "$API/v1/goals")" = 401 ] || fail "/v1/goals reachable without a token"
[ "$(code -H 'Authorization: Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.' "$API/v1/goals")" = 401 ] || fail "forged JWT accepted"
[ "$(code -X POST -H 'content-type: application/json' -d '{}' "$API/public/contact")" = 403 ] || fail "contact accepted a call that bypassed CloudFront"

# Public payload must never contain owner-only fields.
body=$(curl -s "$EDGE/public/portfolio")
for f in ownerId notes metricValue rootCause company interviewer whatsappNumber accountId; do
  echo "$body" | grep -q "\"$f\"" && fail "public payload contains $f"
done

if [ -n "$SITE" ]; then
  [ "$(code "$SITE/")" = 200 ] || fail "site root not 200"
  loc=$(curl -s -o /dev/null -w "%{redirect_url}" "$SITE/app")
  echo "$loc" | grep -q "/auth/login" || fail "/app did not redirect to sign-in (got: $loc)"
  [ "$(code "$SITE/api/v1/goals")" = 401 ] || fail "BFF served private data without a session"
fi
echo "Smoke tests passed"
