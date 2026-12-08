import express from 'express';
import { q, logActivity } from '../lib/db.js';
import { requireUser, requireOrg } from '../lib/auth.js';
import { safeJson } from '../lib/inbox.js';

const router = express.Router();
router.use(requireUser);

router.get('/:orgId/contacts', requireOrg, (req, res) => {
  const { search, channelId, tag } = req.query;
  const clauses = ['c.org_id = ?'];
  const params = [req.org.id];
  if (search) {
    clauses.push('(c.name LIKE ? OR c.username LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (channelId) { clauses.push('c.channel_id = ?'); params.push(Number(channelId)); }
  const rows = q.all(
    `SELECT c.*, ch.type AS channel_type, ch.name AS channel_name,
            (SELECT COUNT(*) FROM conversations cv WHERE cv.contact_id = c.id) AS conversation_count
       FROM contacts c JOIN channels ch ON ch.id = c.channel_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY COALESCE(c.last_seen_at, c.created_at) DESC LIMIT 300`,
    ...params
  );
  let items = rows.map((r) => ({ ...r, tags: safeJson(r.tags, []) }));
  if (tag) items = items.filter((c) => c.tags.includes(tag));
  res.json({ contacts: items });
});

router.patch('/:orgId/contacts/:contactId', requireOrg, (req, res) => {
  const contact = q.get('SELECT * FROM contacts WHERE id = ? AND org_id = ?', req.params.contactId, req.org.id);
  if (!contact) return res.status(404).json({ error: 'مخاطب پیدا نشد.' });
  const { name, phone, email, notes, tags, isBlocked } = req.body || {};
  q.run(
    `UPDATE contacts SET name = COALESCE(?, name), phone = COALESCE(?, phone), email = COALESCE(?, email),
            notes = COALESCE(?, notes), tags = COALESCE(?, tags), is_blocked = COALESCE(?, is_blocked)
      WHERE id = ?`,
    name ?? null, phone ?? null, email ?? null, notes ?? null,
    Array.isArray(tags) ? JSON.stringify(tags) : null,
    isBlocked === undefined ? null : (isBlocked ? 1 : 0),
    contact.id
  );
  logActivity(req.org.id, req.user.id, 'contact.update', { contactId: contact.id });
  const updated = q.get('SELECT * FROM contacts WHERE id = ?', contact.id);
  res.json({ contact: { ...updated, tags: safeJson(updated.tags, []) } });
});

router.delete('/:orgId/contacts/:contactId', requireOrg, (req, res) => {
  const contact = q.get('SELECT * FROM contacts WHERE id = ? AND org_id = ?', req.params.contactId, req.org.id);
  if (!contact) return res.status(404).json({ error: 'مخاطب پیدا نشد.' });
  q.run('DELETE FROM contacts WHERE id = ?', contact.id);
  res.json({ ok: true });
});

/* Quick replies */
router.get('/:orgId/quick-replies', requireOrg, (req, res) => {
  res.json({ items: q.all('SELECT * FROM quick_replies WHERE org_id = ? ORDER BY id DESC', req.org.id) });
});

router.post('/:orgId/quick-replies', requireOrg, (req, res) => {
  const title = String(req.body?.title || '').trim();
  const body = String(req.body?.body || '').trim();
  if (!title || !body) return res.status(400).json({ error: 'عنوان و متن الزامی است.' });
  const info = q.run('INSERT INTO quick_replies (org_id, title, body) VALUES (?, ?, ?)', req.org.id, title, body);
  res.status(201).json({ item: q.get('SELECT * FROM quick_replies WHERE id = ?', info.lastInsertRowid) });
});

router.delete('/:orgId/quick-replies/:id', requireOrg, (req, res) => {
  q.run('DELETE FROM quick_replies WHERE id = ? AND org_id = ?', req.params.id, req.org.id);
  res.json({ ok: true });
});

export default router;
