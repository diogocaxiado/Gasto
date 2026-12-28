import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Circle, Copy, Pencil, Trash2, Utensils } from 'lucide-react';
import type { EntryType, Transaction } from '../types';
import { formatCurrency, formatShortDate } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface TransactionListProps {
  type: EntryType;
  items: Transaction[];
  emptyMessage: string;
  onTogglePaid: (id: string) => void;
  onEdit: (item: Transaction) => void;
  onDelete: (id: string) => void;
  onCopyPrevious?: () => void;
}

export function TransactionList({
  type,
  items,
  emptyMessage,
  onTogglePaid,
  onEdit,
  onDelete,
  onCopyPrevious
}: TransactionListProps) {
  const isIncome = type === 'income';

  return (
    <div className="list-section">
      {(type === 'monthly' || type === 'income') && onCopyPrevious && (
        <button type="button" className="secondary-action-btn" onClick={onCopyPrevious}>
          <Copy size={15} />
          <span>
            {type === 'income'
              ? 'Copiar entradas do mês anterior'
              : 'Copiar gastos mensais do mês anterior'}
          </span>
        </button>
      )}

      {items.length === 0 ? (
        <div className="empty-state">
          <p>{emptyMessage}</p>
        </div>
      ) : (
        <ul className="item-list">
          {items.map((item) => (
            <li
              key={item.id}
              className={`item-card ${!isIncome && item.paid ? 'is-paid' : ''} ${item.useVR ? 'is-vr' : ''}`}
            >
              <button
                type="button"
                className="check-btn"
                onClick={() => onTogglePaid(item.id)}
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

              <div
                className={`tx-type-avatar type-${type} ${item.useVR ? 'is-vr' : ''}`}
                aria-hidden="true"
              >
                <CategoryIcon type={type} category={item.category} size={17} />
              </div>

              <div className="item-body" onClick={() => onEdit(item)}>
                <div className="item-info">
                  <strong className="item-title">{item.title}</strong>
                  <div className="item-meta">
                    <span className="tag">{item.category}</span>
                    {item.useVR && (
                      <span className="vr-pill">
                        <Utensils size={11} />
                        <span>Desconta VR/VT</span>
                      </span>
                    )}
                    {item.installment && (
                      <span className="installment-pill">
                        {item.installment.current}/{item.installment.total}
                      </span>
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
                    {!item.paid && item.date && (
                      <span className="meta-date">Previsto {formatShortDate(item.date)}</span>
                    )}
                    {item.paid && (item.paidAt || item.date) && (
                      <span className="meta-date-done">
                        {isIncome ? 'Recebido' : 'Pago'} em{' '}
                        {formatShortDate(item.paidAt ?? item.date!)}
                      </span>
                    )}
                    <span className="meta-date">
                      Criado em {formatShortDate(item.createdAt)}
                    </span>
                  </div>
                  {item.subItems && item.subItems.length > 0 && (
                    <ul className="tx-subitems-list">
                      {item.subItems.map((sub) => (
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

                <div className="item-right" onClick={(event) => event.stopPropagation()}>
                  <span
                    className={`item-amount ${type === 'income' ? 'income' : item.useVR ? 'vr-expense' : 'expense'}`}
                  >
                    {type === 'income' ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                    {type === 'income' ? '+' : '-'} {formatCurrency(item.amount)}
                  </span>
                  <div className="item-actions">
                    <button
                      type="button"
                      className="icon-btn-sm"
                      onClick={() => onEdit(item)}
                      aria-label="Editar"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn-sm danger"
                      onClick={() => onDelete(item.id)}
                      aria-label="Excluir"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
