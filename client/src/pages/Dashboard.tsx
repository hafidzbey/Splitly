import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, getToken, setToken, formatCents, type User, type GroupSummary } from '../lib/api';

export default function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', emoji: '💰', description: '' });
  const [joinCode, setJoinCode] = useState('');
  const [message, setMessage] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [me, groupData] = await Promise.all([api.me(), api.listGroups()]);
      setUser(me.user);
      setGroups(groupData.groups);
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
