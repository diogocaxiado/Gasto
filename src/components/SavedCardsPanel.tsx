import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Receipt, Settings2, Trash2, X } from 'lucide-react';
import { CARD_BRANDS } from '../constants';
import type { CardBrandId, SavedCardConfig } from '../types';
import { BankLogo } from './BankLogo';

interface SavedCardsPanelProps {
  savedCards: SavedCardConfig[];
  onSaveCardConfig: (config: Omit<SavedCardConfig, 'id'>, editingId?: string) => void;
  onDeleteSavedCard: (id: string) => void;
  onLaunchBill: (card: SavedCardConfig) => void;
}

export function SavedCardsPanel({
  savedCards,
  onSaveCardConfig,
  onDeleteSavedCard,
  onLaunchBill
}: SavedCardsPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [brand, setBrand] = useState<CardBrandId>('nubank');
  const [label, setLabel] = useState('');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');

  const resetForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setBrand('nubank');
    setLabel('');
    setClosingDay('');
    setDueDay('');
  };

  const handleStartEdit = (card: SavedCardConfig) => {
    setEditingId(card.id);
    setBrand(card.brand);
    setLabel(card.label);
    setClosingDay(card.closingDay ? String(card.closingDay) : '');
    setDueDay(card.dueDay ? String(card.dueDay) : '');
    setFormOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const brandInfo = CARD_BRANDS.find((b) => b.id === brand);
    const finalLabel = label.trim() || brandInfo?.name || 'Cartão';
    const parsedClosing = Number.parseInt(closingDay, 10);
    const parsedDue = Number.parseInt(dueDay, 10);

    onSaveCardConfig(
      {
        brand,
        label: finalLabel,
        closingDay:
          Number.isFinite(parsedClosing) && parsedClosing >= 1 && parsedClosing <= 31
            ? parsedClosing
            : undefined,
        dueDay:
          Number.isFinite(parsedDue) && parsedDue >= 1 && parsedDue <= 31 ? parsedDue : undefined
      },
      editingId ?? undefined
    );
    resetForm();
  };

  return (
    <div className="saved-cards-panel">
      <div className="panel-header-row">
        <div className="panel-title">
          <Settings2 size={16} />
          <span>Cartões configurados</span>
        </div>
        <button
          type="button"
          className="compact-add-btn"
          onClick={() => (formOpen ? resetForm() : setFormOpen(true))}
        >
          {formOpen ? <X size={15} /> : <Plus size={15} />}
          <span>{formOpen ? 'Fechar' : 'Configurar cartão'}</span>
        </button>
      </div>

      {formOpen && (
        <form className="inline-card-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Bandeira / Banco</label>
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
                    <BankLogo brand={item.id} size={17} />
                  </span>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="form-row">
            <div className="form-group flex-1">
              <label htmlFor="cfg-card-label">Nome do cartão</label>
              <input
                id="cfg-card-label"
                type="text"
                placeholder="Ex: Cartão virtual, Físico..."
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="form-group w-28">
              <label htmlFor="cfg-closing">Fecha dia</label>
              <input
                id="cfg-closing"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                placeholder="Dia"
                value={closingDay}
                onChange={(e) => setClosingDay(e.target.value)}
              />
            </div>
            <div className="form-group w-28">
              <label htmlFor="cfg-due">Vence dia</label>
              <input
                id="cfg-due"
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

          <div className="form-actions">
            {editingId && (
              <button type="button" className="cancel-edit-btn" onClick={resetForm}>
                Cancelar
              </button>
            )}
            <button type="submit" className="submit-btn">
              {editingId ? 'Salvar cartão' : 'Cadastrar cartão'}
            </button>
          </div>
        </form>
      )}

      {savedCards.length === 0 ? (
        !formOpen && (
          <p className="panel-empty-hint">
            Cadastre seus cartões (ex: Cartão virtual, Nubank Físico) com fechamento e vencimento
            para lançar faturas em 1 clique.
          </p>
        )
      ) : (
        <ul className="saved-cards-grid">
          {savedCards.map((card) => {
            const brandInfo =
              CARD_BRANDS.find((b) => b.id === card.brand) ?? CARD_BRANDS[CARD_BRANDS.length - 1];
            return (
              <li key={card.id} className="saved-card-row">
                <div className="brand-avatar" style={{ backgroundColor: brandInfo.color }}>
                  <BankLogo brand={brandInfo.id} size={22} />
                </div>
                <div className="saved-card-details">
                  <strong>{card.label}</strong>
                  <small>
                    {brandInfo.name}
                    {card.closingDay && card.closingDay !== card.dueDay
                      ? ` · Fecha ${card.closingDay}`
                      : ''}
                    {card.dueDay ? ` · Vence ${card.dueDay}` : ''}
                  </small>
                </div>
                <div className="saved-card-actions">
                  <button
                    type="button"
                    className="launch-bill-btn"
                    onClick={() => onLaunchBill(card)}
                    title="Lançar fatura neste mês"
                  >
                    <Receipt size={14} />
                    <span>Fatura</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    onClick={() => handleStartEdit(card)}
                    aria-label="Editar cartão configurado"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm danger"
                    onClick={() => onDeleteSavedCard(card.id)}
                    aria-label="Remover cartão configurado"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
