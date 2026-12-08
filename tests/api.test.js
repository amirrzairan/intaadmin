import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3900 + Math.floor(Math.random() * 80);
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hamrah-test-'));

let server;
let token;

async function api(pathname, { method = 'GET', body, auth = true, headers = {} } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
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
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, HAMRAH_MOCK: '1', JWT_SECRET: 'test-secret' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (d) => { if (process.env.VERBOSE) process.stdout.write(String(d)); });
  server.stderr.on('data', (d) => {
    const s = String(d);
    process.stderr.write(`[server] ${s}`);
  });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch { /* not ready */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
});

after(() => {
  server?.kill('SIGTERM');
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('health endpoint', async () => {
  const { status, json } = await api('/api/health', { auth: false });
  assert.equal(status, 200);
  assert.equal(json.ok, true);
});

test('register creates user + workspace and marks first user platform admin', async () => {
  const { status, json } = await api('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email: 'owner@example.com', name: 'مالک', password: 'password123', orgName: 'فروشگاه من' },
  });
  assert.equal(status, 201);
  assert.ok(json.token);
  assert.equal(json.user.isPlatformAdmin, true);
  assert.equal(json.orgs.length, 1);
  assert.equal(json.orgs[0].role, 'owner');
  token = json.token;
});

test('duplicate registration is rejected', async () => {
  const { status } = await api('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email: 'owner@example.com', name: 'مالک', password: 'password123' },
  });
  assert.equal(status, 409);
});

test('login works and wrong password fails', async () => {
  const ok = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: 'owner@example.com', password: 'password123' } });
  assert.equal(ok.status, 200);
  const bad = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: 'owner@example.com', password: 'wrong' } });
  assert.equal(bad.status, 401);
});

test('channel types include all requested messengers', async () => {
  const { json } = await api('/api/types');
  const types = json.types.map((t) => t.type);
  for (const expected of ['telegram', 'bale', 'soroush', 'eitaa', 'rubika', 'whatsapp', 'instagram', 'webchat']) {
    assert.ok(types.includes(expected), `missing ${expected}`);
  }
});

test('tenant isolation: outsider cannot read another org', async () => {
  const outsider = await api('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email: 'outsider@example.com', name: 'غریبه', password: 'password123' },
  });
  const outsiderToken = outsider.json.token;
  const res = await fetch(`${BASE}/api/1/conversations`, { headers: { authorization: `Bearer ${outsiderToken}` } });
  assert.equal(res.status, 403);
});

test('create channel, receive webhook, reply through provider', async () => {
  const channel = await api('/api/1/channels', {
    method: 'POST',
    body: { type: 'telegram', name: 'ربات تلگرام', credentials: { token: '123:abc' } },
  });
  assert.equal(channel.status, 201);
  const channelId = channel.json.channel.id;

  const hook = await api(`/webhook/telegram/${channelId}`, {
    method: 'POST', auth: false,
    body: { message: { message_id: 10, from: { id: 777, first_name: 'سارا', username: 'sara' }, chat: { id: 777 }, text: 'سلام، قیمت؟' } },
  });
  assert.equal(hook.status, 200);

  const list = await api('/api/1/conversations');
  assert.equal(list.json.conversations.length, 1);
  const conv = list.json.conversations[0];
  assert.equal(conv.contact_name, 'سارا');
  assert.equal(conv.channel_type, 'telegram');

  const reply = await api(`/api/1/conversations/${conv.id}/messages`, { method: 'POST', body: { text: 'سلام، ۲۰۰ هزار تومان' } });
  assert.equal(reply.status, 201);
  assert.ok(['sent', 'mock-sent'].includes(reply.json.message.status));

  const detail = await api(`/api/1/conversations/${conv.id}`);
  const bodies = detail.json.messages.map((m) => m.body);
  assert.ok(bodies.includes('سلام، قیمت؟'));
  assert.ok(bodies.includes('سلام، ۲۰۰ هزار تومان'));
});

test('whatsapp verify handshake and inbound', async () => {
  const ch = await api('/api/1/channels', {
    method: 'POST',
    body: { type: 'whatsapp', name: 'واتساپ', credentials: { accessToken: 'x', phoneNumberId: '99', verifyToken: 'VT' } },
  });
  const channelId = ch.json.channel.id;
  const verify = await fetch(`${BASE}/webhook/whatsapp/${channelId}?hub.mode=subscribe&hub.verify_token=VT&hub.challenge=42`);
  assert.equal(await verify.text(), '42');

  await api(`/webhook/whatsapp/${channelId}`, {
    method: 'POST', auth: false,
    body: { entry: [{ changes: [{ value: { contacts: [{ wa_id: '989120000000', profile: { name: 'رضا' } }], messages: [{ from: '989120000000', id: 'wamid.1', type: 'text', text: { body: 'سلام' } }] } }] }] },
  });

  const list = await api('/api/1/contacts');
  assert.ok(list.json.contacts.some((c) => c.phone === '+989120000000'));
});

test('role enforcement: agent cannot manage channels', async () => {
  await api('/api/orgs/1/members', { method: 'POST', body: { email: 'agent@example.com', name: 'کارشناس', password: 'password123', role: 'agent' } });
  const login = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: 'agent@example.com', password: 'password123' } });
  const agentToken = login.json.token;
  const res = await fetch(`${BASE}/api/1/channels`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${agentToken}` },
    body: JSON.stringify({ type: 'telegram', name: 'x', credentials: { token: 't' } }),
  });
  assert.equal(res.status, 403);
});

test('webchat widget flow stores conversation and auto welcome', async () => {
  const ch = await api('/api/1/channels', { method: 'POST', body: { type: 'webchat', name: 'ویجت', credentials: { welcome: 'سلام! در خدمتیم' } } });
  const channelId = ch.json.channel.id;
  const send = await api(`/webhook/webchat/${channelId}/messages`, { method: 'POST', auth: false, body: { visitorId: 'v1', text: 'سلام' } });
  assert.equal(send.status, 201);
  const poll = await api(`/webhook/webchat/${channelId}/messages?visitorId=v1`, { auth: false });
  assert.ok(poll.json.messages.some((m) => m.body === 'سلام! در خدمتیم'));
});

test('api key authentication works for public API', async () => {
  const created = await api('/api/orgs/1/api-keys', { method: 'POST', body: { name: 'تست' } });
  assert.equal(created.status, 201);
  const key = created.json.key;
  const res = await fetch(`${BASE}/api/v1/channels`, { headers: { 'x-api-key': key } });
  assert.equal(res.status, 200);
  const res2 = await fetch(`${BASE}/api/v1/conversations`);
  assert.equal(res2.status, 401);
});

test('dashboard stats endpoint', async () => {
  const { status, json } = await api('/api/1/stats');
  assert.equal(status, 200);
  assert.ok(json.channels >= 3);
  assert.ok(json.messagesToday >= 2);
});

test('viewer role cannot send messages but can read conversations', async () => {
  await api('/api/orgs/1/members', { method: 'POST', body: { email: 'viewer@example.com', name: 'بیننده', password: 'password123', role: 'viewer' } });
  const login = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: 'viewer@example.com', password: 'password123' } });
  const viewerToken = login.json.token;

  const list = await api('/api/1/conversations', { auth: false, headers: { authorization: `Bearer ${viewerToken}` } });
  assert.equal(list.status, 200);

  const convId = list.json.conversations[0].id;
  const send = await api(`/api/1/conversations/${convId}/messages`, {
    method: 'POST', auth: false,
    headers: { authorization: `Bearer ${viewerToken}` },
    body: { text: 'سلام' },
  });
  assert.equal(send.status, 403);
});

test('SSE stream authenticates with token query param and delivers live messages', async () => {
  const controllers = new AbortController();
  const sseRes = await fetch(`${BASE}/api/orgs/1/events?token=${encodeURIComponent(token)}`, { signal: controllers.signal });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);

  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  const chunks = [];
  const readLoop = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(decoder.decode(value, { stream: true }));
        if (chunks.join('').includes('event: message')) break;
      }
    } catch { /* aborted */ }
  })();

  // give the stream a moment, then trigger an inbound webhook
  await new Promise((r) => setTimeout(r, 150));
  const channel = q_getTelegramChannel();
  await api(`/webhook/telegram/${channel}`, {
    method: 'POST', auth: false,
    body: { message: { message_id: 99, from: { id: 4242, first_name: 'زنده' }, chat: { id: 4242 }, text: 'پیام زنده' } },
  });

  await Promise.race([readLoop, new Promise((r) => setTimeout(r, 2500))]);
  controllers.abort();
  const streamed = chunks.join('');
  assert.match(streamed, /event: (ready|message)/);
  assert.match(streamed, /پیام زنده/);
});

test('SSE rejects unauthenticated requests', async () => {
  const res = await fetch(`${BASE}/api/orgs/1/events`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
  if (res) assert.equal(res.status, 401);
});

function q_getTelegramChannel() {
  // channel 1 is the telegram channel created earlier in this suite
  return 1;
}

/* ============ labels / marking system ============ */
test('labels: create, list, attach to conversation, filter, detach', async () => {
  const created = await api('/api/1/labels', { method: 'POST', body: { name: 'فوری', color: '#ef4444', description: 'پاسخ سریع' } });
  assert.equal(created.status, 201);
  const labelId = created.json.label.id;

  const dup = await api('/api/1/labels', { method: 'POST', body: { name: 'فوری', color: '#ef4444' } });
  assert.equal(dup.status, 409);

  const list = await api('/api/1/labels');
  assert.ok(list.json.labels.some((l) => l.name === 'فوری'));

  const convList = await api('/api/1/conversations');
  const convId = convList.json.conversations[0].id;

  const attach = await api(`/api/1/conversations/${convId}/labels`, { method: 'POST', body: { labelId } });
  assert.equal(attach.status, 201);
  assert.ok(attach.json.labels.some((l) => l.id === labelId));

  const filtered = await api(`/api/1/conversations?labelId=${labelId}`);
  assert.ok(filtered.json.conversations.every((c) => c.labels.some((l) => l.id === labelId)));

  const detail = await api(`/api/1/conversations/${convId}`);
  assert.ok(detail.json.conversation.labels.length >= 1);

  const detach = await api(`/api/1/conversations/${convId}/labels/${labelId}`, { method: 'DELETE' });
  assert.equal(detach.status, 200);
  assert.equal(detach.json.labels.length, 0);

  const removed = await api(`/api/1/labels/${labelId}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
});

test('labels are tenant isolated', async () => {
  const other = await api('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email: 'other-org@example.com', name: 'سازمان دوم', password: 'password123', orgName: 'سازمان دوم' },
  });
  const otherToken = other.json.token;
  const otherOrgId = other.json.orgs[0].org_id;

  const own = await api(`/api/${otherOrgId}/labels`, {
    method: 'POST', auth: false,
    headers: { authorization: `Bearer ${otherToken}` },
    body: { name: 'برچسب خصوصی', color: '#123456' },
  });
  assert.equal(own.status, 201);

  // labels of org 1 must not contain the other org's label
  const mine = await api('/api/1/labels');
  assert.ok(!mine.json.labels.some((l) => l.name === 'برچسب خصوصی'));
});

/* ============ reports / analytics ============ */
test('reports return full analytics payload', async () => {
  const { status, json } = await api('/api/1/reports?days=30');
  assert.equal(status, 200);
  for (const key of ['totals', 'daily', 'hourly', 'byChannel', 'byAgent', 'byLabel', 'byStatus', 'topContacts', 'topTags']) {
    assert.ok(key in json, `missing ${key}`);
  }
  assert.equal(typeof json.totals.inbound, 'number');
  assert.ok(json.avgResponseSeconds === null || typeof json.avgResponseSeconds === 'number');
});

test('days parameter is validated and clamped', async () => {
  const bad = await api('/api/1/reports?days=abc');
  assert.equal(bad.status, 200);
  assert.equal(bad.json.days, 30); // falls back to default

  const huge = await api('/api/1/reports?days=99999');
  assert.ok(huge.json.days <= 365);
});

/* ============ global search ============ */
test('global search finds conversations and messages', async () => {
  await api('/api/1/conversations/' + (await api('/api/1/conversations')).json.conversations[0].id + '/messages', {
    method: 'POST', body: { text: 'کد پیگیری اختصاصی ۹۸۷۶۵۴' },
  });
  const { status, json } = await api('/api/1/search?q=' + encodeURIComponent('۹۸۷۶۵۴'));
  assert.equal(status, 200);
  assert.ok(json.messages.length >= 1);
  assert.ok(json.conversations.length >= 1);

  const short = await api('/api/1/search?q=' + encodeURIComponent('ا'));
  assert.equal(short.status, 200);
  assert.equal(short.json.messages.length, 0);
});

/* ============ CSV export ============ */
test('CSV export returns utf-8 BOM file with headers', async () => {
  const res = await fetch(`${BASE}/api/1/export/conversations`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/csv/);
  assert.match(res.headers.get('content-disposition') || '', /attachment; filename=/);
  // fetch's text() strips the BOM, so inspect raw bytes instead
  const bytes = new Uint8Array(await res.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]); // UTF-8 BOM for Excel
  const text = new TextDecoder('utf-8').decode(bytes);
  assert.match(text, /شناسه/);
  assert.match(text, /مخاطب/);

  const bad = await fetch(`${BASE}/api/1/export/unknown`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(bad.status, 400);
});

/* ============ viewer restrictions on labels ============ */
test('viewer cannot attach labels', async () => {
  const login = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: 'viewer@example.com', password: 'password123' } });
  const viewerToken = login.json.token;
  const created = await api('/api/1/labels', { method: 'POST', body: { name: 'برای تست', color: '#3563ff' } });
  const convId = (await api('/api/1/conversations')).json.conversations[0].id;
  const res = await api(`/api/1/conversations/${convId}/labels`, {
    method: 'POST', auth: false,
    headers: { authorization: `Bearer ${viewerToken}` },
    body: { labelId: created.json.label.id },
  });
  assert.equal(res.status, 403);
});

test('public config endpoint exposes PUBLIC_URL without secrets', async () => {
  const { status, json } = await api('/api/config', { auth: false });
  assert.equal(status, 200);
  assert.ok('publicUrl' in json);
  assert.ok('mock' in json);
  assert.equal(typeof json.publicUrl, 'string');
  // never leak secrets through the public config
  const raw = JSON.stringify(json).toLowerCase();
  assert.ok(!raw.includes('secret'));
  assert.ok(!raw.includes('token'));
  assert.ok(!raw.includes('key'));
});

test('webhook URLs work behind a proxy host header', async () => {
  // Simulates Nginx forwarding a request for the production domain
  const ch = await api('/api/1/channels', {
    method: 'POST',
    body: { type: 'bale', name: 'کانال دامنه', credentials: { token: 'x:y' } },
  });
  const channelId = ch.json.channel.id;
  const res = await fetch(`${BASE}/api/1/channels`, {
    headers: { authorization: `Bearer ${token}`, host: 'insta.amirrezasalehi.ir', 'x-forwarded-proto': 'https' },
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.channels.some((c) => c.id === channelId));

  // inbound webhook via the proxy host must still be accepted
  const hook = await fetch(`${BASE}/webhook/bale/${channelId}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', host: 'insta.amirrezasalehi.ir' },
    body: JSON.stringify({ message: { message_id: 5, from: { id: 9001, first_name: 'پروکسی' }, chat: { id: 9001 }, text: 'سلام از دامنه' } }),
  });
  assert.equal(hook.status, 200);
  const convs = await api('/api/1/conversations');
  assert.ok(convs.json.conversations.some((c) => c.contact_name === 'پروکسی'));
});

/* ==================== account / workspace deletion ==================== */

async function registerUser(email, name = 'کاربر تست') {
  const res = await api('/api/auth/register', {
    method: 'POST', auth: false,
    body: { email, name, password: 'password123', orgName: `سازمان ${name}` },
  });
  return { token: res.json.token, user: res.json.user, orgId: res.json.orgs[0].org_id };
}

test('deleting an account requires the DELETE phrase and correct password', async () => {
  const victim = await registerUser('victim-1@example.com', 'قربانی');
  const auth = { authorization: `Bearer ${victim.token}` };

  const wrongPhrase = await fetch(`${BASE}/api/auth/me`, {
    method: 'DELETE', headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'delete', password: 'password123' }),
  });
  assert.equal(wrongPhrase.status, 400);

  const wrongPassword = await fetch(`${BASE}/api/auth/me`, {
    method: 'DELETE', headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE', password: 'nope' }),
  });
  assert.equal(wrongPassword.status, 400);

  // account still usable
  const me = await fetch(`${BASE}/api/auth/me`, { headers: auth });
  assert.equal(me.status, 200);
});

test('account deletion removes the user and their solo workspace with all data', async () => {
  const victim = await registerUser('victim-2@example.com', 'حذف‌شونده');
  const auth = { authorization: `Bearer ${victim.token}` };

  // give the workspace some data
  const ch = await fetch(`${BASE}/api/${victim.orgId}/channels`, {
    method: 'POST', headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'telegram', name: 'کانال حذفی', credentials: { token: '1:a' } }),
  });
  assert.equal(ch.status, 201);
  const channelId = (await ch.json()).channel.id;
  await fetch(`${BASE}/webhook/telegram/${channelId}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: { message_id: 1, from: { id: 4321, first_name: 'مشتری' }, chat: { id: 4321 }, text: 'سلام' } }),
  });

  const del = await fetch(`${BASE}/api/auth/me`, {
    method: 'DELETE', headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE', password: 'password123' }),
  });
  assert.equal(del.status, 200);
  const body = await del.json();
  assert.equal(body.ok, true);
  assert.equal(body.deletedOrgs.length, 1);

  // token no longer works
  const after = await fetch(`${BASE}/api/auth/me`, { headers: auth });
  assert.equal(after.status, 401);

  // login impossible
  const login = await api('/api/auth/login', {
    method: 'POST', auth: false,
    body: { email: 'victim-2@example.com', password: 'password123' },
  });
  assert.equal(login.status, 401);

  // workspace data is gone (channel id no longer resolves)
  const hook = await fetch(`${BASE}/webhook/telegram/${channelId}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: { message_id: 2, from: { id: 1 }, chat: { id: 1 }, text: 'x' } }),
  });
  assert.equal(hook.status, 404);
});

test('account deletion keeps shared workspaces that have another owner', async () => {
  const ownerA = await registerUser('shared-a@example.com', 'مالک الف');
  const ownerB = await registerUser('shared-b@example.com', 'مالک ب');

  // add B as owner of A's workspace
  const add = await fetch(`${BASE}/api/orgs/${ownerA.orgId}/members`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerA.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'shared-b@example.com', role: 'owner' }),
  });
  assert.equal(add.status, 201);

  // A deletes their account
  const del = await fetch(`${BASE}/api/auth/me`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${ownerA.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE', password: 'password123' }),
  });
  assert.equal(del.status, 200);
  assert.deepEqual((await del.json()).deletedOrgs, []); // shared org survives

  // B still has access
  const bView = await fetch(`${BASE}/api/${ownerA.orgId}/channels`, {
    headers: { authorization: `Bearer ${ownerB.token}` },
  });
  assert.equal(bView.status, 200);
});

test('only the owner can delete a workspace, and the name must match', async () => {
  const owner = await registerUser('ws-owner@example.com', 'مالک فضا');
  const memberEmail = 'ws-agent@example.com';
  await fetch(`${BASE}/api/orgs/${owner.orgId}/members`, {
    method: 'POST',
    headers: { authorization: `Bearer ${owner.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email: memberEmail, name: 'کارشناس', password: 'password123', role: 'admin' }),
  });
  const agentLogin = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: memberEmail, password: 'password123' } });
  const agentToken = agentLogin.json.token;

  // admin (not owner) cannot delete
  const denied = await fetch(`${BASE}/api/orgs/${owner.orgId}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${agentToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ confirmName: 'سازمان مالک فضا' }),
  });
  assert.equal(denied.status, 403);

  // owner with wrong name fails
  const wrongName = await fetch(`${BASE}/api/orgs/${owner.orgId}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${owner.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ confirmName: 'نام اشتباه' }),
  });
  assert.equal(wrongName.status, 400);

  // owner with correct name succeeds
  const orgsRes = await fetch(`${BASE}/api/orgs`, { headers: { authorization: `Bearer ${owner.token}` } });
  const orgName = (await orgsRes.json()).orgs.find((o) => o.org_id === owner.orgId).org_name;
  const ok = await fetch(`${BASE}/api/orgs/${owner.orgId}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${owner.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ confirmName: orgName }),
  });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).deleted.name, orgName);

  // workspace gone
  const after = await fetch(`${BASE}/api/${owner.orgId}/channels`, { headers: { authorization: `Bearer ${owner.token}` } });
  assert.equal(after.status, 404);
});

test('platform admin can hard-delete a user but not themselves', async () => {
  const target = await registerUser('to-delete@example.com', 'هدف');

  const selfDelete = await fetch(`${BASE}/api/admin/users/${1}`, {
    method: 'DELETE', headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(selfDelete.status, 400);

  const nonAdmin = await fetch(`${BASE}/api/admin/users/${target.user.id}`, {
    method: 'DELETE', headers: { authorization: `Bearer ${target.token}` },
  });
  assert.equal(nonAdmin.status, 403);

  const ok = await fetch(`${BASE}/api/admin/users/${target.user.id}`, {
    method: 'DELETE', headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.deletedUser.id, target.user.id);

  const login = await api('/api/auth/login', {
    method: 'POST', auth: false,
    body: { email: 'to-delete@example.com', password: 'password123' },
  });
  assert.equal(login.status, 401);
});

test('deletion endpoints reject unauthenticated calls', async () => {
  const del = await fetch(`${BASE}/api/auth/me`, { method: 'DELETE' });
  assert.equal(del.status, 401);
  const org = await fetch(`${BASE}/api/orgs/1`, { method: 'DELETE' });
  assert.equal(org.status, 401);
  const admin = await fetch(`${BASE}/api/admin/users/1`, { method: 'DELETE' });
  assert.equal(admin.status, 401);
});
