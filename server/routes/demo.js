import express from 'express';
import { q } from '../lib/db.js';
import { requireOrg } from '../lib/auth.js';
import { handleInbound } from '../lib/inbox.js';

const router = express.Router();

const SAMPLES = [
  { name: 'سارا محمدی', text: 'سلام، قیمت چاپ کارت ویزیت چنده؟', channel: 'telegram' },
  { name: 'علی رضایی', text: 'سفارشم کی به دستم می‌رسه؟', channel: 'whatsapp' },
  { name: 'مریم کریمی', text: 'سلام، امکان ارسال به شیراز هست؟', channel: 'instagram' },
  { name: 'حسین نوری', text: 'کد تخفیف برای خرید اول دارید؟', channel: 'bale' },
];

/**
 * Demo data generator: creates demo channels (mock mode) and sample inbound
 * messages so a fresh installation has something to look at.
 */
router.post('/orgs/:orgId/demo-seed', requireOrg, async (req, res) => {
  const orgId = req.org.id;
  if (!['owner', 'admin'].includes(req.role)) {
    return res.status(403).json({ error: 'فقط مدیر یا مالک می‌تواند داده نمونه بسازد.' });
  }
  const created = [];
  for (const type of ['telegram', 'whatsapp', 'instagram', 'bale', 'webchat']) {
    let channel = q.get('SELECT * FROM channels WHERE org_id = ? AND type = ?', orgId, type);
    if (!channel) {
      const info = q.run(
        'INSERT INTO channels (org_id, type, name, credentials, status, webhook_secret) VALUES (?, ?, ?, ?, ?, ?)',
        orgId, type, `کانال نمونه ${type}`, '{}', 'connected', Math.random().toString(36).slice(2)
      );
      channel = q.get('SELECT * FROM channels WHERE id = ?', info.lastInsertRowid);
      created.push(channel.id);
    }
  }

  const channels = q.all('SELECT * FROM channels WHERE org_id = ?', orgId);
  for (const sample of SAMPLES) {
    const channel = channels.find((c) => c.type === sample.channel) || channels[0];
    if (!channel) continue;
    await handleInbound({
      orgId,
      channel,
      envelope: {
        chatId: `demo-${sample.name}`,
        text: sample.text,
        name: sample.name,
        username: null,
      },
    });
  }

  res.json({ ok: true, channelsCreated: created.length, messages: SAMPLES.length });
});

export default router;
