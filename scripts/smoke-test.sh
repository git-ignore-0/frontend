#!/usr/bin/env bash
set -euo pipefail

test_origin=https://test.naturalfarmingvietnam.com
smoke_root="$(mktemp -d)"
trap 'rm -rf -- "$smoke_root"' EXIT

probe() {
  local output="$1" timeout="$2"
  shift 2
  curl --silent --show-error --compressed --max-time "$timeout" --output "$output" \
    --write-out '%{http_code}\n%{content_type}\n%{redirect_url}\n' "$@"
}

homepage_hint() {
  # Only emit fixed labels. Response bodies and headers may contain secrets.
  local headers="$smoke_root/home.headers" body="$smoke_root/home.html"
  if grep -Eiq '^cf-mitigated:[[:space:]]*challenge' "$headers" ||
    grep -Eiq '/\.lsrecap/|/cdn-cgi/challenge-platform/' "$body"; then
    echo challenge
  elif grep -Eiq 'Phusion Passenger|Passenger error' "$body"; then
    echo passenger
  elif grep -Eiq '^x-powered-by:[[:space:]]*Next\.js' "$headers"; then
    echo next-header
  elif [[ ! -s "$body" ]]; then
    echo empty
  else
    echo unknown
  fi
}

wait_for_homepage() {
  # Bound both fast placeholder responses and slow connections during restart.
  local attempts=16 deadline=$((SECONDS + 180)) remaining attempt metadata content_type marker redirect
  local -a response
  for (( attempt=1; attempt<=attempts; attempt++ )); do
    remaining=$((deadline - SECONDS))
    if (( remaining <= 0 )); then break; fi
    # Never reuse a marker from an earlier response if this transfer is empty.
    : >"$smoke_root/home.html"
    if metadata="$(probe "$smoke_root/home.html" "$((remaining < 30 ? remaining : 30))" \
      --dump-header "$smoke_root/home.headers" "$test_origin/vi")"; then
      mapfile -t response <<<"$metadata"
      content_type="${response[1]:-}"
      content_type="${content_type%%;*}"
      marker=missing
      if grep -Fq '/_next/static/' "$smoke_root/home.html"; then
        marker=present
      fi
      if [[ "${response[0]}" == 200 && "$content_type" == text/html && "$marker" == present ]]; then
        printf 'FEv1 home page is ready (attempt %s/%s).\n' "$attempt" "$attempts"
        return 0
      fi
      redirect=none
      if [[ -n "${response[2]:-}" ]]; then redirect=present; fi
      printf 'FEv1 /vi attempt %s/%s: HTTP %s, content type=%q, redirect=%s, Next.js asset marker=%s, bytes=%s, hint=%s.\n' \
        "$attempt" "$attempts" "${response[0]}" "${content_type:-none}" "$redirect" "$marker" \
        "$(wc -c <"$smoke_root/home.html")" "$(homepage_hint)" >&2
    else
      printf 'FEv1 /vi attempt %s/%s: curl exited with code %s.\n' "$attempt" "$attempts" "$?" >&2
    fi
    if (( attempt == attempts || SECONDS + 10 >= deadline )); then break; fi
    sleep 10
  done
  echo 'FEv1 home page readiness timed out waiting for HTTP 200 with Next.js HTML.' >&2
  return 1
}

# An install receipt only signals that the worker requested the Passenger restart.
wait_for_homepage

if ! metadata="$(probe "$smoke_root/settings.json" 30 --fail --retry 6 --retry-delay 10 \
  --retry-all-errors "$test_origin/api/site-settings?locale=vi")"; then
  echo 'FEv1 site-settings smoke failed: could not retrieve /api/site-settings?locale=vi.' >&2
  exit 1
fi
mapfile -t response <<<"$metadata"
content_type="${response[1]:-}"
content_type="${content_type%%;*}"
if [[ "${response[0]}" != 200 || "$content_type" != application/json ]]; then
  printf 'FEv1 site-settings smoke failed: HTTP %s, content type=%q.\n' \
    "${response[0]}" "${content_type:-none}" >&2
  exit 1
fi

if ! node --input-type=module - "$smoke_root/settings.json" <<'JS'
import assert from 'node:assert/strict';
import fs from 'node:fs';
const body = fs.readFileSync(process.argv[2], 'utf8');
let settings;
try {
  settings = JSON.parse(body);
} catch {
  // SyntaxError can include a fragment of the upstream response.
  process.exit(1);
}
assert(settings && typeof settings === 'object', 'FEv1 could not load backend settings');
assert.equal(typeof settings.is_email_enabled, 'boolean');
assert.equal(typeof settings.is_phone_enabled, 'boolean');
assert(Array.isArray(settings.links), 'Invalid settings response');
JS
then
  echo 'FEv1 site-settings smoke failed: invalid JSON or settings payload. Check the Content API configuration and upstream response.' >&2
  exit 1
fi
echo 'FEv1 site settings are valid.'
