import type { FinanceData, TransactionSubItem } from '../types';
import { sanitizeFinanceData } from './storage';

export function hasFinanceItems(data: FinanceData): boolean {
  return data.transactions.length > 0 || data.cards.length > 0 || (data.savedCards?.length ?? 0) > 0;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .filter((key) => obj[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(obj[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

// Internal identifiers and creation timestamps can differ after migrations
// or copying entries, even when the financial records themselves are identical.
function financialContent(data: FinanceData): string {
  const omit = (item: object, keys: string[]): Record<string, unknown> =>
    Object.fromEntries(Object.entries(item).filter(([key]) => !keys.includes(key)));

  const subItems = (items: TransactionSubItem[] | undefined) =>
    items?.map((sub) => omit(sub, ['id']));

  const transactions = data.transactions
    .map((tx) =>
      stableStringify({
        ...omit(tx, ['id', 'createdAt', 'groupId']),
        installment: tx.installment
          ? { current: tx.installment.current, total: tx.installment.total }
          : undefined,
        subItems: subItems(tx.subItems)
      })
    )
    .sort();

  const cards = data.cards
    .map((card) =>
      stableStringify({
        ...omit(card, ['id', 'createdAt']),
        items: subItems(card.items)
      })
    )
    .sort();

  const savedCards = (data.savedCards ?? [])
    .map((card) => stableStringify(omit(card, ['id'])))
    .sort();

  return stableStringify({ transactions, cards, savedCards });
}

export function sameFinanceData(a: FinanceData, b: FinanceData): boolean {
  if (!hasFinanceItems(a) && !hasFinanceItems(b)) return true;
  const left = sanitizeFinanceData(a) ?? a;
  const right = sanitizeFinanceData(b) ?? b;
  return financialContent(left) === financialContent(right);
}
