import { Link } from 'react-router-dom';
import { getToken } from '../lib/api';

const features = [
  {
    icon: '👥',
    title: 'Groups for any occasion',
    body: 'Trips, dinners, roommates, or a whole event — create a group and add members in seconds.',
  },
  {
    icon: '➗',
    title: 'Split automatically',
    body: 'Log an expense and Splitly divides it fairly, tracking exactly who owes whom.',
  },
  {
    icon: '📉',
    title: 'Simplified debts',
    body: 'We reduce tangled IOUs into the fewest possible payments — settle up in one go.',
  },
  {
    icon: '📊',
    title: 'Insightful analytics',
    body: 'See spending by category, member, and month with clear, live charts.',
  },
];

export default function Landing() {
  const authed = Boolean(getToken());

  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link to="/" className="font-display text-xl font-extrabold text-brand-600">
          Splitly
        </Link>
        <nav className="flex items-center gap-4 text-sm font-medium">
          {authed ? (
            <Link
              to="/dashboard"
              className="rounded-xl bg-brand-500 px-4 py-2 text-white hover:bg-brand-600"
            >
              Dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="text-gray-700 hover:text-brand-600">
                Log in
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-brand-500 px-4 py-2 text-white hover:bg-brand-600"
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 pb-20 pt-12 text-center">
        <h1 className="font-display text-4xl font-extrabold leading-tight text-gray-900 sm:text-6xl">
          Split expenses with{' '}
          <span className="text-brand-500">friends, stress-free</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-gray-600">
          Track shared costs, see exactly who owes whom, and settle up with
          clear analytics. Built for trips, roommates, and everything in between.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to={authed ? '/dashboard' : '/register'}
            className="w-full rounded-2xl bg-brand-500 px-8 py-3.5 text-center text-base font-semibold text-white shadow-lg shadow-brand-500/20 hover:bg-brand-600 sm:w-auto"
          >
            Start splitting free
          </Link>
          <Link
            to={authed ? '/dashboard' : '/login'}
            className="w-full rounded-2xl border border-gray-200 px-8 py-3.5 text-center text-base font-semibold text-gray-700 hover:border-brand-300 sm:w-auto"
          >
            Try the demo
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-gray-100 bg-gray-50/50 p-6 transition hover:border-brand-200"
            >
              <div className="text-3xl">{f.icon}</div>
              <h3 className="font-display mt-3 text-lg font-bold text-gray-900">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                {f.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-100 py-8 text-center text-sm text-gray-500">
        Built with ♥ by{' '}
        <a
          href="https://github.com/hafidzbey"
          className="font-medium text-brand-600 hover:underline"
        >
          hafidzbey
        </a>{' '}
        · Splitly
      </footer>
    </div>
  );
}
