<div dir="rtl">

# همراه پیام (Hamrah Payam)

**پلتفرم یکپارچه مدیریت پیام‌رسان‌ها** — همه پیام‌های مشتریان از اینستاگرام، تلگرام، واتساپ، بله، سروش، ایتا، روبیکا و ویجت سایت، در یک صندوق ورودی تیمی؛ با سیستم مدیریت کاربران، نقش‌ها و داده‌های کاملاً تفکیک‌شده برای هر سازمان.

> مناسب کسب‌وکارهای ایرانی: نصب روی سرور اختصاصی اوبونتو، بدون وابستگی به سرویس خارجی، پایگاه داده محلی.

</div>

## ✨ امکانات

| بخش | توضیح |
|---|---|
| 💬 **صندوق ورودی یکپارچه** | همه گفتگوها از همه کانال‌ها در یک صفحه، با به‌روزرسانی زنده (SSE) |
| 🔌 **۸ نوع کانال** | تلگرام، بله، سروش، ایتا، روبیکا، واتساپ Cloud API، اینستاگرام DM، ویجت سایت |
| 🏢 **چند مستأجری (Multi-tenant)** | هر سازمان کانال‌ها، مخاطبین و گفتگوهای کاملاً جدا دارد |
| 👥 **مدیریت کاربران و نقش‌ها** | مالک / مدیر / کارشناس / مشاهده‌گر با سطح دسترسی مشخص |
| 🎯 **واگذاری گفتگو** | تخصیص هر گفتگو به کارشناس، وضعیت باز/در انتظار/بسته |
| 👤 **مدیریت مخاطبین** | پروفایل، برچسب، یادداشت، مسدودسازی |
| ⚡ **پاسخ‌های سریع** | متن‌های آماده برای پاسخ سریع‌تر |
| 📝 **یادداشت داخلی** | یادداشت برای هم‌تیمی‌ها بدون ارسال به مشتری |
| 📊 **داشبورد و گزارش** | آمار پیام، نمودار ۱۴ روزه، تفکیک بر اساس کانال |
| 🔑 **API عمومی** | اتصال CRM/فروشگاه با کلید API اختصاصی هر سازمان |
| 🔒 **امنیت** | رمزنگاری AES-256-GCM توکن کانال‌ها، هش scrypt رمزها، جداسازی کامل داده‌ها |
| 🌐 **کاملاً فارسی و RTL** | رابط کاربری راست‌به‌چپ با فونت وزیرمتن |

---

## 🚀 نصب سریع روی اوبونتو (تک‌دستور)

روی سرور اوبونتو ۲۰.۰۴+ یا دبیان ۱۱+ با دسترسی root:

```bash
curl -fsSL https://raw.githubusercontent.com/amirrzairan/intaadmin/arena/df68aef6-intaadmin/scripts/install.sh | sudo bash
```

یا اگر مخزن را clone کرده‌اید:

```bash
git clone https://github.com/amirrzairan/intaadmin.git
cd intaadmin
sudo bash scripts/install.sh
```

اسکریپت به‌طور خودکار:

1. Node.js 22 را نصب می‌کند
2. کاربر سیستمی `hamrah` می‌سازد و کد را در `/opt/hamrah` قرار می‌دهد
3. فایل `.env` با کلیدهای تصادفی امن می‌سازد
4. وابستگی‌ها را نصب و رابط کاربری را build می‌کند
5. سرویس `systemd` را فعال و اجرا می‌کند

سپس در مرورگر باز کنید: **`http://IP-سرور:3000`**

> **اولین حسابی که می‌سازید، مدیر کل پلتفرم است.**

### دستورهای مدیریتی

```bash
systemctl status hamrah      # وضعیت سرویس
systemctl restart hamrah     # راه‌اندازی مجدد
journalctl -u hamrah -f      # لاگ زنده
```

---

## 🐳 نصب با داکر

```bash
cp .env.example .env
# مقادیر JWT_SECRET و CREDENTIAL_KEY را در .env عوض کنید
docker compose up -d --build
```

داده‌ها در volume با نام `hamrah-data` ذخیره می‌شوند.

---

## 💻 اجرای محلی برای توسعه

```bash
npm install
cp .env.example .env          # و مقادیر را تنظیم کنید
npm --prefix web install

# ترمینال ۱: بک‌اند
npm run dev:server

# ترمینال ۲: فرانت‌اند (با پروکسی به بک‌اند)
npm run dev:web
```

- بک‌اند: `http://localhost:3000`
- فرانت‌اند توسعه: `http://localhost:5173`
- برای تست بدون ارسال واقعی پیام: `HAMRAH_MOCK=1`

### تست‌ها

```bash
npm test        # ۱۲ تست یکپارچه API (احراز هویت، جداسازی مستأجر، کانال‌ها، وبهوک‌ها، نقش‌ها)
```

---

## 🔌 اتصال کانال‌ها

از منوی **کانال‌ها** → یکی از پیام‌رسان‌ها را انتخاب کنید. هر کانال یک آدرس وبهوک اختصاصی دارد:

```
https://دامنه-شما/webhook/{نوع-کانال}/{شناسه-کانال}
```

### تلگرام
1. در تلگرام به [@BotFather](https://t.me/BotFather) پیام دهید و `/newbot` بزنید
2. توکن ربات را در صفحه کانال‌ها وارد کنید
3. وبهوک را ثبت کنید:
```bash
curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://دامنه-شما/webhook/telegram/<CHANNEL_ID>"
```

### بله
1. از [@BotFather](https://ble.ir/botfather) در بله ربات بسازید
2. توکن را وارد کنید (آدرس پایه پیش‌فرض `https://tapi.bale.ai`)
3. وبهوک را طبق مستندات بله روی آدرس کانال تنظیم کنید

### سروش
1. ربات خود را در سروش پلاس بسازید و توکن را وارد کنید (آدرس پایه `https://bot.sapp.ir`)
2. وبهوک را روی آدرس کانال ثبت کنید

### ایتا
1. در [eitaayar.ir](https://eitaayar.ir) ربات بسازید و توکن را وارد کنید
2. آدرس وبهوک را در پنل eitaayar ثبت کنید

### روبیکا
1. در [bot.rubika.ir](https://bot.rubika.ir) ربات بسازید و توکن را وارد کنید
2. وبهوک (receiveMessage) را روی آدرس کانال تنظیم کنید

### واتساپ (Cloud API)
1. در [Meta for Developers](https://developers.facebook.com) اپلیکیشن Business بسازید
2. `Access Token`، `Phone Number ID` و یک `Verify Token` دلخواه وارد کنید
3. در بخش Webhook متا:
   - Callback URL: `https://دامنه-شما/webhook/whatsapp/<CHANNEL_ID>`
   - Verify Token: همان مقداری که وارد کردید
   - اشتراک رویداد `messages`

### اینستاگرام (DM)
1. حساب اینستاگرام باید Business یا Creator و متصل به یک Facebook Page باشد
2. `Page Access Token`، `Instagram Business Account ID` و `Verify Token` را وارد کنید
3. Callback URL: `https://دامنه-شما/webhook/instagram/<CHANNEL_ID>`

### ویجت سایت
1. یک کانال از نوع «ویجت سایت» بسازید و شناسه کانال را بردارید
2. این اسکریپت را قبل از `</body>` سایت خود قرار دهید:
```html
<script src="https://دامنه-شما/widget.js"
        data-channel="شناسه-کانال"
        data-api="https://دامنه-شما"
        data-color="#4f46e5"
        data-title="پشتیبانی"
        defer></script>
```

> **نکته امنیتی:** می‌توانید به انتهای آدرس وبهوک `?s=<webhook_secret>` اضافه کنید. مقدار secret در جدول `channels` ذخیره می‌شود و درخواست‌های بدون آن رد می‌شوند.

---

## 👥 نقش‌ها و سطوح دسترسی

| نقش | کانال‌ها | اعضا | تنظیمات | گفتگوها |
|---|---|---|---|---|
| **مالک** | ✅ کامل | ✅ کامل | ✅ | ✅ |
| **مدیر** | ✅ کامل | ✅ افزودن/تغییر نقش | ✅ | ✅ |
| **کارشناس** | ❌ | ❌ | ❌ | ✅ پاسخ و واگذاری |
| **مشاهده‌گر** | ❌ | ❌ | ❌ | 👁 فقط مشاهده |

هر کاربر می‌تواند عضو چند **فضای کاری** باشد؛ داده‌های هر فضای کاری برای اعضای سازمان‌های دیگر کاملاً غیرقابل دسترس است (در تست‌ها بررسی شده).

---

## 🔑 API عمومی

کلید API را از **تنظیمات → API و وبهوک** بسازید.

```bash
# لیست گفتگوها
curl -H "X-API-Key: hp_xxx" https://دامنه-شما/api/v1/conversations

# ارسال پیام در یک گفتگو
curl -X POST -H "X-API-Key: hp_xxx" -H "content-type: application/json" \
     -d '{"text":"سلام، سفارش شما ارسال شد."}' \
     https://دامنه-شما/api/v1/conversations/12/messages
```

| متد | مسیر | توضیح |
|---|---|---|
| GET | `/api/v1/channels` | لیست کانال‌ها |
| GET | `/api/v1/conversations` | لیست گفتگوها |
| GET | `/api/v1/conversations/{id}/messages` | پیام‌های گفتگو |
| POST | `/api/v1/conversations/{id}/messages` | ارسال پیام |

---

## 🏗️ معماری

```
server/                     بک‌اند Node.js + Express
├── index.js                نقطه ورود، میدل‌ورها، سرو فایل‌های build شده
├── lib/
│   ├── db.js               SQLite (node:sqlite) + اسکیمای کامل
│   ├── auth.js             JWT، scrypt، AES-256-GCM، میدل‌ورهای نقش/مستأجر
│   └── inbox.js            منطق گفتگو، ذخیره پیام، ارسال، رویدادهای زنده
├── providers/index.js      آداپتور هر پیام‌رسان (ارسال + پردازش وبهوک)
└── routes/                 auth، orgs، channels، inbox، contacts، webhooks، system، demo

web/                        فرانت‌اند React + TypeScript + Vite + Tailwind
└── src/pages/              Dashboard، Inbox، Channels، Contacts، Team، Settings، PlatformAdmin
```

- **پایگاه داده:** SQLite داخلی Node (`node:sqlite`) — بدون کامپایل بومی، بدون نصب دیتابیس جدا
- **رویدادهای زنده:** Server-Sent Events روی `/api/orgs/:id/events`
- **رمزنگاری توکن کانال‌ها:** AES-256-GCM با کلید `CREDENTIAL_KEY`
- **احراز هویت:** JWT در هدر `Authorization` یا کوکی HttpOnly

---

## 🔧 پشتیبان‌گیری

```bash
sudo bash scripts/backup.sh            # پشتیبان در /var/backups/hamrah
```

برای اجرای روزانه، در `crontab -e` اضافه کنید:

```cron
0 3 * * * /usr/bin/bash /opt/hamrah/scripts/backup.sh >/dev/null 2>&1
```

بازیابی:

```bash
systemctl stop hamrah
cp /var/backups/hamrah/hamrah-YYYYMMDD-HHMMSS.db /opt/hamrah/data/hamrah.db
chown hamrah:hamrah /opt/hamrah/data/hamrah.db
systemctl start hamrah
```

---

## ❓ پرسش‌های رایج

**پیام‌ها ارسال نمی‌شوند؟**
صفحه کانال‌ها → «تست اتصال» را بزنید؛ متن خطا زیر همان کانال نمایش داده می‌شود. مطمئن شوید `HAMRAH_MOCK=0` است.

**وبهوک کار نمی‌کند؟**
آدرس باید از اینترنت قابل دسترس باشد (HTTPS توصیه می‌شود)، و در Nginx مقدار `proxy_buffering off` برای SSE لازم است.

**چطور رمز مدیر را بازنشانی کنم؟** (اگر رمز را فراموش کرده‌اید)
```bash
cd /opt/hamrah
node -e "
const {hashPassword}=await import('./server/lib/auth.js');
const {q}=await import('./server/lib/db.js');
q.run('UPDATE users SET password_hash=? WHERE email=?', hashPassword('رمزدلخواه'), 'ایمیل-شما');
console.log('انجام شد');
" --input-type=module
```

**نسخه جدید را چطور نصب کنم؟**
```bash
sudo bash /opt/hamrah/scripts/install.sh    # کد را به‌روزرسانی، build و ری‌استارت می‌کند
```

---

## 📄 مجوز

MIT — استفاده تجاری آزاد است.

</div>
