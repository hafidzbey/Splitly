import { Router, type Request, type Response } from 'express';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { customAlphabet } from 'nanoid';
import { z } from 'zod';
import { db } from '../db';
import { groups, groupMembers, users, expenses, expenseSplits } from '../db/schema';
import { requireAuth, getSession } from '../auth';
import { computeGroupBalances, simplifyDebts } from '../balances';

const router = Router();
const nanoid = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);

const createGroupSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(200).optional(),
  emoji: z.string().max(8).optional(),
});

// POST /api/groups — create a group (creator becomes owner + first member)
router.post('/', requireAuth, async (req: Request, res: Response) => {
  const session = getSession(req)!;
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }

  const [group] = await db
    .insert(groups)
    .values({
      name: parsed.data.name,
      description: parsed.data.description ?? '',
      emoji: parsed.data.emoji ?? '💰',
      ownerId: session.userId,
      inviteCode: nanoid(),
    })
    .returning();

  await db
    .insert(groupMembers)
    .values({ groupId: group.id, userId: session.userId });

  res.status(201).json({ group });
});

// GET /api/groups — list groups the user belongs to (with member count & total)
router.get('/', requireAuth, async (req: Request, res: Response) => {
  const session = getSession(req)!;

  const memberships = await db
    .select({ groupId: groupMembers.groupId })
    .from(groupMembers)
    .where(eq(groupMembers.userId, session.userId));

  const groupIds = memberships.map((m) => m.groupId);
  if (groupIds.length === 0) {
    res.json({ groups: [] });
    return;
  }

  const rows = await db
    .select()
    .from(groups)
    .where(inArray(groups.id, groupIds));

  const totals = await db
    .select({ groupId: expenses.groupId, amountCents: expenses.amountCents })
    .from(expenses)
    .where(inArray(expenses.groupId, groupIds));

  const totalMap = new Map<string, number>();
  for (const t of totals) {
    totalMap.set(t.groupId, (totalMap.get(t.groupId) ?? 0) + t.amountCents);
  }

  const result = rows.map((g) => ({
    ...g,
    totalCents: totalMap.get(g.id) ?? 0,
  }));

  res.json({ groups: result });
});

// GET /api/groups/overview — cross-group spending summary (define before :id)
router.get('/overview', requireAuth, async (req: Request, res: Response) => {
  const session = getSession(req)!;
  const userId = session.userId;

  const memberships = await db
    .select({ groupId: groupMembers.groupId })
    .from(groupMembers)
    .where(eq(groupMembers.userId, userId));
  const groupIds = memberships.map((m) => m.groupId);

  if (groupIds.length === 0) {
    res.json({
      totals: { groupCount: 0, totalSpent: 0, yourPaid: 0, yourShare: 0 },
      spendByMonth: [],
      topCategories: [],
      spendByGroup: [],
    });
    return;
  }

  const rows = await db
    .select({
      groupId: expenses.groupId,
      category: expenses.category,
      amountCents: expenses.amountCents,
      paidById: expenses.paidById,
      createdAt: expenses.createdAt,
    })
    .from(expenses)
    .where(inArray(expenses.groupId, groupIds));

  const totalSpent = rows.reduce((s, r) => s + r.amountCents, 0);
  const yourPaid = rows
    .filter((r) => r.paidById === userId)
    .reduce((s, r) => s + r.amountCents, 0);

  // Your share across all splits
  const [shareRow] = await db
    .select({ share: sql<number>`COALESCE(sum(${expenseSplits.shareCents}), 0)::int` })
    .from(expenseSplits)
    .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
    .where(and(eq(expenseSplits.userId, userId), inArray(expenses.groupId, groupIds)));
  const yourShare = shareRow?.share ?? 0;

  // Spend by month (last 6 months, continuous)
  const monthMap = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    monthMap.set(d.toISOString().slice(0, 7), 0);
  }
  for (const r of rows) {
    const key = new Date(r.createdAt).toISOString().slice(0, 7);
    if (monthMap.has(key)) {
      monthMap.set(key, (monthMap.get(key) ?? 0) + r.amountCents);
    }
  }
  const spendByMonth = Array.from(monthMap.entries()).map(([month, amountCents]) => ({
    month,
    amountCents,
  }));

  // Top categories
  const catMap = new Map<string, number>();
  for (const r of rows) {
    catMap.set(r.category, (catMap.get(r.category) ?? 0) + r.amountCents);
  }
  const topCategories = Array.from(catMap.entries())
    .map(([category, amountCents]) => ({ category, amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents)
    .slice(0, 6);

  // Spend by group
  const groupRows = await db
    .select({ id: groups.id, name: groups.name, emoji: groups.emoji })
    .from(groups)
    .where(inArray(groups.id, groupIds));
  const groupTotal = new Map<string, number>();
  for (const r of rows) {
    groupTotal.set(r.groupId, (groupTotal.get(r.groupId) ?? 0) + r.amountCents);
  }
  const spendByGroup = groupRows
    .map((g) => ({
      name: `${g.emoji} ${g.name}`,
      amountCents: groupTotal.get(g.id) ?? 0,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  res.json({
    totals: {
      groupCount: groupIds.length,
      totalSpent,
      yourPaid,
      yourShare,
    },
    spendByMonth,
    topCategories,
    spendByGroup,
  });
});

// GET /api/groups/:id — full group detail: members, expenses, balances, simplified debts
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  const session = getSession(req)!;
  const groupId = req.params.id;

  // Verify membership
  const membership = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        eq(groupMembers.userId, session.userId)
      )
    )
    .limit(1);

  if (membership.length === 0) {
    res.status(403).json({ error: 'You are not a member of this group.' });
    return;
  }

  const [group] = await db
    .select()
    .from(groups)
    .where(eq(groups.id, groupId))
    .limit(1);

  if (!group) {
    res.status(404).json({ error: 'Group not found.' });
    return;
  }

  const memberRows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      avatarColor: users.avatarColor,
      joinedAt: groupMembers.joinedAt,
    })
    .from(groupMembers)
    .innerJoin(users, eq(groupMembers.userId, users.id))
    .where(eq(groupMembers.groupId, groupId));

  const groupExpenses = await db
    .select()
    .from(expenses)
    .where(eq(expenses.groupId, groupId));

  const balances = await computeGroupBalances(groupId);
  const debts = simplifyDebts(balances);

  res.json({
    group,
    members: memberRows,
    expenses: groupExpenses,
    balances,
    debts,
  });
});

// POST /api/groups/:id/members — add an existing user by email
router.post('/:id/members', requireAuth, async (req: Request, res: Response) => {
  const session = getSession(req)!;
  const groupId = req.params.id;
  const email = String(req.body?.email ?? '').toLowerCase().trim();

  // Must be a member to invite
  const membership = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        eq(groupMembers.userId, session.userId)
      )
    )
    .limit(1);
  if (membership.length === 0) {
    res.status(403).json({ error: 'You are not a member of this group.' });
    return;
  }

  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!user) {
    res.status(404).json({ error: 'No Splitly account with that email.' });
    return;
  }

  const existing = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        eq(groupMembers.userId, user.id)
      )
    )
    .limit(1);
  if (existing.length > 0) {
    res.status(409).json({ error: 'User is already a member.' });
    return;
  }

  await db
    .insert(groupMembers)
    .values({ groupId, userId: user.id });

  res.status(201).json({ added: user.id });
});

// POST /api/groups/join — join a group via invite code
router.post('/join', requireAuth, async (req: Request, res: Response) => {
  const session = getSession(req)!;
  const code = String(req.body?.inviteCode ?? '').toUpperCase().trim();

  const [group] = await db
    .select({ id: groups.id })
    .from(groups)
    .where(eq(groups.inviteCode, code))
    .limit(1);

  if (!group) {
    res.status(404).json({ error: 'Invalid invite code.' });
    return;
  }

  const existing = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, group.id),
        eq(groupMembers.userId, session.userId)
      )
    )
    .limit(1);
  if (existing.length > 0) {
    res.status(409).json({ error: 'You are already a member.' });
    return;
  }

  await db
    .insert(groupMembers)
    .values({ groupId: group.id, userId: session.userId });

  res.json({ groupId: group.id });
});

// DELETE /api/groups/:id — delete group (owner only)
router.delete('/:id', requireAuth, async (req: Request, res: Response) => {
  const session = getSession(req)!;
  const [group] = await db
    .select({ ownerId: groups.ownerId })
    .from(groups)
    .where(eq(groups.id, req.params.id))
    .limit(1);

  if (!group) {
    res.status(404).json({ error: 'Group not found.' });
    return;
  }
  if (group.ownerId !== session.userId) {
    res.status(403).json({ error: 'Only the owner can delete this group.' });
    return;
  }

  await db.delete(groups).where(eq(groups.id, req.params.id));
  res.json({ deleted: req.params.id });
});

export default router;
