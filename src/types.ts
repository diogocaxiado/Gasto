export type EntryType = 'income' | 'monthly' | 'occasional';

export type CardBrandId =
  | 'nubank'
  | 'mercadopago'
  | 'inter'
  | 'itau'
  | 'bradesco'
  | 'santander'
  | 'c6'
  | 'picpay'
  | 'caixa'
  | 'btg'
  | 'other';

export interface InstallmentInfo {
  current: number;
  total: number;
  groupId: string;
}

export interface TransactionSubItem {
  id: string;
  title: string;
  amount: number;
  installment?: {
    current: number;
    total: number;
  };
  recurring?: boolean;
}

export interface Transaction {
  id: string;
  month: string; // YYYY-MM
  type: EntryType;
  title: string;
  amount: number;
  category: string;
  date?: string; // YYYY-MM-DD (data prevista / referência)
  paidAt?: string; // YYYY-MM-DD (data em que foi pago/recebido)
  paid: boolean;
  useVR?: boolean;
  vrDaily?: number;
  vrDays?: number;
  groupId?: string;
  installment?: InstallmentInfo;
  subItems?: TransactionSubItem[];
  createdAt: number;
}

export interface CreditCardEntry {
  id: string;
  month: string; // YYYY-MM
  brand: CardBrandId;
  label: string;
  amount: number;
  closingDay?: number;
  dueDay?: number;
  paymentDate?: string; // YYYY-MM-DD
  paid: boolean;
  items?: TransactionSubItem[];
  createdAt: number;
}

export interface SavedCardConfig {
  id: string;
  brand: CardBrandId;
  label: string;
  closingDay?: number;
  dueDay?: number;
}

export interface FinanceData {
  version: 1;
  fixedAfterInstallmentsMigrated?: boolean;
  fixedIncomeYearMigrated?: boolean;
  transactions: Transaction[];
  cards: CreditCardEntry[];
  savedCards?: SavedCardConfig[];
}

export interface CardBrandInfo {
  id: CardBrandId;
  name: string;
  color: string;
  shortLabel: string;
}
