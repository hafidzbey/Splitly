const TOKEN_KEY = 'splitly_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, { ...options, headers });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new Error(
      (data && (data.error as string)) || `Request failed (${res.status})`
    );
  }
  return data as T;
}

// --- Types ---
export interface User {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  createdAt: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  description: string;
  emoji: string;
  ownerId: string;
  inviteCode: string;
  totalCents: number;
  createdAt: string;
}

export interface GroupDetail {
  group: GroupSummary;
  members: {
    userId: string;
    name: string;
    email: string;
    avatarColor: string;
    joinedAt: string;
  }[];
  expenses: {
    id: string;
    description: string;
    amountCents: number;
    category: string;
    paidById: string;
    createdAt: string;
  }[];
  balances: { userId: string; paid: number; owes: number; net: number }[];
  debts: { fromUserId: string; toUserId: string; amountCents: number }[];
}

export interface Analytics {
  byCategory: { category: string; amountCents: number }[];
  byMember: { userId: string; paidCents: number }[];
  byMonth: { month: string; amountCents: number }[];
}

export interface Overview {
  totals: {
    groupCount: number;
    totalSpent: number;
    yourPaid: number;
    yourShare: number;
  };
  spendByMonth: { month: string; amountCents: number }[];
  topCategories: { category: string; amountCents: number }[];
  spendByGroup: { name: string; amountCents: number }[];
}

export const api = {
  register: (body: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: () => request<{ user: User }>('/auth/me'),

  listGroups: () => request<{ groups: GroupSummary[] }>('/groups'),
  overview: () => request<Overview>('/groups/overview'),
  createGroup: (body: {
    name: string;
    description?: string;
    emoji?: string;
  }) =>
    request<{ group: GroupSummary }>('/groups', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getGroup: (id: string) => request<GroupDetail>(`/groups/${id}`),
  deleteGroup: (id: string) =>
    request<{ deleted: string }>(`/groups/${id}`, { method: 'DELETE' }),
  addMember: (id: string, email: string) =>
    request<{ added: string }>(`/groups/${id}/members`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  joinGroup: (inviteCode: string) =>
    request<{ groupId: string }>('/groups/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    }),

  addExpense: (
    id: string,
    body: {
      description: string;
      amount: number;
      category?: string;
      paidById?: string;
    }
  ) =>
    request<{ expense: GroupDetail['expenses'][number] }>(
      `/groups/${id}/expenses`,
      { method: 'POST', body: JSON.stringify(body) }
    ),
  deleteExpense: (groupId: string, expenseId: string) =>
    request<{ deleted: string }>(
      `/groups/${groupId}/expenses/${expenseId}`,
      { method: 'DELETE' }
    ),
  settle: (groupId: string, toUserId: string, amount: number) =>
    request<unknown>(`/groups/${groupId}/settle`, {
      method: 'POST',
      body: JSON.stringify({ toUserId, amount }),
    }),
  analytics: (id: string) => request<Analytics>(`/groups/${id}/analytics`),
};

export function formatCents(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export const CATEGORY_COLORS: Record<string, string> = {
  food: '#f97316',
  transport: '#3b82f6',
  shopping: '#a855f7',
  entertainment: '#ec4899',
  utilities: '#14b8a6',
  travel: '#6366f1',
  other: '#6b7280',
};

export const CATEGORY_LABELS: Record<string, string> = {
  food: 'Food',
  transport: 'Transport',
  shopping: 'Shopping',
  entertainment: 'Fun',
  utilities: 'Utilities',
  travel: 'Travel',
  other: 'Other',
};
