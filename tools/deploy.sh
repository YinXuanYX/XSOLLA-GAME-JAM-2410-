#!/usr/bin/env bash
# Builds the game and copies it to a static host over SSH.
# DEPLOY_HOST=user@host DEPLOY_PORT=22 DEPLOY_DIR=/var/www/site tools/deploy.sh
# With RACE_DIR=/opt/soar-race it also updates the race server there. See server/README.md for the one-time setup.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DEPLOY_HOST:?set DEPLOY_HOST}" "${DEPLOY_DIR:?set DEPLOY_DIR}"
npm run build
if [ -n "${RACE_DIR:-}" ]; then
  # The server goes first, so a new page never talks to an old one. The old copy runs until the new one is complete.
  # Google's keys stay out: this folder can be read by everyone on the host.
  tar --exclude=server/google.json -czf - server src package.json package-lock.json | ssh -p "${DEPLOY_PORT:-22}" "$DEPLOY_HOST" "set -e; d='$RACE_DIR'; rm -rf \"\$d.new\"; mkdir -p \"\$d.new\"; tar -xzf - -C \"\$d.new\"; cd \"\$d.new\"; npm ci --omit=dev --no-audit --no-fund --silent; chmod -R u=rwX,go=rX .; cd /; rm -rf \"\$d.old\"; if [ -e \"\$d\" ]; then mv \"\$d\" \"\$d.old\"; fi; mv \"\$d.new\" \"\$d\"; systemctl restart '${RACE_UNIT:-soar-race}'; for i in \$(seq 40); do if curl -fsS 'http://127.0.0.1:${RACE_PORT:-8787}/race/health'; then echo; exit 0; fi; sleep 1; done; echo 'the new race server does not answer, going back to the last one' >&2; if [ -e \"\$d.old\" ]; then rm -rf \"\$d.bad\"; mv \"\$d\" \"\$d.bad\"; mv \"\$d.old\" \"\$d\"; systemctl restart '${RACE_UNIT:-soar-race}'; fi; exit 1"
  echo "race server updated in $DEPLOY_HOST:$RACE_DIR"
fi
# Everything else goes up before index.html, so a visitor never gets a page that points at missing files.
tar -C dist -czf - . | ssh -p "${DEPLOY_PORT:-22}" "$DEPLOY_HOST" "set -e; t=\$(mktemp -d); tar -xzf - -C \"\$t\"; test -s \"\$t/index.html\"; mkdir -p '$DEPLOY_DIR'; mv \"\$t/index.html\" \"\$t.html\"; cp -r \"\$t\"/. '$DEPLOY_DIR/'; mv \"\$t.html\" '$DEPLOY_DIR/index.html'; chmod -R u=rwX,go=rX '$DEPLOY_DIR'; find '$DEPLOY_DIR/assets' \( -name 'index-*' -o -name 'maker-*' \) -mtime +7 -delete; rm -rf \"\$t\""
echo "deployed to $DEPLOY_HOST:$DEPLOY_DIR"
