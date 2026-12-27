import { useCallback, useEffect, useRef, useState } from 'react';
import type { FinanceData } from '../types';
import {
  downloadDriveAppData,
  fetchGoogleUserProfile,
  requestGoogleAccessToken,
  revokeGoogleToken,
  uploadDriveAppData,
  type GoogleTokenSession
} from '../utils/googleDrive';

const CLIENT_ID_STORAGE_KEY = 'gasto_google_client_id';
const SESSION_STORAGE_KEY = 'gasto_google_drive_session';

export type DriveSyncStatus = 'idle' | 'syncing' | 'synced' | 'conflict' | 'error';

function loadSavedClientId(): string {
  const envId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim();
  if (envId) return envId;
  try {
    return localStorage.getItem(CLIENT_ID_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadSavedSession(): GoogleTokenSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleTokenSession>;
    if (
      typeof parsed.accessToken === 'string' &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now()
    ) {
      return {
        accessToken: parsed.accessToken,
        expiresAt: parsed.expiresAt,
        email: typeof parsed.email === 'string' ? parsed.email : undefined,
        name: typeof parsed.name === 'string' ? parsed.name : undefined,
        picture: typeof parsed.picture === 'string' ? parsed.picture : undefined
      };
    }
    return null;
  } catch {
    return null;
  }
}

function hasAnyItems(d: FinanceData): boolean {
  return (
    d.transactions.length > 0 ||
    d.cards.length > 0 ||
    (d.savedCards?.length ?? 0) > 0
  );
}

interface UseGoogleDriveSyncOptions {
  data: FinanceData;
  onApplyRemoteData: (remoteData: FinanceData) => void;
}

export function useGoogleDriveSync({ data, onApplyRemoteData }: UseGoogleDriveSyncOptions) {
  const [clientId, setClientIdState] = useState<string>(loadSavedClientId);
  const [session, setSession] = useState<GoogleTokenSession | null>(loadSavedSession);
  const [status, setStatus] = useState<DriveSyncStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const driveFileIdRef = useRef<string | null>(null);
  const autoSyncReadyRef = useRef<boolean>(false);
  const skipNextAutoUploadRef = useRef<boolean>(false);

  const isEnvConfigured = Boolean(
    (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim()
  );

  const isConnected = Boolean(session && session.expiresAt > Date.now());

  const setClientId = useCallback((nextId: string) => {
    const trimmed = nextId.trim();
    setClientIdState(trimmed);
    try {
      if (trimmed) {
        localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
      } else {
        localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistSession = useCallback((nextSession: GoogleTokenSession | null) => {
    setSession(nextSession);
    try {
      if (nextSession) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const getValidToken = useCallback(async (): Promise<string> => {
    if (session && session.expiresAt > Date.now()) {
      return session.accessToken;
    }
    if (!clientId) {
      throw new Error('Configure o Client ID do Google primeiro.');
    }
    const renewed = await requestGoogleAccessToken(clientId, '');
    persistSession(renewed);
    return renewed.accessToken;
  }, [session, clientId, persistSession]);

  const uploadCurrentData = useCallback(
    async (dataToUpload: FinanceData) => {
      setStatus('syncing');
      setStatusMessage('Enviando para o Google Drive...');
      try {
        const token = await getValidToken();
        const fileId = await uploadDriveAppData(token, dataToUpload, driveFileIdRef.current);
        driveFileIdRef.current = fileId;
        autoSyncReadyRef.current = true;
        setStatus('synced');
        setStatusMessage('Sincronizado com o Google Drive.');
        setLastSyncAt(new Date());
      } catch (err) {
        setStatus('error');
        setStatusMessage(err instanceof Error ? err.message : 'Falha ao enviar para o Drive.');
      }
    },
    [getValidToken]
  );

  const downloadRemoteData = useCallback(async () => {
    setStatus('syncing');
    setStatusMessage('Baixando do Google Drive...');
    try {
      const token = await getValidToken();
      const remote = await downloadDriveAppData(token);
      if (!remote) {
        setStatus('synced');
        setStatusMessage('Nenhum arquivo encontrado no Google Drive ainda.');
        autoSyncReadyRef.current = true;
        return;
      }
      driveFileIdRef.current = remote.fileId;
      skipNextAutoUploadRef.current = true;
      onApplyRemoteData(remote.data);
      autoSyncReadyRef.current = true;
      setStatus('synced');
      setStatusMessage('Dados restaurados do Google Drive!');
      setLastSyncAt(new Date());
    } catch (err) {
      setStatus('error');
      setStatusMessage(err instanceof Error ? err.message : 'Falha ao baixar do Drive.');
    }
  }, [getValidToken, onApplyRemoteData]);

  const connect = useCallback(async () => {
    if (!clientId) {
      setStatus('error');
      setStatusMessage('Informe o Google OAuth Client ID antes de conectar.');
      return;
    }

    setStatus('syncing');
    setStatusMessage('Conectando com a conta Google...');
    try {
      const nextSession = await requestGoogleAccessToken(clientId, 'select_account');
      const profile = await fetchGoogleUserProfile(nextSession.accessToken);
      const sessionWithProfile: GoogleTokenSession = { ...nextSession, ...profile };
      persistSession(sessionWithProfile);

      const remote = await downloadDriveAppData(nextSession.accessToken);
      const localHasData = hasAnyItems(data);

      if (!remote) {
        if (localHasData) {
          const newFileId = await uploadDriveAppData(nextSession.accessToken, data, null);
          driveFileIdRef.current = newFileId;
        }
        autoSyncReadyRef.current = true;
        setStatus('synced');
        setStatusMessage('Conectado! Dados sincronizados no Google Drive.');
        setLastSyncAt(new Date());
        return;
      }

      driveFileIdRef.current = remote.fileId;
      const remoteHasData = hasAnyItems(remote.data);

      if (!localHasData && remoteHasData) {
        skipNextAutoUploadRef.current = true;
        onApplyRemoteData(remote.data);
        autoSyncReadyRef.current = true;
        setStatus('synced');
        setStatusMessage('Conectado! Dados restaurados do seu Google Drive.');
        setLastSyncAt(new Date());
        return;
      }

      if (localHasData && !remoteHasData) {
        const updatedId = await uploadDriveAppData(nextSession.accessToken, data, remote.fileId);
        driveFileIdRef.current = updatedId;
        autoSyncReadyRef.current = true;
        setStatus('synced');
        setStatusMessage('Conectado! Dados locais enviados para o Google Drive.');
        setLastSyncAt(new Date());
        return;
      }

      if (localHasData && remoteHasData) {
        // Let the user choose which copy to keep before enabling auto-upload
        autoSyncReadyRef.current = false;
        setStatus('conflict');
        setStatusMessage(
          'Existem dados neste aparelho e no Google Drive. Escolha se deseja Enviar ou Baixar.'
        );
        return;
      }

      autoSyncReadyRef.current = true;
      setStatus('synced');
      setStatusMessage('Conectado ao Google Drive.');
      setLastSyncAt(new Date());
    } catch (err) {
      setStatus('error');
      setStatusMessage(err instanceof Error ? err.message : 'Erro ao conectar com o Google.');
    }
  }, [clientId, data, onApplyRemoteData, persistSession]);

  const disconnect = useCallback(() => {
    if (session?.accessToken) {
      revokeGoogleToken(session.accessToken);
    }
    persistSession(null);
    driveFileIdRef.current = null;
    autoSyncReadyRef.current = false;
    setStatus('idle');
    setStatusMessage('Conta Google desconectada.');
  }, [session, persistSession]);

  const switchAccount = useCallback(async () => {
    if (session?.accessToken) {
      revokeGoogleToken(session.accessToken);
    }
    persistSession(null);
    driveFileIdRef.current = null;
    autoSyncReadyRef.current = false;
    await connect();
  }, [session, persistSession, connect]);

  // Debounced auto-upload whenever local data changes while connected
  useEffect(() => {
    if (!isConnected || !autoSyncReadyRef.current) return;
    if (skipNextAutoUploadRef.current) {
      skipNextAutoUploadRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      void uploadCurrentData(data);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [data, isConnected, uploadCurrentData]);

  return {
    clientId,
    setClientId,
    isEnvConfigured,
    isConnected,
    connectedEmail: session?.email ?? null,
    connectedName: session?.name ?? null,
    connectedPicture: session?.picture ?? null,
    status,
    statusMessage,
    lastSyncAt,
    connect,
    switchAccount,
    disconnect,
    uploadNow: () => uploadCurrentData(data),
    downloadNow: downloadRemoteData
  };
}
