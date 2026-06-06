#!/usr/bin/env bash
set -Eeuo pipefail
trap 'echo "[ERROR] line=$LINENO command=$BASH_COMMAND" >&2' ERR

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run as root: sudo bash install.sh" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
APP="/opt/mini-cpanel"
REPO_URL="${REPO_URL:-https://github.com/rickeyward17653-max/momnz.git}"
INSTALL_CYBERPANEL="${INSTALL_CYBERPANEL:-1}"
DOMAIN="${DOMAIN:-}"
IP="$(curl -fsS4 https://ifconfig.me 2>/dev/null || hostname -I | awk '{print $1}')"
STAMP="$(date +%Y%m%d-%H%M%S)"
SRC="$APP/releases/src-$STAMP"

log(){ echo -e "\n==> $*"; }
fail_journal(){ echo "Mini cPanel failed. Last logs:" >&2; journalctl -u mini-cpanel -n 120 --no-pager >&2 || true; exit 1; }

log "Install base packages"
apt-get update -y
apt-get install -y ca-certificates curl git gnupg lsb-release ufw nginx rsync openssl jq expect tar gzip software-properties-common

log "Install Node.js 20 from NodeSource, without Ubuntu npm package"
if ! command -v node >/dev/null 2>&1 || ! node -v | grep -q '^v20\.'; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
node -v
npm -v

log "Install Docker official packages with conflict recovery"
install_docker(){
  install -m 0755 -d /etc/apt/keyrings
  rm -f /etc/apt/keyrings/docker.gpg
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
}
if ! install_docker; then
  log "Docker conflict detected. Removing Ubuntu Docker/containerd packages and retrying"
  apt-get remove -y docker.io docker-doc docker-compose podman-docker containerd runc containerd.io docker-compose-plugin || true
  apt-get autoremove -y || true
  install_docker
fi
systemctl enable --now docker

log "Create persistent folders"
mkdir -p "$APP/releases" "$APP/data/logs" "$APP/data/sessions" "$APP/sites" "$APP/backups" "$APP/backend/public"
chmod 700 "$APP/data" || true

log "Create or preserve admin credentials"
if [[ ! -f "$APP/data/env" ]]; then
  ADMIN_USER="admin"
  ADMIN_PASS="$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 18)"
  SESSION_SECRET="$(openssl rand -base64 96 | tr -dc 'A-Za-z0-9' | head -c 64)"
  CYBERPANEL_PASS="$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 18)"
  cat > "$APP/data/env" <<EOF
ADMIN_USER=$ADMIN_USER
ADMIN_PASS=$ADMIN_PASS
SESSION_SECRET=$SESSION_SECRET
CYBERPANEL_PASS=$CYBERPANEL_PASS
EOF
  chmod 600 "$APP/data/env"
else
  # shellcheck disable=SC1091
  source "$APP/data/env"
  ADMIN_USER="${ADMIN_USER:-admin}"
  ADMIN_PASS="${ADMIN_PASS:-unknown-existing-password}"
  CYBERPANEL_PASS="${CYBERPANEL_PASS:-unknown}"
fi

log "Clone repository into release folder"
rm -rf "$SRC"
git clone --depth 1 "$REPO_URL" "$SRC"

log "Sync application files without deleting data/sites/backups"
rsync -a "$SRC/backend/" "$APP/backend/"
rsync -a "$SRC/frontend/" "$APP/frontend/"
rsync -a "$SRC/scripts/" "$APP/scripts/"
rsync -a "$SRC/systemd/" "$APP/systemd/"
rsync -a "$SRC/docker-compose.yml" "$APP/docker-compose.yml" 2>/dev/null || true
chmod +x "$APP/scripts/"* || true

log "Install backend dependencies"
cd "$APP/backend"
if [[ -f package-lock.json ]]; then npm ci --omit=dev; else npm install --omit=dev; fi

log "Build frontend and copy dist to backend/public"
cd "$APP/frontend"
if [[ -f package-lock.json ]]; then npm ci; else npm install; fi
npm run build
rm -rf "$APP/backend/public"
mkdir -p "$APP/backend/public"
rsync -a "$APP/frontend/dist/" "$APP/backend/public/"
test -f "$APP/backend/public/index.html"

log "Install scripts and systemd"
ln -sf "$APP/scripts/cpanel-update" /usr/local/bin/cpanel-update
ln -sf "$APP/scripts/cpanel-backup" /usr/local/bin/cpanel-backup
ln -sf "$APP/scripts/cpanel-status" /usr/local/bin/cpanel-status
ln -sf "$APP/scripts/cpanel-clean" /usr/local/bin/cpanel-clean
ln -sf "$APP/systemd/mini-cpanel.service" /etc/systemd/system/mini-cpanel.service
systemctl daemon-reload
systemctl enable mini-cpanel

log "Configure nginx reverse proxy"
rm -f /etc/nginx/sites-enabled/default /etc/nginx/sites-available/default
cat > /etc/nginx/sites-available/mini-cpanel <<'EOF'
server {
    listen 80 default_server;
    server_name _;

    client_max_body_size 100m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300;
    }
}
EOF
ln -sf /etc/nginx/sites-available/mini-cpanel /etc/nginx/sites-enabled/mini-cpanel
nginx -t
systemctl enable --now nginx
systemctl restart nginx

log "Configure firewall safely"
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 3000/tcp
ufw allow 8090/tcp
ufw --force enable

log "Start Mini cPanel"
systemctl restart mini-cpanel
sleep 4
systemctl is-active --quiet mini-cpanel || fail_journal
curl -fsS http://127.0.0.1:3000/health >/dev/null || fail_journal
curl -fsS http://127.0.0.1/health >/dev/null || fail_journal

log "Install CyberPanel safely, Mini cPanel will continue even if CyberPanel fails"
if [[ "$INSTALL_CYBERPANEL" == "1" ]]; then
  bash "$APP/scripts/cyberpanel-install-safe" || echo "[WARN] CyberPanel install failed. See $APP/data/logs/cyberpanel-install.log"
fi

log "Write login-info.txt"
CYBER_STATUS="not installed or failed"
if systemctl is-active --quiet lscpd 2>/dev/null; then CYBER_STATUS="running"; fi
cat > "$APP/data/login-info.txt" <<EOF
Mini cPanel
===========
URL 1: http://$IP
URL 2: http://$IP:3000
Username: $ADMIN_USER
Password: $ADMIN_PASS

CyberPanel
==========
URL: https://$IP:8090
Status: $CYBER_STATUS
Username: admin
Password: ${CYBERPANEL_PASS:-see reset command below}
Reset password command:
  adminPass YOUR_NEW_PASSWORD

Service / log commands
======================
systemctl status mini-cpanel --no-pager
journalctl -u mini-cpanel -n 120 --no-pager
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1/health
cpanel-status
cpanel-backup
cpanel-update

Paths
=====
App: $APP
Data: $APP/data
Sites: $APP/sites
Backups: $APP/backups

Security note
=============
This file contains credentials. Keep it private:
  chmod 600 $APP/data/login-info.txt
EOF
chmod 600 "$APP/data/login-info.txt"

log "Final port check"
ss -tulnp | grep -E ':(80|3000|8090)\b' || true
cat "$APP/data/login-info.txt"
( sleep 30 && rm -f "$APP/data/login-info.txt" ) >/dev/null 2>&1 &
echo "DONE - login-info.txt will be deleted in 30 seconds"
