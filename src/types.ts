export type GameCategory =
  | 'All'
  | 'Obby'
  | 'Tycoon'
  | 'Town & RP'
  | 'Survival'
  | 'Adventure'
  | 'Sci-Fi'
  | 'Simulator'
  | 'Minigames';

export type WorldTheme =
  | 'sunny_park'
  | 'neon_obby'
  | 'space_station'
  | 'lava_island'
  | 'candy_land'
  | 'cyber_city'
  | 'desert_canyon'
  | 'haunted_manor';

export type PlatformType =
  | 'normal'
  | 'neon'
  | 'moving'
  | 'bounce'
  | 'checkpoint'
  | 'goal'
  | 'hazard';

export interface PlatformDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  type: PlatformType;
  label?: string;
}

export type PropKind = 'tree' | 'lamp' | 'arch' | 'crystal' | 'house' | 'crate' | 'tower';

export interface PropDef {
  x: number;
  y: number;
  z: number;
  kind: PropKind;
  color: string;
  scale: number;
}

export interface CollectibleDef {
  x: number;
  y: number;
  z: number;
}

export interface GameConfig {
  id: string;
  title: string;
  description: string;
  creator: string;
  category: Exclude<GameCategory, 'All'>;
  popularity: 'popular' | 'niche' | 'community';
  rating: number;
  activePlayers: number;
  visits: string;
  thumbnailUrl?: string;
  theme: WorldTheme;
  skyColor: string;
  fogColor: string;
  groundColor: string;
  accentColor: string;
  gravity: number;
  moveSpeed: number;
  jumpPower: number;
  collectibleName: string;
  objectiveText: string;
  platforms: PlatformDef[];
  props: PropDef[];
  collectibles: CollectibleDef[];
}

export interface AvatarConfig {
  skinColor: string;
  shirtColor: string;
  pantsColor: string;
  faceStyle: string;
  hat: string;
  accessory: string;
  trail: string;
}

export type ShopCategory = 'skins' | 'outfits' | 'hats' | 'accessories' | 'faces' | 'trails';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  price: number;
  description: string;
  previewColor: string;
  secondaryColor?: string;
  applyKey: keyof AvatarConfig;
  applyValue: string;
  extraPantsColor?: string;
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  rewardRobux: number;
  target: number;
  metric: 'gamesPlayed' | 'coinsCollected' | 'goalsReached' | 'itemsBought' | 'gamesCreated' | 'chatSent';
}

export interface UserAccount {
  username: string;
  robux: number;
  isOwner: boolean;
  isBanned: boolean;
  ownedItems: string[];
  equipped: AvatarConfig;
  stats: {
    gamesPlayed: number;
    coinsCollected: number;
    goalsReached: number;
    itemsBought: number;
    gamesCreated: number;
    chatSent: number;
  };
  claimedQuests: string[];
  redeemedCodes: string[];
  dailyStreak: number;
  lastDailyClaim: string | null; // YYYY-MM-DD
  friends: string[];
  incomingRequests: string[];
  outgoingRequests: string[];
  createdAt: number;
}

export interface FriendProfile {
  username: string;
  isOwner: boolean;
  avatar: AvatarConfig;
  online: boolean;
  currentGameId?: string;
  currentGameTitle?: string;
  currentRoomId?: string;
  currentServerName?: string;
}

export interface PlayerSearchResult extends FriendProfile {
  relation: 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';
}

export interface FriendInvite {
  id: string;
  fromUsername: string;
  gameId: string;
  gameTitle: string;
  roomId: string;
  serverName: string;
  timestamp: number;
}

export interface OwnerAccountSummary {
  username: string;
  robux: number;
  isOwner: boolean;
  isBanned: boolean;
  ownedItemsCount: number;
}

export interface ServerInfo {
  roomId: string;
  gameId: string;
  name: string;
  kind: 'public' | 'vip' | 'custom';
  host: string;
  playerCount: number;
  maxPlayers: number;
  ping: number;
}

export interface ChatMessage {
  id: string;
  username: string;
  text: string;
  isOwner: boolean;
  timestamp: number;
}

export interface RemotePlayerState {
  socketId: string;
  username: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  animState: 'idle' | 'walk' | 'jump' | 'fall';
  isOwner: boolean;
  avatar: AvatarConfig;
}
