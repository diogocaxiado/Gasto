import { CheckCircle2, Circle, Pencil, Trash2 } from 'lucide-react';
import { CARD_BRANDS } from '../constants';
import type { CreditCardEntry } from '../types';
import { getCardReminder } from '../utils/cardReminders';
import { formatCurrency } from '../utils/format';

interface CreditCardListProps {
  cards: CreditCardEntry[];
  onTogglePaid: (id: string) => void;
  onEdit: (card: CreditCardEntry) => void;
  onDelete: (id: string) => void;
}

export function CreditCardList({
  cards,
  onTogglePaid,
  onEdit,
  onDelete
}: CreditCardListProps) {
  if (cards.length === 0) {
    return (
      <div className="empty-state">
        <p>Nenhum cartão lançado neste mês. Adicione Nubank, Mercado Pago ou outros cartões.</p>
      </div>
    );
  }

  return (
    <ul className="item-list">
      {cards.map((card) => {
        const brand = CARD_BRANDS.find((b) => b.id === card.brand) ?? CARD_BRANDS[CARD_BRANDS.length - 1];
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
              {brand.shortLabel}
            </div>

            <div className="item-info" onClick={() => onEdit(card)}>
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
                {card.closingDay && <span className="meta-date">Fecha dia {card.closingDay}</span>}
                {card.dueDay && <span className="meta-date">Vence dia {card.dueDay}</span>}
                {card.paid && card.paymentDate && (
                  <span className="meta-date">
                    Pago em{' '}
                    {new Date(`${card.paymentDate}T12:00:00`).toLocaleDateString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit'
                    })}
                  </span>
                )}
              </div>
            </div>

            <div className="item-right">
              <span className="item-amount expense">- {formatCurrency(card.amount)}</span>
              <div className="item-actions">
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
          </li>
        );
      })}
    </ul>
  );
}
