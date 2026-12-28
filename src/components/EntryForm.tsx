import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowUpCircle, CalendarClock, Copy, CreditCard, Layers, Plus, ShoppingBag, Trash2, Utensils, X } from 'lucide-react';
import { CARD_BRANDS, CATEGORIES_BY_TYPE } from '../constants';
import type {
  CardBrandId,
  CreditCardEntry,
  EntryType,
  SavedCardConfig,
  Transaction,
  TransactionSubItem
} from '../types';
import {
  countWeekdaysInMonth,
  formatCurrency,
  formatCurrencyInput,
  formatMonthLabel,
  generateId,
  getDefaultDateForMonth,
  getTodayIsoDate,
  parseAmountInput,
  shiftMonthKey
} from '../utils/format';
import { BankLogo } from './BankLogo';
import { CategoryIcon } from './CategoryIcon';
import { DatePickerInput } from './DatePickerInput';
import { NumberStepper } from './NumberStepper';
import { SubItemsEditor } from './SubItemsEditor';

export type ModalMode = EntryType | 'card';

interface EntryFormProps {
  initialMode: ModalMode;
  month: string;
  editingTransaction: Transaction | null;
  editingCard: CreditCardEntry | null;
  preselectedCardConfig?: SavedCardConfig | null;
  savedCards?: SavedCardConfig[];
  allCards?: CreditCardEntry[];
  autoFocusAmountOrTitle?: boolean;
  onSaveTransaction: (
    entry: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string,
    installments?: number,
    startInstallment?: number
  ) => void;
  onSaveCard: (entry: Omit<CreditCardEntry, 'id' | 'createdAt'>, editingId?: string) => void;
  onSaveCardConfig?: (config: Omit<SavedCardConfig, 'id'>, editingId?: string) => void;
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
  allCards = [],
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
  const [date, setDate] = useState(() => getDefaultDateForMonth(month));
  const [paid, setPaid] = useState(initialMode === 'income');
  const [useVR, setUseVR] = useState(false);

  // Credit card fields
  const [brand, setBrand] = useState<CardBrandId>('nubank');
  const [cardLabel, setCardLabel] = useState('');
  const [selectedSavedCardId, setSelectedSavedCardId] = useState<string | undefined>(undefined);
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => getDefaultDateForMonth(month));
  const [cardItems, setCardItems] = useState<TransactionSubItem[]>([]);
  const [importSourceCardId, setImportSourceCardId] = useState('');
  const [hasInstallments, setHasInstallments] = useState(false);
  const [installmentsText, setInstallmentsText] = useState('2');
  const [startInstallmentText, setStartInstallmentText] = useState('1');
  const [subItems, setSubItems] = useState<TransactionSubItem[]>([]);
  const [subTitle, setSubTitle] = useState('');
  const [subAmountText, setSubAmountText] = useState('');
  const [subInstCurrent, setSubInstCurrent] = useState(1);
  const [subInstTotal, setSubInstTotal] = useState(1);
  const [subRecurring, setSubRecurring] = useState(false);
  const [subHasInstallment, setSubHasInstallment] = useState(false);
  const [vrDailyText, setVrDailyText] = useState('');
  const [vrDaysText, setVrDaysText] = useState(() => String(countWeekdaysInMonth(month)));

  const parsedInst = Number.parseInt(installmentsText, 10);
  const installments = Number.isFinite(parsedInst) ? Math.max(1, Math.min(60, parsedInst)) : 1;
  const parsedStartInst = Number.parseInt(startInstallmentText, 10);
  const startInstallment = Number.isFinite(parsedStartInst)
    ? Math.max(1, Math.min(installments, parsedStartInst))
    : 1;
  const parsedVrDays = Number.parseInt(vrDaysText, 10);
  const vrDays = Number.isFinite(parsedVrDays) ? Math.max(1, Math.min(31, parsedVrDays)) : 1;
  const [showValidation, setShowValidation] = useState(false);

  const importableCards = useMemo(() => {
    const normalizedLabel = cardLabel.trim().toLowerCase();
    return allCards
      .filter((c) => c.month !== month && c.items && c.items.length > 0)
      .sort((a, b) => {
        const aMatch =
          a.brand === brand && a.label.trim().toLowerCase() === normalizedLabel ? 1 : 0;
        const bMatch =
          b.brand === brand && b.label.trim().toLowerCase() === normalizedLabel ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return b.month.localeCompare(a.month);
      });
  }, [allCards, month, brand, cardLabel]);

  const effectiveImportCardId = importableCards.some((c) => c.id === importSourceCardId)
    ? importSourceCardId
    : importableCards[0]?.id ?? '';

  const resetToEmpty = (targetMode: ModalMode) => {
    setShowValidation(false);
    setMode(targetMode);
    setTitle('');
    setAmountText('');
    setCategory(targetMode === 'card' ? '' : CATEGORIES_BY_TYPE[targetMode][0]);
    setDate(getDefaultDateForMonth(month));
    setPaid(targetMode === 'income');
    setUseVR(false);
    setBrand('nubank');
    setCardLabel('');
    setSelectedSavedCardId(undefined);
    setClosingDay('');
    setDueDay('');
    setPaymentDate(getDefaultDateForMonth(month));
    setCardItems([]);
    setHasInstallments(false);
    setInstallmentsText('2');
    setStartInstallmentText('1');
    setSubItems([]);
    setSubTitle('');
    setSubAmountText('');
    setSubInstCurrent(1);
    setSubInstTotal(1);
    setSubRecurring(false);
    setSubHasInstallment(false);
    setVrDailyText('');
    setVrDaysText(String(countWeekdaysInMonth(month)));
  };

  useEffect(() => {
    setShowValidation(false);

    if (editingTransaction) {
      setMode(editingTransaction.type);
      setTitle(editingTransaction.title);
      setAmountText(formatCurrency(editingTransaction.amount));
      setCategory(
        editingTransaction.category === 'VR' ? 'VR / VT' : editingTransaction.category
      );
      setDate(editingTransaction.date ?? '');
      setPaid(editingTransaction.paid);
      setUseVR(Boolean(editingTransaction.useVR));
      setSubItems(editingTransaction.subItems ?? []);
      setSubHasInstallment(false);
      setSubRecurring(false);
      setSubInstCurrent(1);
      setSubInstTotal(1);
      setSubTitle('');
      setSubAmountText('');
      setVrDailyText(
        editingTransaction.vrDaily ? formatCurrency(editingTransaction.vrDaily) : ''
      );
      setVrDaysText(
        String(editingTransaction.vrDays ?? countWeekdaysInMonth(editingTransaction.month))
      );
      return;
    }

    if (editingCard) {
      setMode('card');
      setBrand(editingCard.brand);
      setCardLabel(editingCard.label);
      setAmountText(formatCurrency(editingCard.amount));
      setClosingDay(editingCard.closingDay ? String(editingCard.closingDay) : '');
      setDueDay(editingCard.dueDay ? String(editingCard.dueDay) : '');
      setPaymentDate(editingCard.paymentDate ?? getDefaultDateForMonth(month));
      setCardItems(editingCard.items ?? []);
      setPaid(editingCard.paid);
      return;
    }

    resetToEmpty(initialMode);
    if (initialMode === 'card' && preselectedCardConfig) {
      setSelectedSavedCardId(preselectedCardConfig.id);
      setBrand(preselectedCardConfig.brand);
      setCardLabel(preselectedCardConfig.label);
      setClosingDay(
        preselectedCardConfig.closingDay ? String(preselectedCardConfig.closingDay) : ''
      );
      setDueDay(preselectedCardConfig.dueDay ? String(preselectedCardConfig.dueDay) : '');
    }
  }, [initialMode, month, editingTransaction, editingCard, preselectedCardConfig]);

  const isEditing = Boolean(editingTransaction || editingCard);

  const handleModeChange = (nextMode: ModalMode) => {
    if (isEditing) return;
    setShowValidation(false);
    setMode(nextMode);
    if (nextMode !== 'card') {
      setCategory(CATEGORIES_BY_TYPE[nextMode][0]);
      setPaid(nextMode === 'income');
    } else {
      setPaid(false);
    }
  };

  const subItemsTotal = subItems.reduce((acc, item) => acc + item.amount, 0);

  const handleAddSubItem = () => {
    const subAmount = parseAmountInput(subAmountText);
    if (!subTitle.trim() || subAmount <= 0) return;

    const totalInst = Math.max(1, Math.min(60, Math.floor(subInstTotal)));
    const currentInst = Math.max(1, Math.min(totalInst, Math.floor(subInstCurrent)));

    const nextItems: TransactionSubItem[] = [
      ...subItems,
      {
        id: generateId(),
        title: subTitle.trim(),
        amount: subAmount,
        installment:
          !subRecurring && subHasInstallment && totalInst > 1
            ? { current: currentInst, total: totalInst }
            : undefined,
        recurring: subRecurring || undefined
      }
    ];
    const nextSum = nextItems.reduce((acc, item) => acc + item.amount, 0);
    setSubItems(nextItems);
    setAmountText(formatCurrency(nextSum));
    setSubTitle('');
    setSubAmountText('');
    setSubInstCurrent(1);
    setSubInstTotal(1);
    setSubRecurring(false);
    setSubHasInstallment(false);
  };

  const handleRemoveSubItem = (id: string) => {
    const nextItems = subItems.filter((item) => item.id !== id);
    setSubItems(nextItems);
    if (nextItems.length > 0) {
      const nextSum = nextItems.reduce((acc, item) => acc + item.amount, 0);
      setAmountText(formatCurrency(nextSum));
    }
  };

  const fieldErrors: Record<string, string> = {};
  const parsedAmount = parseAmountInput(amountText);
  if (mode !== 'card' && !title.trim()) {
    fieldErrors['tx-title'] =
      mode === 'income'
        ? 'Informe a descrição da entrada.'
        : mode === 'monthly'
          ? 'Informe o nome do gasto mensal.'
          : 'Informe a descrição do gasto.';
  }
  if (parsedAmount <= 0) {
    fieldErrors[mode === 'card' ? 'card-amount' : 'tx-amount'] = amountText.trim()
      ? 'Informe um valor maior que zero.'
      : mode === 'card'
        ? 'Informe o valor da fatura.'
        : 'Informe o valor do lançamento.';
  }
  if (mode === 'card') {
    for (const [id, value] of [
      ['card-closing', closingDay],
      ['card-due', dueDay]
    ]) {
      if (value !== '') {
        const day = Number(value);
        if (!Number.isInteger(day) || day < 1 || day > 31) {
          fieldErrors[id] = 'Informe um dia entre 1 e 31.';
        }
      }
    }
  }

  const visibleErrors: Record<string, string> = showValidation ? fieldErrors : {};
  const errorCount = Object.keys(visibleErrors).length;

  const validationProps = (id: string) => ({
    'aria-invalid': Boolean(visibleErrors[id]),
    'aria-describedby': visibleErrors[id] ? `${id}-error` : undefined
  });

  const fieldError = (id: string) =>
    visibleErrors[id] ? (
      <span id={`${id}-error`} className="field-validation-error">
        <AlertCircle size={14} aria-hidden="true" />
        <span>{visibleErrors[id]}</span>
      </span>
    ) : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setShowValidation(true);

    const firstInvalid = [
      'tx-title',
      'tx-amount',
      'card-closing',
      'card-due',
      'card-amount'
    ].find((id) => fieldErrors[id]);

    if (firstInvalid) {
      const input = document.getElementById(firstInvalid);
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const amount = parseAmountInput(amountText);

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
          paid,
          items: cardItems.length > 0 ? cardItems : undefined
        },
        editingCard?.id
      );
      onSaveCardConfig?.(
        {
          brand,
          label: finalLabel,
          closingDay: validClosing,
          dueDay: validDue
        },
        selectedSavedCardId
      );
      if (!isEditing) resetToEmpty(mode);
      onSuccess?.();
      return;
    }

    const isVrIncome = mode === 'income' && (category === 'VR' || category === 'VR / VT');
    const parsedVrDaily = parseAmountInput(vrDailyText);

    onSaveTransaction(
      {
        month,
        type: mode,
        title: title.trim(),
        amount,
        category: category || CATEGORIES_BY_TYPE[mode][0],
        date: date || undefined,
        paidAt: paid ? date || getTodayIsoDate() : undefined,
        paid,
        useVR: mode !== 'income' ? useVR : false,
        vrDaily: isVrIncome && parsedVrDaily > 0 ? parsedVrDaily : undefined,
        vrDays: isVrIncome && parsedVrDaily > 0 ? vrDays : undefined,
        subItems: mode === 'income' && !isVrIncome && subItems.length > 0 ? subItems : undefined
      },
      editingTransaction?.id,
      !isEditing && hasInstallments && (mode === 'monthly' || mode === 'occasional')
        ? installments
        : 1,
      !isEditing && hasInstallments && (mode === 'monthly' || mode === 'occasional')
        ? startInstallment
        : 1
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

      <form className="entry-form" onSubmit={handleSubmit} noValidate>
        <p className="form-required-note">
          Campos marcados com <span className="required-mark" aria-hidden="true">*</span> são obrigatórios.
        </p>
        {mode === 'card' ? (
          <div className="entry-form-columns">
            <div className="form-col">
              <div className="form-group">
                <label>Meus cartões configurados</label>
                {!isEditing && savedCards.length > 0 ? (
                  <div className="saved-cards-list">
                    {savedCards.map((saved) => {
                      const brandInfo =
                        CARD_BRANDS.find((b) => b.id === saved.brand) ??
                        CARD_BRANDS[CARD_BRANDS.length - 1];
                      const isSelected =
                        selectedSavedCardId === saved.id ||
                        (brand === saved.brand &&
                          cardLabel.trim().toLowerCase() === saved.label.trim().toLowerCase());
                      return (
                        <div
                          key={saved.id}
                          className={`saved-card-chip ${isSelected ? 'selected' : ''}`}
                        >
                          <button
                            type="button"
                            className="saved-card-select"
                            onClick={() => {
                              setSelectedSavedCardId(saved.id);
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
                              <BankLogo brand={brandInfo.id} size={17} />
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
                ) : (
                  <p className="panel-empty-hint">
                    {isEditing
                      ? `Bandeira atual: ${
                          CARD_BRANDS.find((b) => b.id === brand)?.name ?? 'Cartão'
                        }. Para alterar a bandeira de um cartão salvo, edite na aba Cartões.`
                      : 'Nenhum cartão configurado ainda. Cadastre bandeira e datas na aba Cartões ou informe os dados ao lado.'}
                  </p>
                )}
              </div>

              {importableCards.length > 0 && (
                <div className="form-group">
                  <label>Copiar descrições de outro mês</label>
                  <div className="copy-cards-bar">
                    <select
                      className="copy-month-select"
                      value={effectiveImportCardId}
                      onChange={(e) => setImportSourceCardId(e.target.value)}
                      aria-label="Selecionar fatura de outro mês para copiar descrições"
                    >
                      {importableCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {formatMonthLabel(c.month)} · {c.label} ({c.items!.length}{' '}
                          {c.items!.length === 1 ? 'item' : 'itens'})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="copy-cards-btn"
                      onClick={() => {
                        const source = importableCards.find(
                          (c) => c.id === effectiveImportCardId
                        );
                        if (!source?.items?.length) return;
                        const copied = source.items.map((sub) => ({
                          ...sub,
                          id: generateId()
                        }));
                        const nextItems = [...cardItems, ...copied];
                        const nextSum = nextItems.reduce((acc, item) => acc + item.amount, 0);
                        setCardItems(nextItems);
                        setAmountText(formatCurrency(nextSum));
                      }}
                    >
                      <Copy size={14} />
                      <span>Copiar itens</span>
                    </button>
                  </div>
                </div>
              )}

              <SubItemsEditor
                label="Detalhar parcelas / itens do cartão (opcional)"
                placeholder="Ex: Compra loja (2/5)"
                items={cardItems}
                currentAmountText={amountText}
                onChangeItems={(nextItems, suggestedTotal) => {
                  setCardItems(nextItems);
                  if (suggestedTotal !== undefined) {
                    setAmountText(suggestedTotal);
                  }
                }}
                onApplySum={(sumText) => setAmountText(sumText)}
              />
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
                    {...validationProps('card-closing')}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    placeholder="Dia"
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                  />
                  {fieldError('card-closing')}
                </div>
                <div className="form-group flex-1">
                  <label htmlFor="card-due">Vence dia</label>
                  <input
                    id="card-due"
                    {...validationProps('card-due')}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    placeholder="Dia"
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                  />
                  {fieldError('card-due')}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="card-amount">
                  Valor da fatura (R$)<span className="required-mark" aria-hidden="true"> *</span>
                </label>
                <input
                  id="card-amount"
                  {...validationProps('card-amount')}
                  type="text"
                  inputMode="numeric"
                  placeholder="R$ 0,00"
                  value={amountText}
                  onChange={(e) => setAmountText(formatCurrencyInput(e.target.value))}
                  required
                  autoFocus={autoFocusAmountOrTitle && Boolean(preselectedCardConfig || editingCard)}
                />
                {fieldError('card-amount')}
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
                    onClick={() => {
                      if (!paid) setPaymentDate(getTodayIsoDate());
                      setPaid(true);
                    }}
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
                  <span className="required-mark" aria-hidden="true"> *</span>
                </label>
                <input
                  id="tx-title"
                  {...validationProps('tx-title')}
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
                {fieldError('tx-title')}
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label htmlFor="tx-amount">
                    Valor (R$)<span className="required-mark" aria-hidden="true"> *</span>
                  </label>
                  <input
                    id="tx-amount"
                    {...validationProps('tx-amount')}
                    type="text"
                    inputMode="numeric"
                    placeholder="R$ 0,00"
                    value={amountText}
                    onChange={(e) => setAmountText(formatCurrencyInput(e.target.value))}
                    required
                  />
                  {fieldError('tx-amount')}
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
              </div>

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
                    onClick={() => {
                      if (!paid) setDate(getTodayIsoDate());
                      setPaid(true);
                    }}
                  >
                    {mode === 'income' ? 'Já recebido' : 'Já pago'}
                  </button>
                </div>
              </div>

              {!isEditing && (mode === 'monthly' || mode === 'occasional') && (
                <div className="installment-toggle-wrap">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasInstallments}
                    className={`vr-toggle-card ${hasInstallments ? 'active-installment' : ''}`}
                    onClick={() => {
                      setHasInstallments((prev) => {
                        const next = !prev;
                        if (next && installments < 2) {
                          setInstallmentsText('2');
                          setStartInstallmentText('1');
                        }
                        return next;
                      });
                    }}
                  >
                    <span className="vr-toggle-left">
                      <span className="vr-toggle-icon installment-icon">
                        <Layers size={15} />
                      </span>
                      <span className="vr-toggle-text">
                        <strong>Parcelar lançamento</strong>
                        <small>Opcional · repetir nos próximos meses</small>
                      </span>
                    </span>
                    <span className="vr-switch-track" aria-hidden="true">
                      <span className="vr-switch-thumb" />
                    </span>
                  </button>

                  {hasInstallments && (
                    <div className="installment-start-box">
                      <div className="installment-start-row">
                        <label>Parcela</label>
                        <div className="installment-start-control">
                          <NumberStepper
                            value={startInstallment}
                            min={1}
                            max={60}
                            ariaLabel="parcela inicial"
                            onChange={(next) => {
                              setStartInstallmentText(String(next));
                              if (next > installments) {
                                setInstallmentsText(String(next));
                              }
                            }}
                          />
                          <span>de</span>
                          <NumberStepper
                            value={installments}
                            min={1}
                            max={60}
                            ariaLabel="total de parcelas"
                            onChange={(next) => {
                              setInstallmentsText(String(next));
                              if (startInstallment > next) {
                                setStartInstallmentText(String(next));
                              }
                            }}
                          />
                        </div>
                      </div>
                      <p className="installment-hint">
                        {startInstallment === installments ? (
                          <>
                            Será lançado como{' '}
                            <strong>
                              {startInstallment}/{installments}
                            </strong>{' '}
                            em {formatMonthLabel(month)}
                          </>
                        ) : (
                          <>
                            Lançamento de{' '}
                            <strong>
                              {startInstallment}/{installments}
                            </strong>{' '}
                            ({formatMonthLabel(month)}) até{' '}
                            <strong>
                              {installments}/{installments}
                            </strong>{' '}
                            ({formatMonthLabel(shiftMonthKey(month, installments - startInstallment))})
                          </>
                        )}
                        {parseAmountInput(amountText) > 0
                          ? ` · ${formatCurrency(parseAmountInput(amountText))}/mês`
                          : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}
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

              {mode === 'income' && category !== 'VR' && category !== 'VR / VT' && (
                <div className="form-group">
                  <div className="subitems-header">
                    <label htmlFor="subitem-title">Detalhar itens a receber (opcional)</label>
                    {subItems.length > 0 &&
                      Math.abs(parseAmountInput(amountText) - subItemsTotal) > 0.009 && (
                        <button
                          type="button"
                          className="apply-sum-btn"
                          onClick={() => setAmountText(formatCurrency(subItemsTotal))}
                        >
                          Usar soma ({formatCurrency(subItemsTotal)})
                        </button>
                      )}
                  </div>

                  <div className="subitem-add-row">
                    <input
                      id="subitem-title"
                      type="text"
                      placeholder="Ex: Celular do pai (11/12)"
                      value={subTitle}
                      onChange={(e) => setSubTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubItem();
                        }
                      }}
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      className="subitem-amount-input"
                      placeholder="R$ 0,00"
                      value={subAmountText}
                      onChange={(e) => setSubAmountText(formatCurrencyInput(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubItem();
                        }
                      }}
                      aria-label="Valor do item"
                    />
                    <button
                      type="button"
                      className="subitem-add-btn"
                      onClick={handleAddSubItem}
                      aria-label="Adicionar tópico"
                      title="Adicionar tópico"
                    >
                      <Plus size={16} />
                    </button>
                  </div>

                  <div className="subitem-options-row">
                    <button
                      type="button"
                      aria-pressed={subHasInstallment}
                      className={`subitem-fixo-btn ${subHasInstallment ? 'active' : ''}`}
                      onClick={() => {
                        if (subHasInstallment) {
                          setSubHasInstallment(false);
                          setSubInstCurrent(1);
                          setSubInstTotal(1);
                        } else {
                          setSubHasInstallment(true);
                          setSubRecurring(false);
                          setSubInstCurrent(1);
                          setSubInstTotal(2);
                        }
                      }}
                    >
                      {subHasInstallment ? '✓ Parcelado' : 'Parcelar'}
                    </button>
                    {subHasInstallment && !subRecurring && (
                      <div className="subitem-inst-group">
                        <span>Parcela</span>
                        <NumberStepper
                          value={subInstCurrent}
                          min={1}
                          max={60}
                          ariaLabel="parcela atual do item"
                          onChange={(next) => {
                            setSubInstCurrent(next);
                            setSubInstTotal((prev) => (prev < next ? next : prev));
                          }}
                        />
                        <span>de</span>
                        <NumberStepper
                          value={subInstTotal}
                          min={1}
                          max={60}
                          ariaLabel="total de parcelas do item"
                          onChange={(next) => {
                            setSubInstTotal(next);
                            setSubInstCurrent((prev) => Math.min(prev, next));
                          }}
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      className={`subitem-fixo-btn ${subRecurring ? 'active' : ''}`}
                      onClick={() => {
                        setSubRecurring((prev) => !prev);
                        setSubHasInstallment(false);
                        setSubInstCurrent(1);
                        setSubInstTotal(1);
                      }}
                    >
                      {subRecurring ? '✓ Fixo todo mês' : 'Fixo todo mês'}
                    </button>
                  </div>

                  {(subRecurring || subItems.some((sub) => sub.recurring)) && (
                    <p className="installment-hint">
                      Itens fixos são lançados mensalmente por 12 meses, incluindo a virada do ano.
                    </p>
                  )}

                  {subItems.length > 0 && (
                    <ul className="subitems-form-list">
                      {subItems.map((sub) => (
                        <li key={sub.id} className="subitem-form-row">
                          <span className="subitem-form-title">
                            {sub.title}
                            {sub.installment && (
                              <span className="installment-pill sub-badge">
                                {sub.installment.current}/{sub.installment.total}
                              </span>
                            )}
                            {sub.recurring && <span className="sub-fixo-pill">Fixo</span>}
                          </span>
                          <div className="subitem-form-right">
                            <strong>{formatCurrency(sub.amount)}</strong>
                            <button
                              type="button"
                              className="icon-btn-sm danger"
                              onClick={() => handleRemoveSubItem(sub.id)}
                              aria-label={`Remover ${sub.title}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {mode === 'income' && (category === 'VR' || category === 'VR / VT') && (
                <div className="vr-calc-box">
                  <div className="vr-calc-header">
                    <strong>Calcular pelo valor diário (opcional)</strong>
                    <small>Soma no saldo total, com controle à parte do salário.</small>
                  </div>
                  <div className="form-row">
                    <div className="form-group flex-1">
                      <label htmlFor="vr-daily">Valor por dia (R$)</label>
                      <input
                        id="vr-daily"
                        type="text"
                        inputMode="numeric"
                        placeholder="R$ 0,00"
                        value={vrDailyText}
                        onChange={(e) => {
                          const formatted = formatCurrencyInput(e.target.value);
                          setVrDailyText(formatted);
                          const daily = parseAmountInput(formatted);
                          if (daily > 0 && vrDays > 0) {
                            setAmountText(formatCurrency(Math.round(daily * vrDays * 100) / 100));
                          }
                        }}
                      />
                    </div>
                    <div className="form-group w-28">
                      <label htmlFor="vr-days">Dias</label>
                      <input
                        id="vr-days"
                        type="text"
                        inputMode="numeric"
                        placeholder="22"
                        value={vrDaysText}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          setVrDaysText(digits);
                          if (!digits) return;
                          const val = Number.parseInt(digits, 10);
                          if (Number.isFinite(val)) {
                            const clamped = Math.max(1, Math.min(31, val));
                            if (clamped !== val) setVrDaysText(String(clamped));
                            const daily = parseAmountInput(vrDailyText);
                            if (daily > 0) {
                              setAmountText(formatCurrency(Math.round(daily * clamped * 100) / 100));
                            }
                          }
                        }}
                        onBlur={() => {
                          if (!vrDaysText) {
                            setVrDaysText('1');
                          } else {
                            setVrDaysText(String(vrDays));
                          }
                        }}
                      />
                    </div>
                  </div>
                  {parseAmountInput(vrDailyText) > 0 && (
                    <p className="vr-calc-result">
                      {formatCurrency(parseAmountInput(vrDailyText))} × {vrDays} dias ={' '}
                      <strong>
                        {formatCurrency(Math.round(parseAmountInput(vrDailyText) * vrDays * 100) / 100)}
                      </strong>
                    </p>
                  )}
                </div>
              )}

              {mode !== 'income' && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={useVR}
                  className={`vr-toggle-card ${useVR ? 'active' : ''}`}
                  onClick={() => setUseVR((prev) => !prev)}
                >
                  <span className="vr-toggle-left">
                    <span className="vr-toggle-icon">
                      <Utensils size={15} />
                    </span>
                    <span className="vr-toggle-text">
                      <strong>Descontar do VR / VT</strong>
                      <small>Refeição / Transporte</small>
                    </span>
                  </span>
                  <span className="vr-switch-track" aria-hidden="true">
                    <span className="vr-switch-thumb" />
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {errorCount > 0 && (
          <div className="form-validation-summary" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <div>
              <strong>Confira os campos destacados</strong>
              <span>
                {errorCount === 1
                  ? 'Corrija o campo indicado para salvar o lançamento.'
                  : `Corrija os ${errorCount} campos indicados para salvar o lançamento.`}
              </span>
            </div>
          </div>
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
