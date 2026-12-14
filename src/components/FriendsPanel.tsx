import { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Gamepad2,
  Play,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { FriendProfile, PlayerSearchResult } from '../types';
import {
  apiAcceptFriend,
  apiDeclineFriend,
  apiRemoveFriend,
  apiSearchPlayers,
  apiSendFriendRequest,
} from '../utils/storage';

interface FriendsPanelProps {
  token: string;
  friends: FriendProfile[];
  incomingRequests: FriendProfile[];
  outgoingRequests: FriendProfile[];
  onRefreshFriends: () => void;
  onJoinFriend: (friend: FriendProfile) => void;
  onNotify: (msg: string) => void;
}

export default function FriendsPanel({
  token,
  friends,
  incomingRequests,
  outgoingRequests,
  onRefreshFriends,
  onJoinFriend,
  onNotify,
}: FriendsPanelProps) {
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlayerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyUser, setBusyUser] = useState<string | null>(null);

  const runSearch = async (q: string) => {
    setSearching(true);
    const res = await apiSearchPlayers(token, q);
    setSearching(false);
    if (res.ok) {
      setSearchResults(res.players);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      runSearch(query);
    }, 180);
    return () => clearTimeout(t);
  }, [query, token, friends.length, incomingRequests.length, outgoingRequests.length]);

  const handleSendRequest = async (username: string) => {
    setBusyUser(username);
    const res = await apiSendFriendRequest(token, username);
    setBusyUser(null);
    if (res.ok) {
      onNotify(res.data.message || `Friend request sent to ${username}`);
      onRefreshFriends();
      runSearch(query);
    } else {
      onNotify(res.data.error || 'Could not send request.');
    }
  };

  const handleAccept = async (username: string) => {
    setBusyUser(username);
    const res = await apiAcceptFriend(token, username);
    setBusyUser(null);
    if (res.ok) {
      onNotify(res.data.message || `You and ${username} are now friends!`);
      onRefreshFriends();
      runSearch(query);
    }
  };

  const handleDecline = async (username: string) => {
    setBusyUser(username);
    await apiDeclineFriend(token, username);
    setBusyUser(null);
    onRefreshFriends();
    runSearch(query);
  };

  const handleRemove = async (username: string) => {
    setBusyUser(username);
    await apiRemoveFriend(token, username);
    setBusyUser(null);
    onNotify(`Removed ${username} from friends.`);
    onRefreshFriends();
    runSearch(query);
  };

  const onlineCount = friends.filter((f) => f.online).length;

  return (
    <div className="space-y-5">
      {/* Search Players */}
      <section className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#00B06F]" />
              <span>Friends & Players Online</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Search players by username, add friends, and jump straight into their game server.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onRefreshFriends();
              runSearch(query);
            }}
            className="w-10 h-10 rounded-xl bg-[#232527] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0"
            aria-label="Refresh Friends"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find players by username..."
            className="w-full h-11 bg-[#111214] border border-white/15 rounded-xl pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00B06F]"
          />
        </div>

        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {searching ? (
            <div className="text-xs text-zinc-400 py-2">Searching online players...</div>
          ) : searchResults.length === 0 ? (
            <div className="text-xs text-zinc-400 py-2">
              No other players found yet. Ask a friend to create an account to connect!
            </div>
          ) : (
            searchResults.map((p) => (
              <div
                key={p.username}
                className="flex items-center justify-between gap-2 bg-[#232527] border border-white/10 rounded-xl px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl border border-white/15 flex items-center justify-center font-extrabold text-xs text-black shrink-0"
                    style={{ backgroundColor: p.avatar?.skinColor || '#F5CD30' }}
                  >
                    {p.username.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 truncate">
                      {p.isOwner && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      <span className="truncate">{p.username}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 truncate">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          p.online ? 'bg-[#00B06F]' : 'bg-zinc-500'
                        }`}
                      />
                      <span className="truncate">
                        {p.currentGameTitle
                          ? `Playing ${p.currentGameTitle}`
                          : p.online
                          ? 'Online in Lobby'
                          : 'Offline'}
                      </span>
                    </div>
                  </div>
                </div>

                {p.relation === 'friend' ? (
                  p.currentGameId ? (
                    <button
                      type="button"
                      onClick={() => onJoinFriend(p)}
                      className="h-9 px-3 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-xs font-bold text-white flex items-center gap-1 shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Join</span>
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-[#00B06F] flex items-center gap-1 px-2 shrink-0">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Friend</span>
                    </span>
                  )
                ) : p.relation === 'incoming' ? (
                  <button
                    type="button"
                    disabled={busyUser === p.username}
                    onClick={() => handleAccept(p.username)}
                    className="h-9 px-3 rounded-xl bg-[#00B06F] text-xs font-bold text-white shrink-0"
                  >
                    Accept
                  </button>
                ) : p.relation === 'outgoing' ? (
                  <span className="text-xs font-semibold text-zinc-400 px-2 shrink-0">
                    Requested
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busyUser === p.username}
                    onClick={() => handleSendRequest(p.username)}
                    className="h-9 px-3 rounded-xl bg-[#111214] hover:bg-white/10 border border-white/15 text-xs font-bold text-white flex items-center gap-1 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#00B06F]" />
                    <span>Add</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <section className="bg-[#191B1D] border border-[#00B06F]/40 rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-white">
            Friend Requests ({incomingRequests.length})
          </h3>
          <div className="space-y-2">
            {incomingRequests.map((req) => (
              <div
                key={req.username}
                className="flex items-center justify-between gap-2 bg-[#232527] rounded-xl px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                    {req.isOwner && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                    <span className="truncate">{req.username}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400">Wants to be your friend</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyUser === req.username}
                    onClick={() => handleAccept(req.username)}
                    className="h-9 px-3 rounded-xl bg-[#00B06F] text-xs font-bold text-white flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyUser === req.username}
                    onClick={() => handleDecline(req.username)}
                    className="w-9 h-9 rounded-xl bg-[#111214] border border-white/10 flex items-center justify-center text-zinc-400 hover:text-white"
                    aria-label={`Decline ${req.username}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Friends List */}
      <section className="bg-[#191B1D] border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">
            My Friends ({friends.length})
          </h3>
          <span className="text-xs font-semibold text-[#00B06F]">
            {onlineCount} Online
          </span>
        </div>

        {friends.length === 0 ? (
          <div className="bg-[#111214] rounded-xl p-5 text-center space-y-1">
            <div className="text-sm font-bold text-white">No friends added yet</div>
            <p className="text-xs text-zinc-400">
              Search a username above and tap Add to play together in real time.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {friends.map((f) => (
              <div
                key={f.username}
                className="flex items-center justify-between gap-3 bg-[#232527] border border-white/10 rounded-2xl p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl border border-white/20 flex items-center justify-center font-extrabold text-xs text-black shrink-0"
                    style={{ backgroundColor: f.avatar?.skinColor || '#F5CD30' }}
                  >
                    {f.username.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                      {f.isOwner && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      <span className="truncate">{f.username}</span>
                    </div>
                    <div className="text-xs text-zinc-400 flex items-center gap-1.5 truncate">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          f.online ? 'bg-[#00B06F]' : 'bg-zinc-500'
                        }`}
                      />
                      {f.currentGameTitle ? (
                        <span className="text-emerald-300 font-medium flex items-center gap-1 truncate">
                          <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {f.currentGameTitle}
                            {f.currentServerName ? ` · ${f.currentServerName}` : ''}
                          </span>
                        </span>
                      ) : (
                        <span>{f.online ? 'Online in BloxCraft' : 'Offline'}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {f.online && f.currentGameId && (
                    <button
                      type="button"
                      onClick={() => onJoinFriend(f)}
                      className="h-10 px-3.5 rounded-xl bg-[#00B06F] hover:bg-[#009c62] text-xs font-bold text-white flex items-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Join</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyUser === f.username}
                    onClick={() => handleRemove(f.username)}
                    aria-label={`Remove ${f.username}`}
                    className="w-10 h-10 rounded-xl bg-[#111214] border border-white/10 flex items-center justify-center text-zinc-400 hover:text-rose-400"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {outgoingRequests.length > 0 && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="text-xs font-semibold text-zinc-400">
              Pending Sent Requests ({outgoingRequests.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {outgoingRequests.map((req) => (
                <div
                  key={req.username}
                  className="bg-[#111214] border border-white/10 rounded-xl px-3 py-1.5 text-xs flex items-center gap-2"
                >
                  <span className="text-zinc-200 font-semibold">{req.username}</span>
                  <button
                    type="button"
                    onClick={() => handleDecline(req.username)}
                    className="text-zinc-400 hover:text-rose-400"
                    aria-label={`Cancel request to ${req.username}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
