#!/usr/bin/env bash
# Builds the game and copies it to a static host over SSH.
# DEPLOY_HOST=user@host DEPLOY_PORT=22 DEPLOY_DIR=/var/www/site tools/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DEPLOY_HOST:?set DEPLOY_HOST}" "${DEPLOY_DIR:?set DEPLOY_DIR}"
npm run build
# Assets and icons go up before index.html, so a visitor never gets a page that points at missing files.
tar -C dist -czf - . | ssh -p "${DEPLOY_PORT:-22}" "$DEPLOY_HOST" "set -e; t=\$(mktemp -d); tar -xzf - -C \"\$t\"; test -s \"\$t/index.html\"; mkdir -p '$DEPLOY_DIR/assets'; cp \"\$t\"/assets/* '$DEPLOY_DIR/assets/'; find \"\$t\" -maxdepth 1 -type f ! -name index.html -exec cp -t '$DEPLOY_DIR' {} +; cp \"\$t/index.html\" '$DEPLOY_DIR/index.html'; chmod -R u=rwX,go=rX '$DEPLOY_DIR'; find '$DEPLOY_DIR/assets' -name 'index-*' -mtime +7 -delete; rm -rf \"\$t\""
echo "deployed to $DEPLOY_HOST:$DEPLOY_DIR"
