#!/usr/bin/env bash
# Releases one portal (or both) atomically and rolls back if its host serves the wrong thing.
# A release always holds both folders: the portal not being deployed is carried over unchanged.
#
# Layout:  $BASE/release-<id>/{user,admin}/   and   $BASE/current -> release-<id>
# Required env: ARTIFACT_DIR (holds dist-<portal>/), RELEASE_ID, GIT_SHA
# Optional env: PORTAL = user | admin | both (default)
set -Eeuo pipefail
umask 022

BASE="${BASE:-/workspace/dermahealth/releases/frontend}"
ORIGIN_URL="${ORIGIN_URL:-http://127.0.0.1:8080}"
USER_HOST="${USER_HOST:-dermahealth.fitdnu.id.vn}"
ADMIN_HOST="${ADMIN_HOST:-admin-dermahealth.fitdnu.id.vn}"
: "${ARTIFACT_DIR:?}" "${RELEASE_ID:?}" "${GIT_SHA:?}"

CURRENT="$BASE/current"
RELEASE="$BASE/release-$RELEASE_ID"
ALL_PORTALS=(user admin)
case "${PORTAL:-both}" in
  user) PORTALS=(user) ;;
  admin) PORTALS=(admin) ;;
  both) PORTALS=(user admin) ;;
  *) echo "ERROR: PORTAL must be user, admin or both" >&2; exit 1 ;;
esac

fail() { echo "ERROR: $*" >&2; return 1; }
host_of() { if [ "$1" = admin ]; then echo "$ADMIN_HOST"; else echo "$USER_HOST"; fi; }
has_meta() { grep -q "<meta name=\"app-portal\" content=\"$2\"" "$1"; }
fetch() { curl -fsS --max-time 10 --retry 2 -H "Host: $1" "$ORIGIN_URL$2" -o "$3"; }

# ---- preflight: nothing is changed until all of this passes
for portal in "${PORTALS[@]}"; do
  dir="$ARTIFACT_DIR/dist-$portal"
  [ -s "$dir/index.html" ] || fail "artifact has no $portal build"
  has_meta "$dir/index.html" "$portal" || fail "dist-$portal is not a $portal build"
  grep -q "\"portal\":\"$portal\"" "$dir/portal.json" || fail "dist-$portal/portal.json disagrees"
  grep -q "\"gitSha\":\"$GIT_SHA\"" "$dir/portal.json" || fail "dist-$portal was not built from $GIT_SHA"
done

mkdir -p "$BASE"
exec 9>"$BASE/.deploy.lock"
flock -w 60 9 || fail "another deployment holds the lock"

[ -L "$CURRENT" ] || fail "$CURRENT is not a symlink"
PREVIOUS="$(readlink -f "$CURRENT")"
# Rolling back to a release without both folders would take the sites down.
for portal in "${ALL_PORTALS[@]}"; do
  [ -s "$PREVIOUS/$portal/index.html" ] ||
    fail "current release has no $portal/ folder; run scripts/deploy/switch-to-portal-layout.sh once"
done
[ ! -e "$RELEASE" ] || fail "$RELEASE already exists"

echo "Previous release: $PREVIOUS"
echo "New release:      $RELEASE"

SWITCHED=0
TMP="$(mktemp -d)"

point_current_at() {
  ln -sfn "$1" "$BASE/.next-$RELEASE_ID"
  mv -Tf "$BASE/.next-$RELEASE_ID" "$CURRENT"
}
cleanup() {
  status=$?
  if [ "$status" -ne 0 ] && [ "$SWITCHED" -eq 1 ]; then
    echo "Deployment failed; rolling back to $PREVIOUS" >&2
    point_current_at "$PREVIOUS" && echo "Rollback completed" >&2
  fi
  rm -rf "$TMP"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for portal in "${ALL_PORTALS[@]}"; do
  mkdir -p "$RELEASE/$portal"
  if [[ " ${PORTALS[*]} " == *" $portal "* ]]; then
    cp -R "$ARTIFACT_DIR/dist-$portal/." "$RELEASE/$portal/"
  else
    cp -R "$PREVIOUS/$portal/." "$RELEASE/$portal/"
  fi
done
chmod -R u=rwX,go=rX "$RELEASE"

point_current_at "$RELEASE"
SWITCHED=1

# ---- prove each host now serves its own portal from this release
for portal in "${PORTALS[@]}"; do
  host="$(host_of "$portal")"
  echo "Checking $host ($portal)"

  fetch "$host" / "$TMP/index.html"
  cmp -s "$TMP/index.html" "$RELEASE/$portal/index.html" || fail "$host does not serve the new $portal build"
  has_meta "$TMP/index.html" "$portal" || fail "$host serves the wrong portal"

  fetch "$host" /portal.json "$TMP/portal.json"
  cmp -s "$TMP/portal.json" "$RELEASE/$portal/portal.json" || fail "$host serves a stale portal.json"

  entry="$(grep -oE '/assets/[A-Za-z0-9_.-]+\.js' "$TMP/index.html" | head -n 1)"
  [ -n "$entry" ] || fail "$host index.html has no entry script"
  fetch "$host" "$entry" "$TMP/entry.js"

  for path in /.env /.git/HEAD; do
    status="$(curl -sS --max-time 10 -H "Host: $host" -o /dev/null -w '%{http_code}' "$ORIGIN_URL$path")"
    [ "$status" = 404 ] || [ "$status" = 403 ] || fail "$host exposes $path (HTTP $status)"
  done

  # Informational only: a backend outage must not roll back a good frontend.
  api="$(curl -sS --max-time 10 -H "Host: $host" -o /dev/null -w '%{http_code}' "$ORIGIN_URL/api/v1/me" || true)"
  [ "$api" = 401 ] || echo "WARNING: $host /api/v1/me answered ${api:-nothing}, expected 401" >&2

  echo "PASS: $host"
done

SWITCHED=0
echo "Deployment successful (${PORTALS[*]}): $RELEASE ($GIT_SHA)"
