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

  // Demo labels (marking system) + attach to the freshly created conversations
  const demoLabels = [
    { name: 'فوری', color: '#ef4444', description: 'نیازمند پاسخ در کمتر از ۱۵ دقیقه' },
    { name: 'مشتری VIP', color: '#8b5cf6', description: 'مشتریان کلیدی و پرخرید' },
    { name: 'پیگیری فروش', color: '#f59e0b', description: 'در انتظار تصمیم مشتری' },
    { name: 'شکایت', color: '#dc2626', description: 'نارضایتی یا مشکل در سفارش' },
    { name: 'پشتیبانی فنی', color: '#0ea5e9', description: 'سوالات فنی محصول' },
  ];
  const labelIds = [];
  for (const label of demoLabels) {
    const existing = q.get('SELECT * FROM labels WHERE org_id = ? AND lower(name) = lower(?)', orgId, label.name);
    if (existing) {
      labelIds.push(existing.id);
      continue;
    }
    const info = q.run('INSERT INTO labels (org_id, name, color, description) VALUES (?, ?, ?, ?)',
      orgId, label.name, label.color, label.description);
    labelIds.push(info.lastInsertRowid);
  }

  const conversations = q.all('SELECT id FROM conversations WHERE org_id = ? ORDER BY id', orgId);
  conversations.forEach((conv, index) => {
    for (let i = 0; i < 2 && index + i < labelIds.length; i++) {
      q.run('INSERT OR IGNORE INTO conversation_labels (org_id, conversation_id, label_id) VALUES (?, ?, ?)',
        orgId, conv.id, labelIds[(index + i) % labelIds.length]);
    }
  });

  res.json({ ok: true, channelsCreated: created.length, messages: SAMPLES.length, labels: labelIds.length });
});

export default router;
