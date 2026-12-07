import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  api,
  getToken,
  setToken,
  formatCents,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  type User,
  type GroupSummary,
  type Overview,
} from '../lib/api';

const BRAND = '#3b64f5';

export default function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', emoji: '💰', description: '' });
  const [joinCode, setJoinCode] = useState('');
  const [message, setMessage] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [me, groupData, ov] = await Promise.all([
        api.me(),
        api.listGroups(),
        api.overview(),
      ]);
      setUser(me.user);
      setGroups(groupData.groups);
      setOverview(ov);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!getToken()) {
      navigate('/login');
      return;
    }
    loadAll();
  }, [loadAll, navigate]);

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const { group } = await api.createGroup({
        name: form.name.trim(),
        emoji: form.emoji || '💰',
        description: form.description.trim(),
      });
      setGroups((prev) => [group, ...prev]);
      setForm({ name: '', emoji: '💰', description: '' });
      setShowCreate(false);
      navigate(`/group/${group.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group.');
    }
  }

  async function joinGroup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const { groupId } = await api.joinGroup(joinCode.trim().toUpperCase());
      setJoinCode('');
      setMessage('Joined group successfully!');
      navigate(`/group/${groupId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join group.');
    }
  }

  function logout() {
    setToken(null);
    navigate('/');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-gray-500">
        Loading your groups…
      </div>
    );
  }

  const totalSpent = groups.reduce((sum, g) => sum + g.totalCents, 0);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top bar */}
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="font-display text-xl font-extrabold text-brand-600">
            Splitly
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center gap-2">
              <div className={`avatar-${user?.avatarColor} flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold`}>
                {user?.name?.[0]?.toUpperCase()}
              </div>
              <span className="font-medium text-gray-700">{user?.name}</span>
            </div>
            <button
              onClick={logout}
              className="rounded-xl px-3 py-2 font-medium text-gray-500 hover:text-red-600"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {error && (
          <div className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        )}

        {/* Stats header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-gray-900">
              Your groups
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              {groups.length} group{groups.length !== 1 ? 's' : ''} ·{' '}
              {formatCents(totalSpent)} tracked
            </p>
          </div>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="self-start rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            {showCreate ? 'Cancel' : '+ New group'}
          </button>
        </div>

        {/* Overview charts */}
        {overview && overview.totals.totalSpent > 0 && (
          <section className="mt-6 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-gray-900">
                  Spending overview
                </h3>
                <p className="text-sm text-gray-600">
                  Across {overview.totals.groupCount} group
                  {overview.totals.groupCount !== 1 ? 's' : ''} · you paid{' '}
                  {formatCents(overview.totals.yourPaid)} · your share{' '}
                  {formatCents(overview.totals.yourShare)}
                </p>
              </div>
              <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700">
                Last 6 months
              </span>
            </div>

            {/* KPI mini cards */}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl bg-gray-50 p-3 text-center">
                <div className="font-display text-xl font-bold text-gray-900">
                  {formatCents(overview.totals.totalSpent)}
                </div>
                <div className="text-xs text-gray-500">Total tracked</div>
              </div>
              <div className="rounded-2xl bg-gray-50 p-3 text-center">
                <div className="font-display text-xl font-bold text-gray-900">
                  {formatCents(overview.totals.yourPaid)}
                </div>
                <div className="text-xs text-gray-500">You paid</div>
              </div>
              <div className="rounded-2xl bg-gray-50 p-3 text-center">
                <div className="font-display text-xl font-bold text-gray-900">
                  {formatCents(overview.totals.yourShare)}
                </div>
                <div className="text-xs text-gray-500">Your share</div>
              </div>
              <div className="rounded-2xl bg-gray-50 p-3 text-center">
                <div className="font-display text-xl font-bold text-gray-900">
                  {formatCents(overview.totals.totalSpent - overview.totals.yourShare)}
                </div>
                <div className="text-xs text-gray-500">Net position</div>
              </div>
            </div>

            <div className="mt-5 grid gap-6 lg:grid-cols-3">
              {/* Monthly trend */}
              <div className="lg:col-span-2">
                <h4 className="text-sm font-semibold text-gray-700">
                  Monthly spending
                </h4>
                <div className="mt-2 h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={overview.spendByMonth.map((m) => ({
                        ...m,
                        amount: m.amountCents / 100,
                      }))}
                    >
                      <defs>
                        <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={BRAND} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={BRAND} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 10 }}
                        tickFormatter={(v: string) => {
                          const [, mm] = v.split('-');
                          return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][
                            Number(mm) - 1
                          ];
                        }}
                      />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v: number) => `$${v}`}
                      />
                      <Tooltip formatter={(v: number) => `$${v.toFixed(2)}`} />
                      <Area
                        type="monotone"
                        dataKey="amount"
                        stroke={BRAND}
                        strokeWidth={2}
                        fill="url(#sg)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Categories */}
              <div>
                <h4 className="text-sm font-semibold text-gray-700">
                  By category
                </h4>
                <div className="mt-2 h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={overview.topCategories.map((c) => ({
                          name: CATEGORY_LABELS[c.category] ?? c.category,
                          value: c.amountCents / 100,
                        }))}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={45}
                        outerRadius={75}
                        paddingAngle={3}
                      >
                        {overview.topCategories.map((c, i) => (
                          <Cell
                            key={i}
                            fill={CATEGORY_COLORS[c.category] ?? BRAND}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => `$${v.toFixed(2)}`} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* By group */}
            {overview.spendByGroup.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-gray-700">
                  Spend by group
                </h4>
                <div className="mt-2 h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={overview.spendByGroup.map((g) => ({
                        name: g.name,
                        amount: g.amountCents / 100,
                      }))}
                      layout="vertical"
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v: number) => `$${v}`}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={130}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip formatter={(v: number) => `$${v.toFixed(2)}`} />
                      <Bar dataKey="amount" fill={BRAND} radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Create group form */}
        {showCreate && (
          <form
            onSubmit={createGroup}
            className="mt-6 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm"
          >
            <h3 className="font-display text-lg font-bold text-gray-900">
              Create a new group
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-[64px_1fr]">
              <input
                value={form.emoji}
                onChange={(e) => setForm({ ...form, emoji: e.target.value })}
                maxLength={2}
                aria-label="Emoji"
                className="rounded-xl border border-gray-200 px-2 py-2.5 text-center text-xl outline-none focus:border-brand-400"
              />
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Group name (e.g. Bali Trip)"
                className="rounded-xl border border-gray-200 px-4 py-2.5 outline-none focus:border-brand-400"
              />
            </div>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Description (optional)"
              className="mt-3 w-full rounded-xl border border-gray-200 px-4 py-2.5 outline-none focus:border-brand-400"
            />
            <button
              type="submit"
              className="mt-4 rounded-xl bg-brand-500 px-6 py-2.5 font-semibold text-white hover:bg-brand-600"
            >
              Create group
            </button>
          </form>
        )}

        {/* Join by code */}
        <form
          onSubmit={joinGroup}
          className="mt-6 flex flex-col gap-3 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm sm:flex-row sm:items-center"
        >
          <div className="flex-1">
            <h3 className="font-display text-lg font-bold text-gray-900">
              Join a group
            </h3>
            <p className="text-sm text-gray-600">
              Have an invite code? Enter it below.
            </p>
          </div>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="INVITE CODE"
            className="rounded-xl border border-gray-200 px-4 py-2.5 font-mono text-sm uppercase outline-none focus:border-brand-400 sm:w-48"
          />
          <button
            type="submit"
            className="rounded-xl border border-brand-500 px-5 py-2.5 text-sm font-semibold text-brand-600 hover:bg-brand-50"
          >
            Join
          </button>
        </form>

        {/* Group cards */}
        {groups.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-gray-200 bg-white p-12 text-center">
            <div className="text-4xl">💰</div>
            <h3 className="font-display mt-3 text-lg font-bold text-gray-900">
              No groups yet
            </h3>
            <p className="mt-1 text-sm text-gray-600">
              Create your first group or join one with an invite code.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((g) => (
              <Link
                key={g.id}
                to={`/group/${g.id}`}
                className="group rounded-3xl border border-gray-100 bg-white p-6 shadow-sm transition hover:border-brand-300 hover:shadow-md"
              >
                <div className="text-3xl">{g.emoji}</div>
                <h3 className="font-display mt-3 text-lg font-bold text-gray-900 group-hover:text-brand-600">
                  {g.name}
                </h3>
                {g.description && (
                  <p className="mt-1 truncate text-sm text-gray-500">
                    {g.description}
                  </p>
                )}
                <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                  <span className="text-sm text-gray-500">Total</span>
                  <span className="font-display text-lg font-bold text-gray-900">
                    {formatCents(g.totalCents)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
