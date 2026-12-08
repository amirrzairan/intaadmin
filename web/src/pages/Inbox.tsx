import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, auth, type Channel, type Conversation, type Message, type QuickReply } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, Badge, EmptyState, Spinner, Tabs } from '../components/ui';
import { STATUS_LABEL, channelMeta, faNum, formatTime, relativeTime } from '../lib/utils';

export default function Inbox() {
  const { org } = useSession();
  const orgId = org!.org_id;

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread' | 'mine' | 'closed'>('all');
  const [channelFilter, setChannelFilter] = useState('');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [sendError, setSendError] = useState('');
  const [showQuick, setShowQuick] = useState(false);
  const [mobileThread, setMobileThread] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const loadConversations = useCallback(async () => {
    const params: Record<string, string> = {};
    if (filter === 'unread') params.unread = '1';
    if (filter === 'mine') params.assignee = 'me';
    if (filter === 'closed') params.status = 'closed';
    if (channelFilter) params.channelId = channelFilter;
    if (search) params.search = search;
    const { conversations: list } = await api.conversations(orgId, params);
    setConversations(list);
    setLoadingList(false);
    return list;
  }, [orgId, filter, channelFilter, search]);

  useEffect(() => {
    setLoadingList(true);
    loadConversations().catch(() => setLoadingList(false));
  }, [loadConversations]);

  useEffect(() => {
    api.channels(orgId).then((r) => setChannels(r.channels)).catch(() => {});
    api.quickReplies(orgId).then((r) => setQuickReplies(r.items)).catch(() => {});
  }, [orgId]);

  const openConversation = useCallback(async (id: number) => {
    setSelectedId(id);
    setMobileThread(true);
    setLoadingThread(true);
    setSendError('');
    try {
      const { conversation, messages: msgs } = await api.conversation(orgId, id);
      setDetail(conversation);
      setMessages(msgs);
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unread_count: 0 } : c)));
    } finally {
      setLoadingThread(false);
    }
  }, [orgId]);

  /* Live updates (SSE) */
  useEffect(() => {
    const token = auth.token;
    if (!token) return;
    const source = new EventSource(`/api/orgs/${orgId}/events?token=${encodeURIComponent(token)}`);
    const onMessage = (ev: MessageEvent) => {
      const payload = JSON.parse(ev.data);
      void loadConversations();
      setSelectedId((current) => {
        if (current === payload.conversationId) {
          setMessages((prev) => (prev.some((m) => m.id === payload.message.id) ? prev : [...prev, payload.message]));
        }
        return current;
      });
    };
    source.addEventListener('message', onMessage as EventListener);
    return () => source.close();
  }, [orgId, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedId]);

  const selected = useMemo(() => conversations.find((c) => c.id === selectedId) || detail, [conversations, selectedId, detail]);

  async function send() {
    const text = draft.trim();
    if (!text || !selectedId) return;
    setSending(true);
    setSendError('');
    try {
      const result = mode === 'note'
        ? await api.addNote(orgId, selectedId, text)
        : await api.sendMessage(orgId, selectedId, text);
      setMessages((prev) => (prev.some((m) => m.id === result.message.id) ? prev : [...prev, result.message]));
      setDraft('');
      void loadConversations();
    } catch (err: any) {
      setSendError(err.message || 'ارسال ناموفق بود.');
      if (err?.message) void loadConversations();
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  async function setStatus(status: string) {
    if (!selectedId) return;
    await api.updateConversation(orgId, selectedId, { status });
    setDetail((d: any) => (d ? { ...d, status } : d));
    void loadConversations();
  }

  async function assignToMe() {
    if (!selectedId) return;
    await api.updateConversation(orgId, selectedId, { assignToMe: true });
    await openConversation(selectedId);
    void loadConversations();
  }

  return (
    <div className="flex h-full min-h-0">
      {/* Conversation list */}
      <div className={`flex w-full shrink-0 flex-col border-l border-slate-200 bg-white lg:w-[340px] ${mobileThread ? 'hidden lg:flex' : 'flex'}`}>
        <div className="border-b border-slate-100 p-3">
          <div className="mb-2 flex items-center justify-between">
            <h1 className="text-sm font-bold text-slate-900">صندوق ورودی</h1>
            <span className="badge bg-slate-100 text-slate-600">{faNum(conversations.length)} گفتگو</span>
          </div>
          <input
            className="input mb-2 text-xs"
            placeholder="جستجوی نام، شماره یا متن پیام..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Tabs
            value={filter}
            onChange={setFilter}
            tabs={[
              { id: 'all', label: 'همه' },
              { id: 'unread', label: 'خوانده‌نشده' },
              { id: 'mine', label: 'من' },
              { id: 'closed', label: 'بسته' },
            ]}
          />
          {channels.length > 0 && (
            <select className="input mt-2 text-[11px]" value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)}>
              <option value="">همه کانال‌ها</option>
              {channels.map((c) => (
                <option key={c.id} value={c.id}>{channelMeta(c.type).label} — {c.name}</option>
              ))}
            </select>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loadingList ? (
            <Spinner />
          ) : conversations.length === 0 ? (
            <EmptyState icon="💬" title="گفتگویی وجود ندارد" description="با اتصال کانال و دریافت پیام، گفتگوها اینجا ظاهر می‌شوند." />
          ) : (
            conversations.map((c) => {
              const meta = channelMeta(c.channel_type);
              const active = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  onClick={() => openConversation(c.id)}
                  className={`flex w-full items-start gap-2.5 border-b border-slate-50 px-3 py-3 text-right transition ${
                    active ? 'bg-brand-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="relative">
                    <Avatar name={c.contact_name} id={c.contact_id} />
                    <span className={`absolute -bottom-0.5 -left-0.5 grid h-4 w-4 place-items-center rounded-full text-[8px] text-white ${meta.color}`}>
                      {meta.icon}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-slate-800">{c.contact_name || c.username || c.phone || 'بدون نام'}</span>
                      <span className="shrink-0 text-[9px] text-slate-400">{relativeTime(c.last_message_at)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1">
                      <span className="truncate text-[11px] text-slate-500">{c.last_message_preview || '—'}</span>
                      {c.unread_count > 0 && (
                        <span className="grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-brand-600 px-1 text-[9px] font-bold text-white">
                          {faNum(c.unread_count)}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1">
                      <span className="text-[9px] text-slate-400">{c.channel_name}</span>
                      {c.assignee_name && <span className="badge bg-slate-100 text-slate-500">{c.assignee_name}</span>}
                      {c.status === 'closed' && <span className="badge bg-slate-100 text-slate-500">بسته</span>}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Thread */}
      <div className={`min-w-0 flex-1 flex-col bg-slate-50 ${mobileThread ? 'flex' : 'hidden lg:flex'}`}>
        {!selectedId ? (
          <div className="grid flex-1 place-items-center">
            <EmptyState icon="🗂️" title="یک گفتگو انتخاب کنید" description="برای مشاهده پیام‌ها و پاسخ‌دهی، یکی از گفتگوهای سمت راست را انتخاب کنید." />
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5">
              <button className="btn-ghost btn-sm lg:hidden" onClick={() => setMobileThread(false)}>←</button>
              <Avatar name={selected?.contact_name} id={selected?.contact_id} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-slate-900">{selected?.contact_name || 'بدون نام'}</div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span>{channelMeta(selected?.channel_type || '').label}</span>
                  {selected?.username && <span dir="ltr">@{selected.username}</span>}
                  {selected?.phone && <span dir="ltr">{selected.phone}</span>}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <select
                  className="input w-auto py-1 text-[10px]"
                  value={selected?.status || 'open'}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="open">باز</option>
                  <option value="pending">در انتظار</option>
                  <option value="closed">بسته</option>
                </select>
                <button className="btn-ghost btn-sm" onClick={assignToMe} title="واگذاری به من">👤 من</button>
              </div>
            </div>

            {/* Messages */}
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
              {loadingThread ? (
                <Spinner />
              ) : messages.length === 0 ? (
                <EmptyState icon="✉️" title="پیامی وجود ندارد" />
              ) : (
                <div className="mx-auto max-w-3xl space-y-2">
                  {messages.map((m) => {
                    const isNote = m.is_note === 1;
                    const mine = m.direction === 'outbound';
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-start' : 'justify-end'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3 py-2 text-[12px] leading-6 shadow-sm lg:max-w-[70%] ${
                            isNote
                              ? 'border border-amber-200 bg-amber-50 text-amber-900'
                              : mine
                              ? 'bg-brand-600 text-white'
                              : 'border border-slate-200 bg-white text-slate-800'
                          }`}
                        >
                          {isNote && <div className="mb-1 text-[9px] font-bold text-amber-600">یادداشت داخلی</div>}
                          <div className="whitespace-pre-wrap break-words">{m.body}</div>
                          <div className={`mt-1 flex items-center gap-1.5 text-[9px] ${mine && !isNote ? 'text-white/70' : 'text-slate-400'}`}>
                            <span>{formatTime(m.created_at)}</span>
                            {m.sender_name && <span>· {m.sender_name}</span>}
                            {m.sender_type === 'bot' && <span>· پاسخ خودکار</span>}
                            {m.status === 'failed' && <span className="text-rose-300">· ناموفق</span>}
                            {m.status === 'pending' && <span>· در حال ارسال</span>}
                            {m.status === 'mock-sent' && <span>· آزمایشی</span>}
                          </div>
                          {m.error && <div className="mt-1 text-[9px] text-rose-300">{m.error}</div>}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="border-t border-slate-200 bg-white p-2.5">
              {sendError && <div className="mb-2 rounded-lg bg-rose-50 px-3 py-1.5 text-[11px] text-rose-700">{sendError}</div>}
              <div className="mb-2 flex items-center gap-1.5">
                <div className="flex rounded-lg bg-slate-100 p-0.5">
                  <button
                    onClick={() => setMode('reply')}
                    className={`rounded-md px-2.5 py-1 text-[10px] font-medium ${mode === 'reply' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                  >
                    پاسخ
                  </button>
                  <button
                    onClick={() => setMode('note')}
                    className={`rounded-md px-2.5 py-1 text-[10px] font-medium ${mode === 'note' ? 'bg-amber-100 text-amber-800 shadow-sm' : 'text-slate-500'}`}
                  >
                    یادداشت داخلی
                  </button>
                </div>
                <button className="btn-ghost btn-sm relative" onClick={() => setShowQuick((s) => !s)}>
                  ⚡ پاسخ سریع
                </button>
                {mode === 'note' && <span className="text-[10px] text-amber-600">این متن به مشتری ارسال نمی‌شود</span>}
              </div>

              {showQuick && (
                <div className="mb-2 max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
                  {quickReplies.length === 0 ? (
                    <div className="text-[11px] text-slate-400">هنوز پاسخ سریعی نساخته‌اید. از صفحه تنظیمات اضافه کنید.</div>
                  ) : (
                    quickReplies.map((qr) => (
                      <button
                        key={qr.id}
                        className="mb-1 block w-full rounded-md bg-white px-2 py-1.5 text-right text-[11px] hover:bg-brand-50"
                        onClick={() => {
                          setDraft(qr.body);
                          setShowQuick(false);
                          textareaRef.current?.focus();
                        }}
                      >
                        <span className="font-medium text-slate-700">{qr.title}</span>
                        <span className="mr-1 text-slate-400">— {qr.body.slice(0, 60)}…</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  className={`input max-h-32 min-h-[42px] resize-none py-2 ${mode === 'note' ? 'border-amber-200 bg-amber-50' : ''}`}
                  placeholder={mode === 'note' ? 'یادداشت برای هم‌تیمی‌ها...' : 'پاسخ خود را بنویسید... (Enter برای ارسال، Shift+Enter خط جدید)'}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                />
                <button className="btn-primary h-[42px] shrink-0" onClick={send} disabled={sending || !draft.trim()}>
                  {sending ? '...' : 'ارسال'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
