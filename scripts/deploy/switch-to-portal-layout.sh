#!/usr/bin/env bash
# ONE-TIME server step: make nginx serve each host from its own folder.
# What visitors see does not change: both folders start as copies of the running release.
#
#   bash switch-to-portal-layout.sh            # dry run: shows the nginx change, writes nothing
#   bash switch-to-portal-layout.sh --apply
set -Eeuo pipefail
umask 022

BASE="${BASE:-/workspace/dermahealth/releases/frontend}"
NGINX_PREFIX="${NGINX_PREFIX:-/workspace/dermahealth/infrastructure/nginx/}"
NGINX_BIN="${NGINX_BIN:-/workspace/.micromamba/envs/derma-nginx/sbin/nginx}"
ORIGIN_URL="${ORIGIN_URL:-http://127.0.0.1:8080}"
USER_HOST="${USER_HOST:-dermahealth.fitdnu.id.vn}"
ADMIN_HOST="${ADMIN_HOST:-admin-dermahealth.fitdnu.id.vn}"
CONF="${NGINX_PREFIX%/}/conf/nginx.conf"
APPLY=0
[ "${1:-}" = "--apply" ] && APPLY=1

fail() { echo "ERROR: $*" >&2; exit 1; }
nginx_do() { "$NGINX_BIN" -p "$NGINX_PREFIX" -c conf/nginx.conf "$@"; }

[ -L "$BASE/current" ] || fail "$BASE/current is not a symlink"
[ -s "$CONF" ] || fail "no nginx config at $CONF"
CURRENT_RELEASE="$(readlink -f "$BASE/current")"

if grep -q 'portal_dir' "$CONF"; then
  echo "nginx already selects a folder per host; nothing to change."
  exit 0
fi

OLD_ROOT="root $BASE/current;"
[ "$(grep -cF "$OLD_ROOT" "$CONF")" = 1 ] || fail "expected exactly one line '$OLD_ROOT' in $CONF"

NEW_CONF="$(mktemp)"
trap 'rm -f "$NEW_CONF"' EXIT
# The map goes right after "http {", and the single root line gains the per-host folder.
awk -v admin="$ADMIN_HOST" -v old="$OLD_ROOT" -v new="root $BASE/current/\$portal_dir;" '
  { at = index($0, old); if (at) $0 = substr($0, 1, at - 1) new substr($0, at + length(old)) }
  { print }
  /^[[:space:]]*http[[:space:]]*\{/ && !done {
    print "    map $host $portal_dir {"
    print "        default user;"
    print "        " admin " admin;"
    print "    }"
    done = 1
  }
  END { if (!done) exit 1 }
' "$CONF" >"$NEW_CONF" || fail "could not find the http block in $CONF"

echo "nginx change:"
diff -u "$CONF" "$NEW_CONF" || true

if [ "$APPLY" -ne 1 ]; then
  echo
  echo "Dry run: nothing was changed. Re-run with --apply."
  exit 0
fi

# 1. Give the running release both folders (as a new release, so the old one stays untouched).
if [ ! -s "$CURRENT_RELEASE/user/index.html" ] || [ ! -s "$CURRENT_RELEASE/admin/index.html" ]; then
  LAYOUT="$BASE/release-layout-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$LAYOUT"
  cp -R "$CURRENT_RELEASE/." "$LAYOUT/"
  for portal in user admin; do
    mkdir -p "$LAYOUT/$portal"
    cp -R "$CURRENT_RELEASE/." "$LAYOUT/$portal/"
  done
  chmod -R u=rwX,go=rX "$LAYOUT"
  ln -sfn "$LAYOUT" "$BASE/.next-layout"
  mv -Tf "$BASE/.next-layout" "$BASE/current"
  echo "Current release is now $LAYOUT"
fi

# 2. Switch nginx, restoring the old file if anything is wrong.
BACKUP="$CONF.before-portals-$(date +%Y%m%d-%H%M%S)"
cp -p "$CONF" "$BACKUP"
restore() {
  echo "Restoring $BACKUP" >&2
  cp -p "$BACKUP" "$CONF"
  nginx_do -s reload || true
}
cat "$NEW_CONF" >"$CONF"
nginx_do -t || { restore; fail "nginx rejected the new config"; }
nginx_do -s reload || { restore; fail "nginx reload failed"; }
sleep 2

for host in "$USER_HOST" "$ADMIN_HOST"; do
  status="$(curl -sS --max-time 10 -H "Host: $host" -o /dev/null -w '%{http_code}' "$ORIGIN_URL/" || true)"
  [ "$status" = 200 ] || { restore; fail "$host answered ${status:-nothing} after the change"; }
  echo "OK: $host"
done

echo
echo "Done. To undo:  cp -p '$BACKUP' '$CONF' && '$NGINX_BIN' -p '$NGINX_PREFIX' -c conf/nginx.conf -s reload"
