import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEY } from '../constants';
import type { CreditCardEntry, FinanceData, SavedCardConfig, Transaction, TransactionSubItem } from '../types';
import { generateId, shiftMonthKey } from '../utils/format';
import { copySelectedFixedIncome, type CopyIncomeAdjustments } from '../utils/copyFixedIncome';
import {
  loadFromIndexedDB,
  loadLocalSync,
  requestPersistentStorage,
  sanitizeFinanceData,
  saveLocalSync
} from '../utils/storage';

function getMonthDiff(fromMonth: string, toMonth: string): number {
  const [fy, fm] = fromMonth.split('-').map(Number);
  const [ty, tm] = toMonth.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

function buildFutureSubItems(items: TransactionSubItem[], offset: number): TransactionSubItem[] {
  return items
    .filter((sub) => {
      if (offset === 0) return true;
      if (sub.recurring) return true;
      if (sub.installment) {
        return sub.installment.current + offset <= sub.installment.total;
      }
      return false;
    })
    .map((sub) => ({
      ...sub,
      id: generateId(),
      installment: sub.installment
        ? {
            current: sub.installment.current + offset,
            total: sub.installment.total
          }
        : undefined
    }));
}

function getExtraMonthsForSubItems(items?: TransactionSubItem[]): number {
  if (!items || items.length === 0) return 0;
  const maxRemaining = items.reduce((max, sub) => {
    if (sub.installment && sub.installment.total > sub.installment.current) {
      return Math.max(max, sub.installment.total - sub.installment.current);
    }
    return max;
  }, 0);
  const hasRecurring = items.some((sub) => sub.recurring);
  // Fixed items continue for one month after the last installment ends.
  return hasRecurring ? maxRemaining + 1 : maxRemaining;
}

function getExtraMonthsForIncome(items?: TransactionSubItem[]): number {
  const extra = getExtraMonthsForSubItems(items);
  // Fixed income is recorded for 12 consecutive months, including across years.
  return items?.some((sub) => sub.recurring) ? Math.max(11, extra) : extra;
}

function updateCardAndItems(
  prev: FinanceData,
  target: CreditCardEntry,
  patch: Partial<Omit<CreditCardEntry, 'id' | 'createdAt'>>
): FinanceData {
  const id = target.id;
  const nextItems = patch.items !== undefined ? patch.items : target.items;
        const shouldPropagate = patch.items !== undefined;

  if (!shouldPropagate) {
    return {
      ...prev,
      cards: prev.cards.map((card) => (card.id === id ? { ...card, ...patch } : card))
    };
  }

  const nextBrand = patch.brand ?? target.brand;
  const nextLabel = (patch.label ?? target.label).trim().toLowerCase();
  const targetNormalizedLabel = target.label.trim().toLowerCase();
  const extraMonths = getExtraMonthsForSubItems(nextItems);

  let updatedCards = prev.cards
    .map((card) => {
      if (card.id === id) return { ...card, ...patch };
      const matchesCard =
        card.brand === target.brand &&
        card.label.trim().toLowerCase() === targetNormalizedLabel;
      if (!matchesCard || card.month <= target.month) return card;

      const offset = getMonthDiff(target.month, card.month);
      const futureItems = nextItems ? buildFutureSubItems(nextItems, offset) : [];
      if (futureItems.length === 0 && card.items && card.items.length > 0 && !card.paid) {
        return null;
      }
      const futureAmount =
        Math.round(futureItems.reduce((acc, s) => acc + s.amount, 0) * 100) / 100;

      return {
        ...card,
        brand: nextBrand,
        label: patch.label ?? card.label,
        items: futureItems.length > 0 ? futureItems : undefined,
        amount: futureItems.length > 0 ? futureAmount : card.amount
      };
    })
    .filter((card): card is CreditCardEntry => card !== null);

  if (nextItems && extraMonths > 0) {
    for (let offset = 1; offset <= extraMonths; offset++) {
      const futureMonth = shiftMonthKey(target.month, offset);
      const alreadyExists = updatedCards.some(
        (c) =>
          c.month === futureMonth &&
          c.brand === nextBrand &&
          c.label.trim().toLowerCase() === nextLabel
      );
      if (alreadyExists) continue;

      const futureItems = buildFutureSubItems(nextItems, offset);
      if (futureItems.length === 0) continue;
      const futureAmount =
        Math.round(futureItems.reduce((acc, s) => acc + s.amount, 0) * 100) / 100;

      updatedCards = [
        {
          ...target,
          ...patch,
          id: generateId(),
          month: futureMonth,
          paid: false,
          paymentDate: undefined,
          items: futureItems,
          amount: futureAmount,
          createdAt: Date.now() + offset
        },
        ...updatedCards
      ];
    }
  }

  return {
    ...prev,
    cards: updatedCards
  };
}

export function useFinanceStore() {
  const [data, setData] = useState<FinanceData>(loadLocalSync);
  const [isStorageReady, setIsStorageReady] = useState(false);

  const updateAndPersist = useCallback((updater: (prev: FinanceData) => FinanceData) => {
    setData((prev) => {
      const next = updater(prev);
      if (next !== prev) {
        saveLocalSync(next);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void requestPersistentStorage();

    // If localStorage was cleared, try recovering from IndexedDB automatically
    void loadFromIndexedDB().then((idbData) => {
      if (!idbData) return;
      const hasIdbItems = idbData.transactions.length > 0 || idbData.cards.length > 0;
      if (!hasIdbItems) return;

      setData((current) => {
        const currentEmpty = current.transactions.length === 0 && current.cards.length === 0;
        if (!currentEmpty) {
          saveLocalSync(current);
          return current;
        }
        saveLocalSync(idbData);
        return idbData;
      });
    }).finally(() => setIsStorageReady(true));

    // Keep multiple tabs synchronized
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = sanitizeFinanceData(JSON.parse(e.newValue));
        if (parsed) setData(parsed);
      } catch {
        // Ignore malformed external storage event
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const addTransaction = useCallback(
    (entry: Omit<Transaction, 'id' | 'createdAt'>, installments = 1, startInstallment = 1) => {
      const total = Math.max(1, Math.min(60, Math.floor(installments)));
      const start = Math.max(1, Math.min(total, Math.floor(startInstallment)));

      if (total === 1 && entry.type === 'income' && entry.subItems && entry.subItems.length > 0) {
        const extraMonths = getExtraMonthsForIncome(entry.subItems);

        if (extraMonths > 0) {
          const groupId = generateId();
          const baseTime = Date.now();
          const generated: Transaction[] = [];

          for (let offset = 0; offset <= extraMonths; offset++) {
            const activeSubs = entry.subItems
              .filter((sub) => {
                if (offset === 0) return true;
                if (sub.recurring) return true;
                if (sub.installment) {
                  return sub.installment.current + offset <= sub.installment.total;
                }
                return false;
              })
              .map((sub) => ({
                ...sub,
                id: generateId(),
                installment: sub.installment
                  ? {
                      current: sub.installment.current + offset,
                      total: sub.installment.total
                    }
                  : undefined
              }));

            if (activeSubs.length === 0) continue;

            const monthAmount =
              offset === 0
                ? entry.amount
                : Math.round(activeSubs.reduce((acc, s) => acc + s.amount, 0) * 100) / 100;

            generated.push({
              ...entry,
              id: generateId(),
              month: shiftMonthKey(entry.month, offset),
              date: offset === 0 ? entry.date : undefined,
              paid: offset === 0 ? entry.paid : false,
              paidAt: offset === 0 ? entry.paidAt : undefined,
              amount: monthAmount,
              subItems: activeSubs,
              groupId,
              createdAt: baseTime + offset
            });
          }

          updateAndPersist((prev) => ({
            ...prev,
            transactions: [...generated, ...prev.transactions]
          }));
          return;
        }
      }

      if (total === 1) {
        const nextItem: Transaction = {
          ...entry,
          id: generateId(),
          createdAt: Date.now()
        };
        updateAndPersist((prev) => ({
          ...prev,
          transactions: [nextItem, ...prev.transactions]
        }));
        return;
      }

      const groupId = generateId();
      const baseTime = Date.now();
      const generated: Transaction[] = [];

      for (let i = start; i <= total; i++) {
        const offset = i - start;
        generated.push({
          ...entry,
          id: generateId(),
          month: shiftMonthKey(entry.month, offset),
          date: i === start ? entry.date : undefined,
          paid: i === start ? entry.paid : false,
          installment: {
            current: i,
            total,
            groupId
          },
          createdAt: baseTime + i
        });
      }

      updateAndPersist((prev) => ({
        ...prev,
        transactions: [...generated, ...prev.transactions]
      }));
    },
    [updateAndPersist]
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      updateAndPersist((prev) => {
        const target = prev.transactions.find((item) => item.id === id);
        if (!target) return prev;

        const nextSubItems = patch.subItems !== undefined ? patch.subItems : target.subItems;
        const previousExtra = getExtraMonthsForIncome(target.subItems);
        const nextExtra = getExtraMonthsForIncome(nextSubItems);
        const previousInstallments = target.subItems?.reduce(
          (max, sub) =>
            sub.installment && !sub.recurring
              ? Math.max(max, sub.installment.total - sub.installment.current)
              : max,
          0
        ) ?? 0;
        const nextInstallments = nextSubItems?.reduce(
          (max, sub) =>
            sub.installment && !sub.recurring
              ? Math.max(max, sub.installment.total - sub.installment.current)
              : max,
          0
        ) ?? 0;
        const hadFixedIncome = Boolean(target.subItems?.some((sub) => sub.recurring));
        const addsInstallments = hadFixedIncome && nextInstallments > previousInstallments;
        const extensionMonths =
          addsInstallments && nextExtra <= previousExtra
            ? getExtraMonthsForSubItems(nextSubItems)
            : nextExtra;
        const extendsFixedIncome =
          Boolean(nextSubItems?.some((sub) => sub.recurring)) &&
          (nextExtra > previousExtra || addsInstallments);
        const shouldPropagateSubItems =
          target.type === 'income' &&
          patch.subItems !== undefined &&
          (Boolean(target.groupId) || (extendsFixedIncome && !target.installment));

        if (!shouldPropagateSubItems) {
          return {
            ...prev,
            transactions: prev.transactions.map((item) =>
              item.id === id ? { ...item, ...patch } : item
            )
          };
        }

        const groupId = target.groupId ?? generateId();
        const updatedList = prev.transactions.map((item) => {
          if (item.id === id) {
            return { ...item, ...patch, groupId };
          }
          if (item.groupId !== groupId || item.month <= target.month) {
            return item;
          }

          const offset = getMonthDiff(target.month, item.month);
          const futureSubs = (nextSubItems ?? [])
            .filter((sub) => {
              if (sub.recurring) return true;
              if (sub.installment) {
                return sub.installment.current + offset <= sub.installment.total;
              }
              return false;
            })
            .map((sub) => ({
              ...sub,
              id: generateId(),
              installment: sub.installment
                ? {
                    current: sub.installment.current + offset,
                    total: sub.installment.total
                  }
                : undefined
            }));

          const futureAmount =
            Math.round(futureSubs.reduce((acc, s) => acc + s.amount, 0) * 100) / 100;

          return {
            ...item,
            title: patch.title ?? item.title,
            category: patch.category ?? item.category,
            subItems: futureSubs.length > 0 ? futureSubs : undefined,
            amount: futureSubs.length > 0 ? futureAmount : item.amount
          };
        });

        if (extendsFixedIncome && nextSubItems) {
          const latestMonth = updatedList.reduce(
            (latest, item) =>
              item.groupId === groupId && item.month > latest ? item.month : latest,
            target.month
          );
          const updatedTarget = { ...target, ...patch };
          const generated: Transaction[] = [];

          // Extend the end of the series without restoring months deleted in between.
          for (let offset = 1; offset <= extensionMonths; offset++) {
            const futureMonth = shiftMonthKey(target.month, offset);
            if (futureMonth <= latestMonth) continue;

            const duplicate = updatedList.some(
              (item) =>
                item.type === 'income' &&
                item.month === futureMonth &&
                item.title.trim().toLowerCase() === updatedTarget.title.trim().toLowerCase()
            );
            if (duplicate) continue;

            const futureSubs = buildFutureSubItems(nextSubItems, offset);
            if (futureSubs.length === 0) continue;

            generated.push({
              ...updatedTarget,
              id: generateId(),
              groupId,
              month: futureMonth,
              date: undefined,
              paid: false,
              paidAt: undefined,
              subItems: futureSubs,
              amount: Math.round(futureSubs.reduce((acc, s) => acc + s.amount, 0) * 100) / 100,
              createdAt: Date.now() + offset
            });
          }

          return {
            ...prev,
            transactions: [...generated, ...updatedList]
          };
        }

        return {
          ...prev,
          transactions: updatedList
        };
      });
    },
    [updateAndPersist]
  );

  const toggleTransactionPaid = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        transactions: prev.transactions.map((item) =>
          item.id === id
            ? { ...item, paid: !item.paid, paidAt: !item.paid ? item.paidAt : undefined }
            : item
        )
      }));
    },
    [updateAndPersist]
  );

  const getRelatedTransactionCount = useCallback(
    (id: string): number => {
      const target = data.transactions.find((t) => t.id === id);
      if (!target) return 0;
      if (target.type === 'income') {
        return 1;
      }
      const targetGroup = target.groupId ?? target.installment?.groupId;
      if (targetGroup) {
        return data.transactions.filter(
          (t) => (t.groupId ?? t.installment?.groupId) === targetGroup
        ).length;
      }
      if (target.type === 'monthly') {
        const normalizedTitle = target.title.trim().toLowerCase();
        return data.transactions.filter(
          (t) => t.type === 'monthly' && t.title.trim().toLowerCase() === normalizedTitle
        ).length;
      }
      return 1;
    },
    [data.transactions]
  );

  const deleteTransaction = useCallback(
    (id: string, deleteAllRelated = false) => {
      updateAndPersist((prev) => {
        if (!deleteAllRelated) {
          return {
            ...prev,
            transactions: prev.transactions.filter((item) => item.id !== id)
          };
        }

        const target = prev.transactions.find((item) => item.id === id);
        if (!target) return prev;

        const targetGroup = target.groupId ?? target.installment?.groupId;
        if (targetGroup) {
          return {
            ...prev,
            transactions: prev.transactions.filter(
              (item) => (item.groupId ?? item.installment?.groupId) !== targetGroup
            )
          };
        }

        if (target.type === 'monthly') {
          const normalizedTitle = target.title.trim().toLowerCase();
          return {
            ...prev,
            transactions: prev.transactions.filter(
              (item) =>
                !(item.type === 'monthly' && item.title.trim().toLowerCase() === normalizedTitle)
            )
          };
        }

        return {
          ...prev,
          transactions: prev.transactions.filter((item) => item.id !== id)
        };
      });
    },
    [updateAndPersist]
  );

  const addCard = useCallback(
    (entry: Omit<CreditCardEntry, 'id' | 'createdAt'>) => {
      const baseTime = Date.now();
      const nextCard: CreditCardEntry = {
        ...entry,
        id: generateId(),
        createdAt: baseTime
      };

      const extraMonths = getExtraMonthsForSubItems(entry.items);
      if (extraMonths === 0 || !entry.items) {
        updateAndPersist((prev) => ({
          ...prev,
          cards: [nextCard, ...prev.cards]
        }));
        return;
      }

      const normalizedLabel = entry.label.trim().toLowerCase();
      updateAndPersist((prev) => {
        let updatedCards = [nextCard, ...prev.cards];

        for (let offset = 1; offset <= extraMonths; offset++) {
          const targetMonth = shiftMonthKey(entry.month, offset);
          const futureItems = buildFutureSubItems(entry.items!, offset);
          if (futureItems.length === 0) continue;

          const futureAmount =
            Math.round(futureItems.reduce((acc, s) => acc + s.amount, 0) * 100) / 100;
          const existingIdx = updatedCards.findIndex(
            (c) =>
              c.month === targetMonth &&
              c.brand === entry.brand &&
              c.label.trim().toLowerCase() === normalizedLabel
          );

          if (existingIdx >= 0) {
            const existing = updatedCards[existingIdx];
            updatedCards = updatedCards.map((c, idx) =>
              idx === existingIdx
                ? { ...existing, items: futureItems, amount: futureAmount }
                : c
            );
          } else {
            updatedCards = [
              {
                ...entry,
                id: generateId(),
                month: targetMonth,
                paid: false,
                paymentDate: undefined,
                items: futureItems,
                amount: futureAmount,
                createdAt: baseTime + offset
              },
              ...updatedCards
            ];
          }
        }

        return {
          ...prev,
          cards: updatedCards
        };
      });
    },
    [updateAndPersist]
  );

  const updateCard = useCallback(
    (id: string, patch: Partial<Omit<CreditCardEntry, 'id' | 'createdAt'>>) => {
      updateAndPersist((prev) => {
        const target = prev.cards.find((c) => c.id === id);
        if (!target) return prev;

        const next = updateCardAndItems(prev, target, patch);
        const dateChanges: Pick<CreditCardEntry, 'closingDay' | 'dueDay'> = {};
        if ('closingDay' in patch && patch.closingDay !== target.closingDay) {
          dateChanges.closingDay = patch.closingDay;
        }
        if ('dueDay' in patch && patch.dueDay !== target.dueDay) {
          dateChanges.dueDay = patch.dueDay;
        }
        if (Object.keys(dateChanges).length === 0) return next;

        const originalIds = new Set(
          prev.cards
            .filter(
              (card) =>
                card.month > target.month &&
                card.brand === target.brand &&
                card.label.trim().toLowerCase() === target.label.trim().toLowerCase()
            )
            .map((card) => card.id)
        );

        return {
          ...next,
          cards: next.cards.map((card) =>
            originalIds.has(card.id) ? { ...card, ...dateChanges } : card
          )
        };
      });
    },
    [updateAndPersist]
  );

  const toggleCardPaid = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        cards: prev.cards.map((card) =>
          card.id === id
            ? { ...card, paid: !card.paid, paymentDate: !card.paid ? card.paymentDate : undefined }
            : card
        )
      }));
    },
    [updateAndPersist]
  );

  const deleteCard = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        cards: prev.cards.filter((card) => card.id !== id)
      }));
    },
    [updateAndPersist]
  );

  const upsertSavedCard = useCallback(
    (config: Omit<SavedCardConfig, 'id'>, editingId?: string, fromMonth?: string) => {
      updateAndPersist((prev) => {
        const list = prev.savedCards ?? [];
        const normalizedLabel = config.label.trim().toLowerCase();
        const existing = editingId
          ? list.find((c) => c.id === editingId)
          : list.find(
              (c) => c.brand === config.brand && c.label.trim().toLowerCase() === normalizedLabel
            );

        const savedCards = editingId
          ? list.map((c) => (c.id === editingId ? { ...c, ...config } : c))
          : existing
            ? list.map((c) => (c.id === existing.id ? { ...c, ...config } : c))
            : [{ ...config, id: generateId() }, ...list];

        if (!fromMonth) return { ...prev, savedCards };

        const matches = (card: CreditCardEntry, source: Omit<SavedCardConfig, 'id'>) =>
          card.brand === source.brand &&
          card.label.trim().toLowerCase() === source.label.trim().toLowerCase();

        return {
          ...prev,
          savedCards,
          cards: prev.cards.map((card) => {
            if (card.month < fromMonth) return card;
            if (!matches(card, config) && !(existing && matches(card, existing))) return card;

            return {
              ...card,
              closingDay: config.closingDay,
              dueDay: config.dueDay
            };
          })
        };
      });
    },
    [updateAndPersist]
  );

  const deleteSavedCard = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        savedCards: (prev.savedCards ?? []).filter((c) => c.id !== id)
      }));
    },
    [updateAndPersist]
  );

  const copyRecurringIncomeFromPreviousMonth = useCallback(
    (targetMonth: string, selectedKeys: string[], adjustments?: CopyIncomeAdjustments): number => {
      let copiedCount = 0;
      updateAndPersist((prev) => {
        const result = copySelectedFixedIncome(prev, targetMonth, selectedKeys, adjustments);
        copiedCount = result.count;
        return result.data;
      });
      return copiedCount;
    },
    [updateAndPersist]
  );

  const copyCardsFromMonth = useCallback(
    (sourceMonth: string, targetMonth: string): number => {
      if (sourceMonth === targetMonth) return 0;
      let copiedCount = 0;

      updateAndPersist((prev) => {
        const sourceCards = prev.cards.filter((c) => c.month === sourceMonth);
        if (sourceCards.length === 0) return prev;

        const existingKeys = new Set(
          prev.cards
            .filter((c) => c.month === targetMonth)
            .map((c) => `${c.brand}::${c.label.trim().toLowerCase()}`)
        );

        const newCards: CreditCardEntry[] = [];
        for (const card of sourceCards) {
          const key = `${card.brand}::${card.label.trim().toLowerCase()}`;
          if (existingKeys.has(key)) continue;
          newCards.push({
            ...card,
            id: generateId(),
            month: targetMonth,
            paid: false,
            paymentDate: undefined,
            createdAt: Date.now()
          });
        }

        copiedCount = newCards.length;
        if (newCards.length === 0) return prev;

        return {
          ...prev,
          cards: [...newCards, ...prev.cards]
        };
      });

      return copiedCount;
    },
    [updateAndPersist]
  );

  const copyMonthlyFromPreviousMonth = useCallback(
    (targetMonth: string): number => {
      const prevMonth = shiftMonthKey(targetMonth, -1);
      let copiedCount = 0;

      updateAndPersist((prev) => {
        const prevMonthly = prev.transactions.filter(
          (t) => t.month === prevMonth && t.type === 'monthly'
        );
        if (prevMonthly.length === 0) return prev;

        const existingTitles = new Set(
          prev.transactions
            .filter((t) => t.month === targetMonth && t.type === 'monthly')
            .map((t) => t.title.trim().toLowerCase())
        );

        const newItems: Transaction[] = [];
        for (const item of prevMonthly) {
          if (!existingTitles.has(item.title.trim().toLowerCase())) {
            newItems.push({
              ...item,
              id: generateId(),
              month: targetMonth,
              paid: false,
              date: undefined,
              createdAt: Date.now()
            });
          }
        }

        copiedCount = newItems.length;
        if (newItems.length === 0) return prev;

        return {
          ...prev,
          transactions: [...newItems, ...prev.transactions]
        };
      });

      return copiedCount;
    },
    [updateAndPersist]
  );

  const exportBackup = useCallback((): string => {
    return JSON.stringify({ ...data, fixedAfterInstallmentsMigrated: true, fixedIncomeYearMigrated: true }, null, 2);
  }, [data]);

  const importBackup = useCallback(
    (jsonText: string): boolean => {
      try {
        const sanitized = sanitizeFinanceData(JSON.parse(jsonText));
        if (!sanitized) return false;
        updateAndPersist(() => sanitized);
        return true;
      } catch {
        return false;
      }
    },
    [updateAndPersist]
  );

  const replaceAllData = useCallback(
    (nextData: FinanceData) => {
      updateAndPersist(() => nextData);
    },
    [updateAndPersist]
  );

  return {
    data,
    isStorageReady,
    addTransaction,
    updateTransaction,
    toggleTransactionPaid,
    getRelatedTransactionCount,
    deleteTransaction,
    addCard,
    updateCard,
    toggleCardPaid,
    deleteCard,
    upsertSavedCard,
    deleteSavedCard,
    copyMonthlyFromPreviousMonth,
    copyRecurringIncomeFromPreviousMonth,
    copyCardsFromMonth,
    exportBackup,
    importBackup,
    replaceAllData
  };
}
