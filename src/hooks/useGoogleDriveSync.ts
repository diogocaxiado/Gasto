import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { FinanceData } from '../types';
import { hasFinanceItems, sameFinanceData } from '../utils/driveComparison';
import {
  downloadDriveAppData,
  fetchGoogleUserProfile,
  requestGoogleAccessToken,
  revokeGoogleToken,
  uploadDriveAppData,
  type GoogleTokenSession
} from '../utils/googleDrive';
import { EMPTY_FINANCE_DATA, sanitizeFinanceData } from '../utils/storage';

const CLIENT_ID_STORAGE_KEY = 'gasto_google_client_id';
const SESSION_STORAGE_KEY = 'gasto_google_drive_session';
const BASELINE_STORAGE_KEY = 'gasto_google_drive_baseline';

export type DriveSyncStatus = 'idle' | 'syncing' | 'synced' | 'conflict' | 'error';

type Remote = Awaited<ReturnType<typeof downloadDriveAppData>>;

export interface DriveConflict {
  remote: Remote;
  source: 'login' | 'manual' | 'automatic';
  changed?: boolean;
}

interface Baseline {
  fileId: string | null;
  data: FinanceData;
}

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

function matches(remote: Remote, local: FinanceData): boolean {
  return remote ? sameFinanceData(remote.data, local) : !hasFinanceItems(local);
}

function sameRemote(a: Remote, b: Remote): boolean {
  if (!a || !b) return a === b;
  return a.fileId === b.fileId && (a.content === b.content || sameFinanceData(a.data, b.data));
}

interface UseGoogleDriveSyncOptions {
  data: FinanceData;
  onApplyRemoteData: (remoteData: FinanceData) => void;
  storageReady?: boolean;
}

export function useGoogleDriveSync({
  data,
  onApplyRemoteData,
  storageReady = true
}: UseGoogleDriveSyncOptions) {
  const [clientId, setClientIdState] = useState<string>(loadSavedClientId);
  const [session, setSession] = useState<GoogleTokenSession | null>(loadSavedSession);
  const [status, setStatus] = useState<DriveSyncStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [conflict, setConflictState] = useState<DriveConflict | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [, setExpiryTick] = useState(0);

  const dataRef = useRef(data);
  const applyRef = useRef(onApplyRemoteData);
  const clientIdRef = useRef(clientId);
  const sessionRef = useRef(session);
  const conflictRef = useRef<DriveConflict | null>(null);
  const baselineRef = useRef<Baseline | null>(null);
  const busyRef = useRef(false);
  const silentRef = useRef(false);
  const operationRef = useRef<Promise<void> | null>(null);
  const failedAutoRef = useRef<FinanceData | null>(null);
  const initialCheckRef = useRef(false);
  const lastFocusCheckRef = useRef(0);
  const generationRef = useRef(0);

  useLayoutEffect(() => {
    dataRef.current = data;
    applyRef.current = onApplyRemoteData;
    clientIdRef.current = clientId;
  });

  const isEnvConfigured = Boolean(
    (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim()
  );
  const isConnected = Boolean(session && session.expiresAt > Date.now());

  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(
      () => setExpiryTick((tick) => tick + 1),
      Math.max(0, session.expiresAt - Date.now()) + 50
    );
    return () => window.clearTimeout(timer);
  }, [session]);

  function setClientId(nextId: string) {
    const trimmed = nextId.trim();
    clientIdRef.current = trimmed;
    setClientIdState(trimmed);
    try {
      if (trimmed) localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
      else localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function persistSession(nextSession: GoogleTokenSession | null) {
    sessionRef.current = nextSession;
    setSession(nextSession);
    try {
      if (nextSession) sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      else sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function setConflict(next: DriveConflict | null) {
    conflictRef.current = next;
    setConflictState(next);
  }

  function showConflict(remote: Remote, source: DriveConflict['source'], changed = false) {
    baselineRef.current = null;
    setConflict({ remote, source, changed });
    setStatus('conflict');
    setStatusMessage('Escolha quais dados deseja manter para continuar a sincronização.');
  }

  function markSynced(remote: Remote, message: string, local: FinanceData = dataRef.current) {
    baselineRef.current = {
      fileId: remote?.fileId ?? null,
      data: remote?.data ?? (hasFinanceItems(local) ? local : EMPTY_FINANCE_DATA)
    };
    failedAutoRef.current = null;
    setConflict(null);
    setStatus('synced');
    setStatusMessage(message);
    setLastSyncAt(new Date());
  }

  async function getToken(interactive: boolean): Promise<string> {
    const current = sessionRef.current;
    if (!current) throw new Error('Conecte sua conta Google primeiro.');
    if (current.expiresAt > Date.now()) return current.accessToken;
    if (!interactive) {
      throw new Error('Sua sessão do Google expirou. Conecte-se novamente para sincronizar.');
    }
    if (!clientIdRef.current) throw new Error('Configure o Client ID do Google primeiro.');

    const renewed = await requestGoogleAccessToken(clientIdRef.current, '');
    const profile = await fetchGoogleUserProfile(renewed.accessToken);
    if (!current.email || !profile.email || current.email !== profile.email) {
      throw new Error('Sua sessão expirou. Use a opção de conectar ou trocar conta para continuar.');
    }
    persistSession({ ...renewed, ...profile });
    return renewed.accessToken;
  }

  function run(
    message: string,
    task: () => Promise<void>,
    options: { silent?: boolean } = {}
  ): Promise<void> {
    if (busyRef.current) {
      if (silentRef.current && !options.silent && operationRef.current) {
        return operationRef.current.then(() => run(message, task, options));
      }
      return Promise.resolve();
    }

    const silent = Boolean(options.silent);
    busyRef.current = true;
    silentRef.current = silent;
    if (!silent) {
      setBusy(true);
      setStatus('syncing');
      setStatusMessage(message);
    }

    const operation = (async () => {
      try {
        await task();
      } catch (err) {
        setStatus('error');
        setStatusMessage(
          err instanceof Error ? err.message : 'Falha na sincronização com o Google Drive.'
        );
      } finally {
        busyRef.current = false;
        silentRef.current = false;
        operationRef.current = null;
        saveBaseline();
        setBusy(false);
        setRevision((value) => value + 1);
      }
    })();
    operationRef.current = operation;
    return operation;
  }

  function compare(remote: Remote, source: DriveConflict['source']) {
    if (matches(remote, dataRef.current)) {
      markSynced(
        remote,
        remote
          ? 'Tudo certo! Os dados deste aparelho e do Google Drive são iguais.'
          : 'Conectado ao Google Drive. Ainda não há dados salvos.'
      );
      return;
    }
    showConflict(remote, source);
  }

  async function check(source: DriveConflict['source'] = 'manual') {
    return run('Comparando os dados deste aparelho com o Google Drive...', async () => {
      const token = await getToken(true);
      const remote = await downloadDriveAppData(token);
      compare(remote, source);
    });
  }

  async function connect() {
    if (!clientIdRef.current) {
      setStatus('error');
      setStatusMessage('Informe o Google OAuth Client ID antes de conectar.');
      return;
    }
    if (busyRef.current && !silentRef.current) return;

    // Start authorization during the click so the browser allows the Google popup.
    const authorization = requestGoogleAccessToken(clientIdRef.current, 'select_account');
    void authorization.catch(() => undefined);

    return run('Conectando com a conta Google...', async () => {
      let nextSession: GoogleTokenSession;
      try {
        nextSession = await authorization;
      } catch (err) {
        // Keep the previous account and its pending choice if authorization is cancelled.
        throw err;
      }
      const profile = await fetchGoogleUserProfile(nextSession.accessToken);
      baselineRef.current = null;
      failedAutoRef.current = null;
      setConflict(null);
      setLastSyncAt(null);
      persistSession({ ...nextSession, ...profile });

      const remote = await downloadDriveAppData(nextSession.accessToken);
      compare(remote, 'login');
    });
  }

  async function resolveConflict(choice: 'upload' | 'download') {
    if (!conflictRef.current) return;
    const selectedLocal = dataRef.current;

    return run(
      choice === 'upload' ? 'Enviando para o Google Drive...' : 'Baixando do Google Drive...',
      async () => {
        const pending = conflictRef.current;
        if (!pending) return;
        const token = await getToken(true);
        const remote = await downloadDriveAppData(token);

        if (
          !sameRemote(remote, pending.remote) ||
          !sameFinanceData(selectedLocal, dataRef.current)
        ) {
          if (matches(remote, dataRef.current)) {
            markSynced(remote, 'Os dados deste aparelho e do Google Drive agora são iguais.');
          } else {
            showConflict(remote, pending.source, true);
          }
          return;
        }

        if (choice === 'upload') {
          const uploaded = dataRef.current;
          const fileId = await uploadDriveAppData(token, uploaded, remote?.fileId ?? null);
          baselineRef.current = { fileId, data: uploaded };
          failedAutoRef.current = null;
          setConflict(null);
          setStatus('synced');
          setStatusMessage('Dados deste aparelho enviados para o Google Drive.');
          setLastSyncAt(new Date());
          return;
        }

        if (!remote) {
          throw new Error('Nenhum backup encontrado no Google Drive.');
        }
        flushSync(() => applyRef.current(remote.data));
        dataRef.current = remote.data;
        markSynced(remote, 'Dados do Google Drive baixados para este aparelho.', remote.data);
      }
    );
  }

  function disconnect() {
    if (busyRef.current && !silentRef.current) return;
    generationRef.current += 1;
    if (sessionRef.current?.accessToken) revokeGoogleToken(sessionRef.current.accessToken);
    persistSession(null);
    baselineRef.current = null;
    saveBaseline();
    failedAutoRef.current = null;
    setConflict(null);
    setLastSyncAt(null);
    setStatus('idle');
    setStatusMessage('Conta Google desconectada.');
  }

  async function autoUpload() {
    const local = dataRef.current;
    return run('Enviando alterações para o Google Drive...', async () => {
      try {
        const base = baselineRef.current;
        if (!base || conflictRef.current) return;
        const token = await getToken(false);
        const remote = await downloadDriveAppData(token);
        const current = dataRef.current;

        if (matches(remote, current)) {
          markSynced(remote, 'Sincronizado com o Google Drive.');
          return;
        }

        const remoteChanged = base.fileId
          ? !remote || remote.fileId !== base.fileId || !sameFinanceData(remote.data, base.data)
          : Boolean(remote && hasFinanceItems(remote.data));

        if (remoteChanged) {
          showConflict(remote, 'automatic');
          return;
        }

        const fileId = await uploadDriveAppData(
          token,
          current,
          remote?.fileId ?? base.fileId
        );
        baselineRef.current = { fileId, data: current };
        failedAutoRef.current = null;
        setStatus('synced');
        setStatusMessage('Sincronizado com o Google Drive.');
        setLastSyncAt(new Date());
      } catch (err) {
        failedAutoRef.current = local;
        throw err;
      }
    });
  }

  async function backgroundCheck() {
    if (busyRef.current || conflictRef.current || !baselineRef.current) return;
    const currentSession = sessionRef.current;
    if (!currentSession || currentSession.expiresAt <= Date.now()) return;

    return run('', async () => {
      const generation = generationRef.current;
      try {
        const token = await getToken(false);
        const remote = await downloadDriveAppData(token);
        if (generation !== generationRef.current || sessionRef.current?.accessToken !== token) return;
        const base = baselineRef.current;
        if (!base) return;

        if (matches(remote, dataRef.current)) {
          baselineRef.current = {
            fileId: remote?.fileId ?? null,
            data: remote?.data ?? EMPTY_FINANCE_DATA
          };
          return;
        }

        const remoteChanged = base.fileId
          ? !remote || remote.fileId !== base.fileId || !sameFinanceData(remote.data, base.data)
          : Boolean(remote && hasFinanceItems(remote.data));

        if (remoteChanged) {
          const localUnchanged = sameFinanceData(dataRef.current, base.data);
          if (localUnchanged && remote && hasFinanceItems(remote.data)) {
            flushSync(() => applyRef.current(remote.data));
            dataRef.current = remote.data;
            markSynced(remote, 'Dados atualizados automaticamente do Google Drive.', remote.data);
          } else {
            showConflict(remote, 'automatic');
          }
        }
      } catch {
        // A later automatic upload or manual check will report connection errors.
      }
    }, { silent: true });
  }

  function saveBaseline() {
    try {
      const base = baselineRef.current;
      const current = sessionRef.current;
      if (base && current) {
        sessionStorage.setItem(
          BASELINE_STORAGE_KEY,
          JSON.stringify({ ...base, accessToken: current.accessToken })
        );
      } else {
        sessionStorage.removeItem(BASELINE_STORAGE_KEY);
      }
    } catch {
      // Synchronization still works if the baseline cannot be persisted.
    }
  }

  async function restoreSession() {
    let saved: Baseline | null = null;
    try {
      const raw = sessionStorage.getItem(BASELINE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Baseline & { accessToken?: string };
        const restored = sanitizeFinanceData(parsed.data);
        if (
          parsed.accessToken === sessionRef.current?.accessToken &&
          (typeof parsed.fileId === 'string' || parsed.fileId === null) &&
          restored
        ) {
          saved = { fileId: parsed.fileId, data: restored };
        }
      }
    } catch {
      // Fall back to the normal comparison.
    }

    if (!saved) {
      await check('login');
      saveBaseline();
      return;
    }

    const base = saved;
    await run('Verificando os dados do Google Drive...', async () => {
      const token = await getToken(true);
      const remote = await downloadDriveAppData(token);
      const local = dataRef.current;

      if (matches(remote, local)) {
        compare(remote, 'login');
        return;
      }

      const remoteUnchanged = base.fileId
        ? Boolean(remote && remote.fileId === base.fileId && sameFinanceData(remote.data, base.data))
        : !remote || !hasFinanceItems(remote.data);

      if (remoteUnchanged) {
        // Resume sending local changes that were pending before the reload.
        baselineRef.current = base;
        setStatus('idle');
        setStatusMessage('Há alterações neste aparelho aguardando envio para o Google Drive.');
      } else if (
        remote &&
        hasFinanceItems(remote.data) &&
        sameFinanceData(local, base.data)
      ) {
        flushSync(() => applyRef.current(remote.data));
        dataRef.current = remote.data;
        markSynced(remote, 'Dados atualizados automaticamente do Google Drive.', remote.data);
      } else {
        showConflict(remote, 'login');
      }
    });
    saveBaseline();
  }

  const actionsRef = useRef({ check, autoUpload, backgroundCheck, restoreSession, saveBaseline });
  useLayoutEffect(() => {
    actionsRef.current = { check, autoUpload, backgroundCheck, restoreSession, saveBaseline };
  });

  useEffect(() => {
    if (!storageReady || initialCheckRef.current) return;
    initialCheckRef.current = true;
    if (sessionRef.current) {
      void actionsRef.current.restoreSession();
    }
  }, [storageReady]);

  useEffect(() => {
    if (!isConnected || busyRef.current || conflictRef.current) return;
    const base = baselineRef.current;
    if (!base || sameFinanceData(data, base.data)) return;
    if (failedAutoRef.current === data) return;

    const timer = window.setTimeout(() => {
      if (!busyRef.current && !conflictRef.current && baselineRef.current) {
        void actionsRef.current.autoUpload();
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [data, isConnected, revision, conflict]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFocusCheckRef.current < 3000) return;
      lastFocusCheckRef.current = Date.now();
      void actionsRef.current.backgroundCheck();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('online', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('online', onFocus);
    };
  }, []);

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
    conflict,
    busy,
    connect,
    switchAccount: connect,
    disconnect,
    checkNow: () => check('manual'),
    uploadNow: () => (conflictRef.current ? Promise.resolve() : check('manual')),
    downloadNow: () => (conflictRef.current ? Promise.resolve() : check('manual')),
    resolveConflict
  };
}
