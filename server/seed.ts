import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { customAlphabet } from 'nanoid';
import { db, pool } from './db';
import { users, groups, groupMembers, expenses, expenseSplits } from './db/schema';
import { hashPassword } from './auth';

const nanoid = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);

async function seed() {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, 'demo@splitly.app'))
    .limit(1);

  if (existing.length > 0) {
    console.log('[seed] demo user already exists — skipping.');
    return;
  }

  const passwordHash = await hashPassword('demo12345');
  const [demo] = await db
    .insert(users)
    .values({
      name: 'Demo User',
      email: 'demo@splitly.app',
      passwordHash,
      avatarColor: 'indigo',
    })
    .returning();

  const [friend1] = await db
    .insert(users)
    .values({
      name: 'Alice',
      email: 'alice@splitly.app',
      passwordHash,
      avatarColor: 'emerald',
    })
    .returning();

  const [friend2] = await db
    .insert(users)
    .values({
      name: 'Bob',
      email: 'bob@splitly.app',
      passwordHash,
      avatarColor: 'rose',
    })
    .returning();

  const [group] = await db
    .insert(groups)
    .values({
      name: 'Bali Trip',
      description: 'Vacation expenses with friends',
      emoji: '🏝️',
      ownerId: demo.id,
      inviteCode: nanoid(),
    })
    .returning();

  await db.insert(groupMembers).values([
    { groupId: group.id, userId: demo.id },
    { groupId: group.id, userId: friend1.id },
    { groupId: group.id, userId: friend2.id },
  ]);

  const demoExpenses = [
    { description: 'Hotel (3 nights)', amount: 300, paidBy: demo.id, category: 'travel' },
    { description: 'Dinner at Jimbaran', amount: 85.5, paidBy: friend1.id, category: 'food' },
    { description: 'Scooter rental', amount: 45, paidBy: friend2.id, category: 'transport' },
    { description: 'Ubud Monkey Forest tickets', amount: 30, paidBy: demo.id, category: 'entertainment' },
  ];

  const allMembers = [demo.id, friend1.id, friend2.id];
  for (const e of demoExpenses) {
    const amountCents = Math.round(e.amount * 100);
    const [expense] = await db
      .insert(expenses)
      .values({
        groupId: group.id,
        description: e.description,
        amountCents,
        category: e.category,
        paidById: e.paidBy,
      })
      .returning();

    const base = Math.floor(amountCents / allMembers.length);
    let remainder = amountCents - base * allMembers.length;
    await db.insert(expenseSplits).values(
      allMembers.map((userId) => {
        const share = base + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder--;
        return { expenseId: expense.id, userId, shareCents: share };
      })
    );
  }

  console.log(
    '[seed] created demo user (demo@splitly.app / demo12345) with "Bali Trip" group.'
  );
}

seed()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error('[seed] failed:', err.message);
    await pool.end();
    process.exit(1);
  });
