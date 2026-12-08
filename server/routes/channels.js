import express from 'express';
import { q, logActivity } from '../lib/db.js';
import { requireUser, requireOrg, requireRole, randomToken, encryptJson, decryptJson } from '../lib/auth.js';
import { providerList, getProvider } from '../providers/index.js';
import { sendOutbound } from '../lib/inbox.js';

const router = express.Router();
router.use(requireUser);

/* Available channel types + their config fields */
router.get('/types', (_req, res) => {
  res.json({ types: providerList });
});

function publicChannel(row) {
  const creds = decryptJson(row.credentials);
  const provider = getProvider(row.type);
  const masked = {};
  for (const field of provider?.fields || []) {
    if (!creds[field.key]) continue;
    masked[field.key] = field.secret
      ? `${String(creds[field.key]).slice(0, 4)}••••${String(creds[field.key]).slice(-2)}`
      : creds[field.key];
  }
  return {
    id: row.id,
    type: row.type,
    label: provider?.label || row.type,
    name: row.name,
    status: row.status,
    lastError: row.last_error,
    credentials: masked,
    hasCredentials: Object.keys(creds).length > 0,
    createdAt: row.created_at,
  };
}

router.get('/orgs/:orgId/channels', requireOrg, (req, res) => {
  const rows = q.all('SELECT * FROM channels WHERE org_id = ? ORDER BY id DESC', req.org.id);
  res.json({ channels: rows.map(publicChannel), canManage: ['owner', 'admin'].includes(req.role) });
});

/* Convenience aliases used by the SPA */
router.get('/:orgId/channels', requireOrg, (req, res) => {
  const rows = q.all('SELECT * FROM channels WHERE org_id = ? ORDER BY id DESC', req.org.id);
  res.json({ channels: rows.map(publicChannel), canManage: ['owner', 'admin'].includes(req.role) });
});

router.post('/:orgId/channels', requireOrg, requireRole('admin'), (req, res) => {
  const { type, name, credentials } = req.body || {};
  const provider = getProvider(type);
  if (!provider) return res.status(400).json({ error: 'نوع کانال پشتیبانی نمی‌شود.' });
  if (!name || String(name).trim().length < 2) return res.status(400).json({ error: 'نام کانال را وارد کنید.' });

  for (const field of provider.fields || []) {
    if (field.required && !credentials?.[field.key]) {
      return res.status(400).json({ error: `فیلد «${field.label}» الزامی است.` });
    }
  }

  const info = q.run(
    'INSERT INTO channels (org_id, type, name, credentials, status, webhook_secret) VALUES (?, ?, ?, ?, ?, ?)',
    req.org.id, type, String(name).trim(), encryptJson(credentials || {}),
    process.env.HAMRAH_MOCK === '1' ? 'connected' : 'configured', randomToken(24)
  );
  logActivity(req.org.id, req.user.id, 'channel.create', { type, name });
  const row = q.get('SELECT * FROM channels WHERE id = ?', info.lastInsertRowid);
  res.status(201).json({ channel: publicChannel(row) });
});

router.patch('/:orgId/channels/:channelId', requireOrg, requireRole('admin'), (req, res) => {
  const row = q.get('SELECT * FROM channels WHERE id = ? AND org_id = ?', req.params.channelId, req.org.id);
  if (!row) return res.status(404).json({ error: 'کانال پیدا نشد.' });
  const current = decryptJson(row.credentials);
  const incoming = req.body?.credentials || {};
  const merged = { ...current };
  for (const [k, v] of Object.entries(incoming)) {
    if (v === '' || v === null || v === undefined) continue;
    merged[k] = v;
  }
  const name = req.body?.name ? String(req.body.name).trim() : row.name;
  const status = req.body?.status && ['configured', 'connected', 'disabled', 'new'].includes(req.body.status)
    ? req.body.status : row.status;
  q.run(
    'UPDATE channels SET name = ?, credentials = ?, status = ?, updated_at = ? WHERE id = ?',
    name, encryptJson(merged), status, new Date().toISOString(), row.id
  );
  logActivity(req.org.id, req.user.id, 'channel.update', { channelId: row.id });
  res.json({ channel: publicChannel(q.get('SELECT * FROM channels WHERE id = ?', row.id)) });
});

router.delete('/:orgId/channels/:channelId', requireOrg, requireRole('admin'), (req, res) => {
  const row = q.get('SELECT * FROM channels WHERE id = ? AND org_id = ?', req.params.channelId, req.org.id);
  if (!row) return res.status(404).json({ error: 'کانال پیدا نشد.' });
  q.run('DELETE FROM channels WHERE id = ?', row.id);
  logActivity(req.org.id, req.user.id, 'channel.delete', { channelId: row.id });
  res.json({ ok: true });
});

/* Test connection by sending a message to a test chat id */
router.post('/:orgId/channels/:channelId/test', requireOrg, requireRole('admin'), async (req, res) => {
  const row = q.get('SELECT * FROM channels WHERE id = ? AND org_id = ?', req.params.channelId, req.org.id);
  if (!row) return res.status(404).json({ error: 'کانال پیدا نشد.' });
  const provider = getProvider(row.type);
  const creds = decryptJson(row.credentials);
  const chatId = req.body?.chatId || creds.chatId || creds.igUserId;
  if (!chatId) return res.status(400).json({ error: 'شناسه چت آزمایشی را وارد کنید.' });
  try {
    const result = await provider.send(creds, { chatId: String(chatId), text: 'پیام آزمایشی از همراه پیام ✅' });
    q.run('UPDATE channels SET status = ?, last_error = NULL WHERE id = ?', 'connected', row.id);
    res.json({ ok: true, mock: !!result.mock, message: result.mock ? 'حالت آزمایشی: پیام واقعی ارسال نشد.' : 'اتصال موفق بود.' });
  } catch (err) {
    q.run('UPDATE channels SET status = ?, last_error = ? WHERE id = ?', 'error', String(err.message), row.id);
    res.status(502).json({ error: `اتصال ناموفق: ${err.message}` });
  }
});

router.get('/:orgId/channels/:channelId/messages', requireOrg, (req, res) => {
  const row = q.get('SELECT * FROM channels WHERE id = ? AND org_id = ?', req.params.channelId, req.org.id);
  if (!row) return res.status(404).json({ error: 'کانال پیدا نشد.' });
  const channel = { ...row, credentials: decryptJson(row.credentials) };
  const items = q.all(
    `SELECT id, last_message_preview, last_message_at, unread_count, channel_id
       FROM conversations WHERE channel_id = ? ORDER BY last_message_at DESC LIMIT 20`, row.id
  );
  res.json({ channelId: channel.id, conversations: items, webhookUrl: `/webhook/${row.type}/${row.id}`, hasSecret: !!channel.credentials.token || !!channel.credentials.accessToken });
});

export default router;
export { sendOutbound };
