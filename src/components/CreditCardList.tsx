import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Copy, Pencil, Trash2 } from 'lucide-react';
import { CARD_BRANDS } from '../constants';
import type { CreditCardEntry } from '../types';
import { getCardReminder } from '../utils/cardReminders';
import { formatCurrency, formatMonthLabel, formatShortDate, shiftMonthKey } from '../utils/format';
import { BankLogo } from './BankLogo';

interface AvailableCardMonth {
  month: string;
  count: number;
}

interface CreditCardListProps {
  month: string;
  cards: CreditCardEntry[];
  availableMonths?: AvailableCardMonth[];
  onCopyFromMonth?: (sourceMonth: string) => void;
  onCopyDescriptions?: (card: CreditCardEntry) => void;
  onTogglePaid: (id: string) => void;
  onEdit: (card: CreditCardEntry) => void;
  onDelete: (id: string) => void;
}

export function CreditCardList({
  month,
  cards,
  availableMonths = [],
  onCopyFromMonth,
  onCopyDescriptions,
  onTogglePaid,
  onEdit,
  onDelete
}: CreditCardListProps) {
  const prevMonth = shiftMonthKey(month, -1);
  const [selectedSourceMonth, setSelectedSourceMonth] = useState<string>(() => {
    const hasPrev = availableMonths.some((m) => m.month === prevMonth);
    return hasPrev ? prevMonth : availableMonths[0]?.month ?? prevMonth;
  });

  useEffect(() => {
    const hasPrev = availableMonths.some((m) => m.month === prevMonth);
    if (hasPrev) {
      setSelectedSourceMonth(prevMonth);
    } else if (
      availableMonths.length > 0 &&
      !availableMonths.some((m) => m.month === selectedSourceMonth)
    ) {
      setSelectedSourceMonth(availableMonths[0].month);
    }
  }, [month, prevMonth, availableMonths, selectedSourceMonth]);

  return (
    <div className="list-section">
      {onCopyFromMonth && availableMonths.length > 0 && (
        <div className="copy-cards-bar">
          <select
            className="copy-month-select"
            value={selectedSourceMonth}
            onChange={(e) => setSelectedSourceMonth(e.target.value)}
            aria-label="Selecionar mês para copiar cartões"
          >
            {availableMonths.map((item) => (
              <option key={item.month} value={item.month}>
                {formatMonthLabel(item.month)} ({item.count}{' '}
                {item.count === 1 ? 'cartão' : 'cartões'})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="copy-cards-btn"
            onClick={() => onCopyFromMonth(selectedSourceMonth)}
          >
            <Copy size={15} />
            <span>Copiar valores</span>
          </button>
        </div>
      )}

      {cards.length === 0 ? (
        <div className="empty-state">
          <p>Nenhum cartão lançado neste mês. Adicione Nubank, Mercado Pago ou outros cartões.</p>
        </div>
      ) : (
        <ul className="item-list">
          {cards.map((card) => {
            const brand =
              CARD_BRANDS.find((b) => b.id === card.brand) ?? CARD_BRANDS[CARD_BRANDS.length - 1];
            const reminder = getCardReminder(card);
            return (
              <li key={card.id} className={`item-card ${card.paid ? 'is-paid' : ''}`}>
                <button
                  type="button"
                  className="check-btn"
                  onClick={() => onTogglePaid(card.id)}
                  aria-label={card.paid ? 'Marcar fatura como pendente' : 'Marcar fatura como paga'}
                >
                  {card.paid ? (
                    <CheckCircle2 size={22} className="checked-icon" />
                  ) : (
                    <Circle size={22} className="unchecked-icon" />
                  )}
                </button>

                <div className="brand-avatar" style={{ backgroundColor: brand.color }}>
                  <BankLogo brand={brand.id} size={22} />
                </div>

                <div className="item-body" onClick={() => onEdit(card)}>
                  <div className="item-info">
                    <strong className="item-title">{card.label}</strong>
                    <div className="item-meta">
                      <span className="tag">{brand.name}</span>
                      <span className={`status-pill ${card.paid ? 'paid' : 'planned'}`}>
                        {card.paid ? 'Pago' : 'Planejado'}
                      </span>
                      {reminder.badgeText && (
                        <span className={`reminder-pill level-${reminder.level}`}>
                          {reminder.badgeText}
                        </span>
                      )}
                    </div>
                    <div className="item-dates">
                      {card.closingDay && card.closingDay !== card.dueDay && (
                        <span className="meta-date">Fecha dia {card.closingDay}</span>
                      )}
                      {card.dueDay && <span className="meta-date">Vence dia {card.dueDay}</span>}
                      {card.paid && card.paymentDate && (
                        <span className="meta-date-done">
                          Pago em {formatShortDate(card.paymentDate)}
                        </span>
                      )}
                      <span className="meta-date">
                        Criado em {formatShortDate(card.createdAt)}
                      </span>
                    </div>
                    {card.items && card.items.length > 0 && (
                      <ul className="tx-subitems-list">
                        {card.items.map((sub) => (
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
                    <span className="item-amount expense">- {formatCurrency(card.amount)}</span>
                    <div className="item-actions">
                      {card.items && card.items.length > 0 && onCopyDescriptions && (
                        <button
                          type="button"
                          className="icon-btn-sm"
                          onClick={() => onCopyDescriptions(card)}
                          aria-label="Copiar descrições da fatura"
                          title="Copiar descrições para compartilhar"
                        >
                          <Copy size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn-sm"
                        onClick={() => onEdit(card)}
                        aria-label="Editar cartão"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn-sm danger"
                        onClick={() => onDelete(card.id)}
                        aria-label="Excluir cartão"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
