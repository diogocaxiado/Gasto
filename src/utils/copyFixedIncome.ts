import type { FinanceData, Transaction, TransactionSubItem } from '../types';
import { generateId, shiftMonthKey } from './format';

export interface FixedIncomeOption {
  key: string;
  item: TransactionSubItem;
  standalone?: boolean;
  finishedInstallment?: boolean;
}

export interface FixedIncomeGroup {
  source: Transaction;
  existing?: Transaction;
  options: FixedIncomeOption[];
}

export interface CopyIncomeAdjustment {
  amount: number;
  vrDaily?: number;
  vrDays?: number;
}

export type CopyIncomeAdjustments = Record<string, CopyIncomeAdjustment>;

const normalize = (value: string) => value.trim().toLowerCase();
const round = (value: number) => Math.round(value * 100) / 100;

export function getMissingFixedIncome(
  transactions: Transaction[],
  targetMonth: string
): FixedIncomeGroup[] {
  const previousMonth = shiftMonthKey(targetMonth, -1);
  const current = transactions.filter((t) => t.type === 'income' && t.month === targetMonth);
  const previous = transactions.filter((t) => t.type === 'income' && t.month === previousMonth);

  const groups: FixedIncomeGroup[] = [];
  const usedExisting = new Set<string>();
  const matches = new Map<string, Transaction>();

  for (const source of previous) {
    if (!source.groupId) continue;
    const existing = current.find(
      (t) => !usedExisting.has(t.id) && t.groupId === source.groupId
    );
    if (existing) {
      matches.set(source.id, existing);
      usedExisting.add(existing.id);
    }
  }

  for (const source of previous) {
    if (matches.has(source.id)) continue;
    const existing = current.find(
      (t) => !usedExisting.has(t.id) && normalize(t.title) === normalize(source.title)
    );
    if (existing) {
      matches.set(source.id, existing);
      usedExisting.add(existing.id);
    }
  }

  for (const source of previous) {
    const existing = matches.get(source.id);
    const options: FixedIncomeOption[] = [];

    if (!source.subItems || source.subItems.length === 0) {
      if (!existing) {
        const item: TransactionSubItem = {
          id: source.id,
          title: source.title,
          amount: source.amount
        };
        const finished = Boolean(
          source.installment && source.installment.current >= source.installment.total
        );
        if (source.installment && !finished) {
          item.installment = {
            current: source.installment.current + 1,
            total: source.installment.total
          };
        }
        options.push({
          key: JSON.stringify([source.id, null]),
          item,
          standalone: true,
          finishedInstallment: finished
        });
      }
    } else {
      const available = [...(existing?.subItems ?? [])];

      source.subItems.forEach((item, itemIndex) => {
        const index = available.findIndex(
          (sub) => normalize(sub.title) === normalize(item.title)
        );
        if (index >= 0) {
          available.splice(index, 1);
          return;
        }

        const next: TransactionSubItem = { ...item };
        const finished = Boolean(
          item.installment && item.installment.current >= item.installment.total
        );
        if (item.installment) {
          next.installment = finished
            ? undefined
            : { current: item.installment.current + 1, total: item.installment.total };
        }
        options.push({
          key: JSON.stringify([source.id, item.id, itemIndex]),
          item: next,
          finishedInstallment: finished
        });
      });
    }

    if (options.length > 0) groups.push({ source, existing, options });
  }

  return groups;
}

export function copySelectedFixedIncome(
  data: FinanceData,
  targetMonth: string,
  selectedKeys: string[],
  adjustments: CopyIncomeAdjustments = {}
): { data: FinanceData; count: number } {
  const selected = new Set(selectedKeys);
  const groups = getMissingFixedIncome(data.transactions, targetMonth);
  const created: Transaction[] = [];
  const updated = new Map<string, Transaction>();
  let count = 0;

  for (const group of groups) {
    const chosen = group.options.filter((option) => selected.has(option.key));
    if (chosen.length === 0) continue;

    const items: TransactionSubItem[] = chosen.map((option) => {
      const adjustment = adjustments[option.key];
      const valid =
        adjustment && Number.isFinite(adjustment.amount) && adjustment.amount > 0;
      return {
        ...option.item,
        id: generateId(),
        amount: valid ? round(adjustment.amount) : option.item.amount
      };
    });

    count += items.length;
    const addedAmount = items.reduce((sum, item) => sum + item.amount, 0);

    if (group.existing) {
      const existingItems =
        group.existing.subItems && group.existing.subItems.length > 0
          ? group.existing.subItems
          : [
              {
                id: generateId(),
                title: group.existing.title,
                amount: group.existing.amount
              }
            ];
      updated.set(group.existing.id, {
        ...group.existing,
        subItems: [...existingItems, ...items],
        amount: round(group.existing.amount + addedAmount)
      });
    } else {
      const copy: Transaction = {
        ...group.source,
        id: generateId(),
        month: targetMonth,
        paid: false,
        paidAt: undefined,
        date: undefined,
        amount: round(addedAmount),
        subItems: chosen[0].standalone ? undefined : items,
        createdAt: Date.now()
      };

      if (chosen[0].standalone) {
        const adjustment = adjustments[chosen[0].key];
        if (adjustment) {
          if ('vrDaily' in adjustment) copy.vrDaily = adjustment.vrDaily;
          if ('vrDays' in adjustment) copy.vrDays = adjustment.vrDays;
        }
        if (group.source.installment) {
          copy.installment =
            group.source.installment.current < group.source.installment.total
              ? {
                  ...group.source.installment,
                  current: group.source.installment.current + 1
                }
              : undefined;
        }
      } else {
        copy.installment = undefined;
      }

      created.push(copy);
    }
  }

  if (count === 0) return { data, count: 0 };
  return {
    data: {
      ...data,
      transactions: [...created, ...data.transactions.map((t) => updated.get(t.id) ?? t)]
    },
    count
  };
}
