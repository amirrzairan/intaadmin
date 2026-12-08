#!/usr/bin/env bash
# ---------------------------------------------------------------
# استقرار همراه پیام روی دامنه اختصاصی
#   sudo bash scripts/deploy-domain.sh insta.amirrezasalehi.ir
#
# کارهایی که انجام می‌شود:
#   1) نصب/به‌روزرسانی برنامه (از طریق scripts/install.sh)
#   2) نصب و پیکربندی Nginx برای دامنه
#   3) صدور گواهی SSL خودکار با certbot (Let's Encrypt)
#   4) باز کردن پورت‌های 80/443 در فایروال
#   5) تنظیم .env برای دامنه (PUBLIC_URL، COOKIE_SECURE)
# ---------------------------------------------------------------
set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"

APP_DIR="${APP_DIR:-/opt/hamrah}"
PORT="${PORT:-3000}"

info() { printf "\033[1;34m▸ %s\033[0m\n" "$*"; }
ok()   { printf "\033[1;32m✓ %s\033[0m\n" "$*"; }
warn() { printf "\033[1;33m! %s\033[0m\n" "$*"; }
die()  { printf "\033[1;31m✗ %s\033[0m\n" "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "این اسکریپت باید با sudo اجرا شود."
[[ -n "$DOMAIN" ]] || die "دامنه را وارد کنید. مثال: sudo bash scripts/deploy-domain.sh insta.example.com"
[[ "$DOMAIN" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]] || die "قالب دامنه معتبر نیست: $DOMAIN"

# ---------------------------------------------------------------
# 1) بررسی DNS
# ---------------------------------------------------------------
info "بررسی DNS دامنه $DOMAIN"
SERVER_IP="$(curl -fsS --max-time 10 https://api.ipify.org 2>/dev/null || curl -fsS --max-time 10 https://ifconfig.me 2>/dev/null || echo '')"
DOMAIN_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')"

if [[ -z "$DOMAIN_IP" ]]; then
  die "دامنه $DOMAIN به هیچ IP‌ای resolve نمی‌شود. ابتدا رکورد A را در پنل DNS تنظیم کنید."
fi

info "IP دامنه:    $DOMAIN_IP"
[[ -n "$SERVER_IP" ]] && info "IP این سرور: $SERVER_IP"

if [[ -n "$SERVER_IP" && "$DOMAIN_IP" != "$SERVER_IP" ]]; then
  warn "دامنه به IP دیگری اشاره می‌کند. اگر این سرور پشت CDN/پروکسی است، ادامه بدهید."
  read -rp "ادامه می‌دهید؟ [y/N] " answer
  [[ "$answer" =~ ^[Yy]$ ]] || die "عملیات لغو شد."
fi
ok "DNS تأیید شد"

# ---------------------------------------------------------------
# 2) نصب برنامه
# ---------------------------------------------------------------
if [[ -f "$APP_DIR/server/index.js" ]]; then
  info "به‌روزرسانی نسخه موجود در $APP_DIR"
  ( cd "$APP_DIR" && bash scripts/install.sh )
else
  info "اجرای نصب اولیه"
  if [[ -f "./scripts/install.sh" ]]; then
    bash ./scripts/install.sh
  else
    die "فایل scripts/install.sh پیدا نشد. ابتدا مخزن را clone کنید."
  fi
fi

# ---------------------------------------------------------------
# 3) تنظیم .env برای دامنه
# ---------------------------------------------------------------
info "به‌روزرسانی تنظیمات دامنه در .env"
cd "$APP_DIR"

set_env() {
  local key="$1" value="$2"
  if grep -qE "^${key}=" .env 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${value}|" .env
  else
    echo "${key}=${value}" >> .env
  fi
}

set_env "PUBLIC_URL" "https://${DOMAIN}"
set_env "COOKIE_SECURE" "1"
set_env "HOST" "127.0.0.1"   # فقط از طریق Nginx در دسترس باشد
ok "فایل .env به‌روزرسانی شد"

# ---------------------------------------------------------------
# 4) نصب Nginx
# ---------------------------------------------------------------
if ! command -v nginx >/dev/null 2>&1; then
  info "نصب Nginx"
  apt-get update -qq
  apt-get install -y -qq nginx >/dev/null
fi
ok "Nginx موجود است"

info "نوشتن کانفیگ دامنه"
mkdir -p /var/www/html
sed "s|insta.amirrezasalehi.ir|${DOMAIN}|g; s|/opt/hamrah|${APP_DIR}|g; s|127.0.0.1:3000|127.0.0.1:${PORT}|g" \
  "$APP_DIR/deploy/nginx-domain.conf" > /etc/nginx/sites-available/hamrah

ln -sf /etc/nginx/sites-available/hamrah /etc/nginx/sites-enabled/hamrah
rm -f /etc/nginx/sites-enabled/default

nginx -t || die "کانفیگ Nginx معتبر نیست."
systemctl enable nginx >/dev/null 2>&1 || true
systemctl reload nginx || systemctl restart nginx
ok "Nginx پیکربندی و ری‌استارت شد"

# ---------------------------------------------------------------
# 5) فایروال
# ---------------------------------------------------------------
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi active; then
  info "باز کردن پورت‌ها در UFW"
  ufw allow 80/tcp >/dev/null 2>&1 || true
  ufw allow 443/tcp >/dev/null 2>&1 || true
  ok "پورت‌های 80 و 443 باز شدند"
fi

# ---------------------------------------------------------------
# 6) گواهی SSL
# ---------------------------------------------------------------
info "نصب certbot"
apt-get install -y -qq certbot python3-certbot-nginx >/dev/null 2>&1 || warn "نصب certbot ناموفق بود"

SSL_OK=0
if command -v certbot >/dev/null 2>&1; then
  if [[ -n "$EMAIL" ]]; then
    EMAIL_ARG=(-m "$EMAIL")
  else
    EMAIL_ARG=(--register-unsafely-without-email)
  fi

  info "صدور گواهی SSL برای $DOMAIN (این ممکن است ۳۰ ثانیه طول بکشد)"
  if certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos \
      "${EMAIL_ARG[@]}" --redirect --keep-until-expiring 2>&1 | tail -12; then
    SSL_OK=1
    ok "گواهی SSL نصب شد"
    systemctl reload nginx || true
  else
    warn "صدور گواهی خودکار انجام نشد. معمولاً به‌دلیل عدم دسترسی پورت 80 از اینترنت است."
    warn "می‌توانید بعداً دستی اجرا کنید: certbot --nginx -d $DOMAIN"
  fi

  # تمدید خودکار
  systemctl enable certbot.timer >/dev/null 2>&1 || true
else
  warn "certbot نصب نشد؛ سایت روی HTTP کار می‌کند."
fi

# ---------------------------------------------------------------
# 7) ری‌استارت سرویس و بررسی نهایی
# ---------------------------------------------------------------
info "ری‌استارت سرویس برنامه"
systemctl restart hamrah
sleep 3

info "بررسی سلامت سرویس داخلی"
HEALTH=0
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then HEALTH=1; break; fi
  sleep 1
done
[[ $HEALTH -eq 1 ]] || die "سرویس بالا نیامد. لاگ: journalctl -u hamrah -n 60 --no-pager"
ok "سرویس روی پورت ${PORT} سالم است"

info "بررسی دسترسی از طریق دامنه"
SCHEME="http"
[[ $SSL_OK -eq 1 ]] && SCHEME="https"
HTTP_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "${SCHEME}://${DOMAIN}/api/health" || echo 000)"

if [[ "$HTTP_CODE" == "200" ]]; then
  ok "دامنه پاسخ می‌دهد (${SCHEME}://${DOMAIN})"
else
  warn "دامنه کد $HTTP_CODE برگرداند. اگر پشت CDN هستید، تنظیمات DNS/پروکسی را بررسی کنید."
fi

cat <<EOF

\033[1;32m╔══════════════════════════════════════════════════════╗
║        همراه پیام روی دامنه شما مستقر شد 🎉          ║
╚══════════════════════════════════════════════════════╝\033[0m

  آدرس برنامه:     ${SCHEME}://${DOMAIN}
  مسیر نصب:        ${APP_DIR}
  فایل تنظیمات:    ${APP_DIR}/.env
  پایگاه داده:     ${APP_DIR}/data/hamrah.db
  کانفیگ Nginx:    /etc/nginx/sites-available/hamrah

  آدرس وبهوک کانال‌ها:
     ${SCHEME}://${DOMAIN}/webhook/{نوع-کانال}/{شناسه-کانال}

  مثال:
     تلگرام:   ${SCHEME}://${DOMAIN}/webhook/telegram/1
     واتساپ:   ${SCHEME}://${DOMAIN}/webhook/whatsapp/2

  دستورهای مدیریتی:
     systemctl status hamrah
     journalctl -u hamrah -f
     certbot certificates

  مرحله بعد:
   ۱. ${SCHEME}://${DOMAIN} را باز کنید و اولین حساب (مدیر کل) را بسازید.
   ۲. از منوی «کانال‌ها» پیام‌رسان‌ها را وصل کنید.
   ۳. در فایل .env مقدار HAMRAH_MOCK=0 را بگذارید و اجرا کنید:
        systemctl restart hamrah

EOF
