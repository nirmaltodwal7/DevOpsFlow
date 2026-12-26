#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:4000}"
echo "Running smoke tests against: $BASE_URL"

curl -fsS "$BASE_URL/api/health" | grep -q '"status":"healthy"'
echo "OK: /api/health"

curl -fsS "$BASE_URL/api/metrics" | grep -q '"liveRuntime"'
echo "OK: /api/metrics"

curl -fsS "$BASE_URL/api/deployments" | grep -q '"items"'
echo "OK: /api/deployments"

echo "All smoke tests passed."
