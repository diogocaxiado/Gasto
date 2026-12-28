import { ArrowDownCircle, ArrowUpCircle, Briefcase, CalendarClock, Clock, CreditCard, PiggyBank, ShoppingBag, Utensils, Wallet } from 'lucide-react';
import { formatCurrency } from '../utils/format';

interface SummaryCardProps {
  incomeTotal: number;
  receivedIncomeTotal?: number;
  pendingIncomeTotal?: number;
  vrIncomeTotal?: number;
  vrReceivedTotal?: number;
  vrExpensesTotal?: number;
  vrPaidTotal?: number;
  monthlyTotal: number;
  occasionalTotal: number;
  cardsTotal: number;
  paidTotal: number;
  plannedTotal: number;
}

export function SummaryCard({
  incomeTotal = 0,
  receivedIncomeTotal,
  pendingIncomeTotal = 0,
  vrIncomeTotal = 0,
  vrReceivedTotal = 0,
  vrExpensesTotal = 0,
  vrPaidTotal = 0,
  monthlyTotal = 0,
  occasionalTotal = 0,
  cardsTotal = 0,
  paidTotal = 0,
  plannedTotal = 0
}: SummaryCardProps) {
  const safeIncome = Number.isFinite(incomeTotal) ? incomeTotal : 0;
  const safePendingIncome = Number.isFinite(pendingIncomeTotal) ? pendingIncomeTotal : 0;
  const safeReceivedIncome =
    receivedIncomeTotal !== undefined && Number.isFinite(receivedIncomeTotal)
      ? receivedIncomeTotal
      : Math.max(0, safeIncome - safePendingIncome);
  const safeVrIncome = Number.isFinite(vrIncomeTotal) ? vrIncomeTotal : 0;
  const safeVrReceived = Number.isFinite(vrReceivedTotal) ? vrReceivedTotal : 0;
  const safeVrExpenses = Number.isFinite(vrExpensesTotal) ? vrExpensesTotal : 0;
  const safeVrPaid = Number.isFinite(vrPaidTotal) ? vrPaidTotal : 0;
  const safeMonthly = Number.isFinite(monthlyTotal) ? monthlyTotal : 0;
  const safeOccasional = Number.isFinite(occasionalTotal) ? occasionalTotal : 0;
  const safeCards = Number.isFinite(cardsTotal) ? cardsTotal : 0;
  const safePaid = Number.isFinite(paidTotal) ? paidTotal : 0;
  const safePlanned = Number.isFinite(plannedTotal) ? plannedTotal : 0;

  const categoryTotal = safeMonthly + safeOccasional + safeCards;
  const totalExpenses = Math.max(categoryTotal, safePaid + safePlanned);
  const currentBalance = safeReceivedIncome - safePaid;
  const projectedBalance = safeIncome - totalExpenses;

  const hasVR = safeVrIncome > 0 || safeVrExpenses > 0;
  const salaryIncome = Math.max(0, safeIncome - safeVrIncome);
  const salaryExpenses = Math.max(0, totalExpenses - safeVrExpenses);
  const salaryProjected = salaryIncome - salaryExpenses;
  const salaryCurrent = Math.max(0, safeReceivedIncome - safeVrReceived) - Math.max(0, safePaid - safeVrPaid);
  const vrProjected = safeVrIncome - safeVrExpenses;
  const vrCurrent = safeVrReceived - safeVrPaid;

  const base = Math.max(safeIncome, totalExpenses, 1);
  const monthlyPct = Math.min(100, (safeMonthly / base) * 100);
  const occasionalPct = Math.min(100 - monthlyPct, (safeOccasional / base) * 100);
  const cardsPct = Math.min(100 - monthlyPct - occasionalPct, (safeCards / base) * 100);

  return (
    <section className="summary-card" aria-label="Resumo financeiro do mês">
      <div className="balance-dual">
        <div className="balance-box">
          <span className="summary-label label-with-icon">
            <Wallet size={13} />
            <span>Saldo atual</span>
          </span>
          <h2 className={`summary-balance ${currentBalance < 0 ? 'negative' : 'positive'}`}>
            {formatCurrency(currentBalance)}
          </h2>
          <small className="balance-hint">
            Recebido ({formatCurrency(safeReceivedIncome)}) − Já pagos ({formatCurrency(safePaid)})
          </small>
        </div>

        <div className="balance-box projected">
          <span className="summary-label label-with-icon">
            <PiggyBank size={13} />
            <span>Saldo após gastos</span>
          </span>
          <strong className={`projected-value ${projectedBalance < 0 ? 'negative' : 'positive'}`}>
            {formatCurrency(projectedBalance)}
          </strong>
          <small className="balance-hint">
            Total de gastos: {formatCurrency(totalExpenses)} ({formatCurrency(safePlanned)} pendente)
          </small>
        </div>
      </div>

      <div className="progress-track" aria-hidden="true">
        <div className="progress-seg seg-monthly" style={{ width: `${monthlyPct}%` }} />
        <div className="progress-seg seg-occasional" style={{ width: `${occasionalPct}%` }} />
        <div className="progress-seg seg-cards" style={{ width: `${cardsPct}%` }} />
      </div>

      <div className="expenses-section-header">
        <span className="label-with-icon">
          <ArrowDownCircle size={14} />
          <span>GASTOS DO MÊS</span>
        </span>
        <strong>{formatCurrency(totalExpenses)}</strong>
      </div>

      <div className="summary-grid">
        <div className="summary-stat">
          <span className="stat-dot dot-monthly">
            <CalendarClock size={14} />
          </span>
          <div>
            <small>Gastos mensais</small>
            <strong>{formatCurrency(safeMonthly)}</strong>
          </div>
        </div>

        <div className="summary-stat">
          <span className="stat-dot dot-occasional">
            <ShoppingBag size={14} />
          </span>
          <div>
            <small>Gastos ocasionais</small>
            <strong>{formatCurrency(safeOccasional)}</strong>
          </div>
        </div>

        <div className="summary-stat">
          <span className="stat-dot dot-cards">
            <CreditCard size={14} />
          </span>
          <div>
            <small>Gastos no cartão</small>
            <strong>{formatCurrency(safeCards)}</strong>
          </div>
        </div>

        <div className="summary-stat">
          <span className="stat-dot dot-planned">
            <Clock size={14} />
          </span>
          <div>
            <small>Gastos pendentes</small>
            <strong>{formatCurrency(safePlanned)}</strong>
          </div>
        </div>
      </div>

      <div className="summary-footer-pill">
        <ArrowUpCircle size={15} />
        <span>
          Total de entradas: <strong>{formatCurrency(safeIncome)}</strong>
          {safePendingIncome > 0 ? ` (${formatCurrency(safePendingIncome)} aguardando)` : ''}
        </span>
      </div>

      {hasVR && (
        <div className="vr-split-grid" aria-label="Separação entre Salário e VR">
          <div className="vr-split-card">
            <span className="vr-split-title">
              <Briefcase size={13} />
              <span>Salário / Conta</span>
            </span>
            <strong className={`vr-split-balance ${salaryProjected < 0 ? 'negative' : 'positive'}`}>
              {formatCurrency(salaryProjected)}
            </strong>
            <small>
              Atual: {formatCurrency(salaryCurrent)} · Gastos: {formatCurrency(salaryExpenses)}
            </small>
          </div>

          <div className="vr-split-card is-vr">
            <span className="vr-split-title">
              <Utensils size={13} />
              <span>VR / VT (à parte)</span>
            </span>
            <strong className={`vr-split-balance ${vrProjected < 0 ? 'negative' : 'positive'}`}>
              {formatCurrency(vrProjected)}
            </strong>
            <small>
              Atual: {formatCurrency(vrCurrent)} · Gastos VR/VT: {formatCurrency(safeVrExpenses)}
            </small>
          </div>
        </div>
      )}
    </section>
  );
}
