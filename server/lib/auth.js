import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { q } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-insecure-secret-change-me';
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('[hamrah] هشدار: JWT_SECRET تنظیم نشده است. لطفاً در فایل .env مقدار امن قرار دهید.');
}

export const SESSION_COOKIE = 'hp_session';
export const SESSION_DAYS = 30;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored) return false;
  const [algo, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const calc = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (calc.length !== expected.length) return false;
  return crypto.timingSafeEqual(calc, expected);
}

export function signSession(user) {
  return jwt.sign({ sub: user.id, email: user.email }, SECRET, { expiresIn: `${SESSION_DAYS}d` });
}

export function readSession(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

/* ---------- tenant-aware token encryption (AES-256-GCM) ---------- */
const KEY = crypto.createHash('sha256').update(process.env.CREDENTIAL_KEY || SECRET).digest();

export function encryptJson(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${data.toString('base64')}`;
}

export function decryptJson(payload) {
  if (!payload || typeof payload !== 'string') return {};
  if (!payload.startsWith('v1:')) return {};
  try {
    const [, ivB64, tagB64, dataB64] = payload.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const out = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
    return JSON.parse(out.toString('utf8'));
  } catch {
    return {};
  }
}

/* ---------- auth middleware ---------- */
function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.cookies && req.cookies[SESSION_COOKIE]) return req.cookies[SESSION_COOKIE];
  // EventSource cannot set headers, so the SSE stream accepts the token as a query param.
  if (req.path && req.path.endsWith('/events') && typeof req.query?.token === 'string') {
    return req.query.token;
  }
  return null;
}

export function attachUser(req, _res, next) {
  req.user = null;
  const token = extractToken(req);
  if (token) {
    const payload = readSession(token);
    if (payload && payload.sub) {
      const user = q.get('SELECT id, email, name, is_platform_admin, is_active FROM users WHERE id = ?', payload.sub);
      if (user && user.is_active) req.user = user;
    }
  }
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'ابتدا وارد حساب خود شوید.' });
  next();
}

export const ROLE_RANK = { viewer: 1, agent: 2, admin: 3, owner: 4 };

export function membershipsFor(userId) {
  return q.all(
    `SELECT m.org_id, m.role, o.name AS org_name, o.slug, o.plan
       FROM memberships m JOIN orgs o ON o.id = m.org_id
      WHERE m.user_id = ? AND o.is_active = 1
      ORDER BY o.id`,
    userId
  );
}

/**
 * Loads the tenant for /api/orgs/:orgId routes and enforces membership.
 * Sets req.org, req.role, req.membership.
 */
export function requireOrg(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'ابتدا وارد حساب خود شوید.' });
  const orgId = Number(req.params.orgId || req.params.id);
  if (!orgId) return res.status(400).json({ error: 'شناسه سازمان نامعتبر است.' });
  const org = q.get('SELECT * FROM orgs WHERE id = ? AND is_active = 1', orgId);
  if (!org) return res.status(404).json({ error: 'سازمان پیدا نشد.' });
  const membership = q.get('SELECT * FROM memberships WHERE org_id = ? AND user_id = ?', orgId, req.user.id);
  if (!membership) {
    return res.status(403).json({ error: 'شما عضو این سازمان نیستید.' });
  }
  req.org = org;
  req.role = membership.role;
  req.membership = membership;
  next();
}

export function requireRole(minRole) {
  return (req, res, next) => {
    if (!req.role || ROLE_RANK[req.role] < ROLE_RANK[minRole]) {
      return res.status(403).json({ error: 'دسترسی کافی برای این عملیات ندارید.' });
    }
    next();
  };
}

export function requirePlatformAdmin(req, res, next) {
  if (!req.user || !req.user.is_platform_admin) {
    return res.status(403).json({ error: 'این بخش فقط برای مدیر پلتفرم است.' });
  }
  next();
}
