import type { Timestamp } from 'firebase/firestore';
import { auth } from '../firebase/config';
import type { LanguageCode, UserAccount } from '../types/industry';

const SESSION_TOKEN_KEY = 'industry_vip_session_token';
let inMemorySessionToken: string | null = null;

const TIMESTAMP_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'termsAcceptedAt',
  'startDate',
  'endDate',
  'joinedAt',
]);

export function toCompatTimestamp(iso: unknown): Timestamp {
  const dateStr = typeof iso === 'string' && iso ? iso : new Date().toISOString();
  const ms = Date.parse(dateStr);
  const validDate = Number.isFinite(ms) ? new Date(ms) : new Date();
  return {
    seconds: Math.floor(validDate.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => validDate,
    toMillis: () => validDate.getTime(),
    isEqual: () => false,
    toJSON: () => ({ seconds: Math.floor(validDate.getTime() / 1000), nanoseconds: 0 }),
    valueOf: () => validDate.toISOString(),
  } as unknown as Timestamp;
}

export function hydrateDates<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => hydrateDates(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (TIMESTAMP_KEYS.has(k) && typeof v === 'string') {
        out[k] = toCompatTimestamp(v);
      } else if (v && typeof v === 'object') {
        out[k] = hydrateDates(v);
      } else {
        out[k] = v;
      }
    }
    return out as T;
  }
  return value;
}

export function getStoredSessionToken(): string | null {
  if (inMemorySessionToken) return inMemorySessionToken;
  try {
    const ls = window.localStorage.getItem(SESSION_TOKEN_KEY);
    if (ls) {
      inMemorySessionToken = ls;
      return ls;
    }
  } catch {
    // Ignore localStorage unavailability
  }
  try {
    const ss = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (ss) {
      inMemorySessionToken = ss;
      return ss;
    }
  } catch {
    // Ignore sessionStorage unavailability
  }
  return null;
}

export function setStoredSessionToken(token: string | null): void {
  inMemorySessionToken = token;
  try {
    if (token) {
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore localStorage unavailability
  }
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore sessionStorage unavailability
  }
}

export async function getActiveBearerToken(): Promise<string> {
  const sessionToken = getStoredSessionToken();
  if (sessionToken) return sessionToken;
  const fbUser = auth.currentUser;
  if (fbUser) {
    return fbUser.getIdToken();
  }
  throw new Error('Sessão não autenticada.');
}

export async function apiRequest<T>(
  url: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; skipAuth?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (!options.skipAuth) {
    const token = await getActiveBearerToken();
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Erro na operação.');
  }
  return hydrateDates(data);
}

export async function registerWithPhone(params: {
  phone: string;
  password: string;
  confirmPassword: string;
  referralCode?: string;
  preferredLanguage?: LanguageCode;
}): Promise<{ token: string; user: UserAccount; isAdmin: boolean }> {
  const res = await apiRequest<{ token: string; user: UserAccount; isAdmin: boolean }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: params,
      skipAuth: true,
    }
  );
  setStoredSessionToken(res.token);
  return res;
}

export async function loginWithPhone(params: {
  phone: string;
  password: string;
}): Promise<{ token: string; user: UserAccount; isAdmin: boolean }> {
  const res = await apiRequest<{ token: string; user: UserAccount; isAdmin: boolean }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: params,
      skipAuth: true,
    }
  );
  setStoredSessionToken(res.token);
  return res;
}

export async function fetchCurrentSession(): Promise<{
  user: UserAccount;
  isAdmin: boolean;
} | null> {
  const token = getStoredSessionToken();
  if (!token && !auth.currentUser) return null;
  try {
    return await apiRequest<{ user: UserAccount; isAdmin: boolean }>('/api/auth/me');
  } catch {
    if (token) {
      setStoredSessionToken(null);
    }
    return null;
  }
}

export async function changeSessionPassword(newPassword: string): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: { newPassword },
  });
}

export function clearSessionToken(): void {
  setStoredSessionToken(null);
}
