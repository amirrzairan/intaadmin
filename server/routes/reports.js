import express from 'express';
import { q } from '../lib/db.js';
import { requireUser, requireOrg } from '../lib/auth.js';
import { safeJson } from '../lib/inbox.js';

const router = express.Router();
router.use(requireUser);

function daysParam(value, fallback = 30) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(Math.floor(n), 365);
}

/* ---------- Full analytics report ---------- */
router.get('/:orgId/reports', requireOrg, (req, res) => {
  const days = daysParam(req.query.days, 30);
  const orgId = req.org.id;
  const window = `-${days} days`;

  const totals = {
    inbound: q.get(
      `SELECT COUNT(*) c FROM messages WHERE org_id = ? AND direction = 'inbound' AND created_at >= datetime('now', ?)`,
      orgId, window
    ).c,
    outbound: q.get(
      `SELECT COUNT(*) c FROM messages WHERE org_id = ? AND direction = 'outbound' AND is_note = 0 AND created_at >= datetime('now', ?)`,
      orgId, window
    ).c,
    notes: q.get(
      `SELECT COUNT(*) c FROM messages WHERE org_id = ? AND is_note = 1 AND created_at >= datetime('now', ?)`,
      orgId, window
    ).c,
    newContacts: q.get(
      `SELECT COUNT(*) c FROM contacts WHERE org_id = ? AND created_at >= datetime('now', ?)`,
      orgId, window
    ).c,
    newConversations: q.get(
      `SELECT COUNT(*) c FROM conversations WHERE org_id = ? AND created_at >= datetime('now', ?)`,
      orgId, window
    ).c,
    closedConversations: q.get(
      `SELECT COUNT(*) c FROM conversations WHERE org_id = ? AND status = 'closed'`, orgId
    ).c,
    openConversations: q.get(
      `SELECT COUNT(*) c FROM conversations WHERE org_id = ? AND status = 'open'`, orgId
    ).c,
    failedMessages: q.get(
      `SELECT COUNT(*) c FROM messages WHERE org_id = ? AND status = 'failed' AND created_at >= datetime('now', ?)`,
      orgId, window
    ).c,
  };

  const daily = q.all(
    `SELECT date(created_at) AS day,
            SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) AS inbound,
            SUM(CASE WHEN direction = 'outbound' AND is_note = 0 THEN 1 ELSE 0 END) AS outbound,
            COUNT(*) AS total
       FROM messages
      WHERE org_id = ? AND created_at >= datetime('now', ?)
      GROUP BY day ORDER BY day`,
    orgId, window
  );

  const hourly = q.all(
    `SELECT CAST(strftime('%H', created_at) AS INTEGER) AS hour, COUNT(*) AS total
       FROM messages WHERE org_id = ? AND created_at >= datetime('now', ?)
      GROUP BY hour ORDER BY hour`,
    orgId, window
  );

  const byChannel = q.all(
    `SELECT ch.id, ch.type, ch.name,
            COUNT(DISTINCT cv.id) AS conversations,
            (SELECT COUNT(*) FROM messages m WHERE m.org_id = ch.org_id AND m.conversation_id IN
               (SELECT id FROM conversations WHERE channel_id = ch.id) AND m.created_at >= datetime('now', ?)) AS messages
       FROM channels ch LEFT JOIN conversations cv ON cv.channel_id = ch.id
      WHERE ch.org_id = ? GROUP BY ch.id ORDER BY messages DESC`,
    window, orgId
  );

  const byAgent = q.all(
    `SELECT u.id, u.name, u.email,
            COUNT(*) AS messages,
            COUNT(DISTINCT m.conversation_id) AS conversations
       FROM messages m JOIN users u ON u.id = m.sender_user_id
      WHERE m.org_id = ? AND m.created_at >= datetime('now', ?) AND m.direction = 'outbound'
      GROUP BY u.id ORDER BY messages DESC`,
    orgId, window
  );

  const byLabel = q.all(
    `SELECT l.id, l.name, l.color, COUNT(cl.id) AS conversations
       FROM labels l LEFT JOIN conversation_labels cl ON cl.label_id = l.id
      WHERE l.org_id = ? GROUP BY l.id ORDER BY conversations DESC`,
    orgId
  );

  const byStatus = q.all(
    `SELECT status, COUNT(*) AS total FROM conversations WHERE org_id = ? GROUP BY status`, orgId
  );

  // Response time: first outbound after first inbound per conversation
  const responseRows = q.all(
    `SELECT cv.id,
            MIN(CASE WHEN m.direction = 'inbound' THEN m.created_at END) AS first_in,
            MIN(CASE WHEN m.direction = 'outbound' AND m.is_note = 0 THEN m.created_at END) AS first_out
       FROM conversations cv JOIN messages m ON m.conversation_id = cv.id
      WHERE cv.org_id = ? AND cv.created_at >= datetime('now', ?)
      GROUP BY cv.id`,
    orgId, window
  );
  const diffs = responseRows
    .filter((r) => r.first_in && r.first_out && r.first_out >= r.first_in)
    .map((r) => (new Date(r.first_out).getTime() - new Date(r.first_in).getTime()) / 1000);
  const avgResponseSeconds = diffs.length ? Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length) : null;

  const topContacts = q.all(
    `SELECT c.id, c.name, c.username, c.phone, COUNT(m.id) AS messages
       FROM contacts c JOIN conversations cv ON cv.contact_id = c.id JOIN messages m ON m.conversation_id = cv.id
      WHERE c.org_id = ? AND m.created_at >= datetime('now', ?) AND m.direction = 'inbound'
      GROUP BY c.id ORDER BY messages DESC LIMIT 10`,
    orgId, window
  );

  const topTags = q.all(
    'SELECT tags FROM contacts WHERE org_id = ? AND tags != \'[]\'', orgId
  ).flatMap((r) => safeJson(r.tags, []))
    .reduce((acc, tag) => {
      acc[tag] = (acc[tag] || 0) + 1;
      return acc;
    }, {});

  res.json({
    days,
    totals,
    avgResponseSeconds,
    daily,
    hourly,
    byChannel,
    byAgent,
    byLabel,
    byStatus,
    topContacts,
    topTags: Object.entries(topTags).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 12),
  });
});

/* ---------- Global search across conversations & contacts ---------- */
router.get('/:orgId/search', requireOrg, (req, res) => {
  const term = String(req.query.q || '').trim();
  if (term.length < 2) return res.json({ conversations: [], contacts: [], messages: [] });
  const like = `%${term}%`;

  const conversations = q.all(
    `SELECT DISTINCT cv.id, cv.status, cv.last_message_at, cv.last_message_preview,
            c.name AS contact_name, c.username, c.phone, ch.type AS channel_type
       FROM conversations cv
       JOIN contacts c ON c.id = cv.contact_id
       JOIN channels ch ON ch.id = cv.channel_id
       LEFT JOIN messages m ON m.conversation_id = cv.id
      WHERE cv.org_id = ? AND (c.name LIKE ? OR c.username LIKE ? OR c.phone LIKE ? OR m.body LIKE ?)
      ORDER BY COALESCE(cv.last_message_at, cv.created_at) DESC LIMIT 10`,
    req.org.id, like, like, like, like
  );

  const contacts = q.all(
    `SELECT c.id, c.name, c.username, c.phone, c.email, ch.type AS channel_type
       FROM contacts c JOIN channels ch ON ch.id = c.channel_id
      WHERE c.org_id = ? AND (c.name LIKE ? OR c.username LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)
      ORDER BY COALESCE(c.last_seen_at, c.created_at) DESC LIMIT 10`,
    req.org.id, like, like, like, like
  );

  const messages = q.all(
    `SELECT m.id, m.conversation_id, m.body, m.direction, m.created_at, c.name AS contact_name
       FROM messages m
       JOIN conversations cv ON cv.id = m.conversation_id
       JOIN contacts c ON c.id = cv.contact_id
      WHERE m.org_id = ? AND m.body LIKE ? AND m.is_note = 0
      ORDER BY m.id DESC LIMIT 15`,
    req.org.id, like
  );

  res.json({ conversations, contacts, messages });
});

/* ---------- CSV export ---------- */
const CSV_HEADERS = {
  conversations: ['شناسه', 'مخاطب', 'کانال', 'وضعیت', 'کارشناس', 'تعداد پیام خوانده‌نشده', 'آخرین پیام', 'تاریخ'],
  contacts: ['شناسه', 'نام', 'نام کاربری', 'تلفن', 'ایمیل', 'کانال', 'برچسب‌ها', 'تاریخ عضویت'],
  messages: ['شناسه', 'گفتگو', 'جهت', 'فرستنده', 'متن', 'وضعیت', 'تاریخ'],
};

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const str = String(value).replace(/"/g, '""');
  return /[",\n;]/.test(str) ? `"${str}"` : str;
}

router.get('/:orgId/export/:kind', requireOrg, (req, res) => {
  const kind = req.params.kind;
  if (!CSV_HEADERS[kind]) return res.status(400).json({ error: 'نوع خروجی نامعتبر است.' });
  let rows = [];

  if (kind === 'conversations') {
    rows = q.all(
      `SELECT cv.id, c.name AS contact, ch.type AS channel, cv.status, u.name AS agent,
              cv.unread_count, cv.last_message_preview, cv.last_message_at
         FROM conversations cv
         JOIN contacts c ON c.id = cv.contact_id
         JOIN channels ch ON ch.id = cv.channel_id
         LEFT JOIN users u ON u.id = cv.assignee_id
        WHERE cv.org_id = ? ORDER BY cv.id DESC LIMIT 5000`,
      req.org.id
    ).map((r) => [r.id, r.contact, r.channel, r.status, r.agent, r.unread_count, r.last_message_preview, r.last_message_at]);
  } else if (kind === 'contacts') {
    rows = q.all(
      `SELECT c.id, c.name, c.username, c.phone, c.email, ch.type AS channel, c.tags, c.created_at
         FROM contacts c JOIN channels ch ON ch.id = c.channel_id
        WHERE c.org_id = ? ORDER BY c.id DESC LIMIT 5000`,
      req.org.id
    ).map((r) => [r.id, r.name, r.username, r.phone, r.email, r.channel, safeJson(r.tags, []).join(' | '), r.created_at]);
  } else {
    rows = q.all(
      `SELECT m.id, m.conversation_id, m.direction, m.sender_type, m.body, m.status, m.created_at
         FROM messages m WHERE m.org_id = ? ORDER BY m.id DESC LIMIT 10000`,
      req.org.id
    ).map((r) => [r.id, r.conversation_id, r.direction, r.sender_type, r.body, r.status, r.created_at]);
  }

  const csv = [CSV_HEADERS[kind], ...rows].map((line) => line.map(csvEscape).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="hamrah-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`\uFEFF${csv}`); // BOM so Excel detects UTF-8
});

export default router;
