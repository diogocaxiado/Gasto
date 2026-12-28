import { useRef, useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, Download, LogOut, RefreshCw, ShieldCheck, Upload, X } from 'lucide-react';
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
  onConnect: () => void;
  onSwitchAccount: () => void;
  onDisconnect: () => void;
  onUploadNow: () => void;
  onDownloadNow: () => void;
}

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPrivacy: () => void;
  onExport: () => string;
  onImport: (jsonText: string) => boolean;
  drive: GoogleDriveProps;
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

  const handleDownload = () => {
    const content = onExport();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gasto-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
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

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Sincronização e Backup</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="drive-section">
          <div className="drive-section-header">
            {drive.isConnected && drive.connectedPicture ? (
              <img
                src={drive.connectedPicture}
                alt={drive.connectedName ?? 'Perfil Google'}
                className="google-avatar-lg"
                referrerPolicy="no-referrer"
              />
            ) : (
              <Cloud size={18} className={drive.isConnected ? 'drive-icon-connected' : ''} />
            )}
            <div>
              <strong>
                {drive.isConnected
                  ? drive.connectedName || drive.connectedEmail || 'Conectado ao Google Drive'
                  : 'Google Drive (appDataFolder)'}
              </strong>
              <small>
                {drive.isConnected && drive.connectedEmail
                  ? drive.connectedEmail
                  : 'Salva seus dados na pasta oculta do app na sua conta Google, sem servidor próprio.'}
              </small>
            </div>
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
            <div className="drive-actions-grid">
              <button
                type="button"
                className="secondary-action-btn"
                onClick={drive.onUploadNow}
                disabled={drive.status === 'syncing'}
              >
                <CloudUpload size={16} />
                <span>Enviar para o Drive</span>
              </button>
              <button
                type="button"
                className="secondary-action-btn"
                onClick={drive.onDownloadNow}
                disabled={drive.status === 'syncing'}
              >
                <CloudDownload size={16} />
                <span>Baixar do Drive</span>
              </button>
              <button
                type="button"
                className="secondary-action-btn"
                onClick={drive.onSwitchAccount}
                disabled={drive.status === 'syncing'}
              >
                <RefreshCw size={16} />
                <span>Trocar conta Google</span>
              </button>
              <button
                type="button"
                className="secondary-action-btn danger-outline"
                onClick={drive.onDisconnect}
              >
                <LogOut size={16} />
                <span>Desconectar conta Google</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="submit-btn"
              onClick={drive.onConnect}
              disabled={drive.status === 'syncing'}
            >
              {drive.status === 'syncing' ? 'Conectando...' : 'Conectar com Google Drive'}
            </button>
          )}

          {drive.statusMessage && (
            <p className={`drive-status-msg status-${drive.status}`}>
              {drive.statusMessage}
              {drive.lastSyncAt && drive.status === 'synced'
                ? ` (${drive.lastSyncAt.toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })})`
                : ''}
            </p>
          )}
        </div>

        <div className="backup-divider" />

        <div className="backup-local-section">
          <p className="backup-desc">
            Backup manual em arquivo local (.json) — funciona 100% offline.
          </p>

          <div className="backup-actions">
            <button type="button" className="secondary-action-btn" onClick={handleDownload}>
              <Download size={16} />
              <span>Exportar backup (.json)</span>
            </button>

            <button
              type="button"
              className="secondary-action-btn"
              onClick={() => fileRef.current?.click()}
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

          {feedback && <p className="backup-feedback">{feedback}</p>}

          <button type="button" className="privacy-link-btn" onClick={onOpenPrivacy}>
            <ShieldCheck size={14} />
            <span>Ver Política de Privacidade</span>
          </button>
        </div>
      </div>
    </div>
  );
}
