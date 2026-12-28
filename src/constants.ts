import type { CardBrandInfo, EntryType } from './types';

export const CARD_BRANDS: CardBrandInfo[] = [
  { id: 'nubank', name: 'Nubank', color: '#820ad1', shortLabel: 'NU' },
  { id: 'mercadopago', name: 'Mercado Pago', color: '#009ee3', shortLabel: 'MP' },
  { id: 'inter', name: 'Inter', color: '#ff7a00', shortLabel: 'IN' },
  { id: 'itau', name: 'Itaú', color: '#ec7000', shortLabel: 'IT' },
  { id: 'bradesco', name: 'Bradesco', color: '#cc092f', shortLabel: 'BR' },
  { id: 'santander', name: 'Santander', color: '#ec0000', shortLabel: 'SA' },
  { id: 'c6', name: 'C6 Bank', color: '#242424', shortLabel: 'C6' },
  { id: 'picpay', name: 'PicPay', color: '#11c76f', shortLabel: 'PP' },
  { id: 'caixa', name: 'Caixa', color: '#005ca9', shortLabel: 'CX' },
  { id: 'btg', name: 'BTG Pactual', color: '#003663', shortLabel: 'BTG' },
  { id: 'other', name: 'Outro Cartão', color: '#64748b', shortLabel: 'CC' }
];

export const CATEGORIES_BY_TYPE: Record<EntryType, string[]> = {
  income: ['Salário', 'VR / VT', 'Freelance', 'Renda Extra', 'Reembolso', 'Outros'],
  monthly: ['Assinatura / Plano', 'Moradia', 'Internet / Celular', 'Energia / Água', 'Transporte', 'Academia / Saúde', 'Educação', 'Roupas', 'Outros'],
  occasional: ['Mercado', 'Alimentação / Lazer', 'Farmácia', 'Compras', 'Roupas', 'Transporte / Uber', 'Presentes', 'Imprevistos', 'Outros']
};

export const TYPE_LABELS: Record<EntryType, string> = {
  income: 'Entrada',
  monthly: 'Gasto Mensal',
  occasional: 'Gasto Ocasional'
};

export const STORAGE_KEY = 'gasto_finance_data_v1';
