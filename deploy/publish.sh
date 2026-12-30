#!/usr/bin/env bash
# Deploy NEXARA to the CSSLTD web host: code -> /opt/nexara, systemd service, nginx vhost.
set -euo pipefail
HOST=${HOST:-root@188.245.246.208}
KEY=${KEY:-$HOME/.ssh/id_ed25519_rtvslawenia}
DIR=$(cd "$(dirname "$0")/.." && pwd)

rsync -az --delete -e "ssh -i $KEY" --exclude node_modules --exclude data --exclude .git --exclude art/raw --exclude art/jobs --exclude audio/raw --exclude audio/jobs --exclude promo/work "$DIR/" "$HOST:/opt/nexara/"
ssh -i "$KEY" "$HOST" bash -s <<'EOF'
set -euo pipefail
id nexara >/dev/null 2>&1 || useradd --system --home /opt/nexara --shell /usr/sbin/nologin nexara
cd /opt/nexara
npm ci --omit=dev --no-audit --no-fund --silent
mkdir -p data && chown -R nexara:nexara data
cp deploy/nexara.service /etc/systemd/system/nexara.service
systemctl daemon-reload
systemctl enable --now nexara >/dev/null 2>&1
systemctl restart nexara
if [ -f /etc/letsencrypt/live/nexara.cssltd.ai/fullchain.pem ]; then
  cp deploy/nginx.conf /etc/nginx/sites-available/nexara.cssltd.ai
  ln -sf /etc/nginx/sites-available/nexara.cssltd.ai /etc/nginx/sites-enabled/nexara.cssltd.ai
  nginx -t
  systemctl reload nginx
fi
sleep 2
curl -fsS http://127.0.0.1:8130/api/health
EOF
