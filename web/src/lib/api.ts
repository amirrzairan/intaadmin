export type Org = { org_id: number; role: Role; org_name: string; slug: string; plan: string };
export type Role = 'owner' | 'admin' | 'agent' | 'viewer';

export type User = {
  id: number;
  email: string;
  name: string;
  isPlatformAdmin: boolean;
  createdAt: string;
};

const TOKEN_KEY = 'hp_token';

export const auth = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  set(token: string | null) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  },
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const token = auth.token;
  if (token) headers.authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method: options.method || 'GET',
    headers,
    credentials: 'same-origin',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }

  if (!res.ok) {
    if (res.status === 401) auth.set(null);
    throw new ApiError(data?.error || 'خطای غیرمنتظره رخ داد.', res.status);
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User; orgs: Org[]; activeOrgId: number }>('/auth/login', { method: 'POST', body: { email, password } }),
  register: (body: { email: string; name: string; password: string; orgName?: string }) =>
    request<{ token: string; user: User; orgs: Org[]; activeOrgId: number }>('/auth/register', { method: 'POST', body }),
  me: () => request<{ user: User; orgs: Org[]; activeOrgId: number | null }>('/auth/me'),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  updateProfile: (body: { name?: string; password?: string; currentPassword?: string }) =>
    request<{ ok: boolean; user: User }>('/auth/me', { method: 'PATCH', body }),

  stats: (orgId: number) => request<any>(`/${orgId}/stats`),
  orgs: () => request<{ orgs: Org[] }>('/orgs'),
  createOrg: (name: string) => request<{ org: any; orgs: Org[] }>('/orgs', { method: 'POST', body: { name } }),
  settings: (orgId: number) => request<{ settings: any }>(`/orgs/${orgId}/settings`),
  saveSettings: (orgId: number, body: any) => request<{ settings: any }>(`/orgs/${orgId}/settings`, { method: 'PATCH', body }),
  activity: (orgId: number) => request<{ items: any[] }>(`/orgs/${orgId}/activity`),

  members: (orgId: number) => request<{ members: any[] }>(`/orgs/${orgId}/members`),
  addMember: (orgId: number, body: { email: string; name?: string; password?: string; role: string }) =>
    request<any>(`/orgs/${orgId}/members`, { method: 'POST', body }),
  setRole: (orgId: number, userId: number, role: string) =>
    request<any>(`/orgs/${orgId}/members/${userId}`, { method: 'PATCH', body: { role } }),
  removeMember: (orgId: number, userId: number) =>
    request<any>(`/orgs/${orgId}/members/${userId}`, { method: 'DELETE' }),

  channelTypes: () => request<{ types: ChannelType[] }>('/types'),
  channels: (orgId: number) => request<{ channels: Channel[]; canManage: boolean }>(`/${orgId}/channels`),
  createChannel: (orgId: number, body: { type: string; name: string; credentials: Record<string, string> }) =>
    request<{ channel: Channel }>(`/${orgId}/channels`, { method: 'POST', body }),
  updateChannel: (orgId: number, id: number, body: any) =>
    request<{ channel: Channel }>(`/${orgId}/channels/${id}`, { method: 'PATCH', body }),
  deleteChannel: (orgId: number, id: number) =>
    request<{ ok: boolean }>(`/${orgId}/channels/${id}`, { method: 'DELETE' }),
  testChannel: (orgId: number, id: number, chatId: string) =>
    request<{ ok: boolean; mock: boolean; message: string }>(`/${orgId}/channels/${id}/test`, { method: 'POST', body: { chatId } }),

  conversations: (orgId: number, params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request<{ conversations: Conversation[] }>(`/${orgId}/conversations${qs ? `?${qs}` : ''}`);
  },
  conversation: (orgId: number, id: number) =>
    request<{ conversation: ConversationDetail; messages: Message[] }>(`/${orgId}/conversations/${id}`),
  sendMessage: (orgId: number, id: number, text: string) =>
    request<{ message: Message }>(`/${orgId}/conversations/${id}/messages`, { method: 'POST', body: { text } }),
  addNote: (orgId: number, id: number, text: string) =>
    request<{ message: Message }>(`/${orgId}/conversations/${id}/notes`, { method: 'POST', body: { text } }),
  updateConversation: (orgId: number, id: number, body: any) =>
    request<any>(`/${orgId}/conversations/${id}`, { method: 'PATCH', body }),
  bulkConversations: (orgId: number, body: { ids: number[]; action: string; value?: unknown }) =>
    request<any>(`/${orgId}/conversations/bulk`, { method: 'POST', body }),

  contacts: (orgId: number, params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request<{ contacts: Contact[] }>(`/${orgId}/contacts${qs ? `?${qs}` : ''}`);
  },
  updateContact: (orgId: number, id: number, body: any) =>
    request<{ contact: Contact }>(`/${orgId}/contacts/${id}`, { method: 'PATCH', body }),

  quickReplies: (orgId: number) => request<{ items: QuickReply[] }>(`/${orgId}/quick-replies`),
  createQuickReply: (orgId: number, body: { title: string; body: string }) =>
    request<{ item: QuickReply }>(`/${orgId}/quick-replies`, { method: 'POST', body }),
  deleteQuickReply: (orgId: number, id: number) =>
    request<any>(`/${orgId}/quick-replies/${id}`, { method: 'DELETE' }),

  apiKeys: (orgId: number) => request<{ keys: ApiKey[] }>(`/orgs/${orgId}/api-keys`),
  createApiKey: (orgId: number, name: string) =>
    request<{ key: string; note: string }>(`/orgs/${orgId}/api-keys`, { method: 'POST', body: { name } }),
  deleteApiKey: (orgId: number, id: number) =>
    request<any>(`/orgs/${orgId}/api-keys/${id}`, { method: 'DELETE' }),

  /* labels (marking system) */
  labels: (orgId: number) => request<{ labels: Label[] }>(`/${orgId}/labels`),
  createLabel: (orgId: number, body: { name: string; color: string; description?: string }) =>
    request<{ label: Label }>(`/${orgId}/labels`, { method: 'POST', body }),
  updateLabel: (orgId: number, id: number, body: { name?: string; color?: string; description?: string }) =>
    request<{ label: Label }>(`/${orgId}/labels/${id}`, { method: 'PATCH', body }),
  deleteLabel: (orgId: number, id: number) => request<any>(`/${orgId}/labels/${id}`, { method: 'DELETE' }),
  attachLabel: (orgId: number, convId: number, labelId: number) =>
    request<{ labels: Label[] }>(`/${orgId}/conversations/${convId}/labels`, { method: 'POST', body: { labelId } }),
  detachLabel: (orgId: number, convId: number, labelId: number) =>
    request<{ labels: Label[] }>(`/${orgId}/conversations/${convId}/labels/${labelId}`, { method: 'DELETE' }),

  /* analytics */
  reports: (orgId: number, days = 30) => request<Reports>(`/${orgId}/reports?days=${days}`),
  search: (orgId: number, q: string) =>
    request<{ conversations: any[]; contacts: any[]; messages: any[] }>(`/${orgId}/search?q=${encodeURIComponent(q)}`),
  exportCsv: (orgId: number, kind: 'conversations' | 'contacts' | 'messages') =>
    fetch(`/api/${orgId}/export/${kind}`, {
      headers: auth.token ? { authorization: `Bearer ${auth.token}` } : {},
    }).then(async (res) => {
      if (!res.ok) throw new ApiError('خروجی گرفتن ناموفق بود.', res.status);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `hamrah-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    }),

  /* ---- danger zone: deletions ---- */
  deleteMe: (body: { confirm: string; password: string }) =>
    request<{ ok: boolean; deletedOrgs: string[] }>('/auth/me', { method: 'DELETE', body }),
  deleteOrg: (orgId: number, confirmName: string) =>
    request<{ ok: boolean; deleted: { name: string; members: number; conversations: number } }>(
      `/orgs/${orgId}`, { method: 'DELETE', body: { confirmName } }
    ),
  adminDeleteUser: (id: number) =>
    request<{ ok: boolean; deletedUser: { id: number; email: string }; deletedOrgs: string[] }>(
      `/admin/users/${id}`, { method: 'DELETE' }
    ),

  /* ---- full wipe / backups ---- */
  wipePreview: () => request<{ counts: Record<string, number>; phrase: string; backupDirectory: string }>('/admin/wipe-preview'),
  wipe: (body: { confirm: string; password: string; skipBackup?: boolean }) =>
    request<{ ok: boolean; deleted: Record<string, number>; backup: { name: string; sizeMb: string } | null; message: string }>(
      '/admin/wipe', { method: 'POST', body }
    ),
  backups: () => request<{ backups: { name: string; sizeMb: string; createdAt: string }[]; directory: string }>('/admin/backups'),
  createBackup: () => request<{ ok: boolean; backup: { name: string; sizeMb: string } }>('/admin/backups', { method: 'POST' }),
  restoreBackup: (name: string, password: string) =>
    request<{ ok: boolean; message: string }>('/admin/restore', { method: 'POST', body: { name, password } }),

  adminOverview: () => request<any>('/admin/overview'),
  adminUpdateUser: (id: number, body: any) => request<any>(`/admin/users/${id}`, { method: 'PATCH', body }),
};

export type ChannelType = {
  type: string;
  label: string;
  fields: { key: string; label: string; required?: boolean; secret?: boolean; help?: string; placeholder?: string }[];
  webhookHint: string;
};

export type Channel = {
  id: number;
  type: string;
  label: string;
  name: string;
  status: string;
  lastError: string | null;
  credentials: Record<string, string>;
  hasCredentials: boolean;
  createdAt: string;
};

export type Label = { id: number; name: string; color: string; description?: string | null; usage_count?: number };

export type Reports = {
  days: number;
  totals: Record<string, number>;
  avgResponseSeconds: number | null;
  daily: { day: string; inbound: number; outbound: number; total: number }[];
  hourly: { hour: number; total: number }[];
  byChannel: { id: number; type: string; name: string; conversations: number; messages: number }[];
  byAgent: { id: number; name: string; email: string; messages: number; conversations: number }[];
  byLabel: { id: number; name: string; color: string; conversations: number }[];
  byStatus: { status: string; total: number }[];
  topContacts: { id: number; name: string | null; username: string | null; phone: string | null; messages: number }[];
  topTags: { name: string; count: number }[];
};

export type Conversation = {
  id: number;
  status: 'open' | 'pending' | 'closed';
  unread_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  assignee_id: number | null;
  assignee_name: string | null;
  contact_id: number;
  contact_name: string | null;
  username: string | null;
  phone: string | null;
  tags: string[];
  channel_type: string;
  channel_id: number;
  channel_name: string;
  labels: Label[];
};

export type ConversationDetail = Conversation & {
  contact_name: string | null;
  labels: Label[];
  email: string | null;
  avatar_url: string | null;
  is_blocked: number;
  external_id: string;
};

export type Message = {
  id: number;
  conversation_id: number;
  direction: 'inbound' | 'outbound';
  sender_type: string;
  sender_user_id: number | null;
  sender_name?: string | null;
  body: string | null;
  attachments: any[];
  status: string;
  error: string | null;
  is_note: number;
  created_at: string;
};

export type Contact = {
  id: number;
  name: string | null;
  username: string | null;
  phone: string | null;
  email: string | null;
  tags: string[];
  notes: string | null;
  is_blocked: number;
  channel_type: string;
  channel_name: string;
  conversation_count: number;
  last_seen_at: string | null;
  created_at: string;
};

export type QuickReply = { id: number; title: string; body: string };
export type ApiKey = { id: number; name: string; prefix: string; created_at: string; last_used_at: string | null };
