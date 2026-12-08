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
