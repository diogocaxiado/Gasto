import type { CreditCardEntry } from '../types';

export type ReminderLevel = 'overdue' | 'due_today' | 'due_soon' | 'closed' | 'none';

export interface CardReminder {
  card: CreditCardEntry;
  level: ReminderLevel;
  badgeText: string | null;
  bannerMessage: string | null;
}

function getMonthDate(monthKey: string, day: number): Date {
  const [year, month] = monthKey.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const clampedDay = Math.min(Math.max(1, day), lastDay);
  return new Date(year, month - 1, clampedDay);
}

function diffInDays(target: Date, base: Date): number {
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const b = new Date(base.getFullYear(), base.getMonth(), base.getDate()).getTime();
  return Math.round((t - b) / (1000 * 60 * 60 * 24));
}

export function getCardReminder(card: CreditCardEntry, now: Date = new Date()): CardReminder {
  if (card.paid || card.amount <= 0) {
    return { card, level: 'none', badgeText: null, bannerMessage: null };
  }

  if (card.dueDay) {
    const dueDate = getMonthDate(card.month, card.dueDay);
    const daysUntilDue = diffInDays(dueDate, now);

    if (daysUntilDue < 0) {
      const overdueDays = Math.abs(daysUntilDue);
      return {
        card,
        level: 'overdue',
        badgeText: `Vencida (${overdueDays}d)`,
        bannerMessage: `Fatura ${card.label} venceu há ${overdueDays} dia${overdueDays > 1 ? 's' : ''} (dia ${card.dueDay}).`
      };
    }

    if (daysUntilDue === 0) {
      return {
        card,
        level: 'due_today',
        badgeText: 'Vence hoje!',
        bannerMessage: `Fatura ${card.label} vence hoje (dia ${card.dueDay})!`
      };
    }

    if (daysUntilDue <= 5) {
      return {
        card,
        level: 'due_soon',
        badgeText: `Vence em ${daysUntilDue}d`,
        bannerMessage: `Fatura ${card.label} vence em ${daysUntilDue} dia${daysUntilDue > 1 ? 's' : ''} (dia ${card.dueDay}).`
      };
    }
  }

  if (card.closingDay) {
    const closingDate = getMonthDate(card.month, card.closingDay);
    const daysSinceClosing = diffInDays(now, closingDate);
    if (daysSinceClosing >= 0) {
      return {
        card,
        level: 'closed',
        badgeText: 'Fatura fechada',
        bannerMessage: card.dueDay
          ? `Fatura ${card.label} fechou (dia ${card.closingDay}) — vence dia ${card.dueDay}.`
          : `Fatura ${card.label} já fechou (dia ${card.closingDay}) e aguarda pagamento.`
      };
    }
  }

  return { card, level: 'none', badgeText: null, bannerMessage: null };
}
