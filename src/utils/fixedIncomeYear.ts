import type { FinanceData, Transaction } from '../types';
import { getCurrentMonthKey, shiftMonthKey } from './format';

function monthDiff(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

// Extend existing fixed income entries to 12 consecutive months, once.
export function migrateFixedIncomeToYear(data: FinanceData): FinanceData {
  if (data.fixedIncomeYearMigrated) return data;

  const currentMonth = getCurrentMonthKey();
  const groups = new Map<string, Transaction[]>();

  for (const tx of data.transactions) {
    if (tx.type !== 'income' || tx.installment) continue;
    const key = tx.groupId ? `group:${tx.groupId}` : `single:${tx.id}`;
    const list = groups.get(key);
    if (list) list.push(tx);
    else groups.set(key, [tx]);
  }

  const generated: Transaction[] = [];
  const assignedGroups = new Map<string, string>();
  const usedIds = new Set(data.transactions.map((tx) => tx.id));

  for (const list of groups.values()) {
    const sorted = [...list].sort((a, b) => a.month.localeCompare(b.month));
    const first = sorted[0];
    const latest = sorted[sorted.length - 1];
    if (!latest.subItems?.some((sub) => sub.recurring)) continue;

    const endMonth = shiftMonthKey(first.month, 11);
    if (latest.month >= endMonth || endMonth < currentMonth) continue;

    const groupId = latest.groupId ?? `fixed-year-${latest.id}`;
    let added = false;

    for (let offset = 1; offset <= monthDiff(latest.month, endMonth); offset++) {
      const month = shiftMonthKey(latest.month, offset);
      if (month < currentMonth) continue;

      const duplicate = [...data.transactions, ...generated].some(
        (tx) =>
          tx.type === 'income' &&
          tx.month === month &&
          (tx.groupId === groupId ||
            tx.title.trim().toLowerCase() === latest.title.trim().toLowerCase())
      );
      if (duplicate) continue;

      const subItems = latest.subItems
        .filter(
          (sub) =>
            sub.recurring ||
            (sub.installment && sub.installment.current + offset <= sub.installment.total)
        )
        .map((sub) => ({
          ...sub,
          id: `fixed-year-${latest.id}-${month}-${sub.id}`,
          installment: sub.installment
            ? { current: sub.installment.current + offset, total: sub.installment.total }
            : undefined
        }));

      if (subItems.length === 0) continue;

      let id = `fixed-year-${latest.id}-${month}`;
      while (usedIds.has(id)) id += '-copy';
      usedIds.add(id);

      generated.push({
        ...latest,
        id,
        groupId,
        month,
        date: undefined,
        paid: false,
        paidAt: undefined,
        subItems,
        amount: Math.round(subItems.reduce((sum, sub) => sum + sub.amount, 0) * 100) / 100,
        createdAt: latest.createdAt + offset
      });
      added = true;
    }

    if (added && !latest.groupId) assignedGroups.set(latest.id, groupId);
  }

  return {
    ...data,
    transactions: [
      ...generated,
      ...data.transactions.map((tx) =>
        assignedGroups.has(tx.id) ? { ...tx, groupId: assignedGroups.get(tx.id) } : tx
      )
    ],
    fixedIncomeYearMigrated: true
  };
}
