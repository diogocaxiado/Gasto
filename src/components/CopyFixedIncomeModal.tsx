import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle, CircleMinus, Copy, X } from 'lucide-react';
import type {
  CopyIncomeAdjustment,
  CopyIncomeAdjustments,
  FixedIncomeGroup,
  FixedIncomeOption
} from '../utils/copyFixedIncome';
import {
  countWeekdaysInMonth,
  formatCurrency,
  formatCurrencyInput,
  formatMonthLabel,
  parseAmountInput,
  shiftMonthKey
} from '../utils/format';

interface Props {
  targetMonth: string;
  groups: FixedIncomeGroup[];
  onClose: () => void;
  onConfirm: (keys: string[], adjustments: CopyIncomeAdjustments) => void;
}

interface Draft {
  amount: string;
  daily: string;
  days: string;
  byDay: boolean;
}

const round = (value: number) => Math.round(value * 100) / 100;

function SelectMark({ checked, partial = false }: { checked: boolean; partial?: boolean }) {
  return (
    <span className="copy-income-check" aria-hidden="true">
      {partial ? (
        <CircleMinus size={22} className="checked-icon" />
      ) : checked ? (
        <CheckCircle2 size={22} className="checked-icon" />
      ) : (
        <Circle size={22} className="unchecked-icon" />
      )}
    </span>
  );
}

export function CopyFixedIncomeModal({ targetMonth, groups, onClose, onConfirm }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const dialogRef = useRef<HTMLDivElement>(null);
  const allKeys = groups.flatMap((group) => group.options.map((option) => option.key));
  const selectedOptions = groups.flatMap((group) =>
    group.options.filter((option) => selected.includes(option.key))
  );
  const weekdays = countWeekdaysInMonth(targetMonth);

  const getDraft = (group: FixedIncomeGroup, option: FixedIncomeOption): Draft => {
    if (drafts[option.key]) return drafts[option.key];
    const vr = option.standalone && group.source.vrDaily;
    return {
      amount: formatCurrency(option.item.amount),
      daily: vr ? formatCurrency(group.source.vrDaily!) : '',
      days: String(vr ? group.source.vrDays ?? weekdays : weekdays),
      byDay: Boolean(vr)
    };
  };

  const getAmount = (option: FixedIncomeOption) =>
    drafts[option.key] ? parseAmountInput(drafts[option.key].amount) : option.item.amount;

  const isInvalid = (option: FixedIncomeOption) => {
    const draft = drafts[option.key];
    if (!draft) return false;
    if (parseAmountInput(draft.amount) <= 0) return true;
    if (draft.byDay) {
      const days = Number(draft.days);
      return (
        parseAmountInput(draft.daily) <= 0 ||
        !Number.isInteger(days) ||
        days < 1 ||
        days > 31
      );
    }
    return false;
  };

  const total = selectedOptions.reduce((sum, option) => sum + getAmount(option), 0);
  const allSelected = allKeys.length > 0 && selectedOptions.length === allKeys.length;
  const hasInvalid = selectedOptions.some(isInvalid);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  const toggle = (keys: string[], checked: boolean) => {
    setSelected((prev) =>
      checked
        ? Array.from(new Set([...prev, ...keys]))
        : prev.filter((key) => !keys.includes(key))
    );
  };

  const setDraft = (key: string, draft: Draft) => {
    setDrafts((prev) => ({ ...prev, [key]: draft }));
  };

  const updateDaily = (
    key: string,
    draft: Draft,
    patch: Partial<Pick<Draft, 'daily' | 'days'>>
  ) => {
    const next = { ...draft, ...patch };
    const daily = parseAmountInput(next.daily);
    const days = Number(next.days);
    next.amount =
      daily > 0 && days >= 1 && days <= 31 ? formatCurrency(round(daily * days)) : '';
    setDraft(key, next);
  };

  const confirm = () => {
    if (selectedOptions.length === 0 || hasInvalid) return;
    const adjustments: CopyIncomeAdjustments = {};
    for (const group of groups) {
      for (const option of group.options) {
        const draft = drafts[option.key];
        if (!draft || !selected.includes(option.key)) continue;
        const adjustment: CopyIncomeAdjustment = { amount: parseAmountInput(draft.amount) };
        if (option.standalone && draft.byDay) {
          const category = group.source.category;
          if (category === 'VR' || category === 'VR / VT') {
            adjustment.vrDaily = parseAmountInput(draft.daily);
            adjustment.vrDays = Number(draft.days);
          }
        } else if (option.standalone && group.source.vrDaily) {
          // Keep the saved VR calculation consistent with a manually adjusted amount.
          const daily = group.source.vrDaily;
          const days = adjustment.amount / daily;
          if (Number.isInteger(days) && days >= 1 && days <= 31) {
            adjustment.vrDaily = daily;
            adjustment.vrDays = days;
          } else {
            adjustment.vrDaily = undefined;
            adjustment.vrDays = undefined;
          }
        }
        adjustments[option.key] = adjustment;
      }
    }
    onConfirm(
      selectedOptions.map((option) => option.key),
      adjustments
    );
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
    if (e.key === 'Tab') {
      const elements = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled)'
        ) ?? []
      );
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (
        e.shiftKey &&
        (document.activeElement === first || document.activeElement === dialogRef.current)
      ) {
        e.preventDefault();
        last.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === last || document.activeElement === dialogRef.current)
      ) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-sheet copy-income-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-income-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="modal-header">
          <div className="copy-income-heading">
            <span className="copy-income-icon"><Copy size={20} /></span>
            <div>
              <h3 id="copy-income-title">Copiar entradas</h3>
              <p>
                {formatMonthLabel(shiftMonthKey(targetMonth, -1))} → {formatMonthLabel(targetMonth)}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        {groups.length === 0 ? (
          <>
            <div className="copy-income-empty">
              <CheckCircle2 size={32} />
              <strong>Nenhuma entrada disponível para copiar</strong>
              <p>
                Todas as entradas do mês anterior já estão neste mês, ou o mês anterior não
                possui entradas.
              </p>
            </div>
            <button type="button" className="submit-btn" onClick={onClose}>
              Entendi
            </button>
          </>
        ) : (
          <>
            <div className="copy-income-toolbar">
              <p>
                Selecione as entradas do mês anterior que ainda não estão neste mês. Você pode
                ajustar os valores antes de copiar.
              </p>
              <button
                type="button"
                className="copy-income-select-all"
                onClick={() => setSelected(allSelected ? [] : allKeys)}
              >
                {allSelected ? 'Limpar seleção' : 'Selecionar todos'}
              </button>
            </div>

            <div className="copy-income-list">
              {groups.map((group) => {
                const keys = group.options.map((option) => option.key);
                const count = keys.filter((key) => selected.includes(key)).length;
                const standalone = Boolean(group.options[0]?.standalone);
                return (
                  <div
                    className={`copy-income-group ${standalone ? 'copy-income-standalone' : ''}`}
                    role="group"
                    aria-label={group.source.title}
                    key={group.source.id}
                  >
                    {!standalone && (
                      <div className="copy-income-legend">
                        <label>
                          <input
                            type="checkbox"
                            className="copy-income-check-input"
                            checked={count === keys.length}
                            ref={(el) => {
                              if (el) el.indeterminate = count > 0 && count < keys.length;
                            }}
                            onChange={(e) => toggle(keys, e.target.checked)}
                          />
                          <SelectMark
                            checked={count === keys.length}
                            partial={count > 0 && count < keys.length}
                          />
                          <span>{group.source.title}</span>
                        </label>
                      </div>
                    )}
                    {group.existing && (
                      <p className="copy-income-existing">
                        Os itens selecionados serão adicionados à entrada que já existe neste mês
                        {group.existing.paid ? ', que está marcada como recebida' : ''}.
                      </p>
                    )}
                    {group.options.map((option) => {
                      const checked = selected.includes(option.key);
                      const draft = getDraft(group, option);
                      return (
                        <div
                          key={option.key}
                          className={`copy-income-entry ${checked ? 'selected' : ''}`}
                        >
                          <label
                            className={`copy-income-option ${checked ? 'selected' : ''}`}
                          >
                            <input
                              type="checkbox"
                              className="copy-income-check-input"
                              checked={checked}
                              onChange={(e) => toggle([option.key], e.target.checked)}
                            />
                            <SelectMark checked={checked} />
                            <span className="copy-income-name">
                              {option.item.title}
                              {option.item.recurring && (
                                <span className="sub-fixo-pill">Fixo</span>
                              )}
                              {option.item.installment && (
                                <span className="installment-pill sub-badge">
                                  {option.item.installment.current}/{option.item.installment.total}
                                </span>
                              )}
                              {option.standalone && (
                                <small className="copy-income-detail">
                                  {group.source.category}
                                  {group.source.vrDaily && group.source.vrDays
                                    ? ` · ${formatCurrency(group.source.vrDaily)} × ${group.source.vrDays} dias no mês anterior`
                                    : ''}
                                </small>
                              )}
                              {option.finishedInstallment && (
                                <small className="copy-income-detail">
                                  Parcelamento concluído no mês anterior. Será copiado como item avulso.
                                </small>
                              )}
                            </span>
                            <strong>{formatCurrency(getAmount(option))}</strong>
                          </label>

                          {checked && (
                            <div className="copy-income-adjust">
                              {draft.byDay ? (
                                <div className="copy-income-fields">
                                  <label>
                                    Valor por dia
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="R$ 0,00"
                                      aria-label={`Valor por dia de ${option.item.title}`}
                                      value={draft.daily}
                                      onChange={(e) =>
                                        updateDaily(option.key, draft, {
                                          daily: formatCurrencyInput(e.target.value)
                                        })
                                      }
                                    />
                                  </label>
                                  <label>
                                    Dias
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      aria-label={`Dias de ${option.item.title}`}
                                      value={draft.days}
                                      onChange={(e) =>
                                        updateDaily(option.key, draft, {
                                          days: e.target.value.replace(/\D/g, '').slice(0, 2)
                                        })
                                      }
                                    />
                                  </label>
                                </div>
                              ) : (
                                <div className="copy-income-fields">
                                  <label>
                                    Valor para este mês
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="R$ 0,00"
                                      aria-label={`Valor de ${option.item.title}`}
                                      value={draft.amount}
                                      onChange={(e) =>
                                        setDraft(option.key, {
                                          ...draft,
                                          amount: formatCurrencyInput(e.target.value)
                                        })
                                      }
                                    />
                                  </label>
                                </div>
                              )}
                              <div className="copy-income-adjust-actions">
                                <button
                                  type="button"
                                  className="copy-income-select-all"
                                  onClick={() => {
                                    if (draft.byDay) {
                                      setDraft(option.key, { ...draft, byDay: false });
                                    } else {
                                      const next = {
                                        ...draft,
                                        byDay: true,
                                        daily:
                                          draft.daily ||
                                          (option.standalone && group.source.vrDaily
                                            ? formatCurrency(group.source.vrDaily)
                                            : '')
                                      };
                                      setDraft(option.key, next);
                                    }
                                  }}
                                >
                                  {draft.byDay ? 'Informar valor total' : 'Calcular por dia'}
                                </button>
                                {draft.byDay && (
                                  <button
                                    type="button"
                                    className="copy-income-select-all"
                                    onClick={() =>
                                      updateDaily(option.key, draft, { days: String(weekdays) })
                                    }
                                  >
                                    Usar {weekdays} dias úteis
                                  </button>
                                )}
                              </div>
                              {isInvalid(option) && (
                                <small className="copy-income-error" role="alert">
                                  {draft.byDay
                                    ? 'Informe um valor por dia maior que zero e de 1 a 31 dias.'
                                    : 'Informe um valor maior que zero.'}
                                </small>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="copy-income-total">
              <span>
                {selectedOptions.length}{' '}
                {selectedOptions.length === 1 ? 'item selecionado' : 'itens selecionados'}
              </span>
              <strong>{formatCurrency(total)}</strong>
            </div>

            <div className="form-actions">
              <button type="button" className="cancel-edit-btn" onClick={onClose}>
                Cancelar
              </button>
              <button
                type="button"
                className="submit-btn copy-income-confirm"
                disabled={selectedOptions.length === 0 || hasInvalid}
                onClick={confirm}
              >
                <Copy size={16} />
                Copiar selecionados
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
