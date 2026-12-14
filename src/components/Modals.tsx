import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Server,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { GameConfig, OwnerAccountSummary, ServerInfo, UserAccount } from '../types';
import { apiUrl } from '../utils/api';
import {
  apiLogin,
  apiOwnerAccounts,
  apiOwnerDeleteGame,
  apiOwnerGiveRobux,
  apiOwnerToggleBan,
  apiRedeemCode,
  apiSignup,
  SavedSession,
} from '../utils/storage';

/* 1. ONLINE ACCOUNT AUTH / SWITCH MODAL */
interface AuthModalProps {
  isOpen: boolean;
  currentAccount: UserAccount | null;
  savedSessions: SavedSession[];
  onClose: () => void;
  onAuthenticated: (token: string, account: UserAccount) => void;
  onSwitchSession: (session: SavedSession) => Promise<string | null>;
  onLogOut: () => void;
}

export function AuthModal({
  isOpen,
  currentAccount,
  savedSessions,
  onClose,
  onAuthenticated,
  onSwitchSession,
  onLogOut,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'switch'>(
    savedSessions.length > 0 ? 'switch' : 'signup'
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setMode(savedSessions.length > 0 ? 'switch' : 'signup');
    }
  }, [isOpen, savedSessions.length]);

  if (!isOpen) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res =
      mode === 'signup'
        ? await apiSignup(username, password)
        : await apiLogin(username, password);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setUsername('');
    setPassword('');
    onAuthenticated(res.token, res.account);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#191B1D] border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">Online Account</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#232527] flex items-center justify-center text-zinc-300"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 bg-[#111214] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode('switch');
              setError(null);
            }}
            className={`h-10 rounded-lg text-xs font-bold ${
              mode === 'switch' ? 'bg-[#00B06F] text-white' : 'text-zinc-400'
            }`}
          >
            Accounts
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`h-10 rounded-lg text-xs font-bold ${
              mode === 'login' ? 'bg-[#00B06F] text-white' : 'text-zinc-400'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`h-10 rounded-lg text-xs font-bold ${
              mode === 'signup' ? 'bg-[#00B06F] text-white' : 'text-zinc-400'
            }`}
          >
            Sign Up
          </button>
        </div>

        {mode === 'switch' ? (
          <div className="space-y-2.5">
            <div className="text-xs text-zinc-400">
              Your account, friends, Robux, and 3D avatar sync online across sessions.
            </div>
            {savedSessions.length === 0 ? (
              <div className="bg-[#111214] rounded-xl p-4 text-xs text-zinc-400 text-center">
                No saved accounts on this device. Tap Sign Up or Log In above.
              </div>
            ) : (
              savedSessions.map((sess) => {
                const active =
                  currentAccount?.username.toLowerCase() === sess.username.toLowerCase();
                return (
                  <button
                    key={sess.username}
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setError(null);
                      setSubmitting(true);
                      const err = await onSwitchSession(sess);
                      setSubmitting(false);
                      if (err) setError(err);
                      else onClose();
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-2xl border text-left transition-colors ${
                      active
                        ? 'bg-[#00B06F]/15 border-[#00B06F]'
                        : 'bg-[#232527] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="text-sm font-bold text-white flex items-center gap-1.5">
                      {active && currentAccount?.isOwner && (
                        <Crown className="w-4 h-4 text-amber-400" />
                      )}
                      <span>{sess.username}</span>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        active ? 'text-[#00B06F]' : 'text-zinc-400'
                      }`}
                    >
                      {active ? 'Active' : 'Switch'}
                    </span>
                  </button>
                );
              })
            )}

            {error && (
              <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs rounded-xl p-2.5">
                {error}
              </div>
            )}

            {currentAccount && (
              <button
                type="button"
                onClick={() => {
                  onLogOut();
                  onClose();
                }}
                className="w-full h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out of {currentAccount.username}</span>
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3-20 letters, numbers, or _"
                className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 4 characters"
                className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
              />
            </div>
            {error && (
              <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs rounded-xl p-2.5">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-[#00B06F] hover:bg-[#009c62] disabled:opacity-60 text-sm font-bold text-white flex items-center justify-center gap-2"
            >
              {mode === 'signup' ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Connecting...'
                  : mode === 'signup'
                  ? 'Create Online Account'
                  : 'Log In'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

/* 2. SERVER BROWSER MODAL */
interface ServerBrowserModalProps {
  game: GameConfig | null;
  username: string;
  onClose: () => void;
  onJoinServer: (game: GameConfig, server: ServerInfo) => void;
}

export function ServerBrowserModal({
  game,
  username,
  onClose,
  onJoinServer,
}: ServerBrowserModalProps) {
  const [servers, setServers] = useState<ServerInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!game) return;
    let cancelled = false;
    setLoading(true);
    fetch(apiUrl(`/api/servers/${encodeURIComponent(game.id)}`))
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d.servers)) {
          setServers(d.servers);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setServers([
            {
              roomId: `${game.id}::srv1`,
              gameId: game.id,
              name: 'Server #1 (Global)',
              kind: 'public',
              host: 'BloxCraft',
              playerCount: 0,
              maxPlayers: 24,
              ping: 36,
            },
          ]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [game]);

  if (!game) return null;

  const handleCreateServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const resp = await fetch(apiUrl('/api/servers/create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: game.id,
          name: newServerName.trim() || `${username}'s Server`,
          host: username,
          kind: 'custom',
        }),
      });
      const data = await resp.json();
      if (resp.ok && data.server) {
        setServers((prev) => [...prev, data.server]);
        setNewServerName('');
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg bg-[#191B1D] border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[86vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-[#00B06F] font-semibold">Online Server Browser</div>
            <h3 className="text-lg font-bold text-white truncate">{game.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#232527] flex items-center justify-center text-zinc-300 shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {loading ? (
            <div className="text-xs text-zinc-400 py-4 text-center">Loading active servers...</div>
          ) : (
            servers.map((srv) => (
              <div
                key={srv.roomId}
                className="flex items-center justify-between gap-3 bg-[#232527] border border-white/10 rounded-2xl p-3.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                    <Server className="w-4 h-4 text-[#00B06F] shrink-0" />
                    <span className="truncate">{srv.name}</span>
                  </div>
                  <div className="text-xs text-zinc-400 font-mono-num flex items-center gap-2 mt-0.5">
                    <span>
                      {srv.playerCount}/{srv.maxPlayers} online
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Wifi className="w-3 h-3" />
                      {srv.ping}ms
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJoinServer(game, srv)}
                  className="h-10 px-4 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-xs font-bold text-white shrink-0"
                >
                  Join
                </button>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleCreateServer} className="pt-2 border-t border-white/10 space-y-2">
          <div className="text-xs font-bold text-zinc-300">Create Private / Custom Server</div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newServerName}
              onChange={(e) => setNewServerName(e.target.value)}
              placeholder={`${username}'s VIP Server`}
              maxLength={32}
              className="flex-1 min-w-0 h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
            />
            <button
              type="submit"
              disabled={creating}
              className="h-11 px-4 rounded-xl bg-[#232527] hover:bg-[#2f3236] border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4 text-[#00B06F]" />
              <span>Create Server</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* 3. REDEEM CODE MODAL */
interface RedeemCodeModalProps {
  isOpen: boolean;
  token: string;
  account: UserAccount;
  onClose: () => void;
  onAccountUpdated: (account: UserAccount, message: string) => void;
  onOpenOwnerPanel: () => void;
}

export function RedeemCodeModal({
  isOpen,
  token,
  account,
  onClose,
  onAccountUpdated,
  onOpenOwnerPanel,
}: RedeemCodeModalProps) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSubmitting(true);
    const res = await apiRedeemCode(token, code);
    setSubmitting(false);

    if (!res.ok) {
      setFeedback({ ok: false, text: res.error });
      return;
    }

    onAccountUpdated(res.account, res.message);
    setFeedback({ ok: true, text: res.message });
    setCode('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#191B1D] border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#00B06F]" />
            <h3 className="text-lg font-bold text-white">Redeem Code</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#232527] flex items-center justify-center text-zinc-300"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-zinc-400">
          Enter a promo or secret code to unlock free Robux or special ranks. Try{' '}
          <span className="text-zinc-200 font-mono-num">WELCOME100</span> or{' '}
          <span className="text-zinc-200 font-mono-num">FREEBLOX</span>!
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter code..."
            className="w-full h-12 bg-[#111214] border border-white/15 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-[#00B06F]"
          />
          {feedback && (
            <div
              className={`text-xs rounded-xl p-3 border flex items-center gap-2 ${
                feedback.ok
                  ? 'bg-[#00B06F]/15 border-[#00B06F]/40 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-[#00B06F] hover:bg-[#009c62] disabled:opacity-60 text-sm font-bold text-white"
          >
            {submitting ? 'Checking...' : 'Redeem Code'}
          </button>
        </form>

        {account.isOwner && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenOwnerPanel();
            }}
            className="w-full h-12 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center justify-center gap-2"
          >
            <Crown className="w-4 h-4" />
            <span>Open Owner Control Panel</span>
          </button>
        )}
      </div>
    </div>
  );
}

/* 4. OWNER CONTROL PANEL MODAL */
interface OwnerPanelModalProps {
  isOpen: boolean;
  token: string;
  currentAccount: UserAccount;
  games: GameConfig[];
  onClose: () => void;
  onSelfUpdated: (account: UserAccount) => void;
  onCatalogRefresh: () => void;
}

export function OwnerPanelModal({
  isOpen,
  token,
  currentAccount,
  games,
  onClose,
  onSelfUpdated,
  onCatalogRefresh,
}: OwnerPanelModalProps) {
  const [accounts, setAccounts] = useState<OwnerAccountSummary[]>([]);
  const [selectedUser, setSelectedUser] = useState(currentAccount.username);
  const [customRobux, setCustomRobux] = useState('1000000');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadAccounts = async () => {
    const res = await apiOwnerAccounts(token);
    if (res.ok) {
      setAccounts(res.accounts);
      if (res.accounts.length > 0 && !res.accounts.some((a) => a.username === selectedUser)) {
        setSelectedUser(currentAccount.username);
      }
    }
  };

  useEffect(() => {
    if (isOpen && currentAccount.isOwner) {
      loadAccounts();
    }
  }, [isOpen, currentAccount.isOwner, token]);

  if (!isOpen || !currentAccount.isOwner) return null;

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const giveRobux = async (targetUsername: string, amount: number) => {
    const res = await apiOwnerGiveRobux(token, targetUsername, amount);
    if (res.ok && res.data.target) {
      if (res.data.target.username.toLowerCase() === currentAccount.username.toLowerCase()) {
        onSelfUpdated(res.data.target);
      }
      await loadAccounts();
      notify(`Gave ${amount.toLocaleString()} Robux to ${targetUsername}!`);
    } else {
      notify(res.data.error || 'Action failed.');
    }
  };

  const toggleBan = async (targetUsername: string) => {
    const res = await apiOwnerToggleBan(token, targetUsername);
    if (res.ok && res.data.target) {
      await loadAccounts();
      notify(res.data.target.isBanned ? `Banned ${targetUsername}` : `Unbanned ${targetUsername}`);
    } else {
      notify(res.data.error || 'Action failed.');
    }
  };

  const deleteGame = async (gameId: string, title: string) => {
    const res = await apiOwnerDeleteGame(token, gameId);
    if (res.ok) {
      onCatalogRefresh();
      notify(`Deleted "${title}" from catalog`);
    } else {
      notify(res.data.error || 'Could not delete game.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-xl bg-[#191B1D] border border-amber-400/40 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            <h3 className="text-lg font-bold text-amber-300">Owner Control Panel</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#232527] flex items-center justify-center text-zinc-300"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {statusMsg && (
          <div className="bg-[#00B06F]/20 border border-[#00B06F]/40 text-emerald-300 text-xs font-semibold rounded-xl p-2.5">
            {statusMsg}
          </div>
        )}

        {/* Quick Self Grant */}
        <div className="bg-[#232527] rounded-2xl p-4 space-y-2.5 border border-white/10">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-amber-400" />
            <span>Owner Robux Vault</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => giveRobux(currentAccount.username, 1_000_000)}
              className="h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold px-3"
            >
              Give Yourself 1,000,000 R$
            </button>
            <button
              type="button"
              onClick={() => giveRobux(selectedUser, 1_000_000)}
              className="h-11 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-white text-xs font-bold px-3"
            >
              Give {selectedUser} 1,000,000 R$
            </button>
          </div>

          <div className="flex gap-2 pt-1">
            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="flex-1 min-w-0 h-11 bg-[#111214] border border-white/15 rounded-xl px-2.5 text-xs text-white"
            >
              {accounts.map((a) => (
                <option key={a.username} value={a.username}>
                  {a.username} ({a.robux.toLocaleString()} R$)
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={customRobux}
              onChange={(e) => setCustomRobux(e.target.value)}
              className="w-28 h-11 bg-[#111214] border border-white/15 rounded-xl px-2.5 text-xs font-mono-num text-white"
            />
            <button
              type="button"
              onClick={() => {
                const amt = Math.max(1, parseInt(customRobux, 10) || 1000);
                giveRobux(selectedUser, amt);
              }}
              className="h-11 px-3 rounded-xl bg-[#111214] border border-white/15 text-xs font-bold text-white"
            >
              Send
            </button>
          </div>
        </div>

        {/* Player Moderation (Ban / Unban) */}
        <div className="bg-[#232527] rounded-2xl p-4 space-y-2.5 border border-white/10">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#00B06F]" />
            <span>Registered Players ({accounts.length})</span>
          </div>
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {accounts.map((acc) => (
              <div
                key={acc.username}
                className="flex items-center justify-between bg-[#111214] rounded-xl px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {acc.isOwner ? '👑 ' : ''}
                    {acc.username}
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono-num">
                    {acc.robux.toLocaleString()} R$ · {acc.isBanned ? 'BANNED' : 'Active'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => giveRobux(acc.username, 1_000_000)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-bold"
                  >
                    +1M R$
                  </button>
                  {acc.username.toLowerCase() !== currentAccount.username.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => toggleBan(acc.username)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 ${
                        acc.isBanned
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {acc.isBanned ? (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      ) : (
                        <Ban className="w-3.5 h-3.5" />
                      )}
                      <span>{acc.isBanned ? 'Unban' : 'Ban'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Game Catalog Moderation (Delete Any Game) */}
        <div className="bg-[#232527] rounded-2xl p-4 space-y-2.5 border border-white/10">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-rose-400" />
            <span>Catalog Moderation ({games.length} games)</span>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {games.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between bg-[#111214] rounded-xl px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{g.title}</div>
                  <div className="text-[11px] text-zinc-400">
                    {g.category} · by {g.creator}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteGame(g.id, g.title)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold flex items-center gap-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
