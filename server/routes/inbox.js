import express from 'express';
import { q, logActivity } from '../lib/db.js';
import { requireUser, requireOrg } from '../lib/auth.js';
import { requireWriter } from '../lib/guards.js';
import { sendOutbound, publicMessage, publicContact, safeJson } from '../lib/inbox.js';
import { labelsForConversation } from './labels.js';

const router = express.Router();
router.use(requireUser);

/* Conversation list with filters */
router.get('/:orgId/conversations', requireOrg, (req, res) => {
  const { status, channelId, assignee, search, unread, labelId, priority } = req.query;
  const clauses = ['cv.org_id = ?'];
  const params = [req.org.id];
  if (status && ['open', 'pending', 'closed'].includes(status)) { clauses.push('cv.status = ?'); params.push(status); }
  if (channelId) { clauses.push('cv.channel_id = ?'); params.push(Number(channelId)); }
  if (unread === '1') clauses.push('cv.unread_count > 0');
  if (labelId) {
    clauses.push('cv.id IN (SELECT conversation_id FROM conversation_labels WHERE label_id = ? AND org_id = ?)');
    params.push(Number(labelId), req.org.id);
  }
  if (assignee === 'me') { clauses.push('cv.assignee_id = ?'); params.push(req.user.id); }
  else if (assignee === 'unassigned') clauses.push('cv.assignee_id IS NULL');
  if (search) {
    clauses.push('(c.name LIKE ? OR c.username LIKE ? OR c.phone LIKE ? OR cv.last_message_preview LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const rows = q.all(
    `SELECT cv.id, cv.status, cv.unread_count, cv.last_message_at, cv.last_message_preview,
            cv.assignee_id, c.id AS contact_id, c.name AS contact_name, c.username, c.phone,
            c.tags, ch.type AS channel_type, ch.id AS channel_id, ch.name AS channel_name,
            u.name AS assignee_name,
            (SELECT GROUP_CONCAT(l.id || ':' || l.name || ':' || l.color, '||')
               FROM conversation_labels cl JOIN labels l ON l.id = cl.label_id
              WHERE cl.conversation_id = cv.id) AS label_blob
       FROM conversations cv
       JOIN contacts c ON c.id = cv.contact_id
       JOIN channels ch ON ch.id = cv.channel_id
       LEFT JOIN users u ON u.id = cv.assignee_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY COALESCE(cv.last_message_at, cv.created_at) DESC
      LIMIT 200`,
    ...params
  );
  res.json({
    conversations: rows.map((r) => {
      const { label_blob: blob, ...rest } = r;
      return {
        ...rest,
        tags: safeJson(r.tags, []),
        labels: blob
          ? blob.split('||').map((part) => {
              const [id, name, color] = part.split(':');
              return { id: Number(id), name, color };
            })
          : [],
      };
    }),
  });
});

/* Single conversation with messages */
router.get('/:orgId/conversations/:convId', requireOrg, (req, res) => {
  const conv = q.get(
    `SELECT cv.*, c.name AS contact_name, c.username, c.phone, c.email, c.avatar_url, c.tags, c.is_blocked,
            c.external_id, c.id AS contact_id, ch.type AS channel_type, ch.id AS channel_id, ch.name AS channel_name,
            u.name AS assignee_name
       FROM conversations cv
       JOIN contacts c ON c.id = cv.contact_id
       JOIN channels ch ON ch.id = cv.channel_id
       LEFT JOIN users u ON u.id = cv.assignee_id
      WHERE cv.id = ? AND cv.org_id = ?`,
    req.params.convId, req.org.id
  );
  if (!conv) return res.status(404).json({ error: 'گفتگو پیدا نشد.' });

  const messages = q.all(
    `SELECT m.*, u.name AS sender_name FROM messages m
       LEFT JOIN users u ON u.id = m.sender_user_id
      WHERE m.conversation_id = ? ORDER BY m.id ASC LIMIT 500`,
    conv.id
  );
  q.run('UPDATE conversations SET unread_count = 0 WHERE id = ?', conv.id);

  res.json({
    conversation: {
      ...conv,
      tags: safeJson(conv.tags, []),
      contact_tags: safeJson(conv.tags, []),
      labels: labelsForConversation(conv.id),
    },
    messages: messages.map(publicMessage),
  });
});

/* Send a reply */
router.post('/:orgId/conversations/:convId/messages', requireOrg, requireWriter, async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'متن پیام خالی است.' });
  const conv = q.get(
    `SELECT cv.*, ch.id AS channel_row_id FROM conversations cv JOIN channels ch ON ch.id = cv.channel_id
      WHERE cv.id = ? AND cv.org_id = ?`,
    req.params.convId, req.org.id
  );
  if (!conv) return res.status(404).json({ error: 'گفتگو پیدا نشد.' });
  const channel = q.get('SELECT * FROM channels WHERE id = ?', conv.channel_id);
  const contact = q.get('SELECT * FROM contacts WHERE id = ?', conv.contact_id);

  try {
    const { message } = await sendOutbound({
      orgId: req.org.id,
      channel,
      chatId: contact.external_id,
      text,
      senderUserId: req.user.id,
    });
    logActivity(req.org.id, req.user.id, 'message.send', { conversationId: conv.id });
    res.status(201).json({ message: publicMessage(message) });
  } catch (err) {
    res.status(502).json({
      error: err.message,
      message: err.messageRecord ? publicMessage(err.messageRecord) : null,
    });
  }
});

/* Internal note (not sent to the customer) */
router.post('/:orgId/conversations/:convId/notes', requireOrg, requireWriter, (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'متن یادداشت خالی است.' });
  const conv = q.get('SELECT * FROM conversations WHERE id = ? AND org_id = ?', req.params.convId, req.org.id);
  if (!conv) return res.status(404).json({ error: 'گفتگو پیدا نشد.' });
  const info = q.run(
    `INSERT INTO messages (org_id, conversation_id, direction, sender_type, sender_user_id, body, status, is_note)
     VALUES (?, ?, 'outbound', 'note', ?, ?, 'note', 1)`,
    req.org.id, conv.id, req.user.id, text
  );
  const msg = q.get('SELECT * FROM messages WHERE id = ?', info.lastInsertRowid);
  res.status(201).json({ message: publicMessage(msg) });
});

/* Update conversation status / assignment */
router.patch('/:orgId/conversations/:convId', requireOrg, (req, res) => {
  const conv = q.get('SELECT * FROM conversations WHERE id = ? AND org_id = ?', req.params.convId, req.org.id);
  if (!conv) return res.status(404).json({ error: 'گفتگو پیدا نشد.' });
  const { status, assigneeId, assignToMe } = req.body || {};
  if (status && ['open', 'pending', 'closed'].includes(status)) {
    q.run('UPDATE conversations SET status = ? WHERE id = ?', status, conv.id);
  }
  if (assignToMe) {
    q.run('UPDATE conversations SET assignee_id = ? WHERE id = ?', req.user.id, conv.id);
  } else if (assigneeId !== undefined) {
    let target = assigneeId;
    if (target) {
      const member = q.get('SELECT id FROM memberships WHERE org_id = ? AND user_id = ?', req.org.id, Number(target));
      if (!member) return res.status(400).json({ error: 'کاربر انتخاب‌شده عضو سازمان نیست.' });
      target = Number(target);
    }
    q.run('UPDATE conversations SET assignee_id = ? WHERE id = ?', target || null, conv.id);
  }
  if (req.body?.markRead) q.run('UPDATE conversations SET unread_count = 0 WHERE id = ?', conv.id);
  res.json({ ok: true });
});

/* Bulk actions */
router.post('/:orgId/conversations/bulk', requireOrg, (req, res) => {
  const { ids, action, value } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'گفتگویی انتخاب نشده است.' });
  const placeholders = ids.map(() => '?').join(',');
  const safeIds = ids.map(Number).filter(Boolean);
  if (!safeIds.length) return res.status(400).json({ error: 'شناسه‌ها نامعتبر هستند.' });
  const ph = safeIds.map(() => '?').join(',');
  if (action === 'close') {
    q.run(`UPDATE conversations SET status = 'closed' WHERE org_id = ? AND id IN (${ph})`, req.org.id, ...safeIds);
  } else if (action === 'reopen') {
    q.run(`UPDATE conversations SET status = 'open' WHERE org_id = ? AND id IN (${ph})`, req.org.id, ...safeIds);
  } else if (action === 'assign') {
    q.run(`UPDATE conversations SET assignee_id = ? WHERE org_id = ? AND id IN (${ph})`, Number(value) || req.user.id, req.org.id, ...safeIds);
  } else if (action === 'label' && value) {
    const labelId = Number(value);
    const label = q.get('SELECT id FROM labels WHERE id = ? AND org_id = ?', labelId, req.org.id);
    if (!label) return res.status(400).json({ error: 'برچسب نامعتبر است.' });
    for (const id of safeIds) {
      q.run('INSERT OR IGNORE INTO conversation_labels (org_id, conversation_id, label_id) VALUES (?, ?, ?)', req.org.id, id, labelId);
    }
  } else if (action === 'markRead') {
    q.run(`UPDATE conversations SET unread_count = 0 WHERE org_id = ? AND id IN (${ph})`, req.org.id, ...safeIds);
  } else {
    return res.status(400).json({ error: 'عملیات ناشناخته است.' });
  }
  void placeholders;
  res.json({ ok: true, affected: safeIds.length });
});

export default router;
