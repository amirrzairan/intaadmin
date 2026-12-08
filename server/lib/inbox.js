import { EventEmitter } from 'node:events';
import { q } from './db.js';
import { decryptJson } from './auth.js';
import { getProvider } from '../providers/index.js';

export const bus = new EventEmitter();
bus.setMaxListeners(0);

export function publicMessage(row) {
  return {
    ...row,
    attachments: safeJson(row.attachments, []),
  };
}

export function safeJson(value, fallback) {
  try { return JSON.parse(value); } catch { return fallback; }
}

export function publicContact(row) {
  return { ...row, tags: safeJson(row.tags, []) };
}

/**
 * Finds or creates the contact + conversation pair for an inbound message.
 */
export function upsertInbox({ orgId, channel, envelope }) {
  let contact = q.get(
    'SELECT * FROM contacts WHERE channel_id = ? AND external_id = ?',
    channel.id, envelope.chatId
  );

  if (!contact) {
    const info = q.run(
      `INSERT INTO contacts (org_id, channel_id, external_id, name, username, phone, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
      orgId, channel.id, envelope.chatId, envelope.name || null, envelope.username || null, envelope.phone || null
    );
    contact = q.get('SELECT * FROM contacts WHERE id = ?', info.lastInsertRowid);
  } else if ((envelope.name && !contact.name) || (envelope.username && !contact.username)) {
    q.run(
      'UPDATE contacts SET name = COALESCE(name, ?), username = COALESCE(username, ?), phone = COALESCE(phone, ?), last_seen_at = datetime(\'now\') WHERE id = ?',
      envelope.name || null, envelope.username || null, envelope.phone || null, contact.id
    );
    contact = q.get('SELECT * FROM contacts WHERE id = ?', contact.id);
  }

  let conversation = q.get('SELECT * FROM conversations WHERE channel_id = ? AND contact_id = ?', channel.id, contact.id);
  if (!conversation) {
    const info = q.run(
      'INSERT INTO conversations (org_id, channel_id, contact_id) VALUES (?, ?, ?)',
      orgId, channel.id, contact.id
    );
    conversation = q.get('SELECT * FROM conversations WHERE id = ?', info.lastInsertRowid);
  }
  return { contact, conversation };
}

export function storeMessage({ orgId, conversationId, direction, senderType, senderUserId = null, body, attachments = [], status = 'sent', providerMessageId = null, error = null, isNote = false, ts = null }) {
  const info = q.run(
    `INSERT INTO messages (org_id, conversation_id, direction, sender_type, sender_user_id, body, attachments, status, provider_message_id, error, is_note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')))`,
    orgId, conversationId, direction, senderType, senderUserId, body ?? null,
    JSON.stringify(attachments), status, providerMessageId, error, isNote ? 1 : 0, ts
  );
  const msg = q.get('SELECT * FROM messages WHERE id = ?', info.lastInsertRowid);
  const preview = (body || (attachments.length ? '📎 پیوست' : '')).slice(0, 160);
  q.run(
    `UPDATE conversations
        SET last_message_at = ?, last_message_preview = ?,
            unread_count = CASE WHEN ? = 'inbound' THEN unread_count + 1 ELSE unread_count END
      WHERE id = ?`,
    msg.created_at, preview, direction, conversationId
  );
  return msg;
}

export function emitMessage(orgId, conversationId, message) {
  bus.emit('event', { orgId, type: 'message', conversationId, message: publicMessage(message) });
}

export function emitTyping(orgId, conversationId, payload) {
  bus.emit('event', { orgId, type: 'conversation', conversationId, conversation: payload });
}

/**
 * Handles one inbound normalised envelope: persists, broadcasts, auto-answers.
 */
export async function handleInbound({ orgId, channel, envelope }) {
  if (!envelope?.chatId) return null;
  const blocked = q.get(
    'SELECT is_blocked FROM contacts WHERE channel_id = ? AND external_id = ?',
    channel.id, envelope.chatId
  );
  const { contact, conversation } = upsertInbox({ orgId, channel, envelope });
  if (contact.is_blocked || blocked?.is_blocked) return { skipped: 'blocked' };

  const msg = storeMessage({
    orgId,
    conversationId: conversation.id,
    direction: 'inbound',
    senderType: 'contact',
    body: envelope.text || '',
    attachments: envelope.attachments || [],
    providerMessageId: envelope.providerMessageId || null,
    status: 'received',
  });
  emitMessage(orgId, conversation.id, msg);

  // Auto-reply / welcome message support for webchat
  const credentials = decryptJson(channel.credentials);
  const settings = safeJson(q.get('SELECT settings FROM orgs WHERE id = ?', orgId)?.settings, {});
  const welcomeText = channel.type === 'webchat'
    ? (credentials.welcome || settings.welcome || 'سلام! پیام شما دریافت شد. همکاران ما به‌زودی پاسخ می‌دهند.')
    : null;

  if (channel.type === 'webchat' && conversation.last_message_at === null && welcomeText) {
    const auto = storeMessage({
      orgId,
      conversationId: conversation.id,
      direction: 'outbound',
      senderType: 'bot',
      body: welcomeText,
    });
    emitMessage(orgId, conversation.id, auto);
  }

  // Out-of-hours auto responder
  const autoReply = settings.autoReply;
  if (autoReply?.enabled && autoReply.text && channel.type !== 'webchat') {
    const sentAlready = q.get(
      "SELECT id FROM messages WHERE conversation_id = ? AND sender_type = 'bot' ORDER BY id DESC LIMIT 1",
      conversation.id
    );
    if (!sentAlready) {
      try {
        const result = await sendOutbound({ orgId, channel, chatId: contact.external_id, text: autoReply.text, senderType: 'bot' });
        emitMessage(orgId, conversation.id, result.message);
      } catch {
        /* auto-reply failures should never break webhook ingestion */
      }
    }
  }

  return { contact, conversation, message: msg };
}

/**
 * Sends an outbound message through the channel provider and stores the result.
 */
export async function sendOutbound({ orgId, channel, chatId, text, senderUserId = null, senderType = 'agent', attachments = [] }) {
  const provider = getProvider(channel.type);
  if (!provider) throw new Error('نوع کانال پشتیبانی نمی‌شود.');
  const credentials = decryptJson(channel.credentials);

  const contact = q.get('SELECT * FROM contacts WHERE channel_id = ? AND external_id = ?', channel.id, chatId);
  if (!contact) throw new Error('مخاطب یافت نشد.');
  if (contact.is_blocked) throw new Error('این مخاطب مسدود شده است.');

  let conversation = q.get('SELECT * FROM conversations WHERE channel_id = ? AND contact_id = ?', channel.id, contact.id);
  if (!conversation) {
    const info = q.run('INSERT INTO conversations (org_id, channel_id, contact_id) VALUES (?, ?, ?)', orgId, channel.id, contact.id);
    conversation = q.get('SELECT * FROM conversations WHERE id = ?', info.lastInsertRowid);
  }

  const pending = storeMessage({
    orgId,
    conversationId: conversation.id,
    direction: 'outbound',
    senderType,
    senderUserId,
    body: text,
    attachments,
    status: 'pending',
  });
  emitMessage(orgId, conversation.id, pending);

  try {
    const result = await provider.send(credentials, { chatId, text, attachments });
    q.run(
      "UPDATE messages SET status = ?, provider_message_id = ? WHERE id = ?",
      result.mock ? 'mock-sent' : 'sent', result.providerMessageId || null, pending.id
    );
    q.run('UPDATE channels SET last_error = NULL, status = ?, updated_at = ? WHERE id = ?', 'connected', new Date().toISOString(), channel.id);
    const saved = q.get('SELECT * FROM messages WHERE id = ?', pending.id);
    emitMessage(orgId, conversation.id, saved);
    return { message: saved, conversation };
  } catch (err) {
    q.run('UPDATE messages SET status = ?, error = ? WHERE id = ?', 'failed', String(err.message || err), pending.id);
    q.run('UPDATE channels SET last_error = ?, status = ?, updated_at = ? WHERE id = ?', String(err.message || err), 'error', new Date().toISOString(), channel.id);
    const saved = q.get('SELECT * FROM messages WHERE id = ?', pending.id);
    emitMessage(orgId, conversation.id, saved);
    const wrapped = new Error(`ارسال ناموفق: ${err.message}`);
    wrapped.messageRecord = saved;
    throw wrapped;
  }
}
