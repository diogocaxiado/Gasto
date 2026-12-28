import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Circle, Utensils } from 'lucide-react';
import { CARD_BRANDS, TYPE_LABELS } from '../constants';
import type { CreditCardEntry, Transaction } from '../types';
import { formatCurrency, formatShortDate } from '../utils/format';
import { BankLogo } from './BankLogo';
import { CategoryIcon } from './CategoryIcon';

interface StatementListProps {
  month: string;
  transactions: Transaction[];
  cards: CreditCardEntry[];
  onToggleTransactionPaid: (id: string) => void;
  onToggleCardPaid: (id: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onEditCard: (card: CreditCardEntry) => void;
}

type StatementFilter = 'all' | 'income' | 'expense' | 'pending';

interface StatementItem {
  key: string;
  kind: 'income' | 'monthly' | 'occasional' | 'card';
  title: string;
  subtitle: string;
  amount: number;
  paid: boolean;
  dateKey: string; // YYYY-MM-DD or 'no-date'
  installmentLabel?: string;
  brandColor?: string;
  brandShort?: string;
  category?: string;
  useVR?: boolean;
  paidAt?: string;
  createdAt: number;
  rawTx?: Transaction;
  rawCard?: CreditCardEntry;
}

function getCardDateKey(card: CreditCardEntry, month: string): string {
  if (card.paid && card.paymentDate) return card.paymentDate;
  if (card.dueDay) {
    const [y, m] = month.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const clamped = Math.min(Math.max(1, card.dueDay), lastDay);
    return `${month}-${String(clamped).padStart(2, '0')}`;
  }
  return 'no-date';
}

function formatDateGroupHeader(dateKey: string): string {
  if (dateKey === 'no-date') return 'Sem data definida';
  const date = new Date(`${dateKey}T12:00:00`);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function StatementList({
  month,
  transactions,
  cards,
  onToggleTransactionPaid,
  onToggleCardPaid,
  onEditTransaction,
  onEditCard
}: StatementListProps) {
  const [filter, setFilter] = useState<StatementFilter>('all');

  const groups = useMemo(() => {
    const items: StatementItem[] = [];

    for (const tx of transactions) {
      items.push({
        key: `tx-${tx.id}`,
        kind: tx.type,
        title: tx.title,
        subtitle: tx.category,
        amount: tx.amount,
        paid: tx.paid,
        dateKey: tx.paidAt || tx.date || 'no-date',
        installmentLabel: tx.installment
          ? `${tx.installment.current}/${tx.installment.total}`
          : undefined,
        category: tx.category,
        useVR: tx.useVR,
        paidAt: tx.paid ? tx.paidAt ?? tx.date : undefined,
        createdAt: tx.createdAt,
        rawTx: tx
      });
    }

    for (const card of cards) {
      const brand =
        CARD_BRANDS.find((b) => b.id === card.brand) ?? CARD_BRANDS[CARD_BRANDS.length - 1];
      items.push({
        key: `card-${card.id}`,
        kind: 'card',
        title: card.label,
        subtitle: brand.name,
        amount: card.amount,
        paid: card.paid,
        dateKey: getCardDateKey(card, month),
        brandColor: brand.color,
        brandShort: brand.shortLabel,
        paidAt: card.paid ? card.paymentDate : undefined,
        createdAt: card.createdAt,
        rawCard: card
      });
    }

    const filtered = items.filter((item) => {
      if (filter === 'income') return item.kind === 'income';
      if (filter === 'expense') return item.kind !== 'income';
      if (filter === 'pending') return !item.paid;
      return true;
    });

    const map = new Map<string, StatementItem[]>();
    for (const item of filtered) {
      const bucket = map.get(item.dateKey);
      if (bucket) {
        bucket.push(item);
      } else {
        map.set(item.dateKey, [item]);
      }
    }

    const sortedKeys = Array.from(map.keys()).sort((a, b) => {
      if (a === 'no-date') return 1;
      if (b === 'no-date') return -1;
      return b.localeCompare(a);
    });

    return sortedKeys.map((dateKey) => {
      const list = map.get(dateKey) ?? [];
      const dayNet = list.reduce(
        (acc, item) => acc + (item.kind === 'income' ? item.amount : -item.amount),
        0
      );
      return {
        dateKey,
        label: formatDateGroupHeader(dateKey),
        dayNet,
        items: list
      };
    });
  }, [transactions, cards, month, filter]);

  return (
    <div className="statement-section">
      <div className="statement-filters" role="group" aria-label="Filtrar extrato">
        <button
          type="button"
          className={`filter-pill ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          Tudo
        </button>
        <button
          type="button"
          className={`filter-pill ${filter === 'income' ? 'active' : ''}`}
          onClick={() => setFilter('income')}
        >
          Entradas
        </button>
        <button
          type="button"
          className={`filter-pill ${filter === 'expense' ? 'active' : ''}`}
          onClick={() => setFilter('expense')}
        >
          Saídas
        </button>
        <button
          type="button"
          className={`filter-pill ${filter === 'pending' ? 'active' : ''}`}
          onClick={() => setFilter('pending')}
        >
          Pendentes
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="empty-state">
          <p>Nenhuma movimentação encontrada para este filtro.</p>
        </div>
      ) : (
        <div className="statement-groups">
          {groups.map((group) => (
            <div key={group.dateKey} className="statement-day-group">
              <div className="statement-day-header">
                <span>{group.label}</span>
                <strong className={group.dayNet >= 0 ? 'positive' : 'negative'}>
                  {group.dayNet >= 0 ? '+' : ''} {formatCurrency(group.dayNet)}
                </strong>
              </div>

              <ul className="item-list">
                {group.items.map((item) => {
                  const isIncome = item.kind === 'income';
                  const typeLabel =
                    item.kind === 'card' ? 'Cartão' : TYPE_LABELS[item.kind];

                  return (
                    <li
                      key={item.key}
                      className={`item-card ${!isIncome && item.paid ? 'is-paid' : ''} ${item.useVR ? 'is-vr' : ''}`}
                    >
                      <button
                        type="button"
                        className="check-btn"
                        onClick={() => {
                          if (item.rawTx) onToggleTransactionPaid(item.rawTx.id);
                          else if (item.rawCard) onToggleCardPaid(item.rawCard.id);
                        }}
                        aria-label={
                          isIncome
                            ? item.paid
                              ? 'Marcar como aguardando'
                              : 'Marcar como recebido'
                            : item.paid
                              ? 'Marcar como pendente'
                              : 'Marcar como pago'
                        }
                      >
                        {item.paid ? (
                          <CheckCircle2 size={22} className="checked-icon" />
                        ) : (
                          <Circle size={22} className="unchecked-icon" />
                        )}
                      </button>

                      {item.kind === 'card' ? (
                        <div
                          className="brand-avatar"
                          style={{ backgroundColor: item.brandColor }}
                        >
                          <BankLogo brand={item.rawCard?.brand ?? 'other'} size={22} />
                        </div>
                      ) : (
                        <div
                          className={`tx-type-avatar type-${item.kind} ${item.useVR ? 'is-vr' : ''}`}
                          aria-hidden="true"
                        >
                          <CategoryIcon
                            type={item.kind}
                            category={item.category ?? 'Outros'}
                            size={17}
                          />
                        </div>
                      )}

                      <div
                        className="item-body"
                        onClick={() => {
                          if (item.rawTx) onEditTransaction(item.rawTx);
                          else if (item.rawCard) onEditCard(item.rawCard);
                        }}
                      >
                        <div className="item-info">
                          <strong className="item-title">{item.title}</strong>
                          <div className="item-meta">
                            <span className={`tag kind-${item.kind}`}>{typeLabel}</span>
                            <span className="tag">{item.subtitle}</span>
                            {item.useVR && (
                              <span className="vr-pill">
                                <Utensils size={11} />
                                <span>Desconta VR/VT</span>
                              </span>
                            )}
                            {item.installmentLabel && (
                              <span className="installment-pill">{item.installmentLabel}</span>
                            )}
                            <span className={`status-pill ${item.paid ? 'paid' : 'planned'}`}>
                              {isIncome
                                ? item.paid
                                  ? 'Recebido'
                                  : 'Aguardando'
                                : item.paid
                                  ? 'Pago'
                                  : 'Planejado'}
                            </span>
                          </div>
                          <div className="item-dates">
                            {item.paid && item.paidAt && (
                              <span className="meta-date-done">
                                {isIncome ? 'Recebido' : 'Pago'} em {formatShortDate(item.paidAt)}
                              </span>
                            )}
                            <span className="meta-date">
                              Criado em {formatShortDate(item.createdAt)}
                            </span>
                          </div>
                          {item.rawTx?.subItems && item.rawTx.subItems.length > 0 && (
                            <ul className="tx-subitems-list">
                              {item.rawTx.subItems.map((sub) => (
                                <li key={sub.id} className="tx-subitem-row">
                                  <span>
                                    {sub.title}
                                    {sub.installment && (
                                      <span className="installment-pill sub-badge">
                                        {sub.installment.current}/{sub.installment.total}
                                      </span>
                                    )}
                                    {sub.recurring && <span className="sub-fixo-pill">Fixo</span>}
                                  </span>
                                  <strong>{formatCurrency(sub.amount)}</strong>
                                </li>
                              ))}
                            </ul>
                          )}
                          {item.rawCard?.items && item.rawCard.items.length > 0 && (
                            <ul className="tx-subitems-list">
                              {item.rawCard.items.map((sub) => (
                                <li key={sub.id} className="tx-subitem-row">
                                  <span>
                                    {sub.title}
                                    {sub.installment && (
                                      <span className="installment-pill sub-badge">
                                        {sub.installment.current}/{sub.installment.total}
                                      </span>
                                    )}
                                    {sub.recurring && <span className="sub-fixo-pill">Fixo</span>}
                                  </span>
                                  <strong>{formatCurrency(sub.amount)}</strong>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="item-right">
                          <span
                            className={`item-amount ${isIncome ? 'income' : item.useVR ? 'vr-expense' : 'expense'}`}
                          >
                            {isIncome ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                            {isIncome ? '+' : '-'} {formatCurrency(item.amount)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
