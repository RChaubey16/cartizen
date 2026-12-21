#!/usr/bin/env bash
# Checks a running deployment from the outside, the way a visitor and an agent reach it.
# Read-only: it creates nothing. Exits non-zero on the first failed check.
#
#   infrastructure/scripts/smoke.sh https://shop.example.com
set -euo pipefail

BASE=${1:?give the public address, e.g. https://shop.example.com}
BASE=${BASE%/}
failures=0
body=$(mktemp)
headers=$(mktemp)
trap 'rm -f "$body" "$headers"' EXIT

pass() { printf '  ok    %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; failures=$((failures + 1)); }

# fetch METHOD PATH [curl options…]: leaves the body and headers in files, prints the status.
fetch() {
  local method=$1 path=$2
  shift 2
  curl -sS -o "$body" -D "$headers" -w '%{http_code}' --max-time 20 -X "$method" "$@" "$BASE$path" ||
    echo 000
}

# expect NAME STATUS ACTUAL [PATTERN]: the status matches, and the body contains PATTERN.
expect() {
  local name=$1 want=$2 got=$3 pattern=${4:-}
  if [[ $got != "$want" ]]; then
    fail "$name: expected $want, got $got"
  elif [[ -n $pattern ]] && ! grep -q -- "$pattern" "$body"; then
    fail "$name: the answer lacks $pattern"
  else
    pass "$name"
  fi
}

has_header() { grep -qi "^$1:" "$headers"; }

echo "Smoke test of $BASE"

expect 'API is ready (database and Redis)' 200 "$(fetch GET /health/ready)" '"status":"ok"'
expect 'Web server answers' 200 "$(fetch GET /healthz)" ok

status=$(fetch GET /)
expect 'Home page renders' 200 "$status" '<title>Cartizen'
if has_header 'x-frame-options' && has_header 'x-content-type-options'; then
  pass 'Pages send security headers'
else
  fail 'Pages lack security headers'
fi
if has_header 'x-powered-by'; then fail 'Pages reveal X-Powered-By'; else pass 'Pages hide the framework'; fi
if [[ $BASE == https://* ]]; then
  if has_header 'strict-transport-security'; then pass 'HSTS is on'; else fail 'HSTS is missing'; fi
fi

expect 'Categories load' 200 "$(fetch GET /api/v1/categories)" '"items"'
expect 'Products load' 200 "$(fetch GET '/api/v1/products?pageSize=1')" '"total"'
slug=$(sed -n 's/.*"slug":"\([^"]*\)".*"category".*/\1/p' "$body" | head -n 1)
if [[ -n $slug ]]; then
  expect "Product page renders ($slug)" 200 "$(fetch GET "/products/$slug")" 'Add to'
else
  pass 'Product page skipped: the catalogue is empty'
fi

expect 'Private pages send visitors to sign-in' 307 "$(fetch GET /account)"
grep -qi '^location: .*/sign-in' "$headers" || fail 'The redirect does not lead to sign-in'
expect 'API documentation is hidden' 404 "$(fetch GET /api/docs)"
expect 'Writes from other sites are refused' 403 \
  "$(fetch POST /api/v1/auth/login -H 'origin: https://attacker.example' \
    -H 'content-type: application/json' --data '{}')"
expect 'Unsigned webhooks are refused' 401 \
  "$(fetch POST /api/v1/webhooks/razorpay -H 'content-type: application/json' --data '{}')"

expect 'MCP endpoint answers an agent' 200 "$(fetch POST /mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}')" \
  '"serverInfo"'

if [[ $failures -gt 0 ]]; then
  echo "$failures check(s) failed"
  exit 1
fi
echo 'All checks passed'
