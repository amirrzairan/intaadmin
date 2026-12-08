#!/usr/bin/env bash
# ---------------------------------------------------------------
# پاکسازی کامل همه داده‌ها از خط فرمان
#
#   sudo bash scripts/wipe.sh                # پاکسازی با بکاپ خودکار
#   sudo bash scripts/wipe.sh --no-backup    # بدون بکاپ (خطرناک)
#   sudo bash scripts/wipe.sh --yes          # بدون پرسش تعاملی
#
# این اسکریپت سرویس را متوقف می‌کند، از دیتابیس بکاپ می‌گیرد،
# همه جدول‌ها را خالی می‌کند و سرویس را دوباره راه می‌اندازد.
# ---------------------------------------------------------------
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/hamrah}"
SERVICE="${SERVICE:-hamrah}"
NO_BACKUP=0
ASSUME_YES=0

for arg in "$@"; do
  case "$arg" in
    --no-backup) NO_BACKUP=1 ;;
    --yes|-y)    ASSUME_YES=1 ;;
    --help|-h)
      sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *) printf "گزینه ناشناخته: %s\n" "$arg" >&2; exit 1 ;;
  esac
done

info() { printf "\033[1;34m▸ %s\033[0m\n" "$*"; }
ok()   { printf "\033[1;32m✓ %s\033[0m\n" "$*"; }
warn() { printf "\033[1;33m! %s\033[0m\n" "$*"; }
die()  { printf "\033[1;31m✗ %s\033[0m\n" "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "این اسکریپت باید با sudo اجرا شود."
[[ -f "$APP_DIR/data/hamrah.db" ]] || die "دیتابیس پیدا نشد: $APP_DIR/data/hamrah.db"

DB="$APP_DIR/data/hamrah.db"
BACKUP_DIR="$APP_DIR/data/backups"
STAMP="$(date +%Y%m%d-%H%M%S)"

# ---------- نمایش آنچه حذف می‌شود ----------
command -v sqlite3 >/dev/null 2>&1 || { info "نصب sqlite3"; apt-get install -y -qq sqlite3 >/dev/null; }

info "داده‌های فعلی:"
printf "  %-22s %s\n" "کاربران"         "$(sqlite3 "$DB" 'SELECT COUNT(*) FROM users;')"
printf "  %-22s %s\n" "سازمان‌ها"       "$(sqlite3 "$DB" 'SELECT COUNT(*) FROM orgs;')"
printf "  %-22s %s\n" "کانال‌ها"        "$(sqlite3 "$DB" 'SELECT COUNT(*) FROM channels;')"
printf "  %-22s %s\n" "مخاطبین"         "$(sqlite3 "$DB" 'SELECT COUNT(*) FROM contacts;')"
printf "  %-22s %s\n" "گفتگوها"         "$(sqlite3 "$DB" 'SELECT COUNT(*) FROM conversations;')"
printf "  %-22s %s\n" "پیام‌ها"         "$(sqlite3 "$DB" 'SELECT COUNT(*) FROM messages;')"

if [[ $ASSUME_YES -eq 0 ]]; then
  printf "\n\033[1;31mهشدار: همه این داده‌ها برای همیشه حذف می‌شوند.\033[0m\n"
  printf "برای تأیید عبارت \033[1mپاکسازی کامل\033[0m را بنویسید: "
  read -r CONFIRM
  [[ "$CONFIRM" == "پاکسازی کامل" ]] || die "عبارت تأیید مطابقت ندارد. عملیات لغو شد."
fi

# ---------- بکاپ ----------
BACKUP_FILE=""
if [[ $NO_BACKUP -eq 0 ]]; then
  info "ساخت بکاپ امن قبل از حذف"
  mkdir -p "$BACKUP_DIR"
  BACKUP_FILE="$BACKUP_DIR/pre-wipe-$STAMP.db"
  sqlite3 "$DB" ".backup '$BACKUP_FILE'"
  chmod 600 "$BACKUP_FILE"
  ok "بکاپ ساخته شد: $BACKUP_FILE"
else
  warn "بکاپ غیرفعال است — امکان بازگردانی وجود ندارد!"
fi

# ---------- توقف سرویس ----------
info "توقف سرویس $SERVICE"
systemctl stop "$SERVICE" 2>/dev/null || warn "سرویس متوقف نشد (شاید در حال اجرا نبود)"

# ---------- پاکسازی ----------
info "خالی کردن تمام جدول‌ها"
sqlite3 "$DB" <<'SQL'
PRAGMA foreign_keys = OFF;
BEGIN;
DELETE FROM conversation_labels;
DELETE FROM labels;
DELETE FROM messages;
DELETE FROM conversations;
DELETE FROM contacts;
DELETE FROM channels;
DELETE FROM quick_replies;
DELETE FROM api_keys;
DELETE FROM invites;
DELETE FROM memberships;
DELETE FROM activity_log;
DELETE FROM orgs;
DELETE FROM users;
DELETE FROM sqlite_sequence;
COMMIT;
PRAGMA foreign_keys = ON;
VACUUM;
SQL

ok "همه داده‌ها پاک شدند"

# ---------- راه‌اندازی مجدد ----------
info "راه‌اندازی مجدد سرویس"
systemctl start "$SERVICE" 2>/dev/null || warn "سرویس اجرا نشد. دستی بررسی کنید: systemctl status $SERVICE"
sleep 2

PORT_VAL="$(grep -E '^PORT=' "$APP_DIR/.env" 2>/dev/null | cut -d= -f2 | tr -d '[:space:]')"
PORT_VAL="${PORT_VAL:-3000}"
if curl -fsS "http://127.0.0.1:$PORT_VAL/api/health" >/dev/null 2>&1; then
  ok "سرویس سالم است"
else
  warn "سرویس پاسخ نداد — بررسی کنید: journalctl -u $SERVICE -n 50"
fi

cat <<EOF

\033[1;32m✓ پاکسازی کامل انجام شد\033[0m

  ${BACKUP_FILE:+بکاپ ذخیره‌شده:  $BACKUP_FILE}
  ${BACKUP_FILE:-بکاپ:             گرفته نشد}

  اکنون سایت را باز کنید و حساب مدیر جدید بسازید.
  برای بازگردانی بکاپ:
    sudo bash $APP_DIR/scripts/restore.sh $BACKUP_FILE

EOF
