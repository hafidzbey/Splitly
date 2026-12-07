<div align="center">

# Splitly

**Multi-user expense splitter with groups, balances & analytics**

[![React](https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Recharts](https://img.shields.io/badge/Recharts-2-8884d8?style=for-the-badge&logo=recharts&logoColor=white)](https://recharts.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-PostgreSQL-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![CI](https://github.com/hafidzbey/Splitly/actions/workflows/ci.yml/badge.svg)](https://github.com/hafidzbey/Splitly/actions)

</div>

---

## Overview

**Splitly** is a free, multi-user expense splitter (Splitwise-style). Create a group for a trip, dinner, or household, add members, and log shared expenses — Splitly tracks exactly **who owes whom**, simplifies tangled IOUs into the fewest payments, and visualizes spending with live charts.

It's a real, production-ready SaaS starter: JWT authentication, multi-tenant groups with membership checks, even-split computation in integer cents (no float errors), settlement payments, and analytics by category / member / month.

- **Multi-user & collaborative** — register/login, create or join groups via invite codes.
- **Expense tracking** — log expenses, split evenly (with remainder handling), delete.
- **Balance engine** — computes net balances and simplifies debts to minimal transfers.
- **Settle up** — record real payments between members to zero out debts.
- **Analytics** — Recharts pie (category), bar (monthly trend), and horizontal bar (per member).

---

## Interface & Workflow Showcase

<p align="center">
  <img src="docs/screenshot-landing.png" alt="Splitly Landing" width="100%" />
</p>

| Dashboard | Group Detail + Analytics |
| :---: | :---: |
| <img src="docs/screenshot-dashboard.png" alt="Splitly Dashboard" width="100%" /> | <img src="docs/screenshot-group.png" alt="Splitly Group Detail" width="100%" /> |

---

## Features

| Area | Detail |
| :--- | :--- |
| **Authentication** | Email/password registration, `bcrypt` hashing (cost 12), JWT session tokens (30d), protected routes via `requireAuth` |
| **Groups** | Create / delete (owner only); join via 8-char invite code; add members by email; membership enforced on every read/write |
| **Expenses** | Log with description, amount, category, payer, participants; even split in integer **cents** (remainder distributed); delete |
| **Balance engine** | `net = paid - share + settlements_in - settlements_out`; greedy two-pointer `simplifyDebts` minimizes transfers |
| **Settlements** | Record payments from one member to another; reflected in balances immediately |
| **Analytics** | Aggregates by category, member, and month (`YYYY-MM`), served to Recharts |
| **Validation** | All input validated with Zod on the server; amounts capped |
| **Security** | Passwords never returned; unique email index; cascade deletes; membership/ownership checks; parameterized queries via Drizzle |

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 5, React Router 6 | SPA with protected routes & group views |
| **Charts** | Recharts 2 | Pie, bar, and horizontal bar analytics |
| **Styling** | Tailwind CSS 3, Plus Jakarta Sans + Inter | Utility-first UI |
| **Backend** | Express 4, Node 22 (`tsx` dev / bundled `esm` prod) | REST API, static serving, SPA fallback |
| **ORM & DB** | Drizzle ORM, Drizzle Kit, `pg`, PostgreSQL | Type-safe schema, migrations, pooling |
| **Auth** | `bcryptjs`, `jsonwebtoken`, Zod | Hashing, sessions, validation |
| **IDs** | `nanoid` | Invite codes |

---

## Project Structure

```text
splitly/
├── client/
│   ├── index.html                      # HTML shell & fonts
│   └── src/
│       ├── lib/api.ts                  # Typed fetch client + types + formatters
│       ├── pages/
│       │   ├── Landing.tsx             # Marketing hero + features
│       │   ├── Login.tsx               # Sign-in
│       │   ├── Register.tsx            # Sign-up
│       │   ├── Dashboard.tsx           # Group list, create, join by code
│       │   └── GroupDetail.tsx         # Expenses, balances, settle, Recharts
│       ├── App.tsx                     # Routes + PrivateRoute guard
│       ├── main.tsx                    # React entry
│       └── index.css                   # Tailwind + avatar colors
├── server/
│   ├── index.ts                        # Express app, routes, static, SPA fallback
│   ├── auth.ts                         # bcrypt + JWT + requireAuth
│   ├── balances.ts                     # computeGroupBalances + simplifyDebts
│   ├── seed.ts                         # demo user + "Bali Trip" group
│   ├── routes/
│   │   ├── auth.ts                     # register / login / me
│   │   ├── groups.ts                   # CRUD + members + join + detail
│   │   └── expenses.ts                 # add/delete/list + settle + analytics
│   └── db/
│       ├── schema.ts                   # users/groups/members/expenses/splits/settlements
│       └── index.ts                    # pg Pool + Drizzle client
├── drizzle/                            # Generated SQL migrations
├── .env.example                        # Environment template (no secrets)
├── drizzle.config.ts                   # Drizzle Kit config
├── package.json                        # Scripts & dependencies
├── tailwind.config.js                  # Tailwind theme + brand palette
├── tsconfig.json                       # Strict TypeScript config
└── vite.config.ts                      # Vite + React + API proxy
```

---

## Application Architecture

```text
┌────────────────────────────────────────────────────────────────┐
│               Browser Client (React 18 + Vite + Recharts)       │
│                                                                │
│   Landing / Login / Register    Dashboard    GroupDetail        │
│         │                          │             │             │
└─────────┼──────────────────────────┼─────────────┼─────────────┘
          │   fetch /api/* (Bearer JWT)             │
┌─────────▼──────────────────────────▼─────────────▼─────────────┐
│                    Express API Server (:3000)                    │
│                                                                │
│  /api/auth/*    /api/groups/*                                   │
│  • register     • CRUD + members + join                         │
│  • login        • /:id (members, balances, debts)               │
│  • me           • /:id/expenses (add/delete/list, even split)   │
│  • bcrypt+JWT   • /:id/settle (record payment)                  │
│                 • /:id/analytics (category/member/month)        │
└──────────────────────────────┬───────────────────────────────────┘
                               │ Drizzle ORM / parameterized SQL
┌──────────────────────────────▼───────────────────────────────────┐
│                           PostgreSQL                              │
│  users • groups (invite_code) • group_members • expenses          │
│  expense_splits (per-user share) • settlements                    │
└──────────────────────────────────────────────────────────────────┘
```

### Balance Engine Flow
1. **Expense split** — when an expense is added, `amountCents / participants` gives each share; the integer remainder is distributed one cent at a time so shares always sum to the total.
2. **Net balance** — for each member: `paid (expenses they covered) - share (their splits) + settlements_received - settlements_sent`.
3. **Simplify** — `simplifyDebts` separates creditors (net > 0) and debtors (net < 0), then greedily matches the largest debtor to the largest creditor to produce the minimum set of transfers.

---

## How to Build & Run

### 1. Prerequisites
- **Node.js** `>= 20`
- **PostgreSQL** — local, or free hosted (Neon / Supabase / Railway)

### 2. Install dependencies
```bash
npm install --legacy-peer-deps
```

### 3. Configure environment
Copy `.env.example` to `.env` and fill in your database connection:
```env
PORT=3000
DATABASE_URL="postgresql://user:password@host:5432/splitly"
DB_SSL="true"
JWT_SECRET="a-long-random-secret"
CLIENT_URL="http://localhost:5173"
```

### 4. Apply the database schema
```bash
npm run db:push
```

### 5. (Optional) Seed a demo account + group
```bash
npm run db:seed
# demo@splitly.app / demo12345  ·  group "Bali Trip"
```

### 6. Development mode
Runs the API (port 3000) and Vite dev server (port 5173, proxying `/api`) together:
```bash
npm run dev
```

### 7. Type check & production build
```bash
npm run lint    # TypeScript type check
npm run build   # Builds client (Vite) + bundles server (esbuild)
npm start       # Serves API + built SPA on :3000
```

---

## API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health |
| `POST` | `/api/auth/register` | Public | Create account, return JWT + user |
| `POST` | `/api/auth/login` | Public | Sign in, return JWT + user |
| `GET` | `/api/auth/me` | Bearer | Current user profile |
| `GET` | `/api/groups` | Bearer | List own groups (with totals) |
| `POST` | `/api/groups` | Bearer | Create a group |
| `GET` | `/api/groups/:id` | Bearer | Group detail: members, expenses, balances, debts |
| `DELETE` | `/api/groups/:id` | Bearer | Delete group (owner only) |
| `POST` | `/api/groups/:id/members` | Bearer | Add member by email |
| `POST` | `/api/groups/join` | Bearer | Join group via invite code |
| `GET` | `/api/groups/:id/expenses` | Bearer | List expenses (newest first) |
| `POST` | `/api/groups/:id/expenses` | Bearer | Add expense (even split) |
| `DELETE` | `/api/groups/:id/expenses/:expenseId` | Bearer | Delete an expense |
| `POST` | `/api/groups/:id/settle` | Bearer | Record a payment |
| `GET` | `/api/groups/:id/analytics` | Bearer | Category / member / month aggregates |

---

## Deploy

### Render (recommended — subdomain `.onrender.com`)
This repo ships `render.yaml`. The production server is a single Node process serving the API + built SPA, so it deploys cleanly:

1. Provision a free PostgreSQL database (**Neon** or Render Postgres).
2. On Render → New → Blueprint → point at this repo (`render.yaml` is auto-detected).
3. Set `DATABASE_URL` and `PUBLIC_URL`/`CLIENT_URL`; `JWT_SECRET` is auto-generated.
4. After first deploy, run `npm run db:push` (and optionally `npm run db:seed`) against the database.

Build command: `npm install --legacy-peer-deps && npm run build` · Start command: `npm start` · Health check: `/api/health`.

### Vercel / Railway
Any Node 22 host works — build with `npm run build`, start with `npm start`, and provide the same environment variables.

---

## License

Released under the [MIT License](LICENSE).
