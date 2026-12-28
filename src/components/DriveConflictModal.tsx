import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  LoaderCircle,
  MonitorSmartphone,
  PauseCircle,
  RefreshCw
} from 'lucide-react';
import type { DriveConflict, DriveSyncStatus } from '../hooks/useGoogleDriveSync';
import type { FinanceData } from '../types';
import { hasFinanceItems } from '../utils/driveComparison';
import { formatCurrency } from '../utils/format';
import { EMPTY_FINANCE_DATA } from '../utils/storage';

interface Props {
  conflict: DriveConflict;
  local: FinanceData;
  email: string | null;
  busy: boolean;
  status: DriveSyncStatus;
  statusMessage: string | null;
  onResolve: (choice: 'upload' | 'download') => void;
  onSwitchAccount: () => void;
  onExport: () => void;
}

function DataSummary({
  kind,
  data,
  detail,
  emptyText
}: {
  kind: 'local' | 'remote';
  data: FinanceData;
  detail: string;
  emptyText: string;
}) {
  const empty = !hasFinanceItems(data);
  const income = data.transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const expenses =
    data.transactions.filter((t) => t.type !== 'income').reduce((sum, t) => sum + t.amount, 0) +
    data.cards.reduce((sum, c) => sum + c.amount, 0);

  return (
    <div className={`sync-compare-card ${kind}`}>
      <div className="sync-compare-title">
        <span className="sync-icon">
          {kind === 'local' ? <MonitorSmartphone size={20} /> : <Cloud size={20} />}
        </span>
        <div>
          <strong>{kind === 'local' ? 'Este aparelho' : 'Google Drive'}</strong>
          <small>{detail}</small>
        </div>
      </div>
      {empty ? (
        <div className="sync-compare-empty">{emptyText}</div>
      ) : (
        <>
          <dl className="sync-compare-counts">
            <div>
              <dt>Lançamentos</dt>
              <dd>{data.transactions.length}</dd>
            </div>
            <div>
              <dt>Faturas</dt>
              <dd>{data.cards.length}</dd>
            </div>
            <div>
              <dt>Cartões salvos</dt>
              <dd>{data.savedCards?.length ?? 0}</dd>
            </div>
          </dl>
          <div className="sync-compare-totals">
            <span>Entradas <b>{formatCurrency(income)}</b></span>
            <span>Gastos <b>{formatCurrency(expenses)}</b></span>
          </div>
        </>
      )}
    </div>
  );
}

export function DriveConflictModal({
  conflict,
  local,
  email,
  busy,
  status,
  statusMessage,
  onResolve,
  onSwitchAccount,
  onExport
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [confirmEmptyUpload, setConfirmEmptyUpload] = useState(false);
  const remote = conflict.remote?.data ?? EMPTY_FINANCE_DATA;
  const localEmpty = !hasFinanceItems(local);
  const remoteEmpty = !hasFinanceItems(remote);
  const noRemote = !conflict.remote;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    setConfirmEmptyUpload(false);
  }, [conflict, local]);

  let title = 'Encontramos dados diferentes';
  let description =
    'Os dados deste aparelho são diferentes dos dados salvos no Google Drive. Escolha qual versão deseja manter.';

  if (localEmpty && !remoteEmpty) {
    title = 'Este aparelho está sem dados';
    description =
      'Encontramos seus dados no Google Drive, mas este aparelho não tem registros. Se você acabou de entrar em outro dispositivo, baixe os dados do Drive para recuperá-los.';
  } else if (noRemote) {
    title = 'Nenhum backup encontrado no Google Drive';
    description =
      'Este aparelho tem dados salvos, mas ainda não existe um backup nesta conta Google. Envie os dados atuais para criar seu backup na nuvem.';
  } else if (!localEmpty && remoteEmpty) {
    title = 'O Google Drive está sem dados';
    description =
      'Este aparelho tem dados salvos, mas o backup no Google Drive está vazio. Escolha qual versão deseja manter.';
  }

  if (conflict.source === 'automatic' && !localEmpty && !remoteEmpty) {
    description =
      'Os dados do Google Drive foram alterados e agora são diferentes dos dados deste aparelho. Escolha qual versão deseja manter.';
  }

  const modified = conflict.remote?.modifiedTime ? new Date(conflict.remote.modifiedTime) : null;
  const remoteDetail =
    modified && !Number.isNaN(modified.getTime())
      ? `Atualizado em ${modified.toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })}`
      : noRemote
        ? 'Nenhum backup salvo'
        : 'Cópia salva na nuvem';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
    }
    if (e.key !== 'Tab') return;
    const elements = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'
      ) ?? []
    );
    if (!elements.length) {
      e.preventDefault();
      return;
    }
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
  };

  return (
    <div className="modal-backdrop sync-conflict-backdrop">
      <div
        ref={dialogRef}
        className="modal-sheet sync-conflict-sheet"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sync-conflict-title"
        aria-describedby="sync-conflict-description"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className="sync-conflict-heading">
          <span className="sync-conflict-alert-icon">
            <AlertTriangle size={25} />
          </span>
          <div>
            <span className="sync-eyebrow">Sua escolha é necessária</span>
            <h3 id="sync-conflict-title">{title}</h3>
          </div>
        </div>

        <p id="sync-conflict-description" className="sync-conflict-description">
          {description}
        </p>
        {email && <div className="sync-conflict-account">Conta conectada: <strong>{email}</strong></div>}

        {conflict.changed && (
          <div className="sync-notice warning" role="alert">
            <AlertTriangle size={18} />
            <span>Os dados mudaram enquanto você decidia. Confira as versões atualizadas e escolha novamente.</span>
          </div>
        )}

        <div className="sync-compare-grid">
          <DataSummary
            kind="local"
            data={local}
            detail="Dados salvos neste navegador"
            emptyText="Nenhum registro neste aparelho"
          />
          <DataSummary
            kind="remote"
            data={remote}
            detail={remoteDetail}
            emptyText={noRemote ? 'Nenhum backup encontrado' : 'Nenhum registro no Google Drive'}
          />
        </div>

        <div className="sync-notice">
          <PauseCircle size={18} />
          <span>
            A sincronização automática está pausada. A versão escolhida substituirá a outra;
            os dados não serão combinados.
          </span>
        </div>

        {localEmpty && !remoteEmpty && (
          <div className="sync-notice warning">
            <AlertTriangle size={18} />
            <span>
              <strong>Atenção:</strong> enviar os dados deste aparelho vazio apagará todos os
              registros salvos no Google Drive.
            </span>
          </div>
        )}

        {confirmEmptyUpload ? (
          <div className="sync-empty-confirm" role="alert">
            <strong>Apagar os dados do Google Drive?</strong>
            <p>Este aparelho está vazio. Ao enviar, o backup na nuvem também ficará vazio.</p>
            <div>
              <button
                type="button"
                className="sync-secondary-btn"
                disabled={busy}
                onClick={() => setConfirmEmptyUpload(false)}
              >
                Voltar
              </button>
              <button
                type="button"
                className="sync-danger-btn"
                disabled={busy}
                onClick={() => onResolve('upload')}
              >
                Sim, enviar dados vazios
              </button>
            </div>
          </div>
        ) : (
          <div className="sync-choice-list">
            <button
              type="button"
              className={`sync-choice ${localEmpty && !remoteEmpty ? 'recommended' : ''}`}
              disabled={busy || noRemote}
              onClick={() => onResolve('download')}
            >
              <span className="sync-icon"><CloudDownload size={23} /></span>
              <span className="sync-choice-text">
                <strong>
                  Baixar do Drive
                  {localEmpty && !remoteEmpty && <em>Recomendado</em>}
                </strong>
                <small>
                  {noRemote
                    ? 'Não há backup disponível para baixar.'
                    : remoteEmpty
                      ? 'Limpa os dados deste aparelho para deixá-lo igual ao Google Drive.'
                      : 'Usa os dados do Google Drive e substitui os dados deste aparelho.'}
                </small>
              </span>
            </button>

            <button
              type="button"
              className={`sync-choice ${noRemote || (!localEmpty && remoteEmpty) ? 'recommended' : ''} ${localEmpty && !remoteEmpty ? 'destructive' : ''}`}
              disabled={busy}
              onClick={() => {
                if (localEmpty && !remoteEmpty) setConfirmEmptyUpload(true);
                else onResolve('upload');
              }}
            >
              <span className="sync-icon"><CloudUpload size={23} /></span>
              <span className="sync-choice-text">
                <strong>Enviar dados atuais para o Google</strong>
                <small>
                  {noRemote
                    ? 'Cria um backup no Google Drive com os dados deste aparelho.'
                    : 'Usa os dados deste aparelho e substitui os dados do Google Drive.'}
                </small>
              </span>
            </button>
          </div>
        )}

        {busy && (
          <p className="drive-status-msg status-syncing sync-inline-status" role="status">
            <LoaderCircle size={16} className="sync-spin" />
            {statusMessage}
          </p>
        )}
        {!busy && status === 'error' && statusMessage && (
          <p className="drive-status-msg status-error" role="alert">
            {statusMessage} Tente novamente escolhendo uma das opções.
          </p>
        )}

        <div className="sync-conflict-footer">
          <button type="button" onClick={onExport} disabled={busy || localEmpty}>
            <Download size={15} /> Exportar backup deste aparelho
          </button>
          <button type="button" onClick={onSwitchAccount} disabled={busy}>
            <RefreshCw size={15} /> Trocar conta Google
          </button>
        </div>
      </div>
    </div>
  );
}
