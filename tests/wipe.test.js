import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4400 + Math.floor(Math.random() * 80);
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hamrah-wipe-'));

let server;
let token;

async function call(pathname, { method = 'GET', body, auth = true } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, json };
}

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, HAMRAH_MOCK: '1', JWT_SECRET: 'wipe-test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', (d) => {
    const s = String(d);
    if (process.env.VERBOSE) process.stderr.write(s);
  });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) break;
    } catch { /* not ready */ }
    await new Promise((r) => setTimeout(r, 200));
  }

  const reg = await call('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email: 'boss@example.com', name: 'مدیر کل', password: 'password123', orgName: 'سازمان اصلی' },
  });
  token = reg.json.token;
  await call('/api/orgs/1/demo-seed', { method: 'POST' });
});

after(() => {
  server?.kill('SIGTERM');
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('wipe preview reports what will be destroyed', async () => {
  const { status, json } = await call('/api/admin/wipe-preview');
  assert.equal(status, 200);
  assert.equal(json.phrase, 'پاکسازی کامل');
  assert.ok(json.counts.users >= 1);
  assert.ok(json.counts.orgs >= 1);
  assert.ok(json.counts.messages >= 4);
  assert.ok(json.counts.channels >= 5);
});

test('wipe requires the exact phrase', async () => {
  const { status, json } = await call('/api/admin/wipe', {
    method: 'POST', body: { confirm: 'پاک', password: 'password123' },
  });
  assert.equal(status, 400);
  assert.equal(json.requiresPhrase, 'پاکسازی کامل');
});

test('wipe requires the correct password', async () => {
  const { status, json } = await call('/api/admin/wipe', {
    method: 'POST', body: { confirm: 'پاکسازی کامل', password: 'wrong-password' },
  });
  assert.equal(status, 400);
  assert.match(json.error, /رمز/);
});

test('wipe refuses non-admin callers', async () => {
  const other = await call('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email: 'normal@example.com', name: 'کاربر عادی', password: 'password123', orgName: 'سازمان دوم' },
  });
  const otherToken = other.json.token;
  const res = await fetch(`${BASE}/api/admin/wipe`, {
    method: 'POST',
    headers: { authorization: `Bearer ${otherToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'پاکسازی کامل', password: 'password123' }),
  });
  assert.equal(res.status, 403);
});

test('wipe takes a backup snapshot and deletes everything', async () => {
  const { status, json } = await call('/api/admin/wipe', {
    method: 'POST', body: { confirm: 'پاکسازی کامل', password: 'password123' },
  });
  assert.equal(status, 200);
  assert.equal(json.ok, true);
  assert.ok(json.backup, 'a backup snapshot must be created');
  assert.match(json.backup.name, /^pre-wipe-.*\.db$/);

  const backupPath = path.join(dataDir, 'backups', json.backup.name);
  assert.ok(fs.existsSync(backupPath), 'backup file exists on disk');
  assert.ok(fs.statSync(backupPath).size > 0);

  assert.ok(json.deleted.users >= 2);
  assert.ok(json.deleted.orgs >= 2);
  assert.ok(json.deleted.messages >= 4);
});

test('after a wipe the database is empty and the session is invalid', async () => {
  // old token no longer authenticates (user row is gone)
  const me = await call('/api/auth/me');
  assert.equal(me.status, 401);

  // a fresh registration works again and becomes platform admin
  const fresh = await call('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email: 'first-again@example.com', name: 'مدیر جدید', password: 'password123', orgName: 'سازمان تازه' },
  });
  assert.equal(fresh.status, 201);
  assert.equal(fresh.json.user.isPlatformAdmin, true);
  assert.equal(fresh.json.orgs.length, 1);

  const stats = await fetch(`${BASE}/api/${fresh.json.orgs[0].org_id}/stats`, {
    headers: { authorization: `Bearer ${fresh.json.token}` },
  });
  const body = await stats.json();
  assert.equal(body.channels, 0);
  assert.equal(body.contacts, 0);
  assert.equal(body.conversations, 0);
  assert.equal(body.messagesToday, 0);

  token = fresh.json.token;
});

test('backups can be listed and restored', async () => {
  const list = await call('/api/admin/backups');
  assert.equal(list.status, 200);
  assert.ok(list.json.backups.length >= 1);
  const snapshot = list.json.backups.find((b) => b.name.startsWith('pre-wipe-'));
  assert.ok(snapshot);

  const restored = await call('/api/admin/restore', {
    method: 'POST', body: { name: snapshot.name, password: 'password123' },
  });
  assert.equal(restored.status, 200, JSON.stringify(restored.json));

  // after restoring, the original admin can log in again
  const login = await call('/api/auth/login', {
    method: 'POST', auth: false,
    body: { email: 'boss@example.com', password: 'password123' },
  });
  assert.equal(login.status, 200);
  token = login.json.token;

  const preview = await call('/api/admin/wipe-preview');
  assert.ok(preview.json.counts.messages >= 4, 'restored data must be back');
});

test('restore rejects path traversal and bad names', async () => {
  const res = await call('/api/admin/restore', {
    method: 'POST', body: { name: '../../etc/passwd', password: 'password123' },
  });
  assert.equal(res.status, 400);
});

test('on-demand manual backup works', async () => {
  const created = await call('/api/admin/backups', { method: 'POST' });
  assert.equal(created.status, 201);
  assert.match(created.json.backup.name, /^manual-/);
});
