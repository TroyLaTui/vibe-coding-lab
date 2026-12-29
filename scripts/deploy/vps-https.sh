#!/usr/bin/env bash
# Runs on the VPS, copied there by the "VPS HTTPS" workflow: bash <file> <domain> <checkout path>.
# Adds one nginx site for this app, gets a Let's Encrypt certificate for it with certbot and tells
# the backend about the extra proxy hop. Every other nginx site is left as it is.
set -euo pipefail
exec </dev/null
domain=$1 app_dir=$2
marker="# Managed by vibe-coding-lab scripts/deploy/vps-https.sh"
site=/etc/nginx/sites-available/sun-academy.conf
link=/etc/nginx/sites-enabled/sun-academy.conf

[[ $domain =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || { echo "Not a domain name: $domain"; exit 1; }
resolved=$(getent ahostsv4 "$domain" | awk 'NR==1{print $1}')
hostname -I | tr ' ' '\n' | grep -qx "$resolved" || { echo "$domain points to ${resolved:-nothing}, not to this server. Stopping."; exit 1; }
if [ -e "$site" ] && ! grep -qF "$marker" "$site"; then echo "$site exists and was not written by this script. Stopping."; exit 1; fi
if grep -lsE "server_name[^;]*[[:space:]]$domain[[:space:];]" /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*.conf | grep -vx "$link" | grep -q .; then
  echo "Another nginx site already serves $domain. Stopping."; exit 1
fi
command -v certbot >/dev/null || { echo "certbot is not installed. Stopping."; exit 1; }

echo "== nginx site for $domain"
cat > "$site" <<NGINX
$marker
server {
    listen 80;
    listen [::]:80;
    server_name $domain;
    client_max_body_size 5m;

    location / {
        proxy_pass http://127.0.0.1:5003;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINX
ln -sf "$site" "$link"
if ! nginx -t 2>&1; then
  rm -f "$link"; echo "nginx rejected the new site, so it was removed again."; exit 1
fi
systemctl reload nginx

echo "== certificate"
account=()
ls /etc/letsencrypt/accounts/*/directory/* >/dev/null 2>&1 || account=(--register-unsafely-without-email)
certbot --nginx -d "$domain" --non-interactive --agree-tos --redirect --keep-until-expiring "${account[@]}" 2>&1 | grep -vE '^\s*$' | tail -8

echo "== backend behind two proxies"
cd "$app_dir"
if grep -qE '^TRUST_PROXY_HOPS=' .env; then sed -i 's/^TRUST_PROXY_HOPS=.*/TRUST_PROXY_HOPS=2/' .env; else echo 'TRUST_PROXY_HOPS=2' >> .env; fi
docker compose up -d backend 2>&1 | tail -2

echo "== check"
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "https://$domain/api/tenses" || true)
  [ "$code" = 401 ] && break; sleep 3
done
echo "https://$domain/api/tenses: HTTP $code (401 means the app answers over HTTPS)"
[ "$code" = 401 ]
