import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, dbPath } from '../lib/db.js';
import { q, logActivity } from '../lib/db.js';
import { bus, safeJson, sendOutbound } from '../lib/inbox.js';
import { requireOrg, requirePlatformAdmin, hashPassword, verifyPassword, sha256, randomToken } from '../lib/auth.js';

const router = express.Router();

/* ---------- Live event stream (SSE) ---------- */
router.get('/orgs/:orgId/events', requireOrg, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  res.write(`event: ready\ndata: ${JSON.stringify({ orgId: req.org.id })}\n\n`);

  const listener = (event) => {
    if (event.orgId !== req.org.id) return;
    res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  };
  bus.on('event', listener);

  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => {
    clearInterval(ping);
    bus.off('event', listener);
  });
});

/* ---------- Quick replies shortcut (dashboard) ---------- */
router.get('/orgs/:orgId/activity-feed', requireOrg, (req, res) => {
  const items = q.all(
    `SELECT a.id, a.action, a.meta, a.created_at, u.name AS user_name
       FROM activity_log a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.org_id = ? ORDER BY a.id DESC LIMIT 30`, req.org.id
  );
  res.json({ items: items.map((i) => ({ ...i, meta: safeJson(i.meta, {}) })) });
});

/* ---------- Danger zone: full wipe (platform admin only) ---------- */

const WIPE_TABLES = [
  'conversation_labels', 'labels', 'messages', 'conversations', 'contacts',
  'channels', 'quick_replies', 'api_keys', 'invites', 'memberships',
  'activity_log', 'orgs', 'users',
];
const WIPE_PHRASE = 'پاکسازی کامل';

function backupDir() {
  const dir = path.join(path.dirname(dbPath), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Creates a consistent VACUUM INTO snapshot of the live database. */
function snapshotDatabase(prefix = 'wipe') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(backupDir(), `${prefix}-${stamp}.db`);
  db.prepare('VACUUM INTO ?').run(file);
  return file;
}

function fileSizeMb(file) {
  try { return (fs.statSync(file).size / (1024 * 1024)).toFixed(2); } catch { return '0'; }
}

/** Lists available backup snapshots, newest first. */
router.get('/admin/backups', requirePlatformAdmin, (_req, res) => {
  const dir = backupDir();
  const files = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.db'))
    .map((f) => {
      const full = path.join(dir, f);
      const stat = fs.statSync(full);
      return { name: f, sizeMb: (stat.size / (1024 * 1024)).toFixed(2), createdAt: stat.mtime.toISOString() };
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 30);
  res.json({ backups: files, directory: dir });
});

/** Creates an on-demand backup without deleting anything. */
router.post('/admin/backups', requirePlatformAdmin, (_req, res) => {
  const file = snapshotDatabase('manual');
  res.status(201).json({ ok: true, backup: { name: path.basename(file), sizeMb: fileSizeMb(file) } });
});

/** Returns what a wipe would destroy, so the UI can warn precisely. */
router.get('/admin/wipe-preview', requirePlatformAdmin, (_req, res) => {
  const counts = {};
  for (const table of WIPE_TABLES) {
    try { counts[table] = db.prepare(`SELECT COUNT(*) c FROM ${table}`).get().c; } catch { counts[table] = 0; }
  }
  res.json({ counts, phrase: WIPE_PHRASE, backupDirectory: backupDir() });
});

/**
 * Permanently deletes ALL data (every user, org, channel, message...).
 * Requires: platform admin + typed confirmation phrase + current password.
 * A backup snapshot is taken automatically before anything is deleted unless
 * skipBackup is explicitly true — this cannot be undone afterwards.
 */
router.post('/admin/wipe', requirePlatformAdmin, (req, res) => {
  const confirm = String(req.body?.confirm || '').trim();
  const password = String(req.body?.password || '');
  const skipBackup = req.body?.skipBackup === true;

  if (confirm !== WIPE_PHRASE) {
    return res.status(400).json({
      error: `برای تأیید، عبارت «${WIPE_PHRASE}» را دقیقاً وارد کنید.`,
      requiresPhrase: WIPE_PHRASE,
    });
  }

  const admin = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return res.status(400).json({ error: 'رمز عبور صحیح نیست.' });
  }

  let backupFile = null;
  if (!skipBackup) {
    try {
      backupFile = snapshotDatabase('pre-wipe');
    } catch (err) {
      return res.status(500).json({
        error: `ساخت بکاپ قبل از پاکسازی ناموفق بود؛ عملیات متوقف شد: ${err.message}`,
      });
    }
  }

  const deleted = {};
  try {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    for (const table of WIPE_TABLES) {
      try {
        const info = db.prepare(`DELETE FROM ${table}`).run();
        deleted[table] = Number(info.changes ?? 0);
      } catch {
        deleted[table] = 0;
      }
    }
    try { db.prepare('DELETE FROM sqlite_sequence').run(); } catch { /* table may not exist */ }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    db.exec('PRAGMA foreign_keys = ON');
    return res.status(500).json({ error: `پاکسازی ناموفق بود و بازگردانی شد: ${err.message}` });
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }

  res.clearCookie('hp_session');
  res.json({
    ok: true,
    deleted,
    backup: backupFile ? { name: path.basename(backupFile), sizeMb: fileSizeMb(backupFile) } : null,
    message: 'همه داده‌ها پاک شد. با ساخت حساب جدید از ابتدا شروع کنید.',
  });
});

/** Restores a snapshot. Restricted to platform admin + password confirmation. */
router.post('/admin/restore', requirePlatformAdmin, (req, res) => {
  const name = String(req.body?.name || '');
  const password = String(req.body?.password || '');
  if (!/^[A-Za-z0-9._-]+\.db$/.test(name)) {
    return res.status(400).json({ error: 'نام فایل بکاپ نامعتبر است.' });
  }
  const admin = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return res.status(400).json({ error: 'رمز عبور صحیح نیست.' });
  }
  const file = path.join(backupDir(), name);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'فایل بکاپ پیدا نشد.' });

  // Attach the snapshot and copy its tables over the live database.
  try {
    db.exec('PRAGMA foreign_keys = OFF');
    db.prepare('ATTACH DATABASE ? AS snap').run(file);
    db.exec('BEGIN');
    for (const table of [...WIPE_TABLES].reverse()) {
      try { db.prepare(`DELETE FROM ${table}`).run(); } catch { /* ignore */ }
    }
    for (const table of WIPE_TABLES) {
      try {
        db.prepare(`INSERT INTO ${table} SELECT * FROM snap.${table}`).run();
      } catch { /* table may not exist in the snapshot */ }
    }
    db.exec('COMMIT');
    db.exec('DETACH DATABASE snap');
    db.exec('PRAGMA foreign_keys = ON');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    try { db.exec('DETACH DATABASE snap'); } catch { /* ignore */ }
    db.exec('PRAGMA foreign_keys = ON');
    return res.status(500).json({ error: `بازیابی ناموفق بود: ${err.message}` });
  }
  res.clearCookie('hp_session');
  res.json({ ok: true, message: 'بکاپ بازیابی شد. دوباره وارد شوید.' });
});

/* ---------- Platform admin ---------- */
router.get('/admin/overview', requirePlatformAdmin, (_req, res) => {
  res.json({
    users: q.get('SELECT COUNT(*) c FROM users').c,
    orgs: q.get('SELECT COUNT(*) c FROM orgs').c,
    channels: q.get('SELECT COUNT(*) c FROM channels').c,
    contacts: q.get('SELECT COUNT(*) c FROM contacts').c,
    messages24h: q.get("SELECT COUNT(*) c FROM messages WHERE created_at >= datetime('now','-1 day')").c,
    orgList: q.all(
      `SELECT o.id, o.name, o.slug, o.created_at, o.is_active,
              (SELECT COUNT(*) FROM memberships m WHERE m.org_id = o.id) AS members,
              (SELECT COUNT(*) FROM channels c WHERE c.org_id = o.id) AS channels,
              (SELECT COUNT(*) FROM contacts c WHERE c.org_id = o.id) AS contacts
         FROM orgs o ORDER BY o.id DESC`
    ),
    userList: q.all(
      `SELECT u.id, u.name, u.email, u.is_platform_admin, u.is_active, u.created_at, u.last_login_at,
              (SELECT COUNT(*) FROM memberships m WHERE m.user_id = u.id) AS memberships
         FROM users u ORDER BY u.id DESC LIMIT 200`
    ),
  });
});

router.patch('/admin/users/:userId', requirePlatformAdmin, (req, res) => {
  const user = q.get('SELECT * FROM users WHERE id = ?', req.params.userId);
  if (!user) return res.status(404).json({ error: 'کاربر پیدا نشد.' });
  if (user.id === req.user.id && req.body?.isActive === false) {
    return res.status(400).json({ error: 'نمی‌توانید حساب خودتان را غیرفعال کنید.' });
  }
  if (req.body?.isActive !== undefined) {
    q.run('UPDATE users SET is_active = ? WHERE id = ?', req.body.isActive ? 1 : 0, user.id);
  }
  if (req.body?.resetPassword) {
    if (String(req.body.resetPassword).length < 8) return res.status(400).json({ error: 'رمز جدید کوتاه است.' });
    q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(req.body.resetPassword)), user.id);
  }
  logActivity(null, req.user.id, 'admin.user.update', { userId: user.id });
  res.json({ ok: true });
});

/**
 * Platform admin: permanently delete a user account.
 * Organizations owned solely by this user are deleted as well.
 */
router.delete('/admin/users/:userId', requirePlatformAdmin, (req, res) => {
  const user = q.get('SELECT * FROM users WHERE id = ?', req.params.userId);
  if (!user) return res.status(404).json({ error: 'کاربر پیدا نشد.' });
  if (user.id === req.user.id) {
    return res.status(400).json({ error: 'نمی‌توانید حساب خودتان را از اینجا حذف کنید.' });
  }

  const owned = q.all("SELECT org_id FROM memberships WHERE user_id = ? AND role = 'owner'", user.id);
  const deletedOrgs = [];
  for (const { org_id } of owned) {
    const others = q.get(
      "SELECT COUNT(*) c FROM memberships WHERE org_id = ? AND role = 'owner' AND user_id != ?",
      org_id, user.id
    ).c;
    if (others === 0) {
      const org = q.get('SELECT name FROM orgs WHERE id = ?', org_id);
      q.run('DELETE FROM orgs WHERE id = ?', org_id);
      if (org) deletedOrgs.push(org.name);
    }
  }
  q.run('DELETE FROM users WHERE id = ?', user.id);
  logActivity(null, req.user.id, 'admin.user.delete', { userId: user.id, email: user.email, deletedOrgs });
  res.json({ ok: true, deletedUser: { id: user.id, email: user.email }, deletedOrgs });
});

/* ---------- API keys for external integrations ---------- */
router.get('/orgs/:orgId/api-keys', requireOrg, (req, res) => {
  res.json({
    keys: q.all('SELECT id, name, prefix, created_at, last_used_at FROM api_keys WHERE org_id = ? ORDER BY id DESC', req.org.id),
  });
});

router.post('/orgs/:orgId/api-keys', requireOrg, (req, res) => {
  if (!['owner', 'admin'].includes(req.role)) return res.status(403).json({ error: 'دسترسی کافی ندارید.' });
  const name = String(req.body?.name || 'کلید جدید').trim().slice(0, 60);
  const raw = `hp_${crypto.randomBytes(24).toString('hex')}`;
  q.run(
    'INSERT INTO api_keys (org_id, name, prefix, key_hash) VALUES (?, ?, ?, ?)',
    req.org.id, name, raw.slice(0, 10), sha256(raw)
  );
  logActivity(req.org.id, req.user.id, 'apikey.create', { name });
  res.status(201).json({ key: raw, note: 'این کلید فقط یک‌بار نمایش داده می‌شود.' });
});

router.delete('/orgs/:orgId/api-keys/:id', requireOrg, (req, res) => {
  if (!['owner', 'admin'].includes(req.role)) return res.status(403).json({ error: 'دسترسی کافی ندارید.' });
  q.run('DELETE FROM api_keys WHERE id = ? AND org_id = ?', req.params.id, req.org.id);
  res.json({ ok: true });
});

/* ---------- Public API (X-API-Key) ---------- */
export const publicApi = express.Router();

publicApi.use((req, res, next) => {
  const key = req.headers['x-api-key'] || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!key) return res.status(401).json({ error: 'کلید API لازم است.' });
  const record = q.get('SELECT * FROM api_keys WHERE key_hash = ?', sha256(String(key)));
  if (!record) return res.status(401).json({ error: 'کلید API نامعتبر است.' });
  q.run("UPDATE api_keys SET last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?", record.id);
  const org = q.get('SELECT * FROM orgs WHERE id = ? AND is_active = 1', record.org_id);
  if (!org) return res.status(403).json({ error: 'سازمان غیرفعال است.' });
  req.org = org;
  next();
});

publicApi.get('/channels', (req, res) => {
  res.json({
    channels: q.all('SELECT id, type, name, status FROM channels WHERE org_id = ?', req.org.id),
  });
});

publicApi.get('/conversations', (req, res) => {
  res.json({
    conversations: q.all(
      `SELECT cv.id, cv.status, cv.unread_count, cv.last_message_at, cv.last_message_preview,
              c.name AS contact_name, ch.type AS channel_type
         FROM conversations cv JOIN contacts c ON c.id = cv.contact_id JOIN channels ch ON ch.id = cv.channel_id
        WHERE cv.org_id = ? ORDER BY cv.last_message_at DESC LIMIT 100`, req.org.id
    ),
  });
});

publicApi.get('/conversations/:id/messages', (req, res) => {
  const conv = q.get('SELECT * FROM conversations WHERE id = ? AND org_id = ?', req.params.id, req.org.id);
  if (!conv) return res.status(404).json({ error: 'گفتگو پیدا نشد.' });
  res.json({
    messages: q.all('SELECT id, direction, sender_type, body, status, created_at FROM messages WHERE conversation_id = ? ORDER BY id', conv.id)
      .map((m) => ({ ...m })),
  });
});

publicApi.post('/conversations/:id/messages', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'متن پیام لازم است.' });
  const conv = q.get('SELECT * FROM conversations WHERE id = ? AND org_id = ?', req.params.id, req.org.id);
  if (!conv) return res.status(404).json({ error: 'گفتگو پیدا نشد.' });
  const channel = q.get('SELECT * FROM channels WHERE id = ?', conv.channel_id);
  const contact = q.get('SELECT * FROM contacts WHERE id = ?', conv.contact_id);
  try {
    const { message } = await sendOutbound({
      orgId: req.org.id, channel, chatId: contact.external_id, text, senderType: 'api',
    });
    res.status(201).json({ message: { id: message.id, status: message.status } });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

/* Simple open webhook to simulate an inbound message (useful for testing) */
export const testTools = express.Router();
testTools.post('/simulate-inbound', (req, res) => {
  // requires auth through app-level middleware; implemented in index.js
  res.json({ ok: true, randomToken: randomToken(4) });
});

export default router;
