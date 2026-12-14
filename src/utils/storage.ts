import { BUILTIN_GAMES, SHOP_ITEMS } from '../data/catalog';
import {
  AvatarConfig,
  FriendProfile,
  GameConfig,
  OwnerAccountSummary,
  PlayerSearchResult,
  UserAccount,
} from '../types';
import { apiUrl } from './api';

const SESSIONS_KEY = 'bloxcraft_sessions_v2';
const ACTIVE_TOKEN_KEY = 'bloxcraft_active_token_v2';

export interface SavedSession {
  username: string;
  token: string;
}

export function getTodayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getSavedSessions(): SavedSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (s): s is SavedSession =>
            Boolean(s && typeof s.username === 'string' && typeof s.token === 'string')
        );
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return [];
}

export function saveSession(username: string, token: string): SavedSession[] {
  const existing = getSavedSessions().filter(
    (s) => s.username.toLowerCase() !== username.toLowerCase()
  );
  const next = [{ username, token }, ...existing].slice(0, 10);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  localStorage.setItem(ACTIVE_TOKEN_KEY, token);
  return next;
}

export function removeSavedSession(tokenOrUsername: string): SavedSession[] {
  const lower = tokenOrUsername.toLowerCase();
  const next = getSavedSessions().filter(
    (s) => s.token !== tokenOrUsername && s.username.toLowerCase() !== lower
  );
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  if (getActiveToken() === tokenOrUsername) {
    localStorage.removeItem(ACTIVE_TOKEN_KEY);
  }
  return next;
}

export function getActiveToken(): string | null {
  return localStorage.getItem(ACTIVE_TOKEN_KEY);
}

export function setActiveToken(token: string | null): void {
  if (token) {
    localStorage.setItem(ACTIVE_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ACTIVE_TOKEN_KEY);
  }
}

async function jsonFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    const resp = await fetch(apiUrl(path), { ...options, headers });
    const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
    return { ok: resp.ok, status: resp.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: 'Cannot reach online server. Check your internet connection.' } as T & {
        error?: string;
      },
    };
  }
}

export async function apiSignup(username: string, password: string) {
  const res = await jsonFetch<{ token?: string; account?: UserAccount }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  if (res.ok && res.data.token && res.data.account) {
    saveSession(res.data.account.username, res.data.token);
    return { ok: true as const, token: res.data.token, account: res.data.account };
  }
  return { ok: false as const, error: res.data.error || 'Could not create account.' };
}

export async function apiLogin(username: string, password: string) {
  const res = await jsonFetch<{ token?: string; account?: UserAccount }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  if (res.ok && res.data.token && res.data.account) {
    saveSession(res.data.account.username, res.data.token);
    return { ok: true as const, token: res.data.token, account: res.data.account };
  }
  return { ok: false as const, error: res.data.error || 'Login failed.' };
}

export async function apiFetchMe(token: string) {
  const res = await jsonFetch<{ account?: UserAccount }>('/api/auth/me', { method: 'GET' }, token);
  if (res.ok && res.data.account) {
    return { ok: true as const, account: res.data.account };
  }
  return { ok: false as const, status: res.status, error: res.data.error || 'Session expired.' };
}

export async function apiSyncAccount(
  token: string,
  patch: Partial<{
    robux: number;
    ownedItems: string[];
    equipped: AvatarConfig;
    stats: UserAccount['stats'];
    claimedQuests: string[];
    dailyStreak: number;
    lastDailyClaim: string | null;
  }>
) {
  const res = await jsonFetch<{ account?: UserAccount }>(
    '/api/account/sync',
    {
      method: 'POST',
      body: JSON.stringify(patch),
    },
    token
  );
  return res.ok && res.data.account
    ? { ok: true as const, account: res.data.account }
    : { ok: false as const, error: res.data.error };
}

export async function apiRedeemCode(token: string, code: string) {
  const res = await jsonFetch<{
    ok?: boolean;
    unlockOwner?: boolean;
    robux?: number;
    message?: string;
    account?: UserAccount;
  }>(
    '/api/redeem',
    {
      method: 'POST',
      body: JSON.stringify({ code }),
    },
    token
  );
  if (res.ok && res.data.account) {
    return {
      ok: true as const,
      unlockOwner: Boolean(res.data.unlockOwner),
      robux: res.data.robux,
      message: res.data.message || 'Code redeemed!',
      account: res.data.account,
    };
  }
  return { ok: false as const, error: res.data.error || 'Failed to redeem code.' };
}

export async function apiFetchGames() {
  const res = await jsonFetch<{ customGames?: GameConfig[]; deletedGameIds?: string[] }>(
    '/api/games',
    { method: 'GET' }
  );
  if (res.ok) {
    return {
      customGames: Array.isArray(res.data.customGames) ? res.data.customGames : [],
      deletedGameIds: Array.isArray(res.data.deletedGameIds) ? res.data.deletedGameIds : [],
    };
  }
  return { customGames: [] as GameConfig[], deletedGameIds: [] as string[] };
}

export async function apiPublishGame(token: string, game: GameConfig) {
  const res = await jsonFetch<{ game?: GameConfig; account?: UserAccount }>(
    '/api/games',
    {
      method: 'POST',
      body: JSON.stringify({ game }),
    },
    token
  );
  if (res.ok && res.data.game) {
    return { ok: true as const, game: res.data.game, account: res.data.account };
  }
  return { ok: false as const, error: res.data.error || 'Could not publish game online.' };
}

export async function apiSearchPlayers(token: string, q: string) {
  const res = await jsonFetch<{ players?: PlayerSearchResult[] }>(
    `/api/players/search?q=${encodeURIComponent(q)}`,
    { method: 'GET' },
    token
  );
  return {
    ok: res.ok,
    players: Array.isArray(res.data.players) ? res.data.players : [],
    error: res.data.error,
  };
}

export async function apiFetchFriends(token: string) {
  const res = await jsonFetch<{
    friends?: FriendProfile[];
    incomingRequests?: FriendProfile[];
    outgoingRequests?: FriendProfile[];
  }>('/api/friends', { method: 'GET' }, token);
  return {
    ok: res.ok,
    friends: Array.isArray(res.data.friends) ? res.data.friends : [],
    incomingRequests: Array.isArray(res.data.incomingRequests) ? res.data.incomingRequests : [],
    outgoingRequests: Array.isArray(res.data.outgoingRequests) ? res.data.outgoingRequests : [],
  };
}

export async function apiSendFriendRequest(token: string, targetUsername: string) {
  return jsonFetch<{ ok?: boolean; accepted?: boolean; message?: string }>(
    '/api/friends/request',
    { method: 'POST', body: JSON.stringify({ targetUsername }) },
    token
  );
}

export async function apiAcceptFriend(token: string, targetUsername: string) {
  return jsonFetch<{ ok?: boolean; message?: string }>(
    '/api/friends/accept',
    { method: 'POST', body: JSON.stringify({ targetUsername }) },
    token
  );
}

export async function apiDeclineFriend(token: string, targetUsername: string) {
  return jsonFetch<{ ok?: boolean }>(
    '/api/friends/decline',
    { method: 'POST', body: JSON.stringify({ targetUsername }) },
    token
  );
}

export async function apiRemoveFriend(token: string, targetUsername: string) {
  return jsonFetch<{ ok?: boolean }>(
    '/api/friends/remove',
    { method: 'POST', body: JSON.stringify({ targetUsername }) },
    token
  );
}

export async function apiOwnerAccounts(token: string) {
  const res = await jsonFetch<{ accounts?: OwnerAccountSummary[] }>(
    '/api/owner/accounts',
    { method: 'GET' },
    token
  );
  return {
    ok: res.ok,
    accounts: Array.isArray(res.data.accounts) ? res.data.accounts : [],
    error: res.data.error,
  };
}

export async function apiOwnerGiveRobux(token: string, targetUsername: string, amount: number) {
  return jsonFetch<{ ok?: boolean; target?: UserAccount }>(
    '/api/owner/robux',
    { method: 'POST', body: JSON.stringify({ targetUsername, amount }) },
    token
  );
}

export async function apiOwnerToggleBan(token: string, targetUsername: string) {
  return jsonFetch<{ ok?: boolean; target?: UserAccount }>(
    '/api/owner/ban',
    { method: 'POST', body: JSON.stringify({ targetUsername }) },
    token
  );
}

export async function apiOwnerDeleteGame(token: string, gameId: string) {
  return jsonFetch<{ ok?: boolean }>(
    '/api/owner/delete-game',
    { method: 'POST', body: JSON.stringify({ gameId }) },
    token
  );
}

export function mergeCatalogGames(
  customGames: GameConfig[],
  deletedGameIds: string[]
): GameConfig[] {
  const deleted = new Set(deletedGameIds);
  const customIds = new Set(customGames.map((g) => g.id));
  const builtin = BUILTIN_GAMES.filter((g) => !customIds.has(g.id));
  return [...customGames, ...builtin].filter((g) => !deleted.has(g.id));
}

export function equipShopItem(account: UserAccount, itemId: string): UserAccount {
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return account;
  const nextEquipped = {
    ...account.equipped,
    [item.applyKey]: item.applyValue,
  };
  if (item.extraPantsColor) {
    nextEquipped.pantsColor = item.extraPantsColor;
  }
  return {
    ...account,
    equipped: nextEquipped,
  };
}
