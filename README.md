# Mini cPanel PRO MAX + CyberPanel Safe Installer

Production-ready Mini cPanel for Ubuntu 24.04 LTS VPS.

## One-line install

```bash
curl -fsSL https://raw.githubusercontent.com/rickeyward17653-max/adsvtvn/main/install.sh -o /tmp/install.sh && chmod +x /tmp/install.sh && sudo bash /tmp/install.sh
```

Optional custom repo:

```bash
curl -fsSL https://raw.githubusercontent.com/rickeyward17653-max/adsvtvn/main/install.sh -o /tmp/install.sh && chmod +x /tmp/install.sh && sudo REPO_URL="https://github.com/rickeyward17653-max/adsvtvn.git" bash /tmp/install.sh
```

## URLs

- Mini cPanel: `http://IP-VPS`
- Mini cPanel direct: `http://IP-VPS:3000`
- CyberPanel: `https://IP-VPS:8090`

## Credentials

After install:

```bash
cat /opt/mini-cpanel/data/login-info.txt
```

## Update

```bash
cpanel-update
```

Update clones a fresh release and rsyncs code only. It preserves:

- `/opt/mini-cpanel/data`
- `/opt/mini-cpanel/sites`
- `/opt/mini-cpanel/backups`

## Health checks

```bash
cpanel-status
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1/health
journalctl -u mini-cpanel -n 120 --no-pager
```

## SSL note

Do not request Let's Encrypt for a bare IP. Use HTTP for IP access. Use a real domain with A record pointed to the VPS before adding trusted SSL. CyberPanel on `:8090` uses HTTPS and may show a self-signed warning when accessed by IP.
