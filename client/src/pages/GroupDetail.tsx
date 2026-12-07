import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  api,
  formatCents,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  type GroupDetail as GroupDetailT,
  type Analytics,
} from '../lib/api';

const CATEGORIES = Object.keys(CATEGORY_LABELS);

export default function GroupDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<GroupDetailT | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showExpense, setShowExpense] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    description: '',
    amount: '',
    category: 'other',
    paidById: '',
  });
  const [memberEmail, setMemberEmail] = useState('');

  const loadAll = useCallback(async () => {
    if (!id) return;
    try {
      const [group, stats] = await Promise.all([
        api.getGroup(id),
        api.analytics(id),
      ]);
      setData(group);
      setAnalytics(stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load group.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    loadAll();
  }, [id, loadAll]);

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!id) return;
    setError('');
    try {
      await api.addExpense(id, {
        description: expenseForm.description.trim(),
        amount: parseFloat(expenseForm.amount),
        category: expenseForm.category,
        paidById: expenseForm.paidById || undefined,
      });
      setExpenseForm({ description: '', amount: '', category: 'other', paidById: '' });
      setShowExpense(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add expense.');
    }
  }

  async function deleteExpense(expenseId: string) {
    if (!id) return;
    try {
      await api.deleteExpense(id, expenseId);
      await loadAll();
    } catch {
      setError('Failed to delete expense.');
    }
  }

  async function settleUp(fromUserId: string, toUserId: string, amountCents: number) {
    if (!id) return;
    try {
      await api.settle(id, toUserId, amountCents / 100);
      await loadAll();
      void fromUserId;
    } catch {
      setError('Failed to settle up.');
    }
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    if (!id) return;
    setError('');
    try {
      await api.addMember(id, memberEmail.trim());
      setMemberEmail('');
      setShowAddMember(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member.');
    }
  }

  function copyInvite() {
    if (data) {
      navigator.clipboard.writeText(data.group.inviteCode);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-gray-500">
        Loading group…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
        <h1 className="font-display text-2xl font-bold text-gray-900">
          Group not found
        </h1>
        <Link to="/dashboard" className="text-brand-600 hover:underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  const memberName = (userId: string) =>
    data.members.find((m) => m.userId === userId)?.name ?? 'Unknown';
  const memberColor = (userId: string) =>
    data.members.find((m) => m.userId === userId)?.avatarColor ?? 'gray';

  const categoryData = (analytics?.byCategory ?? []).map((c) => ({
    name: CATEGORY_LABELS[c.category] ?? c.category,
    value: c.amountCents / 100,
    color: CATEGORY_COLORS[c.category] ?? '#6b7280',
  }));

  const monthData = (analytics?.byMonth ?? []).map((m) => ({
    month: m.month,
    amount: m.amountCents / 100,
  }));

  const memberData = (analytics?.byMember ?? []).map((m) => ({
    name: memberName(m.userId),
    paid: m.paidCents / 100,
  }));

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top bar */}
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/dashboard')}
              className="rounded-xl px-2 py-1 text-gray-400 hover:text-gray-700"
              aria-label="Back"
            >
              ←
            </button>
            <span className="text-2xl">{data.group.emoji}</span>
            <div>
              <h1 className="font-display text-xl font-bold text-gray-900">
                {data.group.name}
              </h1>
              {data.group.description && (
                <p className="text-sm text-gray-500">{data.group.description}</p>
              )}
            </div>
          </div>
          <button
            onClick={copyInvite}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:border-brand-300"
            title="Copy invite code"
          >
            Code: {data.group.inviteCode} 📋
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {error && (
          <div className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* Stats + Members */}
        <section className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
            <h3 className="font-display text-lg font-bold text-gray-900">
              Total expenses
            </h3>
            <p className="font-display mt-2 text-3xl font-extrabold text-brand-600">
              {formatCents(data.expenses.reduce((s, e) => s + e.amountCents, 0))}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {data.expenses.length} expense{data.expenses.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm lg:col-span-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-gray-900">
                Members ({data.members.length})
              </h3>
              <button
                onClick={() => setShowAddMember((v) => !v)}
                className="rounded-xl border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:border-brand-300"
              >
                {showAddMember ? 'Cancel' : '+ Add member'}
              </button>
            </div>
            {showAddMember && (
              <form onSubmit={addMember} className="mt-3 flex gap-2">
                <input
                  type="email"
                  required
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="member@email.com"
                  className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 outline-none focus:border-brand-400"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
                >
                  Add
                </button>
              </form>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              {data.members.map((m) => (
                <div key={m.userId} className="flex items-center gap-2">
                  <div className={`avatar-${m.avatarColor} flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold`}>
                    {m.name[0].toUpperCase()}
                  </div>
                  <span className="text-sm text-gray-700">{m.name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Balances + Simplified debts */}
        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
            <h3 className="font-display text-lg font-bold text-gray-900">
              Net balances
            </h3>
            <ul className="mt-4 space-y-3">
              {data.balances.map((b) => (
                <li key={b.userId} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`avatar-${memberColor(b.userId)} flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold`}>
                      {memberName(b.userId)[0]}
                    </div>
                    <span className="text-sm text-gray-700">
                      {memberName(b.userId)}
                    </span>
                  </div>
                  <span
                    className={`font-display font-bold ${
                      b.net > 0
                        ? 'text-emerald-600'
                        : b.net < 0
                        ? 'text-rose-600'
                        : 'text-gray-400'
                    }`}
                  >
                    {b.net > 0 ? '+' : ''}
                    {formatCents(b.net)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
            <h3 className="font-display text-lg font-bold text-gray-900">
              Settle up
            </h3>
            {data.debts.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                ✓ All settled up — no outstanding debts!
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.debts.map((d, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="text-sm text-gray-700">
                      <span className="font-medium">{memberName(d.fromUserId)}</span>
                      <span className="text-gray-400"> pays </span>
                      <span className="font-medium">{memberName(d.toUserId)}</span>
                      <span className="ml-2 font-display font-bold text-gray-900">
                        {formatCents(d.amountCents)}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        settleUp(d.fromUserId, d.toUserId, d.amountCents)
                      }
                      className="shrink-0 rounded-xl border border-brand-500 px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50"
                    >
                      Settle
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Analytics charts */}
        <section className="mt-6 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
          <h3 className="font-display text-lg font-bold text-gray-900">
            Analytics
          </h3>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            {/* Category pie */}
            <div>
              <h4 className="text-sm font-medium text-gray-600">By category</h4>
              {categoryData.length > 0 ? (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => `$${v.toFixed(2)}`} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-60 items-center justify-center text-sm text-gray-400">
                  No expenses yet
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {categoryData.map((c, idx) => (
                  <span key={idx} className="flex items-center gap-1 text-xs text-gray-600">
                    <span
                      className="category-dot"
                      style={{ backgroundColor: c.color }}
                    />
                    {c.name}
                  </span>
                ))}
              </div>
            </div>

            {/* Monthly bar */}
            <div>
              <h4 className="text-sm font-medium text-gray-600">
                Monthly trend
              </h4>
              {monthData.length > 0 ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={monthData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: number) => `$${v.toFixed(2)}`} />
                    <Bar dataKey="amount" fill="#3b64f5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-60 items-center justify-center text-sm text-gray-400">
                  No expenses yet
                </div>
              )}
            </div>
          </div>

          {/* Member spend */}
          {memberData.length > 0 && (
            <div className="mt-6">
              <h4 className="text-sm font-medium text-gray-600">
                Paid per member
              </h4>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={memberData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={80}
                    tick={{ fontSize: 12 }}
                  />
                  <Tooltip formatter={(v: number) => `$${v.toFixed(2)}`} />
                  <Bar dataKey="paid" fill="#14b8a6" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Expenses */}
        <section className="mt-6 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-gray-900">
              Expenses
            </h3>
            <button
              onClick={() => setShowExpense((v) => !v)}
              className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
            >
              {showExpense ? 'Cancel' : '+ Add expense'}
            </button>
          </div>

          {showExpense && (
            <form onSubmit={addExpense} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={expenseForm.description}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, description: e.target.value })
                  }
                  placeholder="Description (e.g. Dinner)"
                  className="rounded-xl border border-gray-200 px-4 py-2.5 outline-none focus:border-brand-400"
                />
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={expenseForm.amount}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, amount: e.target.value })
                  }
                  placeholder="Amount ($)"
                  className="rounded-xl border border-gray-200 px-4 py-2.5 outline-none focus:border-brand-400"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={expenseForm.category}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, category: e.target.value })
                  }
                  className="rounded-xl border border-gray-200 px-4 py-2.5 outline-none focus:border-brand-400"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
                <select
                  value={expenseForm.paidById}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, paidById: e.target.value })
                  }
                  className="rounded-xl border border-gray-200 px-4 py-2.5 outline-none focus:border-brand-400"
                >
                  <option value="">Paid by me</option>
                  {data.members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      Paid by {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-brand-500 px-6 py-2.5 font-semibold text-white hover:bg-brand-600"
              >
                Add expense
              </button>
            </form>
          )}

          <ul className="mt-5 space-y-3">
            {data.expenses.length === 0 && (
              <li className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                No expenses yet. Add the first one!
              </li>
            )}
            {data.expenses.map((exp) => (
              <li
                key={exp.id}
                className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50/50 p-4"
              >
                <span
                  className="category-dot"
                  style={{
                    backgroundColor:
                      CATEGORY_COLORS[exp.category] ?? '#6b7280',
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-gray-900">
                    {exp.description}
                  </div>
                  <div className="truncate text-sm text-gray-500">
                    {memberName(exp.paidById)} paid ·{' '}
                    {CATEGORY_LABELS[exp.category] ?? exp.category}
                  </div>
                </div>
                <span className="font-display font-bold text-gray-900">
                  {formatCents(exp.amountCents)}
                </span>
                <button
                  onClick={() => deleteExpense(exp.id)}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium text-red-500 hover:bg-red-50"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
