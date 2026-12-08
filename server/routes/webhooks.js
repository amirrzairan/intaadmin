import express from 'express';
import { q } from '../lib/db.js';
import { decryptJson } from '../lib/auth.js';
import { getProvider } from '../providers/index.js';
import { handleInbound } from '../lib/inbox.js';

const router = express.Router();

function findChannel(type, channelId) {
  if (!channelId) return null;
  const row = q.get('SELECT * FROM channels WHERE id = ?', Number(channelId));
  if (!row) return null;
  if (type && row.type !== type) return null;
  return row;
}

/* Telegram / Bale / Soroush / Eitaa / Rubika style bots: POST /webhook/:type/:channelId */
async function botWebhook(req, res) {
  const type = req.params.type;
  const provider = getProvider(type);
  if (!provider || BOOT_PROTECTED.has(type)) return res.status(404).json({ ok: false });
  const channel = findChannel(type, req.params.channelId);
  if (!channel) return res.status(404).json({ ok: false });

  // Optional shared-secret check via ?s=<channel.webhook_secret>
  if (req.query.s && req.query.s !== channel.webhook_secret) return res.status(403).json({ ok: false });

  res.json({ ok: true }); // ack fast so platforms don't retry
  try {
    const envelopes = provider.parseWebhook(req.body || {});
    for (const env of envelopes) await handleInbound({ orgId: channel.org_id, channel, envelope: env });
  } catch (err) {
    console.error('[webhook]', type, err.message);
  }
}

const BOOT_PROTECTED = new Set(['whatsapp', 'instagram', 'webchat']);


function verifyMeta(req, res) {
  const channel = findChannel(req.params.type, req.params.channelId);
  const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
  if (!channel) return res.status(404).send('not found');
  const creds = decryptJson(channel.credentials);
  if (mode === 'subscribe' && token === creds.verifyToken) return res.status(200).send(String(challenge ?? ''));
  return res.status(403).send('forbidden');
}

/* Meta verification handshakes must be registered before the generic route */
router.get('/whatsapp/:channelId', verifyMeta);
router.get('/instagram/:channelId', verifyMeta);

/* WhatsApp / Instagram message delivery */
async function metaWebhook(req, res) {
  const channel = q.get('SELECT * FROM channels WHERE id = ?', Number(req.params.channelId));
  if (!channel) return res.status(404).json({ ok: false });
  const provider = getProvider(channel.type);
  res.status(200).json({ ok: true }); // ack fast, Meta retries otherwise
  try {
    const envelopes = provider.parseWebhook(req.body || {});
    for (const env of envelopes) await handleInbound({ orgId: channel.org_id, channel, envelope: env });
  } catch (err) {
    console.error('[meta-webhook]', err.message);
  }
}

/* Generic dispatcher: bot platforms and Meta platforms share /webhook/:type/:channelId */
router.post('/:type/:channelId', async (req, res, next) => {
  const type = req.params.type;
  if (BOOT_PROTECTED.has(type)) {
    if (type === 'webchat') return next('route');
    return metaWebhook(req, res);
  }
  return botWebhook(req, res);
});

/* Webchat widget: public polling + send endpoint */
router.post('/webchat/:channelId/messages', async (req, res) => {
  const channel = q.get('SELECT * FROM channels WHERE id = ? AND type = ?', Number(req.params.channelId), 'webchat');
  if (!channel) return res.status(404).json({ error: 'کانال پیدا نشد.' });
  const text = String(req.body?.text || '').trim().slice(0, 4000);
  const visitorId = String(req.body?.visitorId || '').trim().slice(0, 80);
  if (!text || !visitorId) return res.status(400).json({ error: 'پیام یا شناسه بازدیدکننده نامعتبر است.' });
  try {
    const result = await handleInbound({
      orgId: channel.org_id,
      channel,
      envelope: { chatId: `web-${visitorId}`, text, name: req.body?.name || null },
    });
    res.status(201).json({ ok: true, conversationId: result?.conversation?.id ?? null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/webchat/:channelId/messages', (req, res) => {
  const channel = q.get('SELECT * FROM channels WHERE id = ? AND type = ?', Number(req.params.channelId), 'webchat');
  if (!channel) return res.status(404).json({ error: 'کانال پیدا نشد.' });
  const visitorId = String(req.query.visitorId || '').trim();
  if (!visitorId) return res.status(400).json({ error: 'شناسه بازدیدکننده لازم است.' });
  const contact = q.get('SELECT * FROM contacts WHERE channel_id = ? AND external_id = ?', channel.id, `web-${visitorId}`);
  if (!contact) return res.json({ messages: [] });
  const conv = q.get('SELECT * FROM conversations WHERE contact_id = ?', contact.id);
  if (!conv) return res.json({ messages: [] });
  const after = Number(req.query.after || 0);
  const msgs = q.all(
    `SELECT id, direction, body, sender_type, created_at FROM messages
      WHERE conversation_id = ? AND id > ? AND is_note = 0 ORDER BY id ASC LIMIT 100`,
    conv.id, after
  );
  res.json({ messages: msgs });
});

export default router;
