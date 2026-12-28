import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CreditCard,
  Database,
  Download,
  FileText,
  HelpCircle,
  Plus,
  ShieldCheck,
  ShoppingBag
} from 'lucide-react';
import { flushSync } from 'react-dom';
import { BackupModal, downloadBackupFile } from './components/BackupModal';
import { CopyFixedIncomeModal } from './components/CopyFixedIncomeModal';
import { getMissingFixedIncome, type CopyIncomeAdjustments } from './utils/copyFixedIncome';
import { DriveConflictModal } from './components/DriveConflictModal';
import { CreditCardList } from './components/CreditCardList';
import { DatePickerInput } from './components/DatePickerInput';
import { EntryModal, type ModalMode } from './components/EntryModal';
import { PrivacyModal } from './components/PrivacyModal';
import { SavedCardsPanel } from './components/SavedCardsPanel';
import { StatementList } from './components/StatementList';
import { SummaryCard } from './components/SummaryCard';
import { HelpModal, WelcomeScreen } from './components/WelcomeScreen';
import { TransactionList } from './components/TransactionList';
import { CARD_BRANDS } from './constants';
import { useFinanceStore } from './hooks/useFinanceStore';
import { useGoogleDriveSync } from './hooks/useGoogleDriveSync';
import { usePWAInstall } from './hooks/usePWAInstall';
import type { CreditCardEntry, SavedCardConfig, Transaction } from './types';
import { getCardReminder } from './utils/cardReminders';
import {
  formatCurrency,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayIsoDate,
  shiftMonthKey
} from './utils/format';
import { EMPTY_FINANCE_DATA } from './utils/storage';

type ActiveTab = 'statement' | 'monthly' | 'occasional' | 'card' | 'income';

const WELCOME_SEEN_KEY = 'gasto_seen_welcome_v1';

export function App() {
  const {
    data,
    isStorageReady,
    addTransaction,
    updateTransaction,
    toggleTransactionPaid,
    getRelatedTransactionCount,
    deleteTransaction,
    addCard,
    updateCard,
    toggleCardPaid,
    deleteCard,
    upsertSavedCard,
    deleteSavedCard,
    copyMonthlyFromPreviousMonth,
    copyRecurringIncomeFromPreviousMonth,
    copyCardsFromMonth,
    exportBackup,
    importBackup,
    replaceAllData
  } = useFinanceStore();

  const drive = useGoogleDriveSync({
    data,
    onApplyRemoteData: replaceAllData,
    storageReady: isStorageReady
  });

  const { canInstall, promptInstall } = usePWAInstall();

  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return localStorage.getItem(WELCOME_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [month, setMonth] = useState<string>(getCurrentMonthKey);
  const [activeTab, setActiveTab] = useState<ActiveTab>('monthly');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('monthly');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingCard, setEditingCard] = useState<CreditCardEntry | null>(null);
  const [preselectedCardConfig, setPreselectedCardConfig] = useState<SavedCardConfig | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [copyIncomeOpen, setCopyIncomeOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'transaction'; id: string; title: string; relatedCount: number }
    | { kind: 'card'; id: string; title: string }
    | { kind: 'savedCard'; id: string; title: string; pendingMonths: string[] }
    | { kind: 'disconnectGoogle' }
    | null
  >(null);
  const [pendingCardUpdate, setPendingCardUpdate] = useState<{
    existing: CreditCardEntry;
    next: Omit<CreditCardEntry, 'id' | 'createdAt'>;
  } | null>(null);
  const [pendingMarkPaid, setPendingMarkPaid] = useState<{
    kind: 'transaction' | 'card';
    id: string;
    title: string;
    isIncome: boolean;
    date: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  };

  const monthData = useMemo(() => {
    const txs = data.transactions.filter((t) => t.month === month);
    const cards = data.cards.filter((c) => c.month === month);

    const income = txs.filter((t) => t.type === 'income');
    const monthly = txs.filter((t) => t.type === 'monthly');
    const occasional = txs.filter((t) => t.type === 'occasional');

    const sum = (list: { amount: number }[]) => list.reduce((acc, item) => acc + item.amount, 0);
    const sumPaid = (list: { amount: number; paid: boolean }[]) =>
      list.filter((item) => item.paid).reduce((acc, item) => acc + item.amount, 0);

    const paidTotal = sumPaid(monthly) + sumPaid(occasional) + sumPaid(cards);
    const totalExpenses = sum(monthly) + sum(occasional) + sum(cards);
    const plannedTotal = totalExpenses - paidTotal;
    const incomeTotal = sum(income);
    const receivedIncomeTotal = sumPaid(income);
    const pendingIncomeTotal = incomeTotal - receivedIncomeTotal;

    const vrIncomeList = income.filter((t) => t.category === 'VR' || t.category === 'VR / VT');
    const vrExpenseList = [...monthly, ...occasional].filter((t) => t.useVR);

    return {
      income,
      monthly,
      occasional,
      cards,
      incomeTotal,
      receivedIncomeTotal,
      pendingIncomeTotal,
      vrIncomeTotal: sum(vrIncomeList),
      vrReceivedTotal: sumPaid(vrIncomeList),
      vrExpensesTotal: sum(vrExpenseList),
      vrPaidTotal: sumPaid(vrExpenseList),
      monthlyTotal: sum(monthly),
      occasionalTotal: sum(occasional),
      cardsTotal: sum(cards),
      paidTotal,
      plannedTotal
    };
  }, [data, month]);

  const cardReminders = useMemo(
    () =>
      monthData.cards
        .map((card) => getCardReminder(card))
        .filter((r) => r.level !== 'none' && r.bannerMessage !== null),
    [monthData.cards]
  );

  const availableCardMonths = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of data.cards) {
      if (c.month === month) continue;
      counts.set(c.month, (counts.get(c.month) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([m, count]) => ({ month: m, count }));
  }, [data.cards, month]);

  const openNewModal = (mode?: ModalMode) => {
    setEditingTx(null);
    setEditingCard(null);
    setPreselectedCardConfig(null);
    setModalMode(mode ?? (activeTab === 'statement' ? 'monthly' : activeTab));
    setModalOpen(true);
  };

  const handleLaunchBillForSavedCard = (cardConfig: SavedCardConfig) => {
    setEditingTx(null);
    setEditingCard(null);
    setPreselectedCardConfig(cardConfig);
    setModalMode('card');
    setModalOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setEditingCard(null);
    setEditingTx(tx);
    setModalMode(tx.type);
    setModalOpen(true);
  };

  const handleEditCard = (card: CreditCardEntry) => {
    setEditingTx(null);
    setEditingCard(card);
    setModalMode('card');
    setModalOpen(true);
  };

  const handleSaveTransaction = (
    entry: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string,
    installments = 1,
    startInstallment = 1
  ) => {
    if (editingId) {
      updateTransaction(editingId, entry);
      showToast('Lançamento atualizado.');
    } else {
      addTransaction(entry, installments, startInstallment);
      showToast(
        installments > 1
          ? `Parcelas ${startInstallment}/${installments} a ${installments}/${installments} lançadas.`
          : 'Lançamento adicionado.'
      );
    }
  };

  const handleSaveCard = (
    entry: Omit<CreditCardEntry, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      updateCard(editingId, entry);
      showToast('Cartão atualizado.');
      return;
    }

    const normalizedLabel = entry.label.trim().toLowerCase();
    const existing = data.cards.find(
      (c) =>
        c.month === entry.month &&
        c.brand === entry.brand &&
        c.label.trim().toLowerCase() === normalizedLabel
    );

    if (existing) {
      setPendingCardUpdate({ existing, next: entry });
      return;
    }

    addCard(entry);
    showToast('Cartão adicionado.');
  };

  const handleConfirmCardUpdate = () => {
    if (!pendingCardUpdate) return;
    updateCard(pendingCardUpdate.existing.id, pendingCardUpdate.next);
    showToast(`Valor de ${pendingCardUpdate.next.label} atualizado!`);
    setPendingCardUpdate(null);
  };

  const handleUndoCardUpdate = () => {
    setPendingCardUpdate(null);
    showToast('Ação desfeita. Valor anterior mantido.');
  };

  const handleToggleTransactionPaid = (id: string) => {
    const target = data.transactions.find((t) => t.id === id);
    if (!target) return;
    if (target.paid) {
      toggleTransactionPaid(id);
      return;
    }
    setPendingMarkPaid({
      kind: 'transaction',
      id,
      title: target.title,
      isIncome: target.type === 'income',
      date: getTodayIsoDate()
    });
  };

  const handleToggleCardPaid = (id: string) => {
    const target = data.cards.find((c) => c.id === id);
    if (!target) return;
    if (target.paid) {
      toggleCardPaid(id);
      return;
    }
    setPendingMarkPaid({
      kind: 'card',
      id,
      title: target.label,
      isIncome: false,
      date: getTodayIsoDate()
    });
  };

  const handleConfirmMarkPaid = () => {
    if (!pendingMarkPaid) return;
    if (pendingMarkPaid.kind === 'transaction') {
      updateTransaction(pendingMarkPaid.id, {
        paid: true,
        paidAt: pendingMarkPaid.date || getTodayIsoDate()
      });
      showToast(
        pendingMarkPaid.isIncome ? 'Entrada marcada como recebida!' : 'Gasto marcado como pago!'
      );
    } else {
      updateCard(pendingMarkPaid.id, {
        paid: true,
        paymentDate: pendingMarkPaid.date || getTodayIsoDate()
      });
      showToast(`Fatura ${pendingMarkPaid.title} marcada como paga!`);
    }
    setPendingMarkPaid(null);
  };

  const handleRequestDeleteTransaction = (id: string) => {
    const relatedCount = getRelatedTransactionCount(id);
    const target = data.transactions.find((t) => t.id === id);
    setPendingDelete({
      kind: 'transaction',
      id,
      title: target?.title ?? 'este lançamento',
      relatedCount
    });
  };

  const handleRequestDeleteCard = (id: string) => {
    const target = data.cards.find((c) => c.id === id);
    setPendingDelete({
      kind: 'card',
      id,
      title: target?.label ?? 'este cartão'
    });
  };

  const handleRequestDeleteSavedCard = (id: string) => {
    const target = (data.savedCards ?? []).find((c) => c.id === id);
    if (!target) return;

    const normalizedLabel = target.label.trim().toLowerCase();
    const pendingMonths = Array.from(
      new Set(
        data.cards
          .filter(
            (c) =>
              !c.paid &&
              c.brand === target.brand &&
              c.label.trim().toLowerCase() === normalizedLabel
          )
          .map((c) => formatMonthLabel(c.month))
      )
    );

    setPendingDelete({
      kind: 'savedCard',
      id,
      title: target.label,
      pendingMonths
    });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'transaction') {
      const deleteAll = pendingDelete.relatedCount > 1;
      deleteTransaction(pendingDelete.id, deleteAll);
      showToast(
        deleteAll
          ? `Removido de todos os ${pendingDelete.relatedCount} meses.`
          : 'Lançamento removido.'
      );
    } else if (pendingDelete.kind === 'card') {
      deleteCard(pendingDelete.id);
      showToast('Fatura removida.');
    } else if (pendingDelete.kind === 'savedCard') {
      deleteSavedCard(pendingDelete.id);
      showToast('Cartão configurado removido.');
    } else {
      if (drive.busy) {
        setPendingDelete(null);
        showToast('Aguarde a sincronização terminar para desconectar.');
        return;
      }
      drive.disconnect();
      replaceAllData(EMPTY_FINANCE_DATA);
      setBackupOpen(false);
      showToast('Conta Google desconectada e registros locais limpos.');
    }
    setPendingDelete(null);
  };

  const handleCopyPrevious = () => {
    const count = copyMonthlyFromPreviousMonth(month);
    if (count > 0) {
      showToast(`${count} gasto(s) mensal(is) copiado(s)!`);
    } else {
      showToast('Nenhum gasto novo encontrado no mês anterior.');
    }
  };

  const handleCopyPreviousIncome = () => {
    setCopyIncomeOpen(true);
  };

  const handleConfirmCopyIncome = (keys: string[], adjustments: CopyIncomeAdjustments) => {
    let count = 0;
    flushSync(() => {
      count = copyRecurringIncomeFromPreviousMonth(month, keys, adjustments);
    });
    setCopyIncomeOpen(false);
    showToast(
      count > 0
        ? count === 1
          ? '1 item de entrada copiado!'
          : `${count} itens de entrada copiados!`
        : 'Nenhuma entrada nova encontrada no mês anterior.'
    );
  };

  const handleDismissWelcome = () => {
    try {
      localStorage.setItem(WELCOME_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setShowWelcome(false);
  };

  if (showWelcome) {
    return (
      <>
        <WelcomeScreen
          onStart={handleDismissWelcome}
          onOpenPrivacy={() => setPrivacyOpen(true)}
        />
        <PrivacyModal isOpen={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      </>
    );
  }

  return (
    <div className="app-shell">
      <div className="app-header">
        <header className="top-bar">
          <div className="brand-lockup">
            <span className="app-logo">G</span>
            <div>
              <h1>Gasto</h1>
              <small>Controle mensal local</small>
  </div>
</div>

          <div className="top-actions">
            {canInstall && (
              <button type="button" className="install-btn" onClick={promptInstall}>
                <Download size={15} />
                <span>Instalar</span>
              </button>
            )}
            <button
              type="button"
              className={`sync-pill-btn ${drive.isConnected ? 'connected' : ''}`}
              onClick={() => setBackupOpen(true)}
              aria-label="Sincronização Google Drive e Backup"
              title={
                drive.isConnected
                  ? `Conectado${drive.connectedName ? `: ${drive.connectedName}` : ''}${drive.connectedEmail ? ` (${drive.connectedEmail})` : ''}`
                  : 'Sincronizar com Google Drive ou Backup local'
              }
            >
              {drive.isConnected && drive.connectedPicture ? (
                <img
                  src={drive.connectedPicture}
                  alt={drive.connectedName ?? 'Perfil Google'}
                  className="google-avatar"
                  referrerPolicy="no-referrer"
                />
              ) : drive.isConnected ? (
                <Cloud size={16} />
              ) : (
                <Database size={16} />
              )}
              <span>
                {drive.isConnected
                  ? drive.connectedName || drive.connectedEmail?.split('@')[0] || 'Drive conectado'
                  : 'Google Drive / Backup'}
              </span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setPrivacyOpen(true)}
              aria-label="Política de Privacidade"
              title="Privacidade"
            >
              <ShieldCheck size={19} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setHelpOpen(true)}
              aria-label="Como funciona o app"
              title="Como funciona"
            >
              <HelpCircle size={19} />
            </button>
          </div>
        </header>

        <div className="month-bar">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMonth((m) => shiftMonthKey(m, -1))}
            aria-label="Mês anterior"
          >
            <ChevronLeft size={20} />
          </button>
          <span className="month-label">{formatMonthLabel(month)}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMonth((m) => shiftMonthKey(m, 1))}
            aria-label="Próximo mês"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      {cardReminders.length > 0 && (
        <section className="card-alerts" aria-label="Avisos de fatura de cartão">
          {cardReminders.map(({ card, level, bannerMessage }) => (
            <div key={card.id} className={`card-alert-item level-${level}`}>
              <div className="card-alert-info" onClick={() => setActiveTab('card')}>
                <BellRing size={17} className="card-alert-icon" />
                <div>
                  <p>{bannerMessage}</p>
                  <small>Valor da fatura: {formatCurrency(card.amount)}</small>
      </div>
    </div>
              <button
                type="button"
                className="alert-pay-btn"
                onClick={() => handleToggleCardPaid(card.id)}
              >
                Marcar paga
              </button>
  </div>
          ))}
        </section>
      )}

      <main className="main-content">
        <div className="summary-column">
          <SummaryCard
            incomeTotal={monthData.incomeTotal}
            receivedIncomeTotal={monthData.receivedIncomeTotal}
            pendingIncomeTotal={monthData.pendingIncomeTotal}
            vrIncomeTotal={monthData.vrIncomeTotal}
            vrReceivedTotal={monthData.vrReceivedTotal}
            vrExpensesTotal={monthData.vrExpensesTotal}
            vrPaidTotal={monthData.vrPaidTotal}
            monthlyTotal={monthData.monthlyTotal}
            occasionalTotal={monthData.occasionalTotal}
            cardsTotal={monthData.cardsTotal}
            paidTotal={monthData.paidTotal}
            plannedTotal={monthData.plannedTotal}
          />

          <button
            type="button"
            className="desktop-add-btn"
            onClick={() => openNewModal()}
          >
            <Plus size={18} />
            <span>Novo lançamento</span>
          </button>
        </div>

        <div className="content-column">
          <nav className="section-tabs" aria-label="Categorias financeiras">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'statement' ? 'active' : ''}`}
            onClick={() => setActiveTab('statement')}
          >
            <FileText size={16} />
            <span>Extrato</span>
            <small>
              {monthData.monthly.length +
                monthData.occasional.length +
                monthData.cards.length +
                monthData.income.length}
            </small>
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'monthly' ? 'active' : ''}`}
            onClick={() => setActiveTab('monthly')}
          >
            <CalendarClock size={16} />
            <span>Mensais</span>
            <small>{monthData.monthly.length}</small>
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'occasional' ? 'active' : ''}`}
            onClick={() => setActiveTab('occasional')}
          >
            <ShoppingBag size={16} />
            <span>Ocasionais</span>
            <small>{monthData.occasional.length}</small>
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'card' ? 'active' : ''}`}
            onClick={() => setActiveTab('card')}
          >
            <CreditCard size={16} />
            <span>Cartões</span>
            <small>{monthData.cards.length}</small>
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'income' ? 'active' : ''}`}
            onClick={() => setActiveTab('income')}
          >
            <ArrowUpCircle size={16} />
            <span>Entradas</span>
            <small>{monthData.income.length}</small>
          </button>
        </nav>

        <section className="tab-panel">
          {activeTab === 'statement' && (
            <StatementList
              month={month}
              transactions={[
                ...monthData.income,
                ...monthData.monthly,
                ...monthData.occasional
              ]}
              cards={monthData.cards}
              onToggleTransactionPaid={handleToggleTransactionPaid}
              onToggleCardPaid={handleToggleCardPaid}
              onEditTransaction={handleEditTransaction}
              onEditCard={handleEditCard}
            />
          )}

          {activeTab === 'monthly' && (
            <TransactionList
              type="monthly"
              items={monthData.monthly}
              emptyMessage="Nenhum gasto mensal neste mês (ex: planos, internet, aluguel)."
              onTogglePaid={handleToggleTransactionPaid}
              onEdit={handleEditTransaction}
              onDelete={handleRequestDeleteTransaction}
              onCopyPrevious={handleCopyPrevious}
            />
          )}

          {activeTab === 'occasional' && (
            <TransactionList
              type="occasional"
              items={monthData.occasional}
              emptyMessage="Nenhum gasto ocasional lançado neste mês."
              onTogglePaid={handleToggleTransactionPaid}
              onEdit={handleEditTransaction}
              onDelete={handleRequestDeleteTransaction}
            />
          )}

          {activeTab === 'card' && (
            <div className="cards-tab-content">
              <SavedCardsPanel
                savedCards={data.savedCards ?? []}
                onSaveCardConfig={(config, editingId) => {
                  upsertSavedCard(config, editingId, month);
                  showToast(editingId ? 'Cartão atualizado.' : 'Cartão configurado.');
                }}
                onDeleteSavedCard={handleRequestDeleteSavedCard}
                onLaunchBill={handleLaunchBillForSavedCard}
              />
              <CreditCardList
                month={month}
                cards={monthData.cards}
                availableMonths={availableCardMonths}
                onCopyFromMonth={(sourceMonth) => {
                  const count = copyCardsFromMonth(sourceMonth, month);
                  if (count > 0) {
                    showToast(
                      `${count} cartão(ões) copiado(s) de ${formatMonthLabel(sourceMonth)}!`
                    );
                  } else {
                    showToast('Todos os cartões desse mês já foram lançados.');
                  }
                }}
                onCopyDescriptions={async (card) => {
                  if (!card.items?.length) return;
                  const brandName =
                    CARD_BRANDS.find((b) => b.id === card.brand)?.name ?? 'Cartão';
                  const lines = [
                    `${card.label} (${brandName}) - ${formatMonthLabel(card.month)}`,
                    ...card.items.map((sub) => {
                      const badge = sub.installment
                        ? ` (${sub.installment.current}/${sub.installment.total})`
                        : sub.recurring
                          ? ' (Fixo)'
                          : '';
                      return `• ${sub.title}${badge}: ${formatCurrency(sub.amount)}`;
                    }),
                    `Total: ${formatCurrency(card.amount)}`
                  ];
                  try {
                    await navigator.clipboard.writeText(lines.join('\n'));
                    showToast('Descrições da fatura copiadas!');
                  } catch {
                    showToast('Não foi possível copiar para a área de transferência.');
                  }
                }}
                onTogglePaid={handleToggleCardPaid}
                onEdit={handleEditCard}
                onDelete={handleRequestDeleteCard}
              />
  </div>
          )}

          {activeTab === 'income' && (
            <TransactionList
              type="income"
              items={monthData.income}
              emptyMessage="Nenhuma entrada registrada neste mês."
              onTogglePaid={handleToggleTransactionPaid}
              onEdit={handleEditTransaction}
              onDelete={handleRequestDeleteTransaction}
              onCopyPrevious={handleCopyPreviousIncome}
            />
          )}
          </section>
        </div>
      </main>

      <button
        type="button"
        className="fab"
        onClick={() => openNewModal()}
        aria-label="Adicionar lançamento"
      >
        <Plus size={24} />
        <span>Adicionar</span>
      </button>

      <EntryModal
        isOpen={modalOpen}
        initialMode={modalMode}
        month={month}
        editingTransaction={editingTx}
        editingCard={editingCard}
        preselectedCardConfig={preselectedCardConfig}
        savedCards={data.savedCards ?? []}
        allCards={data.cards}
        onClose={() => setModalOpen(false)}
        onSaveTransaction={handleSaveTransaction}
        onSaveCard={handleSaveCard}
        onSaveCardConfig={upsertSavedCard}
        onDeleteSavedCard={handleRequestDeleteSavedCard}
      />

      <BackupModal
        isOpen={backupOpen}
        onClose={() => setBackupOpen(false)}
        onOpenPrivacy={() => setPrivacyOpen(true)}
        onExport={exportBackup}
        onImport={importBackup}
        drive={{
          clientId: drive.clientId,
          onChangeClientId: drive.setClientId,
          isEnvConfigured: drive.isEnvConfigured,
          isConnected: drive.isConnected,
          connectedEmail: drive.connectedEmail,
          connectedName: drive.connectedName,
          connectedPicture: drive.connectedPicture,
          status: drive.status,
          statusMessage: drive.statusMessage,
          lastSyncAt: drive.lastSyncAt,
          busy: drive.busy,
          onCheckNow: drive.checkNow,
          onConnect: drive.connect,
          onSwitchAccount: drive.switchAccount,
          onDisconnect: () => setPendingDelete({ kind: 'disconnectGoogle' }),
          onUploadNow: drive.uploadNow,
          onDownloadNow: drive.downloadNow
        }}
      />

      {pendingDelete && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDelete(null)}
        >
          <div className="modal-sheet confirm-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-header">
              <span className="confirm-icon">
                <AlertTriangle size={22} />
              </span>
              <h3>
                {pendingDelete.kind === 'disconnectGoogle'
                  ? 'Desconectar conta Google?'
                  : pendingDelete.kind === 'savedCard' && pendingDelete.pendingMonths.length > 0
                    ? 'Cartão com fatura pendente'
                    : pendingDelete.kind === 'transaction' && pendingDelete.relatedCount > 1
                      ? 'Remover de todos os meses?'
                      : 'Confirmar remoção'}
              </h3>
  </div>
            <p className="confirm-text">
              {pendingDelete.kind === 'disconnectGoogle' ? (
                <>
                  Ao fechar a sessão com sua conta Google,{' '}
                  <strong>todos os registros locais serão limpos</strong> deste navegador. Seus
                  dados continuam salvos no Google Drive caso conecte novamente depois.
                </>
              ) : pendingDelete.kind === 'transaction' && pendingDelete.relatedCount > 1 ? (
                <>
                  O gasto <strong>{pendingDelete.title}</strong> está configurado em{' '}
                  <strong>{pendingDelete.relatedCount} meses</strong>. Ao confirmar, o registro será
                  apagado de todos os outros meses também.
                </>
              ) : pendingDelete.kind === 'card' ? (
                <>
                  Tem certeza que deseja remover a fatura do cartão{' '}
                  <strong>{pendingDelete.title}</strong> deste mês?
                </>
              ) : pendingDelete.kind === 'savedCard' && pendingDelete.pendingMonths.length > 0 ? (
                <>
                  Não é possível remover o cartão <strong>{pendingDelete.title}</strong> porque ele
                  possui fatura <strong>pendente em aberto</strong> em{' '}
                  <strong>{pendingDelete.pendingMonths.join(', ')}</strong>. Marque a fatura como
                  paga antes de remover.
                </>
              ) : pendingDelete.kind === 'savedCard' ? (
                <>
                  Tem certeza que deseja remover o cartão configurado{' '}
                  <strong>{pendingDelete.title}</strong>? O histórico de faturas nos meses
                  anteriores continuará listado normalmente.
                </>
              ) : (
                <>
                  Tem certeza que deseja remover o lançamento{' '}
                  <strong>{pendingDelete.title}</strong>?
                </>
              )}
            </p>
            <div className="form-actions">
              {pendingDelete.kind === 'savedCard' && pendingDelete.pendingMonths.length > 0 ? (
                <button
                  type="button"
                  className="submit-btn"
                  onClick={() => setPendingDelete(null)}
                >
                  Entendi
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="cancel-edit-btn"
                    onClick={() => setPendingDelete(null)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="danger-confirm-btn"
                    onClick={handleConfirmDelete}
                  >
                    {pendingDelete.kind === 'disconnectGoogle'
                      ? 'Desconectar e limpar'
                      : pendingDelete.kind === 'transaction' && pendingDelete.relatedCount > 1
                        ? 'Apagar de todos'
                        : 'Remover'}
                  </button>
                </>
              )}
  </div>
</div>
        </div>
      )}

      {pendingCardUpdate && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={handleUndoCardUpdate}
        >
          <div className="modal-sheet confirm-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-header">
              <span className="confirm-icon">
                <CreditCard size={20} />
              </span>
              <h3>Atualizar valor do cartão?</h3>
  </div>
            <p className="confirm-text">
              O cartão <strong>{pendingCardUpdate.existing.label}</strong> já possui o valor de{' '}
              <strong>{formatCurrency(pendingCardUpdate.existing.amount)}</strong> lançado em{' '}
              <strong>{formatMonthLabel(pendingCardUpdate.existing.month)}</strong>. Deseja
              atualizar para <strong>{formatCurrency(pendingCardUpdate.next.amount)}</strong> ou
              desfazer a ação?
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="cancel-edit-btn"
                onClick={handleUndoCardUpdate}
              >
                Desfazer
              </button>
              <button
                type="button"
                className="submit-btn"
                onClick={handleConfirmCardUpdate}
              >
                Atualizar valor
              </button>
  </div>
</div>
        </div>
      )}

      {pendingMarkPaid && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingMarkPaid(null)}
        >
          <div className="modal-sheet confirm-sheet mark-paid-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-header">
              <h3>
                {pendingMarkPaid.isIncome
                  ? 'Confirmar recebimento'
                  : 'Confirmar pagamento'}
              </h3>
            </div>
            <p className="confirm-text">
              Informe a data em que <strong>{pendingMarkPaid.title}</strong> foi{' '}
              {pendingMarkPaid.isIncome ? 'recebido' : 'pago'}:
            </p>
            <div className="form-group">
              <label htmlFor="mark-paid-date">
                {pendingMarkPaid.isIncome ? 'Data do recebimento' : 'Data do pagamento'}
              </label>
              <DatePickerInput
                id="mark-paid-date"
                value={pendingMarkPaid.date}
                onChange={(nextDate) =>
                  setPendingMarkPaid((prev) => (prev ? { ...prev, date: nextDate } : null))
                }
              />
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="cancel-edit-btn"
                onClick={() => setPendingMarkPaid(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="submit-btn"
                onClick={handleConfirmMarkPaid}
              >
                {pendingMarkPaid.isIncome ? 'Confirmar recebimento' : 'Confirmar pagamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {copyIncomeOpen && (
        <CopyFixedIncomeModal
          targetMonth={month}
          groups={getMissingFixedIncome(data.transactions, month)}
          onClose={() => setCopyIncomeOpen(false)}
          onConfirm={handleConfirmCopyIncome}
        />
      )}

      {drive.conflict && (
        <DriveConflictModal
          conflict={drive.conflict}
          local={data}
          email={drive.connectedEmail}
          busy={drive.busy}
          status={drive.status}
          statusMessage={drive.statusMessage}
          onResolve={(choice) => void drive.resolveConflict(choice)}
          onSwitchAccount={() => void drive.switchAccount()}
          onExport={() => downloadBackupFile(exportBackup())}
        />
      )}

      <HelpModal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        onOpenPrivacy={() => setPrivacyOpen(true)}
      />

      <PrivacyModal isOpen={privacyOpen} onClose={() => setPrivacyOpen(false)} />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={17} className="toast-icon" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
