import express from 'express';
import { q, logActivity } from '../lib/db.js';
import {
  hashPassword, verifyPassword, signSession, SESSION_COOKIE, SESSION_DAYS,
  requireUser, membershipsFor, randomToken,
} from '../lib/auth.js';

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function slugify(name, fallback = 'workspace') {
  const base = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `${fallback}-${randomToken(3)}`;
}

function uniqueSlug(name) {
  let slug = slugify(name);
  let i = 1;
  while (q.get('SELECT id FROM orgs WHERE slug = ?', slug)) {
    slug = `${slugify(name)}-${++i}`;
  }
  return slug;
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isPlatformAdmin: !!user.is_platform_admin,
    createdAt: user.created_at,
  };
}

router.post('/register', (req, res) => {
  const { email, name, password, orgName } = req.body || {};
  if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ error: 'ایمیل معتبر نیست.' });
  if (!name || String(name).trim().length < 2) return res.status(400).json({ error: 'نام را کامل وارد کنید.' });
  if (!password || String(password).length < 8) return res.status(400).json({ error: 'رمز عبور باید حداقل ۸ کاراکتر باشد.' });

  const exists = q.get('SELECT id FROM users WHERE lower(email) = lower(?)', email);
  if (exists) return res.status(409).json({ error: 'این ایمیل قبلاً ثبت شده است.' });

  const info = q.run(
    'INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)',
    String(email).toLowerCase().trim(), String(name).trim(), hashPassword(String(password))
  );
  const userId = info.lastInsertRowid;

  // First ever user becomes platform admin
  const userCount = q.get('SELECT COUNT(*) AS c FROM users').c;
  if (userCount === 1) q.run('UPDATE users SET is_platform_admin = 1 WHERE id = ?', userId);

  const orgNameFinal = (orgName && String(orgName).trim()) || `سازمان ${String(name).trim()}`;
  const orgInfo = q.run('INSERT INTO orgs (name, slug) VALUES (?, ?)', orgNameFinal, uniqueSlug(orgNameFinal));
  q.run('INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, ?)', orgInfo.lastInsertRowid, userId, 'owner');

  const user = q.get('SELECT * FROM users WHERE id = ?', userId);
  const token = signSession(user);
  setSessionCookie(res, token);
  logActivity(orgInfo.lastInsertRowid, userId, 'auth.register', { email: user.email });

  res.status(201).json({
    token,
    user: publicUser(user),
    orgs: membershipsFor(userId),
    activeOrgId: orgInfo.lastInsertRowid,
  });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'ایمیل و رمز عبور الزامی است.' });
  const user = q.get('SELECT * FROM users WHERE lower(email) = lower(?)', String(email).trim());
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'ایمیل یا رمز عبور اشتباه است.' });
  }
  if (!user.is_active) return res.status(403).json({ error: 'حساب شما غیرفعال شده است.' });

  q.run("UPDATE users SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?", user.id);
  const token = signSession(user);
  setSessionCookie(res, token);
  const orgs = membershipsFor(user.id);
  res.json({ token, user: publicUser(user), orgs, activeOrgId: orgs[0]?.org_id ?? null });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

router.get('/me', requireUser, (req, res) => {
  const orgs = membershipsFor(req.user.id);
  res.json({
    user: publicUser(q.get('SELECT * FROM users WHERE id = ?', req.user.id)),
    orgs,
    activeOrgId: orgs[0]?.org_id ?? null,
  });
});

router.patch('/me', requireUser, (req, res) => {
  const { name, password, currentPassword } = req.body || {};
  if (name && String(name).trim().length >= 2) {
    q.run('UPDATE users SET name = ? WHERE id = ?', String(name).trim(), req.user.id);
  }
  if (password) {
    const user = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
    if (!verifyPassword(String(currentPassword || ''), user.password_hash)) {
      return res.status(400).json({ error: 'رمز عبور فعلی صحیح نیست.' });
    }
    if (String(password).length < 8) return res.status(400).json({ error: 'رمز جدید باید حداقل ۸ کاراکتر باشد.' });
    q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(password)), req.user.id);
  }
  res.json({ ok: true, user: publicUser(q.get('SELECT * FROM users WHERE id = ?', req.user.id)) });
});

/**
 * Danger zone: permanently delete the current account.
 * Removes the user row (memberships, invites, activity refs cascade).
 * Organizations where the user is the last owner are deleted along with
 * all their channels, contacts, conversations and messages.
 */
router.delete('/me', requireUser, (req, res) => {
  const confirmText = String(req.body?.confirm || '').trim();
  if (confirmText !== 'DELETE') {
    return res.status(400).json({
      error: 'برای حذف حساب، عبارت DELETE را دقیقاً وارد کنید.',
      requiresConfirm: 'DELETE',
    });
  }
  const password = String(req.body?.password || '');
  const user = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!user) return res.status(404).json({ error: 'حساب پیدا نشد.' });
  if (!verifyPassword(password, user.password_hash)) {
    return res.status(400).json({ error: 'رمز عبور صحیح نیست.' });
  }

  // Orgs this user owns; keep shared orgs that still have another owner
  const owned = q.all(
    "SELECT org_id FROM memberships WHERE user_id = ? AND role = 'owner'", user.id
  );
  const deletedOrgs = [];
  for (const { org_id } of owned) {
    const otherOwners = q.get(
      "SELECT COUNT(*) c FROM memberships WHERE org_id = ? AND role = 'owner' AND user_id != ?",
      org_id, user.id
    ).c;
    if (otherOwners === 0) {
      const org = q.get('SELECT name FROM orgs WHERE id = ?', org_id);
      q.run('DELETE FROM orgs WHERE id = ?', org_id); // cascades to channels/contacts/conversations/messages
      if (org) deletedOrgs.push(org.name);
    }
  }

  q.run('DELETE FROM users WHERE id = ?', user.id);
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true, deletedOrgs });
});

/* Cancel any pending invitations for the current user's email */
router.get('/me/invites', requireUser, (req, res) => {
  res.json({
    invites: q.all(
      `SELECT i.id, i.email, i.role, i.created_at, i.expires_at, o.name AS org_name
         FROM invites i JOIN orgs o ON o.id = i.org_id
        WHERE lower(i.email) = lower(?) AND i.accepted_at IS NULL`, req.user.email
    ),
  });
});

export default router;
