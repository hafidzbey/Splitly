import { eq, inArray } from 'drizzle-orm';
import { db } from './db';
import { expenses, expenseSplits, settlements, groupMembers } from './db/schema';

export interface Balance {
  userId: string;
  paid: number; // total they paid for others (cents)
  owes: number; // total they owe (cents)
  net: number; // paid - owes + settlements received - settlements sent
}

export interface DebtPair {
  fromUserId: string;
  toUserId: string;
  amountCents: number;
}

/**
 * Compute each member's net balance for a group.
 * net = (total paid by user) - (user's share of expenses)
 *       + (settlements received) - (settlements sent)
 */
export async function computeGroupBalances(
  groupId: string
): Promise<Balance[]> {
  const members = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId));

  const memberIds = members.map((m) => m.userId);
  if (memberIds.length === 0) return [];

  const groupExpenses = await db
    .select({ id: expenses.id, paidById: expenses.paidById })
    .from(expenses)
    .where(eq(expenses.groupId, groupId));

  const expenseIds = groupExpenses.map((e) => e.id);

  // Sum paid per user
  const paidMap = new Map<string, number>();
  for (const userId of memberIds) paidMap.set(userId, 0);
  for (const e of groupExpenses) {
    paidMap.set(e.paidById, (paidMap.get(e.paidById) ?? 0) + 0); // placeholder
  }

  // Get all splits for these expenses, attributed to the paying user's expense
  let sharesByUser = new Map<string, number>();
  if (expenseIds.length > 0) {
    const splits = await db
      .select({
        expenseId: expenseSplits.expenseId,
        userId: expenseSplits.userId,
        shareCents: expenseSplits.shareCents,
      })
      .from(expenseSplits)
      .where(inArray(expenseSplits.expenseId, expenseIds));

    // Map expenseId -> paidById
    const paidByMap = new Map(groupExpenses.map((e) => [e.id, e.paidById]));

    sharesByUser = new Map(memberIds.map((id) => [id, 0]));
    for (const s of splits) {
      sharesByUser.set(
        s.userId,
        (sharesByUser.get(s.userId) ?? 0) + s.shareCents
      );
      void paidByMap;
    }
  }

  // Sum settlements
  const groupSettlements = await db
    .select()
    .from(settlements)
    .where(eq(settlements.groupId, groupId));

  const settledIn = new Map<string, number>(memberIds.map((id) => [id, 0]));
  const settledOut = new Map<string, number>(memberIds.map((id) => [id, 0]));
  for (const s of groupSettlements) {
    settledIn.set(
      s.toUserId,
      (settledIn.get(s.toUserId) ?? 0) + s.amountCents
    );
    settledOut.set(
      s.fromUserId,
      (settledOut.get(s.fromUserId) ?? 0) + s.amountCents
    );
  }

  // Recompute paid properly using expenses amount
  const paidTotals = new Map<string, number>(memberIds.map((id) => [id, 0]));
  const amounts = await db
    .select({ paidById: expenses.paidById, amountCents: expenses.amountCents })
    .from(expenses)
    .where(eq(expenses.groupId, groupId));
  for (const a of amounts) {
    paidTotals.set(
      a.paidById,
      (paidTotals.get(a.paidById) ?? 0) + a.amountCents
    );
  }

  return memberIds.map((userId) => {
    const paid = paidTotals.get(userId) ?? 0;
    const owes = sharesByUser.get(userId) ?? 0;
    const net =
      paid -
      owes +
      (settledIn.get(userId) ?? 0) -
      (settledOut.get(userId) ?? 0);
    return { userId, paid, owes, net };
  });
}

/**
 * Simplify the set of net balances into the minimum set of "who pays whom"
 * transfers using a greedy two-pointer algorithm.
 */
export function simplifyDebts(balances: Balance[]): DebtPair[] {
  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ userId: b.userId, amount: b.net }))
    .sort((a, b) => b.amount - a.amount);

  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ userId: b.userId, amount: -b.net }))
    .sort((a, b) => b.amount - a.amount);

  const result: DebtPair[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settle = Math.min(debtor.amount, creditor.amount);

    if (settle > 0) {
      result.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountCents: settle,
      });
    }

    debtor.amount -= settle;
    creditor.amount -= settle;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return result;
}
