import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';

import { attachUser } from './lib/auth.js';
import { q } from './lib/db.js';
import { requireOrg } from './lib/auth.js';
import authRoutes from './routes/auth.js';
import orgRoutes, { statsHandler } from './routes/orgs.js';
import channelRoutes from './routes/channels.js';
import inboxRoutes from './routes/inbox.js';
import contactRoutes from './routes/contacts.js';
import webhookRoutes from './routes/webhooks.js';
import systemRoutes, { publicApi } from './routes/system.js';
import demoRoutes from './routes/demo.js';
import labelRoutes from './routes/labels.js';
import reportRoutes from './routes/reports.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(compression());
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(attachUser);

/* Basic in-memory rate limit for auth endpoints */
const attempts = new Map();
function authLimiter(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = attempts.get(key) || { count: 0, reset: now + 60000 };
  if (now > entry.reset) { entry.count = 0; entry.reset = now + 60000; }
  entry.count += 1;
  attempts.set(key, entry);
  if (entry.count > 30) return res.status(429).json({ error: 'تلاش زیاد؛ یک دقیقه بعد دوباره امتحان کنید.' });
  next();
}

app.get('/api/health', (_req, res) => {
  let dbOk = false;
  try { dbOk = !!q.get('SELECT 1 AS ok'); } catch { dbOk = false; }
  res.json({ ok: dbOk, service: 'hamrah-payam', version: '1.0.0', time: new Date().toISOString() });
});

app.use('/api/v1', publicApi); // public API must be mounted before session-guarded routers
/* Public runtime config for the SPA (no secrets) */
app.get('/api/config', (_req, res) => {
  res.json({
    publicUrl: (process.env.PUBLIC_URL || '').replace(/\/+$/, ''),
    mock: process.env.HAMRAH_MOCK === '1',
    version: '1.0.0',
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/orgs', orgRoutes);
app.use('/api', channelRoutes);
app.use('/api', inboxRoutes);
app.use('/api', contactRoutes);
app.use('/api', systemRoutes);
app.use('/api', demoRoutes);
app.use('/api', labelRoutes);
app.use('/api', reportRoutes);

/* Dashboard stats: /api/:orgId/stats (tenant-scoped) */
app.get('/api/:orgId/stats', requireOrg, statsHandler);
app.use('/webhook', webhookRoutes);

/* Widget script served to customer websites */
app.get('/widget.js', (_req, res) => {
  res.type('application/javascript').send(widgetScript);
});

/* Static SPA build */
const webDist = path.resolve(process.cwd(), 'web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist, { index: false, maxAge: '1h' }));
}

app.use((req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/webhook')) {
    return res.status(404).json({ error: 'مسیر یافت نشد.' });
  }
  const indexHtml = path.join(webDist, 'index.html');
  if (fs.existsSync(indexHtml)) return res.sendFile(indexHtml);
  return res.status(200).type('html').send(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>همراه پیام</title></head>
<body style="font-family:system-ui;padding:40px;line-height:2">
<h1>همراه پیام</h1>
<p>بک‌اند در حال اجراست، اما نسخه ساخته‌شده رابط کاربری پیدا نشد.</p>
<p>برای ساخت رابط کاربری اجرا کنید: <code>npm run build</code></p>
<p>وضعیت سلامت: <a href="/api/health">/api/health</a></p>
</body></html>`);
});

app.use((err, _req, res, _next) => {
  console.error('[error]', err);
  res.status(500).json({ error: 'خطای داخلی سرور.' });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`\n🚀 همراه پیام روی http://${HOST}:${PORT} اجرا شد`);
  console.log(`   حالت آزمایشی (mock): ${process.env.HAMRAH_MOCK === '1' ? 'فعال' : 'غیرفعال'}`);
  console.log(`   پایگاه داده: ${process.env.DB_PATH || 'data/hamrah.db'}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(`\n[hamrah] دریافت ${sig}، خاموش شدن...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000);
  });
}

export default app;

const widgetScript = String.raw`
(function(){
  var s = document.currentScript;
  var channelId = s && s.getAttribute('data-channel');
  if (!channelId) { console.warn('[hamrah] data-channel لازم است'); return; }
  var apiBase = (s.getAttribute('data-api') || location.origin).replace(/\/$/, '');
  var color = s.getAttribute('data-color') || '#4f46e5';
  var title = s.getAttribute('data-title') || 'پشتیبانی';
  var visitorKey = 'hp_visitor_' + channelId;
  var visitorId = localStorage.getItem(visitorKey);
  if (!visitorId) { visitorId = 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(visitorKey, visitorId); }
  var lastId = 0;

  var btn = document.createElement('button');
  btn.setAttribute('aria-label', 'گفتگو با پشتیبانی');
  btn.style.cssText = 'position:fixed;bottom:20px;left:20px;width:56px;height:56px;border-radius:50%;border:0;background:'+color+';color:#fff;font-size:24px;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:2147483000;font-family:system-ui';
  btn.textContent = '💬';

  var panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;bottom:88px;left:20px;width:330px;max-width:calc(100vw - 40px);height:440px;max-height:70vh;background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.28);display:none;flex-direction:column;overflow:hidden;z-index:2147483001;font-family:system-ui,Tahoma;direction:rtl';
  panel.innerHTML = '<div style="background:'+color+';color:#fff;padding:12px 16px;font-weight:600">'+title+'</div>'+
    '<div class="hp-list" style="flex:1;overflow:auto;padding:12px;background:#f8fafc;font-size:13px"></div>'+
    '<div style="display:flex;gap:6px;padding:8px;border-top:1px solid #e5e7eb;background:#fff">'+
    '<input class="hp-input" placeholder="پیام خود را بنویسید..." style="flex:1;border:1px solid #d1d5db;border-radius:8px;padding:8px;font-family:inherit;font-size:13px">'+
    '<button class="hp-send" style="background:'+color+';color:#fff;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;font-family:inherit">ارسال</button></div>';

  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var list = panel.querySelector('.hp-list');
  var input = panel.querySelector('.hp-input');
  var open = false;

  function bubble(text, mine){
    var d = document.createElement('div');
    d.textContent = text;
    d.style.cssText = 'max-width:80%;padding:8px 11px;border-radius:12px;margin-bottom:8px;line-height:1.7;white-space:pre-wrap;'+
      (mine ? 'margin-inline-start:auto;background:'+color+';color:#fff' : 'background:#fff;border:1px solid #e5e7eb;color:#111');
    list.appendChild(d);
    list.scrollTop = list.scrollHeight;
  }

  function poll(){
    if (!open) return;
    fetch(apiBase + '/webhook/webchat/' + channelId + '/messages?visitorId=' + encodeURIComponent(visitorId) + '&after=' + lastId)
      .then(function(r){ return r.json(); })
      .then(function(data){
        (data.messages || []).forEach(function(m){
          if (m.id <= lastId) return;
          lastId = m.id;
          if (m.direction === 'outbound') bubble(m.body, false);
        });
        poll();
      })
      .catch(function(){ setTimeout(poll, 4000); });
  }

  btn.onclick = function(){
    open = !open;
    panel.style.display = open ? 'flex' : 'none';
    if (open) { poll(); input.focus(); }
  };

  function send(){
    var text = input.value.trim();
    if (!text) return;
    input.value = '';
    bubble(text, true);
    fetch(apiBase + '/webhook/webchat/' + channelId + '/messages', {
      method:'POST', headers:{'content-type':'application/json'},
      body: JSON.stringify({ visitorId: visitorId, text: text })
    }).catch(function(){ bubble('ارسال ناموفق بود، دوباره تلاش کنید.', false); });
  }

  panel.querySelector('.hp-send').onclick = send;
  input.addEventListener('keydown', function(e){ if (e.key === 'Enter') send(); });
})();
`;
