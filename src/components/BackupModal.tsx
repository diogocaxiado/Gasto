import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  FileJson,
  LoaderCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Upload,
  X
} from 'lucide-react';
import type { DriveSyncStatus } from '../hooks/useGoogleDriveSync';

interface GoogleDriveProps {
  clientId: string;
  onChangeClientId: (id: string) => void;
  isEnvConfigured: boolean;
  isConnected: boolean;
  connectedEmail: string | null;
  connectedName: string | null;
  connectedPicture: string | null;
  status: DriveSyncStatus;
  statusMessage: string | null;
  lastSyncAt: Date | null;
  busy: boolean;
  onConnect: () => void;
  onSwitchAccount: () => void;
  onDisconnect: () => void;
  onUploadNow: () => void;
  onDownloadNow: () => void;
  onCheckNow: () => void;
}

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPrivacy: () => void;
  onExport: () => string;
  onImport: (jsonText: string) => boolean;
  drive: GoogleDriveProps;
}

export function downloadBackupFile(content: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gasto-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function BackupModal({
  isOpen,
  onClose,
  onOpenPrivacy,
  onExport,
  onImport,
  drive
}: BackupModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const busy = drive.busy || drive.status === 'syncing';

  const handleDownload = () => {
    downloadBackupFile(onExport());
    setFeedback('Backup exportado com sucesso!');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = onImport(text);
    setFeedback(ok ? 'Dados restaurados com sucesso!' : 'Arquivo inválido.');
    if (fileRef.current) fileRef.current.value = '';
  };

  const accountName =
    drive.connectedName || drive.connectedEmail || 'Conectado ao Google Drive';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={onClose}
    >
      <div className="modal-sheet sync-modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="sync-modal-title">
            <span className="sync-title-icon"><Cloud size={22} /></span>
            <div>
              <h3 id="backup-modal-title">Sincronização e Backup</h3>
              <p>Mantenha seus dados financeiros protegidos e disponíveis.</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="drive-section">
          <div className="sync-account-card">
            <div className="drive-section-header">
              {drive.isConnected && drive.connectedPicture ? (
                <img
                  src={drive.connectedPicture}
                  alt={drive.connectedName ?? 'Perfil Google'}
                  className="google-avatar-lg"
                  referrerPolicy="no-referrer"
                />
              ) : drive.isConnected ? (
                <span className="sync-avatar-fallback">
                  {accountName.charAt(0).toUpperCase()}
                </span>
              ) : (
                <span className="sync-avatar-fallback offline"><Cloud size={22} /></span>
              )}
              <div className="sync-account-info">
                <strong>{drive.isConnected ? accountName : 'Google Drive'}</strong>
                <small>
                  {drive.isConnected && drive.connectedEmail
                    ? drive.connectedEmail
                    : drive.isConnected
                      ? 'Conta Google conectada'
                      : 'Acesse seus dados em outros dispositivos com sua conta Google.'}
                </small>
              </div>
              <span className={`sync-account-badge ${drive.isConnected ? 'online' : ''}`}>
                {drive.isConnected ? 'Conectado' : 'Desconectado'}
              </span>
            </div>

            {drive.statusMessage && (
              <p
                className={`drive-status-msg sync-inline-status status-${drive.status}`}
                role={drive.status === 'error' ? 'alert' : 'status'}
              >
                {drive.status === 'syncing' ? (
                  <LoaderCircle size={16} className="sync-spin" />
                ) : drive.status === 'synced' ? (
                  <CheckCircle2 size={16} />
                ) : drive.status === 'error' || drive.status === 'conflict' ? (
                  <AlertCircle size={16} />
                ) : null}
                <span>
                  {drive.statusMessage}
                  {drive.lastSyncAt && drive.status === 'synced'
                    ? ` Última verificação às ${drive.lastSyncAt.toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}.`
                    : ''}
                </span>
              </p>
            )}
          </div>

          {!drive.isEnvConfigured && !drive.isConnected && (
            <div className="form-group">
              <label htmlFor="google-client-id">Google OAuth Client ID</label>
              <input
                id="google-client-id"
                type="text"
                placeholder="123456789-abc.apps.googleusercontent.com"
                value={drive.clientId}
                onChange={(e) => drive.onChangeClientId(e.target.value)}
              />
              <small className="drive-help-text">
                Crie um Client ID (Aplicativo da Web) no Google Cloud Console com o escopo{' '}
                <code>drive.appdata</code>, autorize a origem{' '}
                <code>{typeof window !== 'undefined' ? window.location.origin : ''}</code> e
                defina <code>VITE_GOOGLE_CLIENT_ID</code> no ambiente de deploy.
              </small>
            </div>
          )}

          {drive.isConnected ? (
            <>
              <div className="sync-section-heading">
                <h4>Transferir dados</h4>
                <button
                  type="button"
                  className="sync-text-btn"
                  onClick={drive.onCheckNow}
                  disabled={busy}
                >
                  <RefreshCw size={14} /> Verificar diferenças
                </button>
              </div>

              <div className="sync-transfer-grid">
                <button
                  type="button"
                  className="sync-transfer-card upload"
                  onClick={drive.onUploadNow}
                  disabled={busy}
                >
                  <span className="sync-icon"><CloudUpload size={22} /></span>
                  <strong>Enviar para o Drive</strong>
                  <small>Salvar os dados deste aparelho na nuvem.</small>
                </button>
                <button
                  type="button"
                  className="sync-transfer-card download"
                  onClick={drive.onDownloadNow}
                  disabled={busy}
                >
                  <span className="sync-icon"><CloudDownload size={22} /></span>
                  <strong>Baixar do Drive</strong>
                  <small>Trazer os dados da nuvem para este aparelho.</small>
                </button>
              </div>

              <p className="sync-auto-note">
                <ShieldCheck size={16} />
                <span>
                  As alterações são enviadas automaticamente. Se houver diferenças entre as
                  versões, você poderá escolher quais dados manter.
                </span>
              </p>

              <div className="sync-account-actions">
                <button
                  type="button"
                  className="sync-secondary-btn"
                  onClick={drive.onSwitchAccount}
                  disabled={busy}
                >
                  <RefreshCw size={15} />
                  <span>Trocar conta Google</span>
                </button>
                <button
                  type="button"
                  className="sync-secondary-btn danger"
                  onClick={drive.onDisconnect}
                  disabled={busy}
                >
                  <LogOut size={15} />
                  <span>Desconectar conta Google</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="submit-btn sync-connect-btn"
                onClick={drive.onConnect}
                disabled={busy}
              >
                {busy ? <LoaderCircle size={18} className="sync-spin" /> : <Cloud size={18} />}
                {busy ? 'Conectando...' : 'Conectar com Google Drive'}
              </button>
              <p className="sync-auto-note">
                <ShieldCheck size={16} />
                <span>
                  Seus dados ficam em uma pasta privada do aplicativo no Google Drive.
                  Se houver diferenças ao conectar, você escolherá quais dados manter.
                </span>
              </p>
            </>
          )}
        </div>

        <div className="backup-divider" />

        <div className="backup-local-section">
          <div className="sync-local-heading">
            <FileJson size={19} />
            <div>
              <h4>Backup local</h4>
              <p className="backup-desc">Salve ou restaure um arquivo .json, mesmo sem internet.</p>
            </div>
          </div>

          <div className="sync-local-actions">
            <button type="button" className="sync-secondary-btn" onClick={handleDownload}>
              <Download size={16} />
              <span>Exportar backup (.json)</span>
            </button>

            <button
              type="button"
              className="sync-secondary-btn"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <Upload size={16} />
              <span>Importar backup (.json)</span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden-input"
              onChange={handleFileChange}
            />
          </div>

          {feedback && <p className="backup-feedback" role="status">{feedback}</p>}

          <button type="button" className="privacy-link-btn" onClick={onOpenPrivacy}>
            <ShieldCheck size={14} />
            <span>Ver Política de Privacidade</span>
          </button>
        </div>
      </div>
    </div>
  );
}
