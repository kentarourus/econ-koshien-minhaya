import type { AuthStore, UserAccount } from '../types/quiz';
import { migrateLegacyStateToUser, removeUserState } from './storage.ts';

const AUTH_STORAGE_KEY = 'econ_koshien_minhaya_auth_v1';

const AVATAR_COLORS = [
  '#38bdf8',
  '#818cf8',
  '#34d399',
  '#f59e0b',
  '#fb7185',
  '#a78bfa',
  '#2dd4bf',
  '#f97316',
];

export interface AuthResult {
  ok: boolean;
  account?: UserAccount;
  error?: string;
}

export function normalizeAccountName(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase();
}

export function normalizePinInput(pin: string): string {
  return pin.normalize('NFKC').replace(/\s+/g, '');
}

export function validateAccountName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return '名前を入力してください。';
  if (trimmed.length > 20) return '名前は20文字以内で入力してください。';
  return null;
}

export function validatePin(pin: string): string | null {
  const normalized = normalizePinInput(pin);
  if (!/^\d{4}$/.test(normalized)) {
    return 'PINコードは4桁の数字（例: 1234）で入力してください。';
  }
  return null;
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}_${Math.random().toString(16).slice(2, 14)}`;
}

function generateAccountId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// Pure-JS fallback hash (only used if Web Crypto subtle is unavailable)
function fallbackHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const payload = `econ-koshien:v1:${salt}:${normalizePinInput(pin)}`;
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.subtle.digest === 'function' &&
    typeof TextEncoder !== 'undefined'
  ) {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return `sha256_${hex}`;
  }
  return fallbackHash(payload);
}

export function loadAuthStore(storage?: Storage): AuthStore {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) {
    return { accounts: [], activeAccountId: null };
  }
  try {
    const raw = target.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { accounts: [], activeAccountId: null };
    const parsed = JSON.parse(raw) as Partial<AuthStore>;
    const accounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
    const activeAccountId =
      typeof parsed.activeAccountId === 'string' &&
      accounts.some((a) => a.id === parsed.activeAccountId)
        ? parsed.activeAccountId
        : null;
    return { accounts, activeAccountId };
  } catch {
    return { accounts: [], activeAccountId: null };
  }
}

export function saveAuthStore(store: AuthStore, storage?: Storage): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(AUTH_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function getActiveAccount(store: AuthStore): UserAccount | null {
  if (!store.activeAccountId) return null;
  return store.accounts.find((a) => a.id === store.activeAccountId) ?? null;
}

export async function registerAccount(
  store: AuthStore,
  name: string,
  pin: string,
  storage?: Storage
): Promise<{ store: AuthStore; result: AuthResult }> {
  const nameErr = validateAccountName(name);
  if (nameErr) return { store, result: { ok: false, error: nameErr } };

  const pinErr = validatePin(pin);
  if (pinErr) return { store, result: { ok: false, error: pinErr } };

  const trimmedName = name.trim();
  const normalizedName = normalizeAccountName(trimmedName);

  if (store.accounts.some((a) => a.normalizedName === normalizedName)) {
    return {
      store,
      result: {
        ok: false,
        error: 'その名前はすでに登録されています。別の名前かログインをお試しください。',
      },
    };
  }

  const salt = generateSalt();
  const pinHash = await hashPin(pin, salt);
  const now = new Date().toISOString();
  const account: UserAccount = {
    id: generateAccountId(),
    name: trimmedName,
    normalizedName,
    pinHash,
    salt,
    avatarColor: AVATAR_COLORS[store.accounts.length % AVATAR_COLORS.length],
    createdAt: now,
    lastLoginAt: now,
  };

  // Migrate any pre-account local progress to the very first registered account
  if (store.accounts.length === 0) {
    migrateLegacyStateToUser(account.id, storage);
  }

  const nextStore: AuthStore = {
    accounts: [...store.accounts, account],
    activeAccountId: account.id,
  };
  saveAuthStore(nextStore, storage);

  return { store: nextStore, result: { ok: true, account } };
}

export async function loginAccount(
  store: AuthStore,
  name: string,
  pin: string,
  storage?: Storage
): Promise<{ store: AuthStore; result: AuthResult }> {
  const nameErr = validateAccountName(name);
  if (nameErr) return { store, result: { ok: false, error: nameErr } };

  const pinErr = validatePin(pin);
  if (pinErr) return { store, result: { ok: false, error: pinErr } };

  const normalizedName = normalizeAccountName(name);
  const account = store.accounts.find((a) => a.normalizedName === normalizedName);
  if (!account) {
    return {
      store,
      result: {
        ok: false,
        error: '指定された名前のアカウントが見つかりません。新規登録してください。',
      },
    };
  }

  const candidateHash = await hashPin(pin, account.salt);
  if (candidateHash !== account.pinHash) {
    return {
      store,
      result: { ok: false, error: '4桁のPINコードが正しくありません。' },
    };
  }

  const updatedAccount: UserAccount = {
    ...account,
    lastLoginAt: new Date().toISOString(),
  };

  const nextStore: AuthStore = {
    accounts: store.accounts.map((a) => (a.id === account.id ? updatedAccount : a)),
    activeAccountId: account.id,
  };
  saveAuthStore(nextStore, storage);

  return { store: nextStore, result: { ok: true, account: updatedAccount } };
}

export function logoutAccount(store: AuthStore, storage?: Storage): AuthStore {
  const nextStore: AuthStore = {
    ...store,
    activeAccountId: null,
  };
  saveAuthStore(nextStore, storage);
  return nextStore;
}

export async function changeAccountPin(
  store: AuthStore,
  accountId: string,
  currentPin: string,
  newPin: string,
  storage?: Storage
): Promise<{ store: AuthStore; result: AuthResult }> {
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) {
    return { store, result: { ok: false, error: 'アカウントが見つかりません。' } };
  }

  const curErr = validatePin(currentPin);
  if (curErr) return { store, result: { ok: false, error: `現在の${curErr}` } };

  const newErr = validatePin(newPin);
  if (newErr) return { store, result: { ok: false, error: `新しい${newErr}` } };

  const currentHash = await hashPin(currentPin, account.salt);
  if (currentHash !== account.pinHash) {
    return { store, result: { ok: false, error: '現在のPINコードが正しくありません。' } };
  }

  const nextSalt = generateSalt();
  const nextPinHash = await hashPin(newPin, nextSalt);
  const updated: UserAccount = {
    ...account,
    salt: nextSalt,
    pinHash: nextPinHash,
  };

  const nextStore: AuthStore = {
    ...store,
    accounts: store.accounts.map((a) => (a.id === accountId ? updated : a)),
  };
  saveAuthStore(nextStore, storage);
  return { store: nextStore, result: { ok: true, account: updated } };
}

export async function deleteAccount(
  store: AuthStore,
  accountId: string,
  pin: string,
  storage?: Storage
): Promise<{ store: AuthStore; result: AuthResult }> {
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) {
    return { store, result: { ok: false, error: 'アカウントが見つかりません。' } };
  }

  const pinErr = validatePin(pin);
  if (pinErr) return { store, result: { ok: false, error: pinErr } };

  const candidateHash = await hashPin(pin, account.salt);
  if (candidateHash !== account.pinHash) {
    return { store, result: { ok: false, error: 'PINコードが正しくありません。' } };
  }

  removeUserState(accountId, storage);

  const nextStore: AuthStore = {
    accounts: store.accounts.filter((a) => a.id !== accountId),
    activeAccountId: store.activeAccountId === accountId ? null : store.activeAccountId,
  };
  saveAuthStore(nextStore, storage);
  return { store: nextStore, result: { ok: true } };
}
