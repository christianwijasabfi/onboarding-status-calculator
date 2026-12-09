#!/usr/bin/env bash
# Build the static app and either upload dist to Hostinger over FTP/FTPS
# or write onboarding-status-calculator-dist.zip for hPanel File Manager.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

ZIP=0
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --zip) ZIP=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help)
      cat <<'USAGE'
Usage: scripts/deploy-hostinger.sh [--zip] [--dry-run]

  (default)  npm ci, test, build, then lftp mirror -R --delete to Hostinger
  --zip      same build, then zip dist/ contents for File Manager upload
  --dry-run  still build; lftp uses --dry-run (no remote deletes/uploads)

Credentials: environment, or .env.hostinger (gitignored). If the password is
unset, the script prompts (input is hidden). The password is never echoed
and is not written back to disk.
USAGE
      exit 0
      ;;
    *)
      echo "Unknown argument: $arg" >&2
      exit 1
      ;;
  esac
done

if [[ -f "$ROOT/.env.hostinger" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env.hostinger"
  set +a
fi

echo "==> npm ci"
npm ci
echo "==> npm test"
npm test
echo "==> npm run build"
npm run build

if [[ "$ZIP" -eq 1 ]]; then
  ZIP_PATH="$ROOT/onboarding-status-calculator-dist.zip"
  rm -f "$ZIP_PATH"
  (cd "$ROOT/dist" && zip -r "$ZIP_PATH" .)
  echo "Wrote $ZIP_PATH"
  echo "In hPanel File Manager, open the target folder (public_html or public_html/calculator),"
  echo "upload the zip, and extract it there so .htaccess sits next to index.html."
  exit 0
fi

if ! command -v lftp >/dev/null 2>&1; then
  echo "lftp is not installed. On macOS: brew install lftp" >&2
  exit 1
fi

HOST="${HOSTINGER_FTP_HOST:-}"
USER="${HOSTINGER_FTP_USER:-}"
REMOTE_DIR="${HOSTINGER_REMOTE_DIR:-public_html}"
PORT="${HOSTINGER_FTP_PORT:-21}"
SSL="${HOSTINGER_FTP_SSL:-1}"

if [[ -z "$HOST" ]]; then
  printf "FTP host (e.g. ftp.yourdomain.com): "
  read -r HOST
fi
if [[ -z "$USER" ]]; then
  printf "FTP user: "
  read -r USER
fi
PASSWORD="${HOSTINGER_FTP_PASSWORD:-}"
if [[ -z "$PASSWORD" ]]; then
  printf "FTP password: "
  read -r -s PASSWORD
  printf "\n" >&2
fi

LFTP_OPEN="ftp://${HOST}:${PORT}"
SSL_CMDS=""
if [[ "$SSL" != "0" ]]; then
  SSL_CMDS=$'set ftp:ssl-force true\nset ftp:ssl-protect-data true\nset ssl:verify-certificate no'
fi

MIRROR_FLAGS="-R --delete --verbose"
if [[ "$DRY_RUN" -eq 1 ]]; then
  MIRROR_FLAGS="$MIRROR_FLAGS --dry-run"
  echo "==> lftp dry-run (nothing will be changed on the server)"
else
  echo "==> lftp mirror to ${HOST}:${PORT} ${REMOTE_DIR}"
fi

# Password is passed to lftp via a here-doc, not argv, and is not printed.
lftp -u "${USER},${PASSWORD}" "${LFTP_OPEN}" <<EOF
${SSL_CMDS}
mirror ${MIRROR_FLAGS} dist ${REMOTE_DIR}
quit
EOF

echo "Done. Verify headers:"
echo "  curl -sI https://YOUR_DOMAIN/ | grep -i cross-origin"
echo "  curl -sI https://YOUR_DOMAIN/assets/ | head"
