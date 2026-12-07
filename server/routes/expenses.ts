import { Router, type Request, type Response } from 'express';
import { and, eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db';
import { expenses, expenseSplits, groupMembers, settlements } from '../db/schema';
import { requireAuth, getSession } from '../auth';
import { computeGroupBalances, simplifyDebts } from '../balances';

const router = Router();

const CATEGORIES = [
  'food',
  'transport',
  'shopping',
  'entertainment',
  'utilities',
  'travel',
  'other',
] as const;

const createExpenseSchema = z.object({
  description: z.string().min(1).max(120),
  amount: z.number().positive().max(10_000_000), // in major units
  category: z.enum(CATEGORIES).optional(),
  paidById: z.string().uuid().optional(), // defaults to current user
  participantIds: z.array(z.string().uuid()).min(1).optional(), // defaults to all members
});

const settleSchema = z.object({
  toUserId: z.string().uuid(),
  amount: z.number().positive().max(10_000_000),
});

function isMember(
  members: { userId: string }[],
  userId: string
): boolean {
  return members.some((m) => m.userId === userId);
}

async function assertMember(groupId: string, userId: string) {
  const rows = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        eq(groupMembers.userId, userId)
      )
    )
    .limit(1);
  return rows.length > 0;
}

// POST /api/groups/:id/expenses — add an expense, split evenly among participants
router.post(
  '/:id/expenses',
  requireAuth,
  async (req: Request, res: Response) => {
    const session = getSession(req)!;
    const groupId = req.params.id;

    if (!(await assertMember(groupId, session.userId))) {
      res.status(403).json({ error: 'You are not a member of this group.' });
      return;
    }

    const parsed = createExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    const members = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, groupId));

    const paidById = parsed.data.paidById ?? session.userId;
    if (!isMember(members, paidById)) {
      res.status(400).json({ error: 'paidById must be a group member.' });
      return;
    }

    const participants = parsed.data.participantIds ?? members.map((m) => m.userId);
    for (const p of participants) {
      if (!isMember(members, p)) {
        res.status(400).json({ error: 'All participants must be group members.' });
        return;
      }
    }

    const amountCents = Math.round(parsed.data.amount * 100);
    const [expense] = await db
      .insert(expenses)
      .values({
        groupId,
        description: parsed.data.description,
        amountCents,
        category: parsed.data.category ?? 'other',
        paidById,
      })
      .returning();

    // Split evenly; distribute remainder to first participants (in cents)
    const base = Math.floor(amountCents / participants.length);
    let remainder = amountCents - base * participants.length;
    await db.insert(expenseSplits).values(
      participants.map((userId) => {
        const share = base + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder--;
        return { expenseId: expense.id, userId, shareCents: share };
      })
    );

    res.status(201).json({ expense });
  }
);

// DELETE /api/groups/:id/expenses/:expenseId — delete an expense (payer or any member)
router.delete(
  '/:id/expenses/:expenseId',
  requireAuth,
  async (req: Request, res: Response) => {
    const session = getSession(req)!;
    const groupId = req.params.id;
    const expenseId = req.params.expenseId;

    if (!(await assertMember(groupId, session.userId))) {
      res.status(403).json({ error: 'You are not a member of this group.' });
      return;
    }

    const [deleted] = await db
      .delete(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId)))
      .returning({ id: expenses.id });

    if (!deleted) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ deleted: deleted.id });
  }
);

// GET /api/groups/:id/expenses — list expenses (newest first) with payer info
router.get(
  '/:id/expenses',
  requireAuth,
  async (req: Request, res: Response) => {
    const session = getSession(req)!;
    const groupId = req.params.id;

    if (!(await assertMember(groupId, session.userId))) {
      res.status(403).json({ error: 'You are not a member of this group.' });
      return;
    }

    const rows = await db
      .select({
        id: expenses.id,
        description: expenses.description,
        amountCents: expenses.amountCents,
        category: expenses.category,
        paidById: expenses.paidById,
        createdAt: expenses.createdAt,
      })
      .from(expenses)
      .where(eq(expenses.groupId, groupId))
      .orderBy(desc(expenses.createdAt));

    res.json({ expenses: rows });
  }
);

// POST /api/groups/:id/settle — record a payment between members
router.post(
  '/:id/settle',
  requireAuth,
  async (req: Request, res: Response) => {
    const session = getSession(req)!;
    const groupId = req.params.id;

    if (!(await assertMember(groupId, session.userId))) {
      res.status(403).json({ error: 'You are not a member of this group.' });
      return;
    }

    const parsed = settleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    const amountCents = Math.round(parsed.data.amount * 100);
    const [settlement] = await db
      .insert(settlements)
      .values({
        groupId,
        fromUserId: session.userId,
        toUserId: parsed.data.toUserId,
        amountCents,
      })
      .returning();

    res.status(201).json({ settlement });
  }
);

// GET /api/groups/:id/analytics — category breakdown + member spend + balance
router.get(
  '/:id/analytics',
  requireAuth,
  async (req: Request, res: Response) => {
    const session = getSession(req)!;
    const groupId = req.params.id;

    if (!(await assertMember(groupId, session.userId))) {
      res.status(403).json({ error: 'You are not a member of this group.' });
      return;
    }

    const rows = await db
      .select({
        category: expenses.category,
        amountCents: expenses.amountCents,
        paidById: expenses.paidById,
        createdAt: expenses.createdAt,
      })
      .from(expenses)
      .where(eq(expenses.groupId, groupId));

    // Category totals
    const categoryMap = new Map<string, number>();
    for (const r of rows) {
      categoryMap.set(r.category, (categoryMap.get(r.category) ?? 0) + r.amountCents);
    }
    const byCategory = Array.from(categoryMap.entries()).map(([category, cents]) => ({
      category,
      amountCents: cents,
    }));

    // Member totals paid
    const memberMap = new Map<string, number>();
    for (const r of rows) {
      memberMap.set(r.paidById, (memberMap.get(r.paidById) ?? 0) + r.amountCents);
    }
    const byMember = Array.from(memberMap.entries()).map(([userId, cents]) => ({
      userId,
      paidCents: cents,
    }));

    // Monthly trend
    const monthMap = new Map<string, number>();
    for (const r of rows) {
      const key = new Date(r.createdAt).toISOString().slice(0, 7);
      monthMap.set(key, (monthMap.get(key) ?? 0) + r.amountCents);
    }
    const byMonth = Array.from(monthMap.entries())
      .map(([month, cents]) => ({ month, amountCents: cents }))
      .sort((a, b) => a.month.localeCompare(b.month));

    const balances = await computeGroupBalances(groupId);
    const debts = simplifyDebts(balances);

    res.json({ byCategory, byMember, byMonth, balances, debts });
  }
);

export default router;
