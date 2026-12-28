import type { FinanceData } from '../types';
import { sanitizeFinanceData } from './storage';

const DRIVE_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile';
const DRIVE_FILE_NAME = 'gasto-finance-data.json';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

export interface GoogleTokenSession {
  accessToken: string;
  expiresAt: number;
  email?: string;
  name?: string;
  picture?: string;
}

interface TokenClientResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (response: TokenClientResponse) => void;
            error_callback?: (err: { type: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar Google Identity Services.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Não foi possível carregar o script de login do Google (verifique sua conexão).'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestGoogleAccessToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' | 'select_account consent' = 'select_account'
): Promise<GoogleTokenSession> {
  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth indisponível neste navegador.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      prompt: prompt || undefined,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description || response.error || 'Autorização do Google cancelada.'
            )
          );
          return;
        }
        const expiresInSec = response.expires_in ?? 3600;
        resolve({
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000 - 30_000
        });
      },
      error_callback: (err) => {
        reject(new Error(err.message || `Erro OAuth: ${err.type}`));
      }
    });

    client.requestAccessToken({ prompt });
  });
}

export async function fetchGoogleUserProfile(
  accessToken: string
): Promise<{ email?: string; name?: string; picture?: string }> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) return {};
    const json = (await res.json()) as { email?: string; name?: string; picture?: string };
    return {
      email: json.email,
      name: json.name,
      picture: json.picture
    };
  } catch {
    return {};
  }
}

export function revokeGoogleToken(accessToken: string): void {
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken);
  } catch {
    // Ignore revoke errors
  }
}

interface DriveFileItem {
  id: string;
  name: string;
  modifiedTime?: string;
}

export async function findDriveAppDataFile(accessToken: string): Promise<DriveFileItem | null> {
  const query = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)&pageSize=1`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!res.ok) {
    throw new Error(`Erro ao consultar Google Drive (${res.status}).`);
  }

  const json = (await res.json()) as { files?: DriveFileItem[] };
  return json.files?.[0] ?? null;
}

export async function downloadDriveAppData(
  accessToken: string
): Promise<{ fileId: string; data: FinanceData; modifiedTime?: string; content: string } | null> {
  const file = await findDriveAppDataFile(accessToken);
  if (!file) return null;

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (!res.ok) {
    throw new Error(`Erro ao baixar dados do Google Drive (${res.status}).`);
  }

  const raw = await res.json();
  const sanitized = sanitizeFinanceData(raw);
  if (!sanitized) {
    throw new Error('Arquivo salvo no Google Drive possui formato inválido.');
  }

  return {
    fileId: file.id,
    data: sanitized,
    modifiedTime: file.modifiedTime,
    content: JSON.stringify(raw)
  };
}

export async function uploadDriveAppData(
  accessToken: string,
  data: FinanceData,
  existingFileId?: string | null
): Promise<string> {
  const boundary = `gasto_boundary_${Date.now().toString(36)}`;
  const metadata = existingFileId
    ? { name: DRIVE_FILE_NAME, mimeType: 'application/json' }
    : { name: DRIVE_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(data)}\r\n` +
    `--${boundary}--`;

  const endpoint = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

  const res = await fetch(endpoint, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body
  });

  if (!res.ok) {
    throw new Error(`Erro ao enviar dados para o Google Drive (${res.status}).`);
  }

  const json = (await res.json()) as { id: string };
  return json.id;
}
