#!/usr/bin/env bash
# پشتیبان‌گیری امن از پایگاه داده (SQLite) و فایل تنظیمات
# استفاده:  sudo bash scripts/backup.sh [/مسیر/خروجی]
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/hamrah}"
DEST="${1:-/var/backups/hamrah}"
STAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$DEST"
cd "$APP_DIR"

if ! command -v sqlite3 >/dev/null 2>&1; then
  echo "نصب sqlite3..."
  apt-get install -y -qq sqlite3 >/dev/null
fi

# پشتیبان‌گیری سازگار با WAL
sqlite3 data/hamrah.db ".backup '$DEST/hamrah-$STAMP.db'"
cp .env "$DEST/env-$STAMP.bak"
chmod 600 "$DEST"/*-"$STAMP"*

# نگه‌داشتن ۱۴ نسخه آخر
ls -1t "$DEST"/hamrah-*.db 2>/dev/null | tail -n +15 | xargs -r rm -f
ls -1t "$DEST"/env-*.bak 2>/dev/null | tail -n +15 | xargs -r rm -f

echo "✓ پشتیبان در $DEST/hamrah-$STAMP.db ساخته شد"
