import type { CreditCardEntry, FinanceData, Transaction, TransactionSubItem } from '../types';
import { getCurrentMonthKey, shiftMonthKey } from './format';

function endedWithFixedItems(items?: TransactionSubItem[]): boolean {
  if (!items?.some((item) => item.recurring)) return false;
  const installments = items.filter((item) => item.installment && !item.recurring);
  return (
    installments.length > 0 &&
    installments.every((item) => item.installment!.current >= item.installment!.total)
  );
}

function fixedItemsForNextMonth(items: TransactionSubItem[], parentId: string): TransactionSubItem[] {
  return items
    .filter((item) => item.recurring)
    .map((item) => ({ ...item, id: `${parentId}-${item.id}` }));
}

function sumItems(items: TransactionSubItem[]): number {
  return Math.round(items.reduce((acc, item) => acc + item.amount, 0) * 100) / 100;
}

// Older versions stopped generating entries when the last installment ended,
// even if the entry still contained fixed monthly items.
export function migrateFixedItemsAfterInstallments(data: FinanceData): FinanceData {
  if (data.fixedAfterInstallmentsMigrated) return data;

  const currentMonth = getCurrentMonthKey();
  const transactions = [...data.transactions];
  const cards = [...data.cards];

  const latestByGroup = new Map<string, Transaction>();
  for (const tx of data.transactions) {
    if (tx.type !== 'income' || !tx.groupId) continue;
    const latest = latestByGroup.get(tx.groupId);
    if (!latest || tx.month > latest.month) latestByGroup.set(tx.groupId, tx);
  }

  for (const tx of latestByGroup.values()) {
    if (!endedWithFixedItems(tx.subItems)) continue;
    const nextMonth = shiftMonthKey(tx.month, 1);
    if (nextMonth < currentMonth) continue;

    const title = tx.title.trim().toLowerCase();
    const exists = transactions.some(
      (other) =>
        other.type === 'income' &&
        other.month === nextMonth &&
        (other.groupId === tx.groupId || other.title.trim().toLowerCase() === title)
    );
    if (exists) continue;

    const id = `fixed-after-${tx.id}-${nextMonth}`;
    const subItems = fixedItemsForNextMonth(tx.subItems!, id);
    transactions.unshift({
      ...tx,
      id,
      month: nextMonth,
      date: undefined,
      paid: false,
      paidAt: undefined,
      subItems,
      amount: sumItems(subItems),
      createdAt: tx.createdAt
    });
  }

  const cardKey = (card: CreditCardEntry) => `${card.brand}::${card.label.trim().toLowerCase()}`;
  const latestCards = new Map<string, CreditCardEntry>();
  for (const card of data.cards) {
    const key = cardKey(card);
    const latest = latestCards.get(key);
    if (!latest || card.month > latest.month) latestCards.set(key, card);
  }

  for (const card of latestCards.values()) {
    if (!endedWithFixedItems(card.items)) continue;
    const nextMonth = shiftMonthKey(card.month, 1);
    if (nextMonth < currentMonth) continue;

    const id = `fixed-after-${card.id}-${nextMonth}`;
    const items = fixedItemsForNextMonth(card.items!, id);
    cards.unshift({
      ...card,
      id,
      month: nextMonth,
      paid: false,
      paymentDate: undefined,
      items,
      amount: sumItems(items),
      createdAt: card.createdAt
    });
  }

  return {
    ...data,
    transactions,
    cards,
    fixedAfterInstallmentsMigrated: true
  };
}
