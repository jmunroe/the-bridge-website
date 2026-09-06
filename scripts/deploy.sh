#!/usr/bin/env bash
#
# Build and publish the static site to the DigitalOcean droplet.
#
#   ./scripts/deploy.sh            # build, then rsync to the server
#   ./scripts/deploy.sh --dry-run  # show what rsync would change
#
# The site is served from a directory that is NOT the old WordPress root, so
# the two can coexist during cutover and WordPress can be rolled back to
# instantly by pointing the vhost back at /var/www/html.
set -euo pipefail

HOST="${BRIDGE_WEB_HOST:-bridge-web}"
REMOTE_DIR="${BRIDGE_WEB_DIR:-/var/www/thebridgehuntsville}"
DRY=""
[[ "${1:-}" == "--dry-run" ]] && DRY="--dry-run"

cd "$(dirname "$0")/.."

echo "==> Building"
npm run build

if [[ ! -f dist/index.html ]]; then
  echo "!! dist/index.html missing — refusing to deploy an empty build" >&2
  exit 1
fi

echo "==> Checking free space on ${HOST}"
avail=$(ssh "$HOST" "df --output=avail -BM / | tail -1 | tr -dc '0-9'")
if (( avail < 500 )); then
  echo "!! Only ${avail} MB free on ${HOST}; aborting. See PLAN.md 'Disk'." >&2
  exit 1
fi
echo "    ${avail} MB free"

echo "==> Syncing to ${HOST}:${REMOTE_DIR}"
# --delete keeps the server a mirror of dist/, so removed pages actually go
# away. rsync writes to a temp dir and moves files into place, so a partial
# transfer never serves a half-built site.
rsync -az --delete $DRY \
  --delay-updates \
  --human-readable \
  --rsync-path="sudo rsync" \
  --chown=www-data:www-data \
  dist/ "${HOST}:${REMOTE_DIR}/"

if [[ -z "$DRY" ]]; then
  echo "==> Verifying"
  code=$(curl -sS -o /dev/null -w '%{http_code}' https://thebridgehuntsville.ca/)
  echo "    https://thebridgehuntsville.ca/ -> HTTP ${code}"
  [[ "$code" == "200" ]] || { echo "!! site is not returning 200" >&2; exit 1; }
fi

echo "==> Done"
