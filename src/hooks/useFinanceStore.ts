import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEY } from '../constants';
import type { CreditCardEntry, FinanceData, SavedCardConfig, Transaction } from '../types';
import { generateId, shiftMonthKey } from '../utils/format';
import {
  loadFromIndexedDB,
  loadLocalSync,
  requestPersistentStorage,
  sanitizeFinanceData,
  saveLocalSync
} from '../utils/storage';

export function useFinanceStore() {
  const [data, setData] = useState<FinanceData>(loadLocalSync);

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
    });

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
    (entry: Omit<Transaction, 'id' | 'createdAt'>, installments = 1) => {
      const total = Math.max(1, Math.min(60, Math.floor(installments)));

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

      for (let i = 1; i <= total; i++) {
        generated.push({
          ...entry,
          id: generateId(),
          month: shiftMonthKey(entry.month, i - 1),
          date: i === 1 ? entry.date : undefined,
          paid: i === 1 ? entry.paid : false,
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
      updateAndPersist((prev) => ({
        ...prev,
        transactions: prev.transactions.map((item) => (item.id === id ? { ...item, ...patch } : item))
      }));
    },
    [updateAndPersist]
  );

  const toggleTransactionPaid = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        transactions: prev.transactions.map((item) =>
          item.id === id ? { ...item, paid: !item.paid } : item
        )
      }));
    },
    [updateAndPersist]
  );

  const getRelatedTransactionCount = useCallback(
    (id: string): number => {
      const target = data.transactions.find((t) => t.id === id);
      if (!target) return 0;
      if (target.installment?.groupId) {
        return data.transactions.filter(
          (t) => t.installment?.groupId === target.installment?.groupId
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

        if (target.installment?.groupId) {
          const groupId = target.installment.groupId;
          return {
            ...prev,
            transactions: prev.transactions.filter(
              (item) => item.installment?.groupId !== groupId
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
      const nextCard: CreditCardEntry = {
        ...entry,
        id: generateId(),
        createdAt: Date.now()
      };
      updateAndPersist((prev) => ({
        ...prev,
        cards: [nextCard, ...prev.cards]
      }));
    },
    [updateAndPersist]
  );

  const updateCard = useCallback(
    (id: string, patch: Partial<Omit<CreditCardEntry, 'id' | 'createdAt'>>) => {
      updateAndPersist((prev) => ({
        ...prev,
        cards: prev.cards.map((card) => (card.id === id ? { ...card, ...patch } : card))
      }));
    },
    [updateAndPersist]
  );

  const toggleCardPaid = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        cards: prev.cards.map((card) => (card.id === id ? { ...card, paid: !card.paid } : card))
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
    (config: Omit<SavedCardConfig, 'id'>, editingId?: string) => {
      updateAndPersist((prev) => {
        const list = prev.savedCards ?? [];
        if (editingId) {
          return {
            ...prev,
            savedCards: list.map((c) => (c.id === editingId ? { ...c, ...config } : c))
          };
        }
        const normalizedLabel = config.label.trim().toLowerCase();
        const existing = list.find(
          (c) => c.brand === config.brand && c.label.trim().toLowerCase() === normalizedLabel
        );
        if (existing) {
          return {
            ...prev,
            savedCards: list.map((c) => (c.id === existing.id ? { ...c, ...config } : c))
          };
        }
        return {
          ...prev,
          savedCards: [{ ...config, id: generateId() }, ...list]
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
    return JSON.stringify(data, null, 2);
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
    exportBackup,
    importBackup,
    replaceAllData
  };
}
