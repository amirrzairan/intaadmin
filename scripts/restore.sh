#!/usr/bin/env bash
# ---------------------------------------------------------------
# بازیابی دیتابیس از یک فایل بکاپ
#
#   sudo bash scripts/restore.sh /opt/hamrah/data/backups/pre-wipe-....db
#   sudo bash scripts/restore.sh --list        # نمایش بکاپ‌های موجود
#
# پیش از جایگزینی، از دیتابیس فعلی هم یک بکاپ ایمنی گرفته می‌شود.
# ---------------------------------------------------------------
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/hamrah}"
SERVICE="${SERVICE:-hamrah}"

info() { printf "\033[1;34m▸ %s\033[0m\n" "$*"; }
ok()   { printf "\033[1;32m✓ %s\033[0m\n" "$*"; }
die()  { printf "\033[1;31m✗ %s\033[0m\n" "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "این اسکریپت باید با sudo اجرا شود."

DB="$APP_DIR/data/hamrah.db"
BACKUP_DIR="$APP_DIR/data/backups"

if [[ "${1:-}" == "--list" || -z "${1:-}" ]]; then
  info "بکاپ‌های موجود در $BACKUP_DIR:"
  if [[ -d "$BACKUP_DIR" ]]; then
    ls -1t "$BACKUP_DIR"/*.db 2>/dev/null | head -20 | while read -r f; do
      printf "  %-58s %s\n" "$(basename "$f")" "$(du -h "$f" | cut -f1)"
    done
    [[ -z "$(ls -A "$BACKUP_DIR"/*.db 2>/dev/null)" ]] && echo "  (هیچ بکاپی یافت نشد)"
  else
    echo "  (پوشه بکاپ وجود ندارد)"
  fi
  [[ -z "${1:-}" ]] && { echo; echo "استفاده: sudo bash $0 <path-to-backup.db>"; }
  exit 0
fi

SRC="$1"
[[ -f "$SRC" ]] || die "فایل بکاپ پیدا نشد: $SRC"

info "اعتبارسنجی فایل بکاپ"
command -v sqlite3 >/dev/null 2>&1 || apt-get install -y -qq sqlite3 >/dev/null
sqlite3 "$SRC" "PRAGMA integrity_check;" | grep -q "^ok$" || die "فایل بکاپ سالم نیست (integrity_check ناموفق)."

USERS="$(sqlite3 "$SRC" 'SELECT COUNT(*) FROM users;' 2>/dev/null || echo 0)"
ORGS="$(sqlite3 "$SRC" 'SELECT COUNT(*) FROM orgs;' 2>/dev/null || echo 0)"
MSGS="$(sqlite3 "$SRC" 'SELECT COUNT(*) FROM messages;' 2>/dev/null || echo 0)"
ok "بکاپ سالم است — $USERS کاربر، $ORGS سازمان، $MSGS پیام"

info "بکاپ ایمنی از وضعیت فعلی"
mkdir -p "$BACKUP_DIR"
SAFETY="$BACKUP_DIR/pre-restore-$(date +%Y%m%d-%H%M%S).db"
if [[ -f "$DB" ]]; then
  sqlite3 "$DB" ".backup '$SAFETY'"
  chmod 600 "$SAFETY"
  ok "وضعیت فعلی ذخیره شد: $SAFETY"
fi

info "توقف سرویس"
systemctl stop "$SERVICE" 2>/dev/null || true

info "جایگزینی دیتابیس"
cp "$DB" "$DB.replaced-$(date +%Y%m%d-%H%M%S)" 2>/dev/null || true
rm -f "$DB-wal" "$DB-shm"
cp "$SRC" "$DB"
chown --reference="$APP_DIR/data" "$DB" 2>/dev/null || chown "$(stat -c '%U:%G' "$APP_DIR/data")" "$DB"
chmod 640 "$DB"

info "راه‌اندازی مجدد سرویس"
systemctl start "$SERVICE" 2>/dev/null || die "سرویس اجرا نشد: systemctl status $SERVICE"
sleep 2

PORT_VAL="$(grep -E '^PORT=' "$APP_DIR/.env" 2>/dev/null | cut -d= -f2 | tr -d '[:space:]')"
PORT_VAL="${PORT_VAL:-3000}"
if curl -fsS "http://127.0.0.1:$PORT_VAL/api/health" >/dev/null 2>&1; then
  ok "سرویس سالم است"
  echo
  echo "بازیابی با موفقیت انجام شد. با حساب قبلی وارد شوید."
else
  die "سرویس پاسخ نداد. برای بازگشت: sudo bash $0 $SAFETY"
fi
