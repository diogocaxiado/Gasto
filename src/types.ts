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

export interface Transaction {
  id: string;
  month: string; // YYYY-MM
  type: EntryType;
  title: string;
  amount: number;
  category: string;
  date?: string; // YYYY-MM-DD
  paid: boolean;
  installment?: InstallmentInfo;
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
