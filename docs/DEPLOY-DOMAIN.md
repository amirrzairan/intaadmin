<div dir="rtl">

# استقرار روی دامنه اختصاصی

راهنمای اجرای **همراه پیام** روی دامنه شما. در این نوشته دامنه نمونه `insta.amirrezasalehi.ir` است؛ هرجای متن آن را با دامنه خودتان عوض کنید.

---

## ۱. پیش‌نیازهای سرور

| مورد | حداقل | پیشنهادی |
|---|---|---|
| سیستم‌عامل | Ubuntu 20.04 / Debian 11 | Ubuntu 22.04 یا 24.04 |
| پردازنده | ۱ هسته | ۲ هسته |
| حافظه | ۱ گیگابایت | ۲ گیگابایت |
| دیسک | ۵ گیگابایت | ۲۰ گیگابایت |
| دسترسی | کاربر `root` یا `sudo` | — |

---

## ۲. تنظیم DNS (مهم‌ترین مرحله)

در پنل دامنه خود (ایرنیک، Cloudflare، یا هر جای دیگر) یک رکورد بسازید:

| نوع | نام | مقدار | TTL |
|---|---|---|---|
| **A** | `insta` | `IP سرور شما` | ۳۰۰ |

- نام `insta` یعنی دامنه `insta.amirrezasalehi.ir`.
- اگر IP سرور را نمی‌دانید: در ترمینال سرور `curl ifconfig.me` را اجرا کنید.
- **اگر از Cloudflare استفاده می‌کنید:** ابر نارنجی (Proxy) را در ابتدا **خاموش** کنید تا گواهی SSL صادر شود؛ بعداً می‌توانید روشن کنید.

بررسی درست بودن DNS (از هر سیستمی):

```bash
dig +short insta.amirrezasalehi.ir
# باید IP سرور شما را نشان دهد
```

> ⚠️ تا وقتی DNS انتشار پیدا نکند (۵ دقیقه تا ۲ ساعت)، صدور گواهی SSL انجام نمی‌شود.

---

## ۳. باز کردن پورت‌ها

اگر فایروال فعال است (`ufw`):

```bash
sudo ufw allow 22/tcp    # SSH (قبل از هر چیز!)
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw reload
```

اگر سرور شما از سمت ارائه‌دهنده هم فایروال دارد (مثلاً پنل ابری)، پورت‌های ۸۰ و ۴۴۳ را آنجا هم باز کنید.

---

## ۴. اجرای استقرار (تک‌دستور)

روی سرور، با کاربر root یا sudo:

```bash
# دریافت کد
git clone https://github.com/amirrzairan/intaadmin.git
cd intaadmin

# استقرار روی دامنه (ایمیل برای اعلان تمدید گواهی)
sudo bash scripts/deploy-domain.sh insta.amirrezasalehi.ir you@example.com
```

اگر مخزن را از قبل دارید و فقط می‌خواهید به‌روزرسانی کنید:

```bash
cd /root/intaadmin     # مسیر مخزن
git pull origin main
sudo bash scripts/deploy-domain.sh insta.amirrezasalehi.ir
```

### این اسکریپت چه کار می‌کند؟

1. **DNS را بررسی می‌کند** و اگر دامنه به IP این سرور اشاره نکند هشدار می‌دهد.
2. Node.js 22 را نصب می‌کند (اگر نباشد).
3. کاربر سیستمی `hamrah` می‌سازد و برنامه را در `/opt/hamrah` مستقر می‌کند.
4. فایل `.env` با **کلیدهای تصادفی امن** می‌سازد و موارد دامنه را تنظیم می‌کند:
   - `PUBLIC_URL=https://insta.amirrezasalehi.ir` (برای ساخت لینک وبهوک صحیح)
   - `COOKIE_SECURE=1`
   - `HOST=127.0.0.1` (برنامه از بیرون فقط از طریق Nginx در دسترس است)
5. وابستگی‌ها را نصب و رابط کاربری را build می‌کند.
6. سرویس `systemd` با نام `hamrah` را فعال می‌کند (بعد از ری‌بوت هم بالا می‌آید).
7. **Nginx** را نصب و برای دامنه پیکربندی می‌کند (با پشتیبانی از رویدادهای زنده SSE).
8. پورت‌های ۸۰/۴۴۳ را در UFW باز می‌کند.
9. گواهی **SSL رایگان Let's Encrypt** را نصب و ریدایرکت HTTPS را فعال می‌کند.
10. در پایان یک بررسی سلامت انجام می‌دهد و آدرس‌های وبهوک را چاپ می‌کند.

---

## ۵. ساخت حساب مدیر

آدرس سایت را باز کنید:

```
https://insta.amirrezasalehi.ir
```

**اولین حسابی که می‌سازید، مالک سازمان و مدیر کل پلتفرم است.** آن را با یک رمز قوی بسازید.

---

## ۶. اتصال پیام‌رسان‌ها

### آدرس وبهوک

هر کانال یک آدرس وبهوک اختصاصی دارد. این آدرس به‌صورت خودکار در صفحه «کانال‌ها» نمایش داده می‌شود:

```
https://insta.amirrezasalehi.ir/webhook/{نوع-کانال}/{شناسه-کانال}
```

### تلگرام

```bash
curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://insta.amirrezasalehi.ir/webhook/telegram/1"
```

بررسی وضعیت:

```bash
curl "https://api.telegram.org/bot<TOKEN>/getWebhookInfo"
```

### واتساپ (Cloud API)

در [Meta for Developers](https://developers.facebook.com):

| فیلد | مقدار |
|---|---|
| Callback URL | `https://insta.amirrezasalehi.ir/webhook/whatsapp/2` |
| Verify Token | همان مقداری که در صفحه کانال‌ها وارد کردید |

سپس رویداد `messages` را Subscribe کنید.

### اینستاگرام

| فیلد | مقدار |
|---|---|
| Callback URL | `https://insta.amirrezasalehi.ir/webhook/instagram/3` |
| Verify Token | همان مقدار وارد شده در کانال |

### بله / سروش / ایتا / روبیکا

آدرس زیر را در پنل ربات خود به‌عنوان Webhook ثبت کنید:

```
https://insta.amirrezasalehi.ir/webhook/bale/4
https://insta.amirrezasalehi.ir/webhook/soroush/5
https://insta.amirrezasalehi.ir/webhook/eitaa/6
https://insta.amirrezasalehi.ir/webhook/rubika/7
```

### ویجت سایت

از منوی **تنظیمات → ویجت سایت** کد آماده را کپی کنید (آدرس دامنه از `PUBLIC_URL` خوانده می‌شود):

```html
<script src="https://insta.amirrezasalehi.ir/widget.js"
        data-channel="8"
        data-api="https://insta.amirrezasalehi.ir"
        data-color="#3563ff"
        data-title="پشتیبانی"
        defer></script>
```

---

## ۷. فعال‌سازی ارسال واقعی پیام

در نصب پیش‌فرض، برنامه در حالت آزمایشی (`HAMRAH_MOCK=1`) اجرا می‌شود تا بدون توکن واقعی هم بتوانید همه‌چیز را ببینید. برای ارسال واقعی:

```bash
sudo nano /opt/hamrah/.env
# مقدار HAMRAH_MOCK=1 را به HAMRAH_MOCK=0 تغییر دهید

sudo systemctl restart hamrah
```

---

## ۸. دستورهای روزمره

```bash
systemctl status hamrah          # وضعیت سرویس
systemctl restart hamrah         # ری‌استارت
journalctl -u hamrah -f          # لاگ زنده برنامه
tail -f /var/log/nginx/error.log # لاگ خطاهای Nginx
nginx -t                         # بررسی کانفیگ Nginx
certbot certificates             # وضعیت گواهی SSL
certbot renew --dry-run          # تست تمدید خودکار گواهی
```

---

## ۹. به‌روزرسانی نسخه

```bash
cd /opt/hamrah
sudo bash scripts/backup.sh                    # بکاپ بگیرید (مهم)
sudo git fetch origin main && sudo git checkout main && sudo git pull
sudo bash scripts/install.sh                   # نصب مجدد وابستگی‌ها و build
sudo systemctl restart hamrah
```

ساختار جدول‌های جدید در اولین اجرا به‌صورت خودکار اضافه می‌شود و داده‌های قبلی دست‌نخورده می‌ماند.

---

## ۱۰. پشتیبان‌گیری خودکار روزانه

```bash
sudo crontab -e
```

این خط را اضافه کنید (هر شب ساعت ۳):

```cron
0 3 * * * /usr/bin/bash /opt/hamrah/scripts/backup.sh >/dev/null 2>&1
```

نسخه‌های پشتیبان در `/var/backups/hamrah` نگه‌داری می‌شوند (۱۴ نسخه آخر).

---

## ۱۱. رفع اشکال

| نشانه | علت احتمالی | راه‌حل |
|---|---|---|
| صفحه سفید یا ۵۰۲ | برنامه بالا نیست | `systemctl status hamrah` و `journalctl -u hamrah -n 50` |
| `502 Bad Gateway` در Nginx | پورت ۳۰۰۰ گوش نمی‌دهد | `curl http://127.0.0.1:3000/api/health` |
| گواهی SSL صادر نشد | DNS هنوز منتشر نشده یا پورت ۸۰ بسته است | `dig +short دامنه` و باز بودن پورت ۸۰ |
| وبهوک تلگرام کار نمی‌کند | `setWebhook` انجام نشده | `getWebhookInfo` را چک کنید |
| پیام‌ها ارسال نمی‌شوند | حالت آزمایشی روشن است | در `.env` مقدار `HAMRAH_MOCK=0` |
| خطای ۴۰۱ بعد از لاگین | کوکی روی HTTP ارسال نمی‌شود | `COOKIE_SECURE=0` برای HTTP یا SSL را فعال کنید |
| رویدادهای زنده وصل نمی‌شوند | بافر پروکسی | در Nginx مقدار `proxy_buffering off` لازم است |

اگر پشت Cloudflare هستید و SSE قطع می‌شود، در تنظیمات Cloudflare گزینه **Brotli** و **Rocket Loader** را خاموش کنید.

---

## ۱۲. امنیت پیشنهادی

- هر روز بکاپ بگیرید (بند ۱۰).
- رمز مدیر را با ۱۶ کاراکتر تصادفی بسازید.
- پورت SSH را روی IP خودتان محدود کنید.
- `fail2ban` نصب کنید.
- در `.env` هرگز `JWT_SECRET` و `CREDENTIAL_KEY` را تغییر ندهید بعد از راه‌اندازی (باعث خروج همه کاربران و بی‌اعتبار شدن توکن کانال‌ها می‌شود).

</div>
