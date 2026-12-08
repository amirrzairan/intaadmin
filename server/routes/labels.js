import express from 'express';
import { q, logActivity } from '../lib/db.js';
import { requireUser, requireOrg } from '../lib/auth.js';

const router = express.Router();
router.use(requireUser);

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/* ---------- Labels CRUD ---------- */
router.get('/:orgId/labels', requireOrg, (req, res) => {
  const labels = q.all(
    `SELECT l.*, (SELECT COUNT(*) FROM conversation_labels cl WHERE cl.label_id = l.id) AS usage_count
       FROM labels l WHERE l.org_id = ? ORDER BY l.name`,
    req.org.id
  );
  res.json({ labels });
});

router.post('/:orgId/labels', requireOrg, (req, res) => {
  if (!['owner', 'admin', 'agent'].includes(req.role)) {
    return res.status(403).json({ error: 'دسترسی کافی ندارید.' });
  }
  const name = String(req.body?.name || '').trim().slice(0, 40);
  const color = HEX_RE.test(String(req.body?.color || '')) ? req.body.color : '#3563ff';
  if (name.length < 2) return res.status(400).json({ error: 'نام برچسب حداقل ۲ کاراکتر باشد.' });
  if (q.get('SELECT id FROM labels WHERE org_id = ? AND lower(name) = lower(?)', req.org.id, name)) {
    return res.status(409).json({ error: 'این برچسب قبلاً وجود دارد.' });
  }
  const info = q.run(
    'INSERT INTO labels (org_id, name, color, description) VALUES (?, ?, ?, ?)',
    req.org.id, name, color, String(req.body?.description || '').slice(0, 200) || null
  );
  logActivity(req.org.id, req.user.id, 'label.create', { name });
  res.status(201).json({ label: q.get('SELECT * FROM labels WHERE id = ?', info.lastInsertRowid) });
});

router.patch('/:orgId/labels/:labelId', requireOrg, (req, res) => {
  if (!['owner', 'admin', 'agent'].includes(req.role)) return res.status(403).json({ error: 'دسترسی کافی ندارید.' });
  const label = q.get('SELECT * FROM labels WHERE id = ? AND org_id = ?', req.params.labelId, req.org.id);
  if (!label) return res.status(404).json({ error: 'برچسب پیدا نشد.' });
  const name = req.body?.name ? String(req.body.name).trim().slice(0, 40) : label.name;
  const color = HEX_RE.test(String(req.body?.color || '')) ? req.body.color : label.color;
  q.run('UPDATE labels SET name = ?, color = ?, description = ? WHERE id = ?',
    name, color, req.body?.description ?? label.description, label.id);
  res.json({ label: q.get('SELECT * FROM labels WHERE id = ?', label.id) });
});

router.delete('/:orgId/labels/:labelId', requireOrg, (req, res) => {
  if (!['owner', 'admin'].includes(req.role)) return res.status(403).json({ error: 'دسترسی کافی ندارید.' });
  q.run('DELETE FROM labels WHERE id = ? AND org_id = ?', req.params.labelId, req.org.id);
  res.json({ ok: true });
});

/* ---------- Attach / detach labels on conversations ---------- */
export function labelsForConversation(conversationId) {
  return q.all(
    `SELECT l.id, l.name, l.color FROM conversation_labels cl
       JOIN labels l ON l.id = cl.label_id
      WHERE cl.conversation_id = ? ORDER BY l.name`,
    conversationId
  );
}

router.post('/:orgId/conversations/:convId/labels', requireOrg, (req, res) => {
  if (!['owner', 'admin', 'agent'].includes(req.role)) return res.status(403).json({ error: 'دسترسی کافی ندارید.' });
  const conv = q.get('SELECT * FROM conversations WHERE id = ? AND org_id = ?', req.params.convId, req.org.id);
  if (!conv) return res.status(404).json({ error: 'گفتگو پیدا نشد.' });
  const labelId = Number(req.body?.labelId);
  const label = q.get('SELECT * FROM labels WHERE id = ? AND org_id = ?', labelId, req.org.id);
  if (!label) return res.status(404).json({ error: 'برچسب پیدا نشد.' });
  q.run(
    'INSERT OR IGNORE INTO conversation_labels (org_id, conversation_id, label_id) VALUES (?, ?, ?)',
    req.org.id, conv.id, label.id
  );
  res.status(201).json({ labels: labelsForConversation(conv.id) });
});

router.delete('/:orgId/conversations/:convId/labels/:labelId', requireOrg, (req, res) => {
  if (!['owner', 'admin', 'agent'].includes(req.role)) return res.status(403).json({ error: 'دسترسی کافی ندارید.' });
  q.run(
    'DELETE FROM conversation_labels WHERE conversation_id = ? AND label_id = ? AND org_id = ?',
    req.params.convId, req.params.labelId, req.org.id
  );
  res.json({ labels: labelsForConversation(Number(req.params.convId)) });
});

export default router;
