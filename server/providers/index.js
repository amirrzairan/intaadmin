/**
 * Channel providers.
 * Each provider describes its credential fields, how to send a message and how
 * to parse an inbound webhook into a normalised message envelope.
 */

const TIMEOUT_MS = 15000;

async function httpJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
    if (!res.ok) {
      const detail = json?.description || json?.message || json?.error?.message || text?.slice(0, 300) || res.statusText;
      const err = new Error(`پاسخ ${res.status} از سرویس: ${detail}`);
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function isMock(creds) {
  return process.env.HAMRAH_MOCK === '1' || creds?.mock === true || !creds?.token && !creds?.accessToken && !creds?.apiToken;
}

/* ---------------- Bot-API style (Telegram, Bale, Soroush) ---------------- */
function botApiProvider({ type, label, defaultBase, fields, webhookHint }) {
  return {
    type, label, fields, webhookHint,
    async send(creds, { chatId, text }) {
      const base = (creds.baseUrl || defaultBase || 'https://api.telegram.org').replace(/\/+$/, '');
      const token = creds.token;
      if (isMock(creds) || !token) {
        return { ok: true, mock: true, providerMessageId: `mock-${Date.now()}` };
      }
      const data = await httpJson(`${base}/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
      });
      if (data && data.ok === false) throw new Error(data.description || 'ارسال ناموفق بود.');
      return { ok: true, providerMessageId: String(data?.result?.message_id ?? '') };
    },
    parseWebhook(body) {
      const msg = body?.message || body?.edited_message || body?.channel_post;
      if (!msg) return [];
      const from = msg.from || {};
      const chatId = msg.chat?.id ?? from.id;
      if (chatId === undefined) return [];
      const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || msg.chat?.title || null;
      return [{
        chatId: String(chatId),
        text: msg.text || msg.caption || '',
        name,
        username: from.username || null,
        providerMessageId: msg.message_id ? String(msg.message_id) : null,
        attachments: msg.photo ? [{ type: 'photo', fileId: msg.photo.at(-1)?.file_id }] : [],
      }];
    },
  };
}

/* ---------------- Eitaa (eitaayar) ---------------- */
const eitaa = {
  type: 'eitaa',
  label: 'ایتا',
  webhookHint: 'آدرس وبهوک را در پنل eitaayar.ir به‌عنوان Webhook ثبت کنید.',
  fields: [
    { key: 'token', label: 'توکن ربات (Eitaayar)', required: true, secret: true },
    { key: 'chatId', label: 'شناسه کانال/چت پیش‌فرض', required: false, help: 'برای ارسال به کانال خودتان' },
  ],
  async send(creds, { chatId, text }) {
    if (isMock(creds) || !creds.token) return { ok: true, mock: true, providerMessageId: `mock-${Date.now()}` };
    const data = await httpJson(`https://eitaayar.ir/api/${creds.token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId || creds.chatId, text }),
    });
    return { ok: true, providerMessageId: String(data?.result?.message_id ?? data?.data?.message_id ?? '') };
  },
  parseWebhook(body) {
    const m = body?.message || body?.data || body;
    if (!m || (!m.text && !m.caption)) return [];
    const chatId = m.chat?.id ?? m.chat_id ?? m.from?.id;
    if (chatId === undefined) return [];
    return [{
      chatId: String(chatId),
      text: m.text || m.caption || '',
      name: m.from?.first_name ? [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') : (m.sender_name || null),
      username: m.from?.username || null,
      providerMessageId: m.message_id ? String(m.message_id) : null,
      attachments: [],
    }];
  },
};

/* ---------------- Rubika ---------------- */
const rubika = {
  type: 'rubika',
  label: 'روبیکا',
  webhookHint: 'آدرس وبهوک را با متد receiveMessage در ربات روبیکا تنظیم کنید.',
  fields: [
    { key: 'token', label: 'توکن ربات روبیکا', required: true, secret: true },
  ],
  async send(creds, { chatId, text }) {
    if (isMock(creds) || !creds.token) return { ok: true, mock: true, providerMessageId: `mock-${Date.now()}` };
    const data = await httpJson(`https://botapi.rubika.ir/v3/${creds.token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    if (data?.status === 'error') throw new Error(data?.status_det || 'ارسال ناموفق بود.');
    return { ok: true, providerMessageId: String(data?.data?.message_id ?? '') };
  },
  parseWebhook(body) {
    const upd = body?.update || body;
    const m = upd?.new_message || upd?.message;
    if (!m) return [];
    const sender = m.sender_id || upd?.sender_id;
    if (!sender) return [];
    return [{
      chatId: String(upd.chat_id || sender),
      text: m.text || '',
      name: m.sender_name || upd.sender_name || null,
      username: null,
      providerMessageId: m.message_id ? String(m.message_id) : null,
      attachments: [],
    }];
  },
};

/* ---------------- WhatsApp Cloud API ---------------- */
const whatsapp = {
  type: 'whatsapp',
  label: 'واتساپ (Cloud API)',
  webhookHint: 'در Meta for Developers وبهوک را روی /webhook/whatsapp تنظیم و verify token را وارد کنید.',
  fields: [
    { key: 'accessToken', label: 'Access Token', required: true, secret: true },
    { key: 'phoneNumberId', label: 'Phone Number ID', required: true },
    { key: 'verifyToken', label: 'Verify Token (وبهوک)', required: true, secret: true },
    { key: 'apiVersion', label: 'نسخه Graph API', required: false, placeholder: 'v21.0' },
  ],
  async send(creds, { chatId, text }) {
    if (isMock(creds) || !creds.accessToken) return { ok: true, mock: true, providerMessageId: `mock-${Date.now()}` };
    const v = creds.apiVersion || 'v21.0';
    const data = await httpJson(`https://graph.facebook.com/${v}/${creds.phoneNumberId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${creds.accessToken}` },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: chatId, type: 'text', text: { body: text } }),
    });
    return { ok: true, providerMessageId: data?.messages?.[0]?.id || '' };
  },
  parseWebhook(body) {
    const out = [];
    for (const entry of body?.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        for (const m of value.messages || []) {
          const profile = (value.contacts || []).find((c) => c.wa_id === m.from)?.profile;
          out.push({
            chatId: String(m.from),
            text: m.text?.body || m.button?.text || m.interactive?.button_reply?.title || '',
            name: profile?.name || null,
            username: null,
            phone: `+${m.from}`,
            providerMessageId: m.id || null,
            attachments: (m.image || m.document || m.audio) ? [{ type: m.type }] : [],
          });
        }
      }
    }
    return out;
  },
};

/* ---------------- Instagram (Messenger Platform) ---------------- */
const instagram = {
  type: 'instagram',
  label: 'اینستاگرام (DM)',
  webhookHint: 'در Meta for Developers وبهوک اینستاگرام را روی /webhook/instagram تنظیم کنید.',
  fields: [
    { key: 'accessToken', label: 'Page Access Token', required: true, secret: true },
    { key: 'igUserId', label: 'Instagram Business Account ID', required: true },
    { key: 'verifyToken', label: 'Verify Token (وبهوک)', required: true, secret: true },
    { key: 'apiVersion', label: 'نسخه Graph API', required: false, placeholder: 'v21.0' },
  ],
  async send(creds, { chatId, text }) {
    if (isMock(creds) || !creds.accessToken) return { ok: true, mock: true, providerMessageId: `mock-${Date.now()}` };
    const v = creds.apiVersion || 'v21.0';
    const data = await httpJson(`https://graph.facebook.com/${v}/${creds.igUserId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${creds.accessToken}` },
      body: JSON.stringify({ recipient: { id: chatId }, message: { text } }),
    });
    return { ok: true, providerMessageId: data?.message_id || '' };
  },
  parseWebhook(body) {
    const out = [];
    for (const entry of body?.entry || []) {
      for (const ev of entry.messaging || []) {
        if (ev.message?.is_echo) continue;
        const text = ev.message?.text || ev.postback?.title || '';
        if (!ev.sender?.id || (!text && !ev.message?.attachments)) continue;
        out.push({
          chatId: String(ev.sender.id),
          text,
          name: null,
          username: ev.sender.username || null,
          providerMessageId: ev.message?.mid || null,
          attachments: ev.message?.attachments ? [{ type: ev.message.attachments[0]?.type }] : [],
        });
      }
    }
    return out;
  },
};

/* ---------------- Webchat widget ---------------- */
const webchat = {
  type: 'webchat',
  label: 'ویجت سایت',
  webhookHint: 'کد اسکریپت را در سایت خود قرار دهید؛ پیام‌ها بدون نیاز به تنظیمات اضافه کار می‌کنند.',
  fields: [
    { key: 'welcome', label: 'پیام خوش‌آمدگویی', required: false, placeholder: 'سلام! چطور می‌تونیم کمکتون کنیم؟' },
    { key: 'color', label: 'رنگ برند', required: false, placeholder: '#4f46e5' },
  ],
  async send() {
    // Outbound is delivered by polling in the widget; nothing to push.
    return { ok: true, providerMessageId: `web-${Date.now()}` };
  },
  parseWebhook() {
    return [];
  },
};

export const providers = {
  telegram: botApiProvider({
    type: 'telegram',
    label: 'تلگرام',
    defaultBase: 'https://api.telegram.org',
    webhookHint: 'روش ساده: آدرس وبهوک را با setWebhook روی /webhook/telegram/{channelId} تنظیم کنید.',
    fields: [
      { key: 'token', label: 'توکن ربات (BotFather)', required: true, secret: true },
      { key: 'baseUrl', label: 'آدرس پایه API', required: false, placeholder: 'https://api.telegram.org' },
    ],
  }),
  bale: botApiProvider({
    type: 'bale',
    label: 'بله',
    defaultBase: 'https://tapi.bale.ai',
    webhookHint: 'آدرس وبهوک را طبق مستندات بله روی /webhook/bale/{channelId} ثبت کنید.',
    fields: [
      { key: 'token', label: 'توکن ربات بله', required: true, secret: true },
      { key: 'baseUrl', label: 'آدرس پایه API', required: false, placeholder: 'https://tapi.bale.ai' },
    ],
  }),
  soroush: botApiProvider({
    type: 'soroush',
    label: 'سروش',
    defaultBase: 'https://bot.sapp.ir',
    webhookHint: 'آدرس وبهوک را طبق مستندات سروش روی /webhook/soroush/{channelId} ثبت کنید.',
    fields: [
      { key: 'token', label: 'توکن ربات سروش', required: true, secret: true },
      { key: 'baseUrl', label: 'آدرس پایه API', required: false, placeholder: 'https://bot.sapp.ir' },
    ],
  }),
  rubika,
  eitaa,
  whatsapp,
  instagram,
  webchat,
};

export const providerList = Object.values(providers).map((p) => ({
  type: p.type,
  label: p.label,
  fields: (p.fields || []).map((f) => ({ ...f })),
  webhookHint: p.webhookHint || '',
}));

export function getProvider(type) {
  return providers[type] || null;
}
