import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpCircle, CalendarClock, CreditCard, ShoppingBag, X } from 'lucide-react';
import { CARD_BRANDS, CATEGORIES_BY_TYPE } from '../constants';
import type { CardBrandId, CreditCardEntry, EntryType, SavedCardConfig, Transaction } from '../types';
import {
  formatCurrency,
  formatCurrencyInput,
  formatMonthLabel,
  parseAmountInput,
  shiftMonthKey
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { DatePickerInput } from './DatePickerInput';

export type ModalMode = EntryType | 'card';

interface EntryFormProps {
  initialMode: ModalMode;
  month: string;
  editingTransaction: Transaction | null;
  editingCard: CreditCardEntry | null;
  preselectedCardConfig?: SavedCardConfig | null;
  savedCards?: SavedCardConfig[];
  autoFocusAmountOrTitle?: boolean;
  onSaveTransaction: (
    entry: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string,
    installments?: number
  ) => void;
  onSaveCard: (entry: Omit<CreditCardEntry, 'id' | 'createdAt'>, editingId?: string) => void;
  onSaveCardConfig?: (config: Omit<SavedCardConfig, 'id'>) => void;
  onDeleteSavedCard?: (id: string) => void;
  onSuccess?: () => void;
  onCancelEdit?: () => void;
}

export function EntryForm({
  initialMode,
  month,
  editingTransaction,
  editingCard,
  preselectedCardConfig = null,
  savedCards = [],
  autoFocusAmountOrTitle = false,
  onSaveTransaction,
  onSaveCard,
  onSaveCardConfig,
  onDeleteSavedCard,
  onSuccess,
  onCancelEdit
}: EntryFormProps) {
  const [mode, setMode] = useState<ModalMode>(initialMode);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [category, setCategory] = useState(
    initialMode === 'card' ? '' : CATEGORIES_BY_TYPE[initialMode][0]
  );
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paid, setPaid] = useState(initialMode === 'income');

  // Credit card fields
  const [brand, setBrand] = useState<CardBrandId>('nubank');
  const [cardLabel, setCardLabel] = useState('');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [installments, setInstallments] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const resetToEmpty = (targetMode: ModalMode) => {
    setError(null);
    setMode(targetMode);
    setTitle('');
    setAmountText('');
    setCategory(targetMode === 'card' ? '' : CATEGORIES_BY_TYPE[targetMode][0]);
    setDate(new Date().toISOString().slice(0, 10));
    setPaid(targetMode === 'income');
    setBrand('nubank');
    setCardLabel('');
    setClosingDay('');
    setDueDay('');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setInstallments(1);
  };

  useEffect(() => {
    setError(null);

    if (editingTransaction) {
      setMode(editingTransaction.type);
      setTitle(editingTransaction.title);
      setAmountText(formatCurrency(editingTransaction.amount));
      setCategory(editingTransaction.category);
      setDate(editingTransaction.date ?? '');
      setPaid(editingTransaction.paid);
      return;
    }

    if (editingCard) {
      setMode('card');
      setBrand(editingCard.brand);
      setCardLabel(editingCard.label);
      setAmountText(formatCurrency(editingCard.amount));
      setClosingDay(editingCard.closingDay ? String(editingCard.closingDay) : '');
      setDueDay(editingCard.dueDay ? String(editingCard.dueDay) : '');
      setPaymentDate(editingCard.paymentDate ?? new Date().toISOString().slice(0, 10));
      setPaid(editingCard.paid);
      return;
    }

    resetToEmpty(initialMode);
    if (initialMode === 'card' && preselectedCardConfig) {
      setBrand(preselectedCardConfig.brand);
      setCardLabel(preselectedCardConfig.label);
      setClosingDay(
        preselectedCardConfig.closingDay ? String(preselectedCardConfig.closingDay) : ''
      );
      setDueDay(preselectedCardConfig.dueDay ? String(preselectedCardConfig.dueDay) : '');
    }
  }, [initialMode, editingTransaction, editingCard, preselectedCardConfig]);

  const isEditing = Boolean(editingTransaction || editingCard);

  const handleModeChange = (nextMode: ModalMode) => {
    if (isEditing) return;
    setError(null);
    setMode(nextMode);
    if (nextMode !== 'card') {
      setCategory(CATEGORIES_BY_TYPE[nextMode][0]);
      setPaid(nextMode === 'income');
    } else {
      setPaid(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const amount = parseAmountInput(amountText);
    if (amount <= 0) {
      setError('Informe um valor numérico válido maior que zero (ex: 590,00).');
      return;
    }

    if (mode === 'card') {
      const brandInfo = CARD_BRANDS.find((b) => b.id === brand);
      const finalLabel = cardLabel.trim() || brandInfo?.name || 'Cartão';
      const parsedClosing = Number.parseInt(closingDay, 10);
      const parsedDue = Number.parseInt(dueDay, 10);
      const validClosing =
        Number.isFinite(parsedClosing) && parsedClosing >= 1 && parsedClosing <= 31
          ? parsedClosing
          : undefined;
      const validDue =
        Number.isFinite(parsedDue) && parsedDue >= 1 && parsedDue <= 31 ? parsedDue : undefined;

      onSaveCard(
        {
          month,
          brand,
          label: finalLabel,
          amount,
          closingDay: validClosing,
          dueDay: validDue,
          paymentDate: paid ? paymentDate || undefined : undefined,
          paid
        },
        editingCard?.id
      );
      onSaveCardConfig?.({
        brand,
        label: finalLabel,
        closingDay: validClosing,
        dueDay: validDue
      });
      if (!isEditing) resetToEmpty(mode);
      onSuccess?.();
      return;
    }

    if (!title.trim()) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }

    onSaveTransaction(
      {
        month,
        type: mode,
        title: title.trim(),
        amount,
        category: category || CATEGORIES_BY_TYPE[mode][0],
        date: date || undefined,
        paid
      },
      editingTransaction?.id,
      !isEditing && (mode === 'monthly' || mode === 'occasional') ? installments : 1
    );
    if (!isEditing) resetToEmpty(mode);
    onSuccess?.();
  };

  return (
    <>
      {!isEditing && (
        <div className="mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'monthly'}
            className={`mode-tab ${mode === 'monthly' ? 'active' : ''}`}
            onClick={() => handleModeChange('monthly')}
          >
            <CalendarClock size={14} />
            <span>Mensal</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'occasional'}
            className={`mode-tab ${mode === 'occasional' ? 'active' : ''}`}
            onClick={() => handleModeChange('occasional')}
          >
            <ShoppingBag size={14} />
            <span>Ocasional</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'card'}
            className={`mode-tab ${mode === 'card' ? 'active' : ''}`}
            onClick={() => handleModeChange('card')}
          >
            <CreditCard size={14} />
            <span>Cartão</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'income'}
            className={`mode-tab ${mode === 'income' ? 'active' : ''}`}
            onClick={() => handleModeChange('income')}
          >
            <ArrowUpCircle size={14} />
            <span>Entrada</span>
          </button>
        </div>
      )}

      <form className="entry-form" onSubmit={handleSubmit}>
        {mode === 'card' ? (
          <div className="entry-form-columns">
            <div className="form-col">
              {!isEditing && savedCards.length > 0 && (
                <div className="form-group">
                  <label>Meus cartões configurados</label>
                  <div className="saved-cards-list">
                    {savedCards.map((saved) => {
                      const brandInfo =
                        CARD_BRANDS.find((b) => b.id === saved.brand) ??
                        CARD_BRANDS[CARD_BRANDS.length - 1];
                      const isSelected =
                        brand === saved.brand &&
                        cardLabel.trim().toLowerCase() === saved.label.trim().toLowerCase();
                      return (
                        <div
                          key={saved.id}
                          className={`saved-card-chip ${isSelected ? 'selected' : ''}`}
                        >
                          <button
                            type="button"
                            className="saved-card-select"
                            onClick={() => {
                              setBrand(saved.brand);
                              setCardLabel(saved.label);
                              setClosingDay(saved.closingDay ? String(saved.closingDay) : '');
                              setDueDay(saved.dueDay ? String(saved.dueDay) : '');
                            }}
                          >
                            <span
                              className="brand-badge"
                              style={{ backgroundColor: brandInfo.color }}
                            >
                              {brandInfo.shortLabel}
                            </span>
                            <span>
                              {saved.label}
                              {saved.dueDay ? ` · Vence ${saved.dueDay}` : ''}
                            </span>
                          </button>
                          {onDeleteSavedCard && (
                            <button
                              type="button"
                              className="saved-card-remove"
                              onClick={() => onDeleteSavedCard(saved.id)}
                              aria-label={`Remover cartão salvo ${saved.label}`}
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="form-group">
                <label>Tipo de cartão</label>
                <div className="brand-grid">
                  {CARD_BRANDS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`brand-chip ${brand === item.id ? 'selected' : ''}`}
                      style={{ '--brand-color': item.color } as React.CSSProperties}
                      onClick={() => setBrand(item.id)}
                    >
                      <span className="brand-badge" style={{ backgroundColor: item.color }}>
                        {item.shortLabel}
                      </span>
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="form-col">
              <div className="form-group">
                <label htmlFor="card-label">Nome do cartão (ex: Cartão virtual, Físico)</label>
                <input
                  id="card-label"
                  type="text"
                  placeholder="Ex: Cartão virtual, Nubank Físico..."
                  value={cardLabel}
                  onChange={(e) => setCardLabel(e.target.value)}
                  autoFocus={autoFocusAmountOrTitle && !preselectedCardConfig && !editingCard}
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label htmlFor="card-closing">Fecha dia</label>
                  <input
                    id="card-closing"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    placeholder="Dia"
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                  />
                </div>
                <div className="form-group flex-1">
                  <label htmlFor="card-due">Vence dia</label>
                  <input
                    id="card-due"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    placeholder="Dia"
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="card-amount">Valor da fatura (R$)</label>
                <input
                  id="card-amount"
                  type="text"
                  inputMode="numeric"
                  placeholder="R$ 0,00"
                  value={amountText}
                  onChange={(e) => setAmountText(formatCurrencyInput(e.target.value))}
                  required
                  autoFocus={autoFocusAmountOrTitle && Boolean(preselectedCardConfig || editingCard)}
                />
              </div>

              <div className="form-group">
                <label>Situação da fatura</label>
                <div className="status-toggle">
                  <button
                    type="button"
                    className={`status-btn ${!paid ? 'active planned' : ''}`}
                    onClick={() => setPaid(false)}
                  >
                    Planejado / Pendente
                  </button>
                  <button
                    type="button"
                    className={`status-btn ${paid ? 'active paid' : ''}`}
                    onClick={() => setPaid(true)}
                  >
                    Já pago
                  </button>
                </div>
              </div>

              {paid && (
                <div className="form-group">
                  <label htmlFor="card-payment-date">Data do pagamento</label>
                  <DatePickerInput
                    id="card-payment-date"
                    value={paymentDate}
                    onChange={setPaymentDate}
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="entry-form-columns">
            <div className="form-col">
              <div className="form-group">
                <label htmlFor="tx-title">
                  {mode === 'income'
                    ? 'Descrição da entrada'
                    : mode === 'monthly'
                      ? 'Nome do plano ou gasto mensal'
                      : 'Descrição do gasto ocasional'}
                </label>
                <input
                  id="tx-title"
                  type="text"
                  placeholder={
                    mode === 'income'
                      ? 'Ex: Salário, Freela...'
                      : mode === 'monthly'
                        ? 'Ex: Internet, Academia, Streaming...'
                        : 'Ex: Mercado, Farmácia, Uber...'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  autoFocus={autoFocusAmountOrTitle}
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label htmlFor="tx-amount">Valor (R$)</label>
                  <input
                    id="tx-amount"
                    type="text"
                    inputMode="numeric"
                    placeholder="R$ 0,00"
                    value={amountText}
                    onChange={(e) => setAmountText(formatCurrencyInput(e.target.value))}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="tx-date">
                    {mode === 'income' ? 'Data da entrada' : 'Data do pagamento'}
                  </label>
                  <DatePickerInput
                    id="tx-date"
                    value={date}
                    onChange={setDate}
                  />
                </div>

                {!isEditing && (mode === 'monthly' || mode === 'occasional') && (
                  <div className="form-group w-28">
                    <label htmlFor="tx-installments">Parcelas</label>
                    <input
                      id="tx-installments"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={60}
                      className="installment-input"
                      value={installments}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        setInstallments(Number.isFinite(val) ? Math.max(1, Math.min(60, val)) : 1);
                      }}
                      aria-label="Quantidade de parcelas em meses"
                    />
                  </div>
                )}
              </div>

              {!isEditing && (mode === 'monthly' || mode === 'occasional') && installments > 1 && (
                <p className="installment-hint">
                  Lançamento de <strong>1/{installments}</strong> ({formatMonthLabel(month)}) até{' '}
                  <strong>
                    {installments}/{installments}
                  </strong>{' '}
                  ({formatMonthLabel(shiftMonthKey(month, installments - 1))})
                  {parseAmountInput(amountText) > 0
                    ? ` · ${formatCurrency(parseAmountInput(amountText))}/mês`
                    : ''}
                </p>
              )}

              <div className="form-group">
                <label>
                  {mode === 'income' ? 'Situação da entrada' : 'Situação do gasto'}
                </label>
                <div className="status-toggle">
                  <button
                    type="button"
                    className={`status-btn ${!paid ? 'active planned' : ''}`}
                    onClick={() => setPaid(false)}
                  >
                    {mode === 'income' ? 'Aguardando entrar' : 'Planejado / Pendente'}
                  </button>
                  <button
                    type="button"
                    className={`status-btn ${paid ? 'active paid' : ''}`}
                    onClick={() => setPaid(true)}
                  >
                    {mode === 'income' ? 'Já recebido' : 'Já pago'}
                  </button>
                </div>
              </div>
            </div>

            <div className="form-col">
              <div className="form-group">
                <label>Categoria</label>
                <div className="category-chips">
                  {CATEGORIES_BY_TYPE[mode].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`cat-chip ${category === cat ? 'selected' : ''}`}
                      onClick={() => setCategory(cat)}
                    >
                      <CategoryIcon type={mode} category={cat} size={13} />
                      <span>{cat}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          {isEditing && onCancelEdit && (
            <button type="button" className="cancel-edit-btn" onClick={onCancelEdit}>
              Cancelar
            </button>
          )}
          <button type="submit" className="submit-btn">
            {isEditing ? 'Salvar alterações' : 'Adicionar'}
          </button>
        </div>
      </form>
    </>
  );
}
