import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Check,
  Coins,
  Compass,
  Crown,
  Flame,
  Gift,
  Hammer,
  Home,
  LogIn,
  Play,
  Search,
  Server,
  Shirt,
  ThumbsUp,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DAILY_STREAK_REWARDS,
  QUESTS,
  SHOP_ITEMS,
} from './data/catalog';
import {
  AvatarConfig,
  FriendInvite,
  FriendProfile,
  GameCategory,
  GameConfig,
  ServerInfo,
  ShopCategory,
  ShopItem,
  UserAccount,
} from './types';
import {
  apiFetchFriends,
  apiFetchGames,
  apiFetchMe,
  apiLogin,
  apiPublishGame,
  apiRedeemCode,
  apiSignup,
  apiSyncAccount,
  equipShopItem,
  getActiveToken,
  getSavedSessions,
  getTodayDateStr,
  mergeCatalogGames,
  removeSavedSession,
  SavedSession,
  setActiveToken,
} from './utils/storage';
import { API_BASE_URL, apiUrl } from './utils/api';
import GameCanvas3D from './components/GameCanvas3D';
import AvatarPreview3D from './components/AvatarPreview3D';
import GameCoverArt from './components/GameCoverArt';
import CreateStudio from './components/CreateStudio';
import FriendsPanel from './components/FriendsPanel';
import {
  AuthModal,
  OwnerPanelModal,
  RedeemCodeModal,
  ServerBrowserModal,
} from './components/Modals';

type MainTab =
  | 'home'
  | 'discover'
  | 'friends'
  | 'shop'
  | 'quests'
  | 'create'
  | 'servers'
  | 'redeem';

const CATEGORIES: GameCategory[] = [
  'All',
  'Obby',
  'Tycoon',
  'Town & RP',
  'Survival',
  'Adventure',
  'Sci-Fi',
  'Simulator',
  'Minigames',
];

const SHOP_TABS: Array<{ id: ShopCategory; label: string }> = [
  { id: 'skins', label: 'Skins' },
  { id: 'outfits', label: 'Outfits' },
  { id: 'faces', label: 'Faces' },
  { id: 'hats', label: 'Hats' },
  { id: 'accessories', label: 'Back' },
  { id: 'trails', label: 'Trails' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [authToken, setAuthToken] = useState<string | null>(() => getActiveToken());
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>(() => getSavedSessions());
  const [currentAccount, setCurrentAccount] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getActiveToken()));

  // Welcome Auth Gate form state (when logged out)
  const [welcomeMode, setWelcomeMode] = useState<'signup' | 'login'>('signup');
  const [welcomeUser, setWelcomeUser] = useState('');
  const [welcomePass, setWelcomePass] = useState('');
  const [welcomeError, setWelcomeError] = useState<string | null>(null);
  const [welcomeSubmitting, setWelcomeSubmitting] = useState(false);

  // Catalog state (synced with server)
  const [games, setGames] = useState<GameConfig[]>(() => mergeCatalogGames([], []));

  // Friends & Real-time Invites state
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendProfile[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendProfile[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<FriendInvite[]>([]);

  // Discover filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('All');

  // Shop state
  const [shopCategory, setShopCategory] = useState<ShopCategory>('hats');
  const [previewOverride, setPreviewOverride] = useState<AvatarConfig | null>(null);

  // Active 3D game session
  const [playingSession, setPlayingSession] = useState<{
    game: GameConfig;
    server: ServerInfo;
  } | null>(null);

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [serverBrowserGame, setServerBrowserGame] = useState<GameConfig | null>(null);
  const [redeemModalOpen, setRedeemModalOpen] = useState(false);
  const [ownerPanelOpen, setOwnerPanelOpen] = useState(false);

  // Inline Redeem tab input
  const [inlineCode, setInlineCode] = useState('');
  const [inlineCodeMsg, setInlineCodeMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [inlineRedeeming, setInlineRedeeming] = useState(false);

  // Servers directory tab state
  const [selectedDirGameId, setSelectedDirGameId] = useState<string>('mega-sky-obby');
  const [dirServers, setDirServers] = useState<ServerInfo[]>([]);

  // Banner toast
  const [bannerToast, setBannerToast] = useState<string | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const showBanner = useCallback((msg: string) => {
    setBannerToast(msg);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBannerToast(null), 3200);
  }, []);

  const refreshCatalog = useCallback(async () => {
    const data = await apiFetchGames();
    setGames(mergeCatalogGames(data.customGames, data.deletedGameIds));
  }, []);

  const refreshFriends = useCallback(async (tok?: string | null) => {
    const useTok = tok ?? authToken;
    if (!useTok) return;
    const res = await apiFetchFriends(useTok);
    if (res.ok) {
      setFriends(res.friends);
      setIncomingRequests(res.incomingRequests);
      setOutgoingRequests(res.outgoingRequests);
    }
  }, [authToken]);

  // Initial load: validate saved session & load shared catalog
  useEffect(() => {
    refreshCatalog();

    if (!authToken) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    setAuthLoading(true);
    apiFetchMe(authToken).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setCurrentAccount(res.account);
        refreshFriends(authToken);
      } else {
        setSavedSessions(removeSavedSession(authToken));
        setAuthToken(null);
        setActiveToken(null);
        setCurrentAccount(null);
      }
      setAuthLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Persistent Lobby Socket.io connection for live friends presence, invites, and catalog updates
  useEffect(() => {
    if (!authToken || !currentAccount) return;

    const socket: Socket = API_BASE_URL
      ? io(API_BASE_URL, {
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 10,
        })
      : io({
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 10,
        });

    socket.on('connect', () => {
      socket.emit('presence:identify', { token: authToken });
    });

    socket.on('friends:updated', () => {
      refreshFriends(authToken);
    });

    socket.on('friend:request_received', (payload: { fromUsername?: string }) => {
      refreshFriends(authToken);
      if (payload?.fromUsername) {
        showBanner(`${payload.fromUsername} sent you a friend request!`);
      }
    });

    socket.on('friend:invited', (invite: FriendInvite) => {
      setIncomingInvites((prev) => [
        invite,
        ...prev.filter((i) => i.id !== invite.id),
      ].slice(0, 5));
      showBanner(`${invite.fromUsername} invited you to ${invite.gameTitle}!`);
    });

    socket.on('account:updated', (updated: UserAccount) => {
      setCurrentAccount(updated);
    });

    socket.on(
      'games:updated',
      (data: { customGames?: GameConfig[]; deletedGameIds?: string[] }) => {
        setGames(mergeCatalogGames(data.customGames || [], data.deletedGameIds || []));
      }
    );

    return () => {
      socket.disconnect();
    };
  }, [authToken, currentAccount?.username, refreshFriends, showBanner]);

  // Sync account patch to state & server
  const updateCurrentAccount = useCallback(
    (updater: (acc: UserAccount) => UserAccount) => {
      setCurrentAccount((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (authToken) {
          apiSyncAccount(authToken, {
            robux: next.robux,
            ownedItems: next.ownedItems,
            equipped: next.equipped,
            stats: next.stats,
            claimedQuests: next.claimedQuests,
            dailyStreak: next.dailyStreak,
            lastDailyClaim: next.lastDailyClaim,
          });
        }
        return next;
      });
    },
    [authToken]
  );

  // Load servers for Servers directory tab
  useEffect(() => {
    if (activeTab !== 'servers' || !selectedDirGameId) return;
    let cancelled = false;
    fetch(apiUrl(`/api/servers/${encodeURIComponent(selectedDirGameId)}`))
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d.servers)) setDirServers(d.servers);
      })
      .catch(() => {
        if (!cancelled) setDirServers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedDirGameId]);

  const launchGame = useCallback(
    (game: GameConfig, server?: ServerInfo) => {
      if (!currentAccount) return;
      if (currentAccount.isBanned) {
        showBanner('This account is currently banned. Switch accounts or ask an Owner to unban.');
        return;
      }
      const targetServer: ServerInfo = server || {
        roomId: `${game.id}::srv1`,
        gameId: game.id,
        name: 'Server #1 (Global)',
        kind: 'public',
        host: 'BloxCraft',
        playerCount: 0,
        maxPlayers: 24,
        ping: 32,
      };
      updateCurrentAccount((acc) => ({
        ...acc,
        stats: { ...acc.stats, gamesPlayed: acc.stats.gamesPlayed + 1 },
      }));
      setServerBrowserGame(null);
      setPlayingSession({ game, server: targetServer });
    },
    [currentAccount, showBanner, updateCurrentAccount]
  );

  const handleJoinFriend = useCallback(
    async (friend: FriendProfile) => {
      if (!friend.currentGameId) {
        showBanner(`${friend.username} is not in a game right now.`);
        return;
      }
      let targetGame = games.find((g) => g.id === friend.currentGameId);
      if (!targetGame) {
        const fresh = await apiFetchGames();
        const merged = mergeCatalogGames(fresh.customGames, fresh.deletedGameIds);
        setGames(merged);
        targetGame = merged.find((g) => g.id === friend.currentGameId);
      }
      if (!targetGame) {
        showBanner('Could not find that game in the catalog.');
        return;
      }
      launchGame(targetGame, {
        roomId: friend.currentRoomId || `${targetGame.id}::srv1`,
        gameId: targetGame.id,
        name: friend.currentServerName || 'Friend Server',
        kind: 'public',
        host: friend.username,
        playerCount: 1,
        maxPlayers: 24,
        ping: 28,
      });
    },
    [games, launchGame, showBanner]
  );

  const handleJoinInvite = useCallback(
    async (invite: FriendInvite) => {
      setIncomingInvites((prev) => prev.filter((i) => i.id !== invite.id));
      let targetGame = games.find((g) => g.id === invite.gameId);
      if (!targetGame) {
        const fresh = await apiFetchGames();
        const merged = mergeCatalogGames(fresh.customGames, fresh.deletedGameIds);
        setGames(merged);
        targetGame = merged.find((g) => g.id === invite.gameId);
      }
      if (!targetGame) {
        showBanner('Game is no longer available.');
        return;
      }
      launchGame(targetGame, {
        roomId: invite.roomId || `${targetGame.id}::srv1`,
        gameId: targetGame.id,
        name: invite.serverName || 'Friend Server',
        kind: 'public',
        host: invite.fromUsername,
        playerCount: 1,
        maxPlayers: 24,
        ping: 28,
      });
    },
    [games, launchGame, showBanner]
  );

  // Auth helpers
  const handleAuthenticated = (token: string, account: UserAccount) => {
    setActiveToken(token);
    setAuthToken(token);
    setCurrentAccount(account);
    setSavedSessions(getSavedSessions());
    setPreviewOverride(null);
    refreshFriends(token);
    showBanner(`Welcome online, ${account.username}!`);
  };

  const handleSwitchSession = async (session: SavedSession): Promise<string | null> => {
    const res = await apiFetchMe(session.token);
    if (!res.ok) {
      setSavedSessions(removeSavedSession(session.token));
      return 'Session expired. Please log in with your password.';
    }
    setActiveToken(session.token);
    setAuthToken(session.token);
    setCurrentAccount(res.account);
    setPreviewOverride(null);
    refreshFriends(session.token);
    showBanner(`Switched to ${res.account.username}`);
    return null;
  };

  const handleLogOut = () => {
    setActiveToken(null);
    setAuthToken(null);
    setCurrentAccount(null);
    setFriends([]);
    setIncomingRequests([]);
    setOutgoingRequests([]);
    setIncomingInvites([]);
    setPlayingSession(null);
  };

  const handleWelcomeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWelcomeError(null);
    setWelcomeSubmitting(true);
    const res =
      welcomeMode === 'signup'
        ? await apiSignup(welcomeUser, welcomePass)
        : await apiLogin(welcomeUser, welcomePass);
    setWelcomeSubmitting(false);

    if (!res.ok) {
      setWelcomeError(res.error);
      return;
    }

    setWelcomeUser('');
    setWelcomePass('');
    handleAuthenticated(res.token, res.account);
  };

  // Filtered games for Discover
  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((g) => {
      const catOk = selectedCategory === 'All' || g.category === selectedCategory;
      const qOk =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.creator.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [games, searchQuery, selectedCategory]);

  const popularGames = useMemo(
    () => games.filter((g) => g.popularity === 'popular'),
    [games]
  );
  const nicheAndCommunityGames = useMemo(
    () => games.filter((g) => g.popularity !== 'popular'),
    [games]
  );

  // Loading state while verifying saved session
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#111214] text-white flex flex-col items-center justify-center p-6 gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#00B06F] flex items-center justify-center rotate-6 shadow-lg">
          <span className="w-4 h-4 rounded-[3px] bg-[#111214]" />
        </div>
        <div className="font-display text-xl font-extrabold">BloxCraft Online</div>
        <div className="text-xs text-zinc-400">Connecting to your online account...</div>
      </div>
    );
  }

  // Online Sign Up / Log In Gate when not logged in
  if (!currentAccount || !authToken) {
    return (
      <div className="min-h-screen bg-[#111214] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#191B1D] border border-white/15 rounded-3xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#00B06F] flex items-center justify-center rotate-6 shrink-0">
              <span className="w-3.5 h-3.5 rounded-[3px] bg-[#111214]" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
                BloxCraft
              </h1>
              <p className="text-xs text-zinc-400">
                100% Online Multiplayer · Add Friends & Play Together
              </p>
            </div>
          </div>

          {savedSessions.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-zinc-300">Saved Accounts on This Device</div>
              <div className="space-y-1.5">
                {savedSessions.map((sess) => (
                  <button
                    key={sess.username}
                    type="button"
                    onClick={async () => {
                      const err = await handleSwitchSession(sess);
                      if (err) setWelcomeError(err);
                    }}
                    className="w-full flex items-center justify-between bg-[#232527] hover:bg-[#2c2f33] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-bold text-white">{sess.username}</span>
                    <span className="text-xs font-bold text-[#00B06F]">Continue</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 bg-[#111214] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setWelcomeMode('signup');
                setWelcomeError(null);
              }}
              className={`h-10 rounded-lg text-xs font-bold ${
                welcomeMode === 'signup' ? 'bg-[#00B06F] text-white' : 'text-zinc-400'
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setWelcomeMode('login');
                setWelcomeError(null);
              }}
              className={`h-10 rounded-lg text-xs font-bold ${
                welcomeMode === 'login' ? 'bg-[#00B06F] text-white' : 'text-zinc-400'
              }`}
            >
              Log In
            </button>
          </div>

          <form onSubmit={handleWelcomeSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Username</label>
              <input
                type="text"
                required
                value={welcomeUser}
                onChange={(e) => setWelcomeUser(e.target.value)}
                placeholder="Choose a unique username"
                className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={welcomePass}
                onChange={(e) => setWelcomePass(e.target.value)}
                placeholder="At least 4 characters"
                className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#00B06F]"
              />
            </div>

            {welcomeError && (
              <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs rounded-xl p-2.5">
                {welcomeError}
              </div>
            )}

            <button
              type="submit"
              disabled={welcomeSubmitting}
              className="w-full h-12 rounded-xl bg-[#00B06F] hover:bg-[#009c62] disabled:opacity-60 text-sm font-extrabold text-white flex items-center justify-center gap-2"
            >
              {welcomeMode === 'signup' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>
                {welcomeSubmitting
                  ? 'Connecting...'
                  : welcomeMode === 'signup'
                  ? 'Create Account & Play'
                  : 'Log In & Play'}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Daily streak claim
  const todayStr = getTodayDateStr();
  const canClaimDaily = currentAccount.lastDailyClaim !== todayStr;
  const nextStreakIndex = currentAccount.dailyStreak % DAILY_STREAK_REWARDS.length;
  const nextDailyReward = DAILY_STREAK_REWARDS[nextStreakIndex];

  const handleClaimDaily = () => {
    if (!canClaimDaily) return;
    updateCurrentAccount((acc) => ({
      ...acc,
      robux: acc.robux + nextDailyReward,
      dailyStreak: acc.dailyStreak + 1,
      lastDailyClaim: todayStr,
    }));
    showBanner(`Claimed +${nextDailyReward} Free Robux! Streak: ${currentAccount.dailyStreak + 1} days`);
  };

  const handleClaimQuest = (questId: string, reward: number) => {
    if (currentAccount.claimedQuests.includes(questId)) return;
    updateCurrentAccount((acc) => ({
      ...acc,
      robux: acc.robux + reward,
      claimedQuests: [...acc.claimedQuests, questId],
    }));
    showBanner(`Quest complete! +${reward} Free Robux`);
  };

  // Shop handlers
  const shopFilteredItems = SHOP_ITEMS.filter((i) => i.category === shopCategory);

  const isItemEquipped = (item: ShopItem) => {
    return currentAccount.equipped[item.applyKey] === item.applyValue;
  };

  const handlePreviewItem = (item: ShopItem) => {
    const next: AvatarConfig = {
      ...currentAccount.equipped,
      [item.applyKey]: item.applyValue,
    };
    if (item.extraPantsColor) next.pantsColor = item.extraPantsColor;
    setPreviewOverride(next);
  };

  const handleBuyOrEquip = (item: ShopItem) => {
    const owned = currentAccount.ownedItems.includes(item.id);
    if (owned) {
      updateCurrentAccount((acc) => equipShopItem(acc, item.id));
      setPreviewOverride(null);
      showBanner(`Equipped ${item.name}!`);
      return;
    }
    if (currentAccount.robux < item.price) {
      showBanner(`Need ${item.price - currentAccount.robux} more Free Robux! Play games or complete Quests.`);
      return;
    }
    updateCurrentAccount((acc) => {
      const purchased: UserAccount = {
        ...acc,
        robux: acc.robux - item.price,
        ownedItems: [...acc.ownedItems, item.id],
        stats: { ...acc.stats, itemsBought: acc.stats.itemsBought + 1 },
      };
      return equipShopItem(purchased, item.id);
    });
    setPreviewOverride(null);
    showBanner(`Unlocked & equipped ${item.name}!`);
  };

  const handleInlineRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineCode.trim()) return;
    setInlineRedeeming(true);
    const res = await apiRedeemCode(authToken, inlineCode);
    setInlineRedeeming(false);
    if (!res.ok) {
      setInlineCodeMsg({ ok: false, text: res.error });
      return;
    }
    setCurrentAccount(res.account);
    setInlineCodeMsg({ ok: true, text: res.message });
    setInlineCode('');
    showBanner(res.message);
  };

  const handlePublishGame = async (newGame: GameConfig) => {
    const res = await apiPublishGame(authToken, newGame);
    if (res.ok) {
      await refreshCatalog();
      if (res.account) setCurrentAccount(res.account);
      showBanner(`Published "${newGame.title}" online for all players!`);
    } else {
      showBanner(res.error);
    }
  };

  // Inside a 3D multiplayer game world
  if (playingSession) {
    return (
      <GameCanvas3D
        game={playingSession.game}
        server={playingSession.server}
        token={authToken}
        username={currentAccount.username}
        isOwner={currentAccount.isOwner}
        avatar={currentAccount.equipped}
        friends={friends}
        onExit={() => {
          setPlayingSession(null);
          refreshFriends(authToken);
        }}
        onCollectReward={(delta) => {
          updateCurrentAccount((acc) => ({
            ...acc,
            robux: acc.robux + delta,
            stats: {
              ...acc.stats,
              coinsCollected: acc.stats.coinsCollected + (delta === 15 ? 1 : 0),
            },
          }));
        }}
        onGoalReached={() => {
          updateCurrentAccount((acc) => ({
            ...acc,
            stats: { ...acc.stats, goalsReached: acc.stats.goalsReached + 1 },
          }));
        }}
        onChatSent={() => {
          updateCurrentAccount((acc) => ({
            ...acc,
            stats: { ...acc.stats, chatSent: acc.stats.chatSent + 1 },
          }));
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#111214] text-white flex flex-col pb-20">
      {/* Compact Roblox Top Bar (<= 56px) */}
      <header className="sticky top-0 z-30 h-14 bg-[#191B1D] border-b border-white/10 px-3 sm:px-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <span className="w-7 h-7 rounded-lg bg-[#00B06F] flex items-center justify-center rotate-6 shadow-sm">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#111214]" />
          </span>
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            BloxCraft
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {currentAccount.isOwner && (
            <button
              type="button"
              onClick={() => setOwnerPanelOpen(true)}
              className="h-9 px-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Owner</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('quests')}
            className="h-9 px-2.5 rounded-xl bg-[#232527] border border-white/10 text-xs font-bold font-mono-num text-white flex items-center gap-1.5 whitespace-nowrap"
            title="Free Robux Balance"
          >
            <Coins className="w-3.5 h-3.5 text-[#00B06F]" />
            <span>{currentAccount.robux.toLocaleString()}</span>
          </button>

          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="h-9 px-2.5 rounded-xl bg-[#232527] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 max-w-[130px] whitespace-nowrap"
          >
            {currentAccount.isOwner ? (
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <User className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
            )}
            <span className="truncate">{currentAccount.username}</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 space-y-5">
        {/* Quick Horizontal Tab Strip */}
        <nav
          aria-label="Quick Platform Tabs"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        >
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'discover', label: 'Discover' },
              {
                id: 'friends',
                label:
                  incomingRequests.length > 0
                    ? `Friends (${incomingRequests.length})`
                    : 'Friends',
              },
              { id: 'shop', label: 'Avatar Shop' },
              { id: 'quests', label: 'Quests' },
              { id: 'create', label: 'Create' },
              { id: 'servers', label: 'Servers' },
              { id: 'redeem', label: 'Redeem Code' },
            ] as Array<{ id: MainTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                activeTab === t.id
                  ? 'bg-white text-[#111214]'
                  : 'bg-[#191B1D] text-zinc-300 hover:text-white border border-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Live Friend Invites Banner */}
        {incomingInvites.map((inv) => (
          <div
            key={inv.id}
            className="bg-[#191B1D] border border-[#00B06F] rounded-2xl p-3.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#00B06F]">Game Invite</div>
              <div className="text-sm font-bold text-white truncate">
                {inv.fromUsername} invited you to {inv.gameTitle}
              </div>
              <div className="text-[11px] text-zinc-400 truncate">{inv.serverName}</div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleJoinInvite(inv)}
                className="h-10 px-4 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-xs font-bold text-white"
              >
                Join
              </button>
              <button
                type="button"
                onClick={() =>
                  setIncomingInvites((prev) => prev.filter((item) => item.id !== inv.id))
                }
                className="w-10 h-10 rounded-xl bg-[#232527] flex items-center justify-center text-zinc-400"
                aria-label="Dismiss invite"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}

        {/* Banned Account Notice */}
        {currentAccount.isBanned && (
          <div className="bg-rose-500/15 border border-rose-500/40 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="text-xs text-rose-200">
              <strong className="block text-sm text-rose-300">Account Suspended</strong>
              This account has been banned by the Owner. Switch accounts to continue playing.
            </div>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="h-10 px-3.5 rounded-xl bg-rose-600 text-white text-xs font-bold shrink-0"
            >
              Switch Account
            </button>
          </div>
        )}

        {/* Toast Banner */}
        {bannerToast && (
          <div className="bg-[#00B06F] text-white text-xs font-bold rounded-xl px-4 py-2.5 shadow-lg">
            {bannerToast}
          </div>
        )}

        {/* ================= HOME TAB ================= */}
        {activeTab === 'home' && (
          <div className="space-y-6">
            {/* Friends Playing Now Strip */}
            {friends.some((f) => f.online) && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Friends Online</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('friends')}
                    className="text-xs font-semibold text-[#00B06F]"
                  >
                    Manage Friends
                  </button>
                </div>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {friends
                    .filter((f) => f.online)
                    .map((f) => (
                      <div
                        key={f.username}
                        className="bg-[#191B1D] border border-white/10 rounded-2xl p-3 flex items-center gap-3 shrink-0 min-w-[215px]"
                      >
                        <div
                          className="w-10 h-10 rounded-xl border border-white/15 flex items-center justify-center font-extrabold text-xs text-black shrink-0"
                          style={{ backgroundColor: f.avatar?.skinColor || '#F5CD30' }}
                        >
                          {f.username.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate">{f.username}</div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {f.currentGameTitle ? `In ${f.currentGameTitle}` : 'Online in Lobby'}
                          </div>
                        </div>
                        {f.currentGameId && (
                          <button
                            type="button"
                            onClick={() => handleJoinFriend(f)}
                            className="h-9 px-3 rounded-xl bg-[#00B06F] text-xs font-bold text-white shrink-0"
                          >
                            Join
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </section>
            )}

            {/* Hero Spotlight */}
            {games[0] && (
              <section className="relative rounded-3xl overflow-hidden bg-[#191B1D] border border-white/10 grid grid-cols-1 md:grid-cols-2">
                <GameCoverArt game={games[0]} className="h-48 md:h-full min-h-[210px]" />
                <div className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-[#00B06F] font-semibold">
                      Featured Experience · {games[0].category}
                    </div>
                    <h1 className="text-2xl font-extrabold text-white tracking-tight">
                      {games[0].title}
                    </h1>
                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {games[0].description}
                    </p>
                    <div className="text-xs text-zinc-400 font-mono-num pt-1 flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="w-3.5 h-3.5 text-[#00B06F]" />
                        {games[0].rating}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {games[0].visits} visits
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => launchGame(games[0])}
                      className="flex-1 h-12 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-sm font-extrabold text-white flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Play</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setServerBrowserGame(games[0])}
                      className="h-12 px-4 rounded-xl bg-[#232527] hover:bg-[#2d3033] border border-white/15 text-xs font-bold text-white flex items-center gap-1.5"
                    >
                      <Server className="w-4 h-4" />
                      <span>Servers</span>
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Daily Login Free Robux Strip */}
            <section className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#00B06F]/15 border border-[#00B06F]/35 flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5 text-[#00B06F]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    Daily Login Streak · Day {currentAccount.dailyStreak + (canClaimDaily ? 1 : 0)}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {canClaimDaily
                      ? `Claim +${nextDailyReward} Free Robux today!`
                      : 'Today’s free Robux claimed. Come back tomorrow!'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!canClaimDaily}
                onClick={handleClaimDaily}
                className={`h-11 px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                  canClaimDaily
                    ? 'bg-[#00B06F] hover:bg-[#009c62] text-white'
                    : 'bg-[#232527] text-zinc-400'
                }`}
              >
                {canClaimDaily ? `Claim +${nextDailyReward}` : 'Claimed'}
              </button>
            </section>

            {/* Popular Games Carousel */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Popular Roblox Worlds</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('discover')}
                  className="text-xs font-semibold text-[#00B06F]"
                >
                  See All
                </button>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {popularGames.map((g) => (
                  <GameCard
                    key={g.id}
                    game={g}
                    compact
                    onPlay={() => launchGame(g)}
                    onServers={() => setServerBrowserGame(g)}
                  />
                ))}
              </div>
            </section>

            {/* Lesser-Known Gems & Community Creations */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Hidden Gems & Community Worlds</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('create')}
                  className="text-xs font-semibold text-[#00B06F]"
                >
                  Build Yours
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {nicheAndCommunityGames.map((g) => (
                  <GameCard
                    key={g.id}
                    game={g}
                    onPlay={() => launchGame(g)}
                    onServers={() => setServerBrowserGame(g)}
                  />
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ================= DISCOVER TAB ================= */}
        {activeTab === 'discover' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search games, genres, or creators..."
                className="w-full h-12 bg-[#191B1D] border border-white/15 rounded-2xl pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00B06F]"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-[#00B06F] text-white'
                      : 'bg-[#191B1D] text-zinc-300 border border-white/10'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {filteredGames.length === 0 ? (
              <div className="bg-[#191B1D] border border-white/10 rounded-2xl p-8 text-center space-y-2">
                <div className="text-sm font-bold text-white">No games matched your filter</div>
                <p className="text-xs text-zinc-400">
                  Try another search keyword or create your own game in Create Studio!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {filteredGames.map((g) => (
                  <GameCard
                    key={g.id}
                    game={g}
                    onPlay={() => launchGame(g)}
                    onServers={() => setServerBrowserGame(g)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= FRIENDS TAB ================= */}
        {activeTab === 'friends' && (
          <FriendsPanel
            token={authToken}
            friends={friends}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            onRefreshFriends={() => refreshFriends(authToken)}
            onJoinFriend={handleJoinFriend}
            onNotify={showBanner}
          />
        )}

        {/* ================= 3D AVATAR SHOP TAB ================= */}
        {activeTab === 'shop' && (
          <div className="space-y-4">
            <div className="bg-[#191B1D] border border-white/10 rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-5 h-72 md:h-80 relative bg-[#1B1E23]">
                <AvatarPreview3D
                  avatar={previewOverride || currentAccount.equipped}
                  username={currentAccount.username}
                  isOwner={currentAccount.isOwner}
                />
                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between pointer-events-none">
                  <span className="text-[11px] font-medium text-zinc-300 bg-[#111214]/85 px-2.5 py-1 rounded-lg">
                    Drag to rotate 3D avatar
                  </span>
                  {previewOverride && (
                    <button
                      type="button"
                      onClick={() => setPreviewOverride(null)}
                      className="pointer-events-auto text-[11px] font-bold text-white bg-[#232527] border border-white/15 px-2.5 py-1 rounded-lg"
                    >
                      Reset Preview
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-7 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-white">3D Avatar Shop</h2>
                    <p className="text-xs text-zinc-400">
                      100% Free Robux items — earn Robux by playing & quests!
                    </p>
                  </div>
                  <div className="text-xs font-bold font-mono-num text-[#00B06F]">
                    {currentAccount.robux.toLocaleString()} R$
                  </div>
                </div>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {SHOP_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setShopCategory(t.id)}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                        shopCategory === t.id
                          ? 'bg-[#00B06F] text-white'
                          : 'bg-[#232527] text-zinc-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {shopFilteredItems.map((item) => {
                    const owned = currentAccount.ownedItems.includes(item.id);
                    const equipped = isItemEquipped(item);
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl p-3 border flex flex-col justify-between gap-2.5 ${
                          equipped
                            ? 'bg-[#00B06F]/15 border-[#00B06F]'
                            : 'bg-[#232527] border-white/10'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handlePreviewItem(item)}
                          className="text-left space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className="w-8 h-8 rounded-xl border border-white/20"
                              style={{
                                background: item.secondaryColor
                                  ? `linear-gradient(135deg, ${item.previewColor} 50%, ${item.secondaryColor} 50%)`
                                  : item.previewColor,
                              }}
                            />
                            <span className="text-[11px] font-mono-num font-bold text-zinc-300">
                              {owned ? 'Owned' : item.price === 0 ? 'Free' : `${item.price} R$`}
                            </span>
                          </div>
                          <div>
                            <div className="text-xs font-bold text-white line-clamp-1">{item.name}</div>
                            <div className="text-[11px] text-zinc-400 line-clamp-2">{item.description}</div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleBuyOrEquip(item)}
                          className={`h-9 w-full rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${
                            equipped
                              ? 'bg-[#111214] text-[#00B06F] border border-[#00B06F]/40'
                              : owned
                              ? 'bg-white text-[#111214]'
                              : 'bg-[#00B06F] text-white'
                          }`}
                        >
                          {equipped ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Equipped</span>
                            </>
                          ) : owned ? (
                            <span>Equip</span>
                          ) : (
                            <span>Buy · {item.price} R$</span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= QUESTS & FREE ROBUX TAB ================= */}
        {activeTab === 'quests' && (
          <div className="space-y-5">
            <div className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white">7-Day Daily Streak</h2>
                  <p className="text-xs text-zinc-400">
                    100% Free Robux — zero real money, ever.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canClaimDaily}
                  onClick={handleClaimDaily}
                  className={`h-10 px-4 rounded-xl text-xs font-bold ${
                    canClaimDaily ? 'bg-[#00B06F] text-white' : 'bg-[#232527] text-zinc-400'
                  }`}
                >
                  {canClaimDaily ? `Claim +${nextDailyReward} R$` : 'Claimed Today'}
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {DAILY_STREAK_REWARDS.map((amt, i) => {
                  const claimed = i < (currentAccount.dailyStreak % 7);
                  const isToday = canClaimDaily && i === nextStreakIndex;
                  return (
                    <div
                      key={i}
                      className={`rounded-xl p-2 text-center border ${
                        isToday
                          ? 'bg-[#00B06F]/20 border-[#00B06F]'
                          : claimed
                          ? 'bg-[#232527] border-emerald-500/30 opacity-70'
                          : 'bg-[#111214] border-white/10'
                      }`}
                    >
                      <div className="text-[10px] text-zinc-400">D{i + 1}</div>
                      <div className="text-xs font-bold font-mono-num text-white mt-0.5">{amt}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-base font-bold text-white">Playable Quests</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {QUESTS.map((q) => {
                  const prog = Math.min(q.target, currentAccount.stats[q.metric]);
                  const done = prog >= q.target;
                  const claimed = currentAccount.claimedQuests.includes(q.id);
                  const pct = Math.round((prog / q.target) * 100);
                  return (
                    <div
                      key={q.id}
                      className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-white">{q.title}</div>
                          <div className="text-xs text-zinc-400 mt-0.5">{q.description}</div>
                        </div>
                        <span className="text-xs font-bold font-mono-num text-[#00B06F] shrink-0">
                          +{q.rewardRobux} R$
                        </span>
                      </div>

                      <div className="space-y-2">
                        <div className="h-2 rounded-full bg-[#111214] overflow-hidden">
                          <div
                            className="h-full bg-[#00B06F] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-400 font-mono-num">
                            {prog} / {q.target}
                          </span>
                          <button
                            type="button"
                            disabled={!done || claimed}
                            onClick={() => handleClaimQuest(q.id, q.rewardRobux)}
                            className={`h-9 px-3.5 rounded-xl font-bold ${
                              claimed
                                ? 'bg-[#232527] text-zinc-400'
                                : done
                                ? 'bg-[#00B06F] text-white'
                                : 'bg-[#232527] text-zinc-500'
                            }`}
                          >
                            {claimed ? 'Claimed' : done ? 'Claim Reward' : 'In Progress'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= CREATE STUDIO TAB ================= */}
        {activeTab === 'create' && (
          <CreateStudio
            username={currentAccount.username}
            onPublishGame={handlePublishGame}
            onTestPlayGame={(g) => launchGame(g)}
          />
        )}

        {/* ================= SERVERS TAB ================= */}
        {activeTab === 'servers' && (
          <div className="space-y-4">
            <div className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">Online Server Directory</h2>
                  <p className="text-xs text-zinc-400">
                    Join live Socket.io multiplayer rooms or create a private VIP server.
                  </p>
                </div>
                <select
                  value={selectedDirGameId}
                  onChange={(e) => setSelectedDirGameId(e.target.value)}
                  className="h-11 bg-[#111214] border border-white/15 rounded-xl px-3 text-xs font-semibold text-white"
                >
                  {games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                {dirServers.map((srv) => {
                  const targetGame = games.find((g) => g.id === selectedDirGameId) || games[0];
                  return (
                    <div
                      key={srv.roomId}
                      className="flex items-center justify-between gap-3 bg-[#232527] border border-white/10 rounded-2xl p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{srv.name}</div>
                        <div className="text-xs text-zinc-400 font-mono-num">
                          {srv.playerCount}/{srv.maxPlayers} online · {srv.ping}ms · Host: {srv.host}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => targetGame && launchGame(targetGame, srv)}
                        className="h-10 px-4 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-xs font-bold text-white shrink-0"
                      >
                        Join Server
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  const targetGame = games.find((g) => g.id === selectedDirGameId) || games[0];
                  if (targetGame) setServerBrowserGame(targetGame);
                }}
                className="w-full h-11 rounded-xl bg-[#232527] border border-white/15 text-xs font-bold text-white"
              >
                Create Custom / VIP Server
              </button>
            </div>
          </div>
        )}

        {/* ================= REDEEM CODE TAB ================= */}
        {activeTab === 'redeem' && (
          <div className="max-w-lg mx-auto bg-[#191B1D] border border-white/10 rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#00B06F]/15 border border-[#00B06F]/35 flex items-center justify-center">
                <Gift className="w-5 h-5 text-[#00B06F]" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Redeem Promo & Secret Codes</h2>
                <p className="text-xs text-zinc-400">
                  Active codes: WELCOME100, FREEBLOX, OBBYPRO
                </p>
              </div>
            </div>

            <form onSubmit={handleInlineRedeem} className="space-y-3">
              <input
                type="text"
                value={inlineCode}
                onChange={(e) => setInlineCode(e.target.value)}
                placeholder="Enter code..."
                className="w-full h-12 bg-[#111214] border border-white/15 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#00B06F]"
              />
              {inlineCodeMsg && (
                <div
                  className={`text-xs rounded-xl p-3 border ${
                    inlineCodeMsg.ok
                      ? 'bg-[#00B06F]/15 border-[#00B06F]/40 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {inlineCodeMsg.text}
                </div>
              )}
              <button
                type="submit"
                disabled={inlineRedeeming}
                className="w-full h-12 rounded-xl bg-[#00B06F] hover:bg-[#009c62] disabled:opacity-60 text-sm font-bold text-white"
              >
                {inlineRedeeming ? 'Checking...' : 'Redeem Code'}
              </button>
            </form>

            {currentAccount.isOwner && (
              <button
                type="button"
                onClick={() => setOwnerPanelOpen(true)}
                className="w-full h-12 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center justify-center gap-2"
              >
                <Crown className="w-4 h-4" />
                <span>Open Owner Control Panel</span>
              </button>
            )}
          </div>
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (5 Core Destinations, <= 64px) */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#191B1D] border-t border-white/10 grid grid-cols-5 items-center px-1"
      >
        {(
          [
            { id: 'home', label: 'Home', Icon: Home },
            { id: 'discover', label: 'Discover', Icon: Compass },
            { id: 'friends', label: 'Friends', Icon: Users, badge: incomingRequests.length },
            { id: 'shop', label: 'Avatar', Icon: Shirt },
            { id: 'create', label: 'Create', Icon: Hammer },
          ] as Array<{ id: MainTab; label: string; Icon: typeof Home; badge?: number }>
        ).map(({ id, label, Icon, badge }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`relative h-full flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-[#00B06F]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              {badge ? (
                <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-[#00B06F] text-white text-[10px] font-bold flex items-center justify-center">
                  {badge}
                </span>
              ) : null}
              <span className="text-[11px] font-semibold">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <AuthModal
        isOpen={authModalOpen}
        currentAccount={currentAccount}
        savedSessions={savedSessions}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onSwitchSession={handleSwitchSession}
        onLogOut={handleLogOut}
      />

      <ServerBrowserModal
        game={serverBrowserGame}
        username={currentAccount.username}
        onClose={() => setServerBrowserGame(null)}
        onJoinServer={(g, srv) => launchGame(g, srv)}
      />

      <RedeemCodeModal
        isOpen={redeemModalOpen}
        token={authToken}
        account={currentAccount}
        onClose={() => setRedeemModalOpen(false)}
        onAccountUpdated={(updated, message) => {
          setCurrentAccount(updated);
          showBanner(message);
        }}
        onOpenOwnerPanel={() => setOwnerPanelOpen(true)}
      />

      <OwnerPanelModal
        isOpen={ownerPanelOpen}
        token={authToken}
        currentAccount={currentAccount}
        games={games}
        onClose={() => setOwnerPanelOpen(false)}
        onSelfUpdated={(updated) => setCurrentAccount(updated)}
        onCatalogRefresh={refreshCatalog}
      />
    </div>
  );
}

interface GameCardProps {
  game: GameConfig;
  compact?: boolean;
  onPlay: () => void;
  onServers: () => void;
}

function GameCard({ game, compact = false, onPlay, onServers }: GameCardProps) {
  return (
    <article
      className={`bg-[#191B1D] border border-white/10 rounded-2xl overflow-hidden flex flex-col justify-between ${
        compact ? 'w-44 shrink-0' : 'w-full'
      }`}
    >
      <button type="button" onClick={onPlay} className="text-left group">
        <GameCoverArt game={game} className="w-full aspect-[4/3]" />
        <div className="p-2.5 space-y-1">
          <h3 className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-[#00B06F] transition-colors">
            {game.title}
          </h3>
          <div className="text-[11px] text-zinc-400 font-mono-num flex items-center gap-1.5 truncate">
            <span className="text-zinc-300">{game.rating}%</span>
            <span aria-hidden="true">·</span>
            <span>{game.visits} visits</span>
          </div>
        </div>
      </button>

      <div className="px-2.5 pb-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPlay}
          className="flex-1 h-9 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-xs font-bold text-white flex items-center justify-center gap-1"
        >
          <Play className="w-3.5 h-3.5 fill-white" />
          <span>Play</span>
        </button>
        <button
          type="button"
          onClick={onServers}
          aria-label={`Servers for ${game.title}`}
          className="w-9 h-9 rounded-xl bg-[#232527] hover:bg-[#2e3135] border border-white/10 flex items-center justify-center text-zinc-200 shrink-0"
        >
          <Server className="w-3.5 h-3.5" />
        </button>
      </div>
    </article>
  );
}
