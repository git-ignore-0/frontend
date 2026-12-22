#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_root="$(mktemp -d)"
trap 'rm -rf -- "$test_root"' EXIT
mkdir -p "$test_root/bin"

cat >"$test_root/bin/curl" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
headers=''
compressed=no
while (( $# )); do
  case "$1" in
    --output) output="$2"; shift ;;
    --dump-header) headers="$2"; shift ;;
    --compressed) compressed=yes ;;
    --write-out) write_out="$2"; shift ;;
    --max-time|--retry|--retry-delay) shift ;;
    https://test.naturalfarmingvietnam.com/*) url="$1" ;;
  esac
  shift
done
printf '%s\n' "${url#https://test.naturalfarmingvietnam.com}" >>"$SMOKE_TEST_FIXTURES/calls"
call="$(wc -l <"$SMOKE_TEST_FIXTURES/calls")"
fixture="$(sed -n "${call}p" "$SMOKE_TEST_FIXTURES/responses")"
[[ -n "$fixture" ]] || exit 99
IFS='|' read -r status content_type redirect body <<<"$fixture"
# An empty transfer may leave the output path untouched.
if [[ -n "$body" ]]; then printf '%s' "$body" >"$output"; fi
if [[ -n "$headers" ]]; then
  printf 'HTTP/2 %s\r\nSet-Cookie: private-cookie\r\n' "$status" >"$headers"
  if [[ "$body" == *'/_next/static/'* ]]; then
    printf 'X-Powered-By: Next.js\r\n' >>"$headers"
  fi
fi
printf '%s\n' "$compressed" >>"$SMOKE_TEST_FIXTURES/compressed"
if [[ "$status" == 000 ]]; then exit 28; fi
if [[ -n "${write_out:-}" ]]; then
  printf '%s\n%s\n%s\n' "$status" "$content_type" "$redirect"
fi
MOCK

cat >"$test_root/bin/sleep" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$1" >>"$SMOKE_TEST_FIXTURES/sleeps"
MOCK
chmod +x "$test_root/bin/curl" "$test_root/bin/sleep"
export PATH="$test_root/bin:$PATH"
export RUNNER_TEMP="$test_root"
export SMOKE_TEST_FIXTURES="$test_root"

reset_probe() {
  : >"$test_root/calls"
  : >"$test_root/sleeps"
  : >"$test_root/compressed"
}

run_smoke() {
  bash -e "${SMOKE_SCRIPT_UNDER_TEST:-$project_root/scripts/smoke-test.sh}" >"$test_root/smoke.log" 2>&1
}

placeholder='200|text/html; charset=utf-8||<title>Starting</title>'
homepage='200|text/html; charset=utf-8||<script src="/_next/static/runtime.js"></script>'
settings='200|application/json||{"is_email_enabled":true,"is_phone_enabled":false,"links":[]}'

reset_probe
cat >"$test_root/responses" <<EOF
$placeholder
302|text/html|https://test.naturalfarmingvietnam.com/starting?token=private-token|/_next/static/runtime.js
200|text/plain; note=private-param||/_next/static/runtime.js
503|text/html||/_next/static/runtime.js
$homepage
$settings
EOF
if ! run_smoke; then
  echo 'Expected to retry until /vi serves Next HTML and then validate site settings.' >&2
  cat "$test_root/smoke.log" >&2
  exit 1
fi
diff -u <(printf '%s\n' /vi /vi /vi /vi /vi '/api/site-settings?locale=vi') "$test_root/calls"
diff -u <(printf '10\n10\n10\n10\n') "$test_root/sleeps"
grep -Fq 'HTTP 302' "$test_root/smoke.log"
grep -Fq 'redirect=present' "$test_root/smoke.log"
if grep -Eq 'private-token|private-param' "$test_root/smoke.log"; then exit 1; fi
grep -Fq 'text/plain' "$test_root/smoke.log"
grep -Fq 'HTTP 503' "$test_root/smoke.log"
echo 'FEv1 retries the full home page readiness check.'

reset_probe
# Run 51 received seven HTTP 200 responses without Next assets. A late recovery
# still has to pass both the original homepage check and the settings check.
for i in {1..7}; do echo "$placeholder"; done >"$test_root/responses"
printf '%s\n' '000|||timeout' "$homepage" "$settings" >>"$test_root/responses"
if ! run_smoke; then
  echo 'Expected a delayed restart to recover after seven placeholders and a timeout.' >&2
  cat "$test_root/smoke.log" >&2
  exit 1
fi
test "$(grep -cx /vi "$test_root/calls")" = 9
test "$(tail -1 "$test_root/calls")" = '/api/site-settings?locale=vi'
test "$(wc -l <"$test_root/calls")" = 10
test "$(grep -cx yes "$test_root/compressed")" = 10
grep -q 'curl exited with code 28' "$test_root/smoke.log"
echo 'FEv1 tolerates delayed readiness and transient transport errors.'

reset_probe
cat >"$test_root/responses" <<EOF
503|text/html||/_next/static/previous.js
200|text/html||
200|text/html||<title>Phusion Passenger</title>
$homepage
$settings
EOF
run_smoke
grep -q 'hint=next-header' "$test_root/smoke.log"
grep -q 'bytes=0, hint=empty' "$test_root/smoke.log"
grep -q 'hint=passenger' "$test_root/smoke.log"
test "$(grep -cx /vi "$test_root/calls")" = 4
echo 'FEv1 never accepts an earlier response as proof of readiness.'

reset_probe
for i in {1..16}; do
  echo '200|text/html||<title>private-page</title><script src="/.lsrecap/recaptcha.js"></script>'
done >"$test_root/responses"
if run_smoke; then
  echo 'Expected a persistent interstitial to fail the readiness check.' >&2
  exit 1
fi
diff -u <(for i in {1..16}; do echo /vi; done) "$test_root/calls"
diff -u <(for i in {1..15}; do echo 10; done) "$test_root/sleeps"
grep -Fq 'Next.js asset marker=missing' "$test_root/smoke.log"
grep -Eq 'bytes=[1-9][0-9]*.*hint=challenge' "$test_root/smoke.log"
if grep -Eq 'private-cookie|private-page' "$test_root/smoke.log"; then
  echo 'Unexpected response content in smoke logs.' >&2
  exit 1
fi
grep -Fq 'FEv1 home page readiness timed out' "$test_root/smoke.log"
echo 'FEv1 times out when the home page never becomes ready.'

reset_probe
printf '%s\n' "$homepage" '200|application/json||null' >"$test_root/responses"
if run_smoke; then
  echo 'Expected invalid site settings to fail after the home page became ready.' >&2
  exit 1
fi
diff -u <(printf '%s\n' /vi '/api/site-settings?locale=vi') "$test_root/calls"
test ! -s "$test_root/sleeps"
grep -Fq 'FEv1 site-settings smoke failed' "$test_root/smoke.log"
echo 'FEv1 reports invalid site settings separately.'

for invalid in \
  '302|text/html|https://test.naturalfarmingvietnam.com/login?token=private-token|' \
  '200|text/html; note=private-param||<title>private-page</title>' \
  '200|application/json||private-json' \
  '200|application/json||{"is_email_enabled":true,"is_phone_enabled":false,"links":{}}'; do
  reset_probe
  printf '%s\n' "$homepage" "$invalid" >"$test_root/responses"
  if run_smoke; then
    echo 'Invalid API response was accepted.' >&2
    exit 1
  fi
  grep -Fq 'site-settings smoke failed' "$test_root/smoke.log"
  if grep -Fq 'private-' "$test_root/smoke.log"; then
    echo 'Unexpected API response data in smoke logs.' >&2
    exit 1
  fi
done
echo 'FEv1 rejects redirects, wrong media types and malformed settings without logging response data.'
