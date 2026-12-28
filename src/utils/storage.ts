import { STORAGE_KEY } from '../constants';
import { migrateFixedItemsAfterInstallments } from './recurringMigration';
import { migrateFixedIncomeToYear } from './fixedIncomeYear';
import type {
  CreditCardEntry,
  FinanceData,
  SavedCardConfig,
  Transaction,
  TransactionSubItem
} from '../types';

const BACKUP_STORAGE_KEY = `${STORAGE_KEY}_backup`;
const IDB_NAME = 'gasto-finance-db';
const IDB_STORE = 'snapshots';
const IDB_KEY = 'latest';

export const EMPTY_FINANCE_DATA: FinanceData = {
  version: 1,
  fixedAfterInstallmentsMigrated: true,
  fixedIncomeYearMigrated: true,
  transactions: [],
  cards: [],
  savedCards: []
};

function sanitizeSubItems(raw: unknown): TransactionSubItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter(
      (s): s is TransactionSubItem =>
        Boolean(s) &&
        typeof s === 'object' &&
        typeof s.id === 'string' &&
        typeof s.title === 'string' &&
        typeof s.amount === 'number' &&
        Number.isFinite(s.amount)
    )
    .map((s) => ({
      id: s.id,
      title: s.title,
      amount: s.amount,
      installment:
        s.installment &&
        typeof s.installment.current === 'number' &&
        typeof s.installment.total === 'number'
          ? { current: s.installment.current, total: s.installment.total }
          : undefined,
      recurring: Boolean(s.recurring) || undefined
    }));
  return list.length > 0 ? list : undefined;
}

function sanitizeTransaction(raw: unknown): Transaction | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<Transaction>;
  if (typeof item.id !== 'string' || typeof item.month !== 'string' || typeof item.title !== 'string') {
    return null;
  }
  const amount = typeof item.amount === 'number' && Number.isFinite(item.amount) ? item.amount : 0;
  const inst = item.installment;
  const validInstallment =
    inst &&
    typeof inst === 'object' &&
    typeof inst.current === 'number' &&
    typeof inst.total === 'number' &&
    typeof inst.groupId === 'string'
      ? { current: inst.current, total: inst.total, groupId: inst.groupId }
      : undefined;

  const validSubItems = sanitizeSubItems(item.subItems);

  return {
    id: item.id,
    month: item.month,
    type: item.type === 'income' || item.type === 'monthly' || item.type === 'occasional' ? item.type : 'occasional',
    title: item.title,
    amount,
    category: typeof item.category === 'string' ? item.category : 'Outros',
    date: typeof item.date === 'string' ? item.date : undefined,
    paidAt: typeof item.paidAt === 'string' ? item.paidAt : undefined,
    paid: Boolean(item.paid),
    useVR: Boolean(item.useVR),
    vrDaily:
      typeof item.vrDaily === 'number' && Number.isFinite(item.vrDaily) ? item.vrDaily : undefined,
    vrDays:
      typeof item.vrDays === 'number' && Number.isFinite(item.vrDays) ? item.vrDays : undefined,
    groupId: typeof item.groupId === 'string' ? item.groupId : undefined,
    installment: validInstallment,
    subItems: validSubItems && validSubItems.length > 0 ? validSubItems : undefined,
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now()
  };
}

function sanitizeCard(raw: unknown): CreditCardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<CreditCardEntry>;
  if (typeof item.id !== 'string' || typeof item.month !== 'string' || typeof item.label !== 'string') {
    return null;
  }
  const amount = typeof item.amount === 'number' && Number.isFinite(item.amount) ? item.amount : 0;
  return {
    id: item.id,
    month: item.month,
    brand: item.brand ?? 'other',
    label: item.label,
    amount,
    closingDay:
      typeof item.closingDay === 'number' && Number.isFinite(item.closingDay)
        ? item.closingDay
        : undefined,
    dueDay: typeof item.dueDay === 'number' && Number.isFinite(item.dueDay) ? item.dueDay : undefined,
    paymentDate: typeof item.paymentDate === 'string' ? item.paymentDate : undefined,
    paid: Boolean(item.paid),
    items: sanitizeSubItems(item.items),
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now()
  };
}

function sanitizeSavedCard(raw: unknown): SavedCardConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<SavedCardConfig>;
  if (typeof item.id !== 'string' || typeof item.label !== 'string') return null;
  return {
    id: item.id,
    brand: item.brand ?? 'other',
    label: item.label,
    closingDay:
      typeof item.closingDay === 'number' && Number.isFinite(item.closingDay)
        ? item.closingDay
        : undefined,
    dueDay: typeof item.dueDay === 'number' && Number.isFinite(item.dueDay) ? item.dueDay : undefined
  };
}

export function sanitizeFinanceData(raw: unknown): FinanceData | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<FinanceData>;
  if (!Array.isArray(parsed.transactions) && !Array.isArray(parsed.cards)) {
    return null;
  }

  const transactions = Array.isArray(parsed.transactions)
    ? parsed.transactions.map(sanitizeTransaction).filter((x): x is Transaction => x !== null)
    : [];
  const cards = Array.isArray(parsed.cards)
    ? parsed.cards.map(sanitizeCard).filter((x): x is CreditCardEntry => x !== null)
    : [];
  const savedCards = Array.isArray(parsed.savedCards)
    ? parsed.savedCards.map(sanitizeSavedCard).filter((x): x is SavedCardConfig => x !== null)
    : [];

  return migrateFixedIncomeToYear(
    migrateFixedItemsAfterInstallments({
      version: 1,
      transactions,
      cards,
      savedCards,
      fixedAfterInstallmentsMigrated: parsed.fixedAfterInstallmentsMigrated === true,
      fixedIncomeYearMigrated: parsed.fixedIncomeYearMigrated === true
    })
  );
}

function parseFromStorageKey(key: string): FinanceData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return sanitizeFinanceData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function loadLocalSync(): FinanceData {
  for (const key of [STORAGE_KEY, BACKUP_STORAGE_KEY]) {
    const data = parseFromStorageKey(key);
    if (!data) continue;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) ?? '{}');
      if (parsed.fixedAfterInstallmentsMigrated !== true || parsed.fixedIncomeYearMigrated !== true) {
        saveLocalSync(data);
      }
    } catch {
      // Keep the loaded data if persisting the migration fails.
    }
    return data;
  }
  return EMPTY_FINANCE_DATA;
}

export function saveLocalSync(data: FinanceData): void {
  const serialized = JSON.stringify({ ...data, fixedAfterInstallmentsMigrated: true, fixedIncomeYearMigrated: true });
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
    localStorage.setItem(BACKUP_STORAGE_KEY, serialized);
  } catch {
    // Ignore quota errors
  }
  void saveToIndexedDB({ ...data, fixedAfterInstallmentsMigrated: true, fixedIncomeYearMigrated: true });
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveToIndexedDB(data: FinanceData): Promise<void> {
  const db = await openDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(data, IDB_KEY);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  } catch {
    db.close();
  }
}

export async function loadFromIndexedDB(): Promise<FinanceData | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(sanitizeFinanceData(req.result));
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already = await navigator.storage.persisted();
      if (!already) {
        await navigator.storage.persist();
      }
    }
  } catch {
    // Ignore unsupported browsers
  }
}
