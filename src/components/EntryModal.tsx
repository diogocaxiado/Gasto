import { X } from 'lucide-react';
import type { CreditCardEntry, SavedCardConfig, Transaction } from '../types';
import { EntryForm, type ModalMode } from './EntryForm';

export type { ModalMode };

interface EntryModalProps {
  isOpen: boolean;
  initialMode: ModalMode;
  month: string;
  editingTransaction: Transaction | null;
  editingCard: CreditCardEntry | null;
  preselectedCardConfig?: SavedCardConfig | null;
  savedCards?: SavedCardConfig[];
  allCards?: CreditCardEntry[];
  onClose: () => void;
  onSaveTransaction: (
    entry: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string,
    installments?: number,
    startInstallment?: number
  ) => void;
  onSaveCard: (entry: Omit<CreditCardEntry, 'id' | 'createdAt'>, editingId?: string) => void;
  onSaveCardConfig?: (config: Omit<SavedCardConfig, 'id'>, editingId?: string) => void;
  onDeleteSavedCard?: (id: string) => void;
}

export function EntryModal({
  isOpen,
  initialMode,
  month,
  editingTransaction,
  editingCard,
  preselectedCardConfig = null,
  savedCards = [],
  allCards = [],
  onClose,
  onSaveTransaction,
  onSaveCard,
  onSaveCardConfig,
  onDeleteSavedCard
}: EntryModalProps) {
  if (!isOpen) return null;

  const isEditing = Boolean(editingTransaction || editingCard);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{isEditing ? 'Editar lançamento' : 'Novo lançamento'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <EntryForm
          initialMode={initialMode}
          month={month}
          editingTransaction={editingTransaction}
          editingCard={editingCard}
          preselectedCardConfig={preselectedCardConfig}
          savedCards={savedCards}
          allCards={allCards}
          autoFocusAmountOrTitle
          onSaveTransaction={onSaveTransaction}
          onSaveCard={onSaveCard}
          onSaveCardConfig={onSaveCardConfig}
          onDeleteSavedCard={onDeleteSavedCard}
          onSuccess={onClose}
        />
      </div>
    </div>
  );
}
