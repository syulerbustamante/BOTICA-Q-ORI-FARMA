import type { BoticaState, UserAccount } from '../types';

const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '');
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const sessionKey = 'qori_supabase_session:' + url;

export const cloudEnabled = Boolean(url || key);

type Session = { access_token: string; refresh_token: string; expires_at: number };
export type CloudSnapshot<T = unknown> = {
  state: BoticaState | null;
  revision: number | null;
  currentUser: UserAccount;
  result: T;
};

export class CloudError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(path: string, body: unknown, accessToken?: string): Promise<T> {
  if (!url || !key) throw new CloudError('Completa la configuración de Supabase.', 503);
  const response = await fetch(url + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      ...(accessToken && { Authorization: 'Bearer ' + accessToken }),
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = path.startsWith('/auth/v1/token') && response.status === 400
      ? 'Credenciales inválidas o correo pendiente de confirmar.'
      : data?.msg ?? data?.error_description ?? data?.error ?? 'No se pudo completar la operación.';
    throw new CloudError(message, response.status);
  }
  return data as T;
}

function storeSession(value: Session) {
  localStorage.setItem(sessionKey, JSON.stringify(value));
  return value;
}

function session(): Session | null {
  try { return JSON.parse(localStorage.getItem(sessionKey) ?? 'null') as Session | null; }
  catch { return null; }
}

export const hasCloudSession = () => Boolean(session());

export async function cloudSignIn(username: string, password: string) {
  const login = username.trim().toLowerCase();
  const email = login.includes('@') ? login : login + '@qori-farma.example';
  storeSession(await request<Session>('/auth/v1/token?grant_type=password', { email, password }));
}

export async function cloudSignOut() {
  const current = session();
  localStorage.removeItem(sessionKey);
  if (current) {
    await request('/auth/v1/logout?scope=local', {}, current.access_token).catch(() => undefined);
  }
}

async function accessToken() {
  const current = session();
  if (!current) throw new CloudError('Inicia sesión.', 401);
  if (current.expires_at > Date.now() / 1000 + 30) return current.access_token;
  const refreshed = await request<Session>('/auth/v1/token?grant_type=refresh_token', {
    refresh_token: current.refresh_token,
  }).catch((error) => {
    if (error instanceof CloudError && [400, 401, 403].includes(error.status)) {
      const latest = session();
      if (latest && latest.refresh_token !== current.refresh_token) return latest;
      if (latest) localStorage.removeItem(sessionKey);
      throw new CloudError('La sesión venció. Vuelve a iniciar sesión.', 401);
    }
    throw error;
  });
  const latest = session();
  if (!latest) throw new CloudError('Inicia sesión.', 401);
  return latest.refresh_token === current.refresh_token
    ? storeSession(refreshed).access_token
    : latest.access_token;
}

export async function cloudOperation<T>(action: string, payload?: unknown, revision?: number | null) {
  const token = await accessToken();
  const body = { action, payload, revision, requestId: crypto.randomUUID() };
  try {
    return await request<CloudSnapshot<T>>('/functions/v1/botica', body, token);
  } catch (error) {
    if (!(error instanceof TypeError) || action === 'saveUser' || action === 'deleteUser') throw error;
    return request<CloudSnapshot<T>>('/functions/v1/botica', body, token);
  }
}
