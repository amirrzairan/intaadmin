import express from 'express';
import { q, logActivity } from '../lib/db.js';
import {
  requireUser, requireOrg, requireRole, membershipsFor, randomToken, ROLE_RANK, hashPassword,
} from '../lib/auth.js';

const router = express.Router();


router.use(requireUser);

/* List workspaces for the current user */
router.get('/', (req, res) => {
  res.json({ orgs: membershipsFor(req.user.id) });
});

/* Create a new workspace (user becomes owner) */
router.post('/', (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'نام سازمان را وارد کنید.' });
  const base = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || `org-${randomToken(3)}`;
  let slug = base;
  let i = 1;
  while (q.get('SELECT id FROM orgs WHERE slug = ?', slug)) slug = `${base}-${++i}`;

  const info = q.run('INSERT INTO orgs (name, slug) VALUES (?, ?)', name, slug);
  q.run('INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, ?)', info.lastInsertRowid, req.user.id, 'owner');
  logActivity(info.lastInsertRowid, req.user.id, 'org.create', { name });
  res.status(201).json({ org: q.get('SELECT * FROM orgs WHERE id = ?', info.lastInsertRowid), orgs: membershipsFor(req.user.id) });
});

/* Workspace overview / dashboard stats */
/* Settings */
router.get('/:orgId/settings', requireOrg, (req, res) => {
  let settings = {};
  try { settings = JSON.parse(req.org.settings || '{}'); } catch { settings = {}; }
  res.json({ settings });
});

router.patch('/:orgId/settings', requireOrg, requireRole('admin'), (req, res) => {
  const current = (() => { try { return JSON.parse(req.org.settings || '{}'); } catch { return {}; } })();
  const next = { ...current, ...(req.body?.settings || {}) };
  q.run('UPDATE orgs SET settings = ? WHERE id = ?', JSON.stringify(next), req.org.id);
  if (req.body?.name) q.run('UPDATE orgs SET name = ? WHERE id = ?', String(req.body.name).trim(), req.org.id);
  logActivity(req.org.id, req.user.id, 'org.settings.update');
  res.json({ settings: next });
});

/* ---------- Members & roles ---------- */
router.get('/:orgId/members', requireOrg, (req, res) => {
  const members = q.all(
    `SELECT m.id AS membership_id, m.role, m.created_at AS joined_at,
            u.id, u.name, u.email, u.is_active, u.last_login_at
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.org_id = ? ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'agent' THEN 2 ELSE 3 END, u.name`,
    req.org.id
  );
  res.json({ members });
});

router.post('/:orgId/members', requireOrg, requireRole('admin'), (req, res) => {
  const { email, name, password, role = 'agent' } = req.body || {};
  if (!email) return res.status(400).json({ error: 'ایمیل کاربر الزامی است.' });
  if (!ROLE_RANK[role] || role === 'owner') {
    if (role !== 'owner' || req.role !== 'owner') return res.status(400).json({ error: 'نقش نامعتبر است.' });
  }

  let user = q.get('SELECT * FROM users WHERE lower(email) = lower(?)', String(email).trim());
  let created = false;
  if (!user) {
    if (!password || String(password).length < 8) {
      return res.status(400).json({ error: 'برای کاربر جدید، رمز عبور حداقل ۸ کاراکتری لازم است.' });
    }
    const info = q.run(
      'INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)',
      String(email).toLowerCase().trim(), String(name || email).trim(), hashPassword(String(password))
    );
    user = q.get('SELECT * FROM users WHERE id = ?', info.lastInsertRowid);
    created = true;
  }
  if (q.get('SELECT id FROM memberships WHERE org_id = ? AND user_id = ?', req.org.id, user.id)) {
    return res.status(409).json({ error: 'این کاربر قبلاً عضو سازمان است.' });
  }
  q.run('INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, ?)', req.org.id, user.id, role);
  logActivity(req.org.id, req.user.id, 'member.add', { email: user.email, role, created });
  res.status(201).json({ ok: true, created, userId: user.id });
});

router.patch('/:orgId/members/:userId', requireOrg, requireRole('admin'), (req, res) => {
  const targetId = Number(req.params.userId);
  const membership = q.get('SELECT * FROM memberships WHERE org_id = ? AND user_id = ?', req.org.id, targetId);
  if (!membership) return res.status(404).json({ error: 'عضو پیدا نشد.' });
  const { role } = req.body || {};
  if (!ROLE_RANK[role]) return res.status(400).json({ error: 'نقش نامعتبر است.' });
  if (membership.role === 'owner' && req.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مالک می‌تواند نقش مالک را تغییر دهد.' });
  }
  if (role === 'owner' && req.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مالک می‌تواند مالک تعیین کند.' });
  }
  q.run('UPDATE memberships SET role = ? WHERE id = ?', role, membership.id);
  logActivity(req.org.id, req.user.id, 'member.role', { userId: targetId, role });
  res.json({ ok: true });
});

router.delete('/:orgId/members/:userId', requireOrg, requireRole('admin'), (req, res) => {
  const targetId = Number(req.params.userId);
  const membership = q.get('SELECT * FROM memberships WHERE org_id = ? AND user_id = ?', req.org.id, targetId);
  if (!membership) return res.status(404).json({ error: 'عضو پیدا نشد.' });
  if (membership.role === 'owner') return res.status(400).json({ error: 'مالک سازمان را نمی‌توان حذف کرد.' });
  if (targetId === req.user.id) return res.status(400).json({ error: 'نمی‌توانید خودتان را حذف کنید.' });
  q.run('DELETE FROM memberships WHERE id = ?', membership.id);
  logActivity(req.org.id, req.user.id, 'member.remove', { userId: targetId });
  res.json({ ok: true });
});

/* ---------- Activity log ---------- */
router.get('/:orgId/activity', requireOrg, requireRole('admin'), (req, res) => {
  const items = q.all(
    `SELECT a.id, a.action, a.meta, a.created_at, u.name AS user_name
       FROM activity_log a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.org_id = ? ORDER BY a.id DESC LIMIT 100`, req.org.id
  );
  res.json({ items: items.map((i) => ({ ...i, meta: (() => { try { return JSON.parse(i.meta); } catch { return {}; } })() })) });
});

export function statsHandler(req, res) {
  const orgId = req.org.id;
  const stats = {
    channels: q.get('SELECT COUNT(*) c FROM channels WHERE org_id = ?', orgId).c,
    activeChannels: q.get("SELECT COUNT(*) c FROM channels WHERE org_id = ? AND status = 'connected'", orgId).c,
    contacts: q.get('SELECT COUNT(*) c FROM contacts WHERE org_id = ?', orgId).c,
    conversations: q.get('SELECT COUNT(*) c FROM conversations WHERE org_id = ?', orgId).c,
    openConversations: q.get("SELECT COUNT(*) c FROM conversations WHERE org_id = ? AND status = 'open'", orgId).c,
    unread: q.get('SELECT COALESCE(SUM(unread_count),0) c FROM conversations WHERE org_id = ?', orgId).c,
    messagesToday: q.get(
      "SELECT COUNT(*) c FROM messages WHERE org_id = ? AND date(created_at) = date('now')", orgId
    ).c,
    members: q.get('SELECT COUNT(*) c FROM memberships WHERE org_id = ?', orgId).c,
    unassigned: q.get('SELECT COUNT(*) c FROM conversations WHERE org_id = ? AND assignee_id IS NULL', orgId).c,
    byChannel: q.all(
      `SELECT ch.type, COUNT(DISTINCT cv.id) AS conversations
         FROM channels ch LEFT JOIN conversations cv ON cv.channel_id = ch.id
        WHERE ch.org_id = ? GROUP BY ch.type ORDER BY conversations DESC`, orgId
    ),
    daily: q.all(
      `SELECT date(created_at) AS day, COUNT(*) AS total,
              SUM(CASE WHEN direction='inbound' THEN 1 ELSE 0 END) AS inbound,
              SUM(CASE WHEN direction='outbound' THEN 1 ELSE 0 END) AS outbound
         FROM messages
        WHERE org_id = ? AND created_at >= datetime('now','-13 days')
        GROUP BY day ORDER BY day`, orgId
    ),
    recent: q.all(
      `SELECT cv.id, cv.last_message_preview, cv.last_message_at, cv.unread_count, cv.status,
              c.name AS contact_name, ch.type AS channel_type
         FROM conversations cv
         JOIN contacts c ON c.id = cv.contact_id
         JOIN channels ch ON ch.id = cv.channel_id
        WHERE cv.org_id = ? ORDER BY cv.last_message_at DESC NULLS LAST LIMIT 6`, orgId
    ),
  };
  res.json(stats);
}

router.get('/:orgId/stats', requireOrg, statsHandler);

/**
 * Danger zone: only the owner can permanently delete a workspace.
 * Requires typing the workspace name to confirm.
 */
router.delete('/:orgId', requireOrg, (req, res) => {
  if (req.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مالک سازمان می‌تواند آن را حذف کند.' });
  }
  const confirmName = String(req.body?.confirmName || '').trim();
  if (confirmName !== req.org.name.trim()) {
    return res.status(400).json({
      error: 'برای تأیید حذف، نام سازمان را دقیقاً وارد کنید.',
      requiresName: req.org.name,
    });
  }
  const members = q.get('SELECT COUNT(*) c FROM memberships WHERE org_id = ?', req.org.id).c;
  const conversations = q.get('SELECT COUNT(*) c FROM conversations WHERE org_id = ?', req.org.id).c;
  q.run('DELETE FROM orgs WHERE id = ?', req.org.id); // cascades everything
  logActivity(null, req.user.id, 'org.delete', { orgId: req.org.id, name: req.org.name, members, conversations });
  res.json({ ok: true, deleted: { name: req.org.name, members, conversations } });
});

export default router;
