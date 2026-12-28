import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { TransactionSubItem } from '../types';
import { formatCurrency, formatCurrencyInput, generateId, parseAmountInput } from '../utils/format';
import { NumberStepper } from './NumberStepper';

interface SubItemsEditorProps {
  label: string;
  placeholder: string;
  items: TransactionSubItem[];
  currentAmountText: string;
  onChangeItems: (nextItems: TransactionSubItem[], suggestedTotal?: string) => void;
  onApplySum: (sumText: string) => void;
}

export function SubItemsEditor({
  label,
  placeholder,
  items,
  currentAmountText,
  onChangeItems,
  onApplySum
}: SubItemsEditorProps) {
  const [subTitle, setSubTitle] = useState('');
  const [subAmountText, setSubAmountText] = useState('');
  const [subInstCurrent, setSubInstCurrent] = useState(1);
  const [subInstTotal, setSubInstTotal] = useState(1);
  const [subHasInstallment, setSubHasInstallment] = useState(false);
  const [subRecurring, setSubRecurring] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);

  const itemsTotal = items.reduce((acc, item) => acc + item.amount, 0);

  const resetInputs = () => {
    setSubTitle('');
    setSubAmountText('');
    setSubInstCurrent(1);
    setSubInstTotal(1);
    setSubHasInstallment(false);
    setSubRecurring(false);
    setEditingSubId(null);
  };

  const handleStartEdit = (sub: TransactionSubItem) => {
    setEditingSubId(sub.id);
    setSubTitle(sub.title);
    setSubAmountText(formatCurrency(sub.amount));
    if (sub.recurring) {
      setSubRecurring(true);
      setSubHasInstallment(false);
      setSubInstCurrent(1);
      setSubInstTotal(1);
    } else if (sub.installment) {
      setSubRecurring(false);
      setSubHasInstallment(true);
      setSubInstCurrent(sub.installment.current);
      setSubInstTotal(sub.installment.total);
    } else {
      setSubRecurring(false);
      setSubHasInstallment(false);
      setSubInstCurrent(1);
      setSubInstTotal(1);
    }
  };

  const handleAdd = () => {
    const subAmount = parseAmountInput(subAmountText);
    if (!subTitle.trim() || subAmount <= 0) return;

    const totalInst = Math.max(1, Math.min(60, Math.floor(subInstTotal)));
    const currentInst = Math.max(1, Math.min(totalInst, Math.floor(subInstCurrent)));

    const builtItem: TransactionSubItem = {
      id: editingSubId ?? generateId(),
      title: subTitle.trim(),
      amount: subAmount,
      installment:
        !subRecurring && subHasInstallment && totalInst > 1
          ? { current: currentInst, total: totalInst }
          : undefined,
      recurring: subRecurring || undefined
    };

    const nextItems: TransactionSubItem[] = editingSubId
      ? items.map((item) => (item.id === editingSubId ? builtItem : item))
      : [...items, builtItem];

    const nextSum = nextItems.reduce((acc, item) => acc + item.amount, 0);
    onChangeItems(nextItems, formatCurrency(nextSum));
    resetInputs();
  };

  const handleRemove = (id: string) => {
    if (editingSubId === id) resetInputs();
    const nextItems = items.filter((item) => item.id !== id);
    const nextSum = nextItems.reduce((acc, item) => acc + item.amount, 0);
    onChangeItems(nextItems, nextItems.length > 0 ? formatCurrency(nextSum) : undefined);
  };

  return (
    <div className="form-group">
      <div className="subitems-header">
        <label htmlFor="subitem-title">{label}</label>
        {items.length > 0 &&
          Math.abs(parseAmountInput(currentAmountText) - itemsTotal) > 0.009 && (
            <button
              type="button"
              className="apply-sum-btn"
              onClick={() => onApplySum(formatCurrency(itemsTotal))}
            >
              Usar soma ({formatCurrency(itemsTotal)})
            </button>
          )}
      </div>

      <div className="subitem-add-row">
        <input
          id="subitem-title"
          type="text"
          placeholder={placeholder}
          value={subTitle}
          onChange={(e) => setSubTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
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
              handleAdd();
            }
          }}
          aria-label="Valor do item"
        />
        <button
          type="button"
          className="subitem-add-btn"
          onClick={handleAdd}
          aria-label={editingSubId ? 'Salvar item editado' : 'Adicionar item'}
          title={editingSubId ? 'Salvar item editado' : 'Adicionar item'}
        >
          {editingSubId ? <Check size={16} /> : <Plus size={16} />}
        </button>
        {editingSubId && (
          <button
            type="button"
            className="icon-btn-sm"
            onClick={resetInputs}
            aria-label="Cancelar edição do item"
            title="Cancelar edição"
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div className="subitem-options-row">
        <button
          type="button"
          className={`subitem-fixo-btn ${subHasInstallment ? 'active' : ''}`}
          onClick={() => {
            setSubHasInstallment((prev) => {
              const next = !prev;
              if (next) {
                setSubRecurring(false);
                if (subInstTotal < 2) {
                  setSubInstCurrent(1);
                  setSubInstTotal(2);
                }
              }
              return next;
            });
          }}
        >
          {subHasInstallment ? '✓ Parcelado' : 'Parcelar'}
        </button>
        <button
          type="button"
          className={`subitem-fixo-btn ${subRecurring ? 'active' : ''}`}
          onClick={() => {
            setSubRecurring((prev) => {
              const next = !prev;
              if (next) setSubHasInstallment(false);
              return next;
            });
          }}
        >
          {subRecurring ? '✓ Fixo todo mês' : 'Fixo todo mês'}
        </button>
        {!subRecurring && subHasInstallment && (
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
      </div>

      {items.length > 0 && (
        <ul className="subitems-form-list">
          {items.map((sub) => (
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
                  className="icon-btn-sm"
                  onClick={() => handleStartEdit(sub)}
                  aria-label={`Editar ${sub.title}`}
                  title="Editar item"
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  className="icon-btn-sm danger"
                  onClick={() => handleRemove(sub.id)}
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
  );
}
