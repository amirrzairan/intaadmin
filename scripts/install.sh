#!/usr/bin/env bash
# ---------------------------------------------------------------
# نصب‌کننده همراه پیام روی اوبونتو / دبیان (تک‌دستوری)
#   sudo bash scripts/install.sh
# پیش‌نیاز: اوبونتو 20.04+ یا دبیان 11+ با دسترسی root
# ---------------------------------------------------------------
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/hamrah}"
APP_USER="${APP_USER:-hamrah}"
REPO_URL="${REPO_URL:-https://github.com/amirrzairan/intaadmin.git}"
BRANCH="${BRANCH:-arena/df68aef6-intaadmin}"
SERVICE="hamrah"

info()  { printf "\033[1;34m▸ %s\033[0m\n" "$*"; }
ok()    { printf "\033[1;32m✓ %s\033[0m\n" "$*"; }
warn()  { printf "\033[1;33m! %s\033[0m\n" "$*"; }
die()   { printf "\033[1;31m✗ %s\033[0m\n" "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "این اسکریپت باید با sudo اجرا شود."

info "بررسی پیش‌نیازها"
command -v curl >/dev/null || die "curl نصب نیست: apt install -y curl"

# ---------- Node.js 22 ----------
NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
fi

if [[ "$NODE_MAJOR" -lt 20 ]]; then
  info "نصب Node.js 22 از مخزن NodeSource"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
else
  ok "Node.js $(node -v) موجود است"
fi

info "نصب ابزارهای لازم (git، build tools)"
apt-get update -qq
apt-get install -y -qq git build-essential ca-certificates >/dev/null

# ---------- کاربر سرویس ----------
if ! id "$APP_USER" >/dev/null 2>&1; then
  info "ساخت کاربر سیستمی $APP_USER"
  useradd --system --create-home --shell /usr/sbin/nologin "$APP_USER"
fi

# ---------- دریافت کد ----------
if [[ -d "$APP_DIR/.git" ]]; then
  info "به‌روزرسانی کد موجود در $APP_DIR"
  git -C "$APP_DIR" fetch --all --quiet
  git -C "$APP_DIR" checkout "$BRANCH" --quiet
  git -C "$APP_DIR" pull --ff-only --quiet origin "$BRANCH" || warn "به‌روزرسانی خودکار انجام نشد؛ ادامه با نسخه فعلی"
else
  [[ -d "$APP_DIR" ]] && [[ -n "$(ls -A "$APP_DIR" 2>/dev/null)" ]] && die "$APP_DIR خالی نیست. آن را خالی کنید یا APP_DIR دیگری بدهید."
  info "دریافت کد از $REPO_URL"
  git clone --branch "$BRANCH" --depth 1 "$REPO_URL" "$APP_DIR"
fi

cd "$APP_DIR"

# ---------- فایل محیطی ----------
if [[ ! -f .env ]]; then
  info "ساخت فایل .env با کلیدهای تصادفی"
  JWT="$(openssl rand -hex 32)"
  CRED="$(openssl rand -hex 32)"
  cp .env.example .env
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$JWT|" .env
  sed -i "s|^CREDENTIAL_KEY=.*|CREDENTIAL_KEY=$CRED|" .env
  sed -i "s|^PORT=.*|PORT=3000|" .env
  ok "فایل .env ساخته شد"
else
  ok "فایل .env از قبل موجود است (دست نخورد)"
fi

# ---------- نصب وابستگی‌ها ----------
info "نصب وابستگی‌های بک‌اند"
npm install --omit=dev --no-audit --no-fund

info "ساخت رابط کاربری"
npm --prefix web install --no-audit --no-fund
npm --prefix web run build

# ---------- دسترسی‌ها ----------
mkdir -p data
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
chmod 750 "$APP_DIR/data"

# ---------- سرویس systemd ----------
info "نصب سرویس systemd"
install -m 644 deploy/hamrah.service "/etc/systemd/system/$SERVICE.service"
sed -i "s|/opt/hamrah|$APP_DIR|g" "/etc/systemd/system/$SERVICE.service"
sed -i "s|User=hamrah|User=$APP_USER|" "/etc/systemd/system/$SERVICE.service"
sed -i "s|Group=hamrah|Group=$APP_USER|" "/etc/systemd/system/$SERVICE.service"

systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null
systemctl restart "$SERVICE"

# ---------- بررسی سلامت ----------
info "بررسی سلامت سرویس"
sleep 3
PORT_IN_ENV="$(grep -E '^PORT=' .env | cut -d= -f2 | tr -d '[:space:]')"
PORT_IN_ENV="${PORT_IN_ENV:-3000}"
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT_IN_ENV}/api/health" >/dev/null 2>&1; then
    ok "سرویس بالا آمد"
    break
  fi
  sleep 1
  [[ $i -eq 20 ]] && die "سرویس بالا نیامد. لاگ: journalctl -u $SERVICE -n 50 --no-pager"
done

IP="$(hostname -I | awk '{print $1}')"
cat <<EOF

\033[1;32m╔══════════════════════════════════════════════╗
║      همراه پیام با موفقیت نصب شد 🎉          ║
╚══════════════════════════════════════════════╝\033[0m

  آدرس:            http://${IP}:${PORT_IN_ENV}
  مسیر نصب:        ${APP_DIR}
  فایل تنظیمات:    ${APP_DIR}/.env
  پایگاه داده:     ${APP_DIR}/data/hamrah.db

  دستورهای مدیریتی:
    systemctl status ${SERVICE}       # وضعیت سرویس
    systemctl restart ${SERVICE}      # راه‌اندازی مجدد
    journalctl -u ${SERVICE} -f       # مشاهده زنده لاگ‌ها

  نکته‌ها:
   • اولین حسابی که می‌سازید، مدیر این نصب (و کل پلتفرم) است.
   • برای اتصال به دامنه و HTTPS از راهنمای docs/DEPLOY.md استفاده کنید.
   • برای تست بدون ارسال واقعی پیام، در .env مقدار HAMRAH_MOCK=1 بگذارید.

EOF
