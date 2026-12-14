import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'platform-db.json');

interface AvatarConfig {
  skinColor: string;
  shirtColor: string;
  pantsColor: string;
  faceStyle: string;
  hat: string;
  accessory: string;
  trail: string;
}

interface StoredAccount {
  username: string;
  passwordHash: string;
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
  lastDailyClaim: string | null;
  friends: string[];
  incomingRequests: string[];
  outgoingRequests: string[];
  createdAt: number;
}

interface PlatformDatabase {
  accounts: Record<string, StoredAccount>;
  sessions: Record<string, string>; // token -> lowerUsername
  customGames: unknown[];
  deletedGameIds: string[];
}

const DEFAULT_AVATAR: AvatarConfig = {
  skinColor: '#F5CD30',
  shirtColor: '#0066CC',
  pantsColor: '#2E7D32',
  faceStyle: 'classic_smile',
  hat: 'none',
  accessory: 'none',
  trail: 'none',
};

const SERVER_BONUS_CODES: Record<string, { robux: number; label: string }> = {
  WELCOME100: { robux: 100, label: 'Welcome Starter Pack (+100 R$)' },
  FREEBLOX: { robux: 250, label: 'Free Blox Bonus (+250 R$)' },
  OBBYPRO: { robux: 500, label: 'Obby Pro Gift (+500 R$)' },
};

function loadDatabase(): PlatformDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PlatformDatabase>;
      return {
        accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
        sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
        customGames: Array.isArray(parsed.customGames) ? parsed.customGames : [],
        deletedGameIds: Array.isArray(parsed.deletedGameIds) ? parsed.deletedGameIds : [],
      };
    }
  } catch (err) {
    console.error('Failed to read platform-db.json, starting fresh:', err);
  }
  return {
    accounts: {},
    sessions: {},
    customGames: [],
    deletedGameIds: [],
  };
}

const db: PlatformDatabase = loadDatabase();

function persistDb() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist platform-db.json:', err);
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function sanitizeAccount(acc: StoredAccount) {
  const { passwordHash: _pw, ...publicAcc } = acc;
  return publicAcc;
}

function createAccountRecord(username: string, password: string): StoredAccount {
  return {
    username,
    passwordHash: hashPassword(password),
    robux: 350,
    isOwner: false,
    isBanned: false,
    ownedItems: [
      'skin_classic_yellow',
      'outfit_noob',
      'face_classic_smile',
      'hat_none',
      'acc_none',
      'trail_none',
    ],
    equipped: { ...DEFAULT_AVATAR },
    stats: {
      gamesPlayed: 0,
      coinsCollected: 0,
      goalsReached: 0,
      itemsBought: 0,
      gamesCreated: 0,
      chatSent: 0,
    },
    claimedQuests: [],
    redeemedCodes: [],
    dailyStreak: 0,
    lastDailyClaim: null,
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    createdAt: Date.now(),
  };
}

function getAuthAccount(req: express.Request): StoredAccount | null {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;
  const lowerUser = db.sessions[token];
  if (!lowerUser) return null;
  return db.accounts[lowerUser] ?? null;
}

interface OnlinePresence {
  sockets: Set<string>;
  currentGameId?: string;
  currentGameTitle?: string;
  currentRoomId?: string;
  currentServerName?: string;
}

const presenceMap = new Map<string, OnlinePresence>(); // lowerUsername -> OnlinePresence

function getPresenceForUser(lowerUsername: string) {
  const p = presenceMap.get(lowerUsername);
  if (!p || p.sockets.size === 0) {
    return { online: false };
  }
  return {
    online: true,
    currentGameId: p.currentGameId,
    currentGameTitle: p.currentGameTitle,
    currentRoomId: p.currentRoomId,
    currentServerName: p.currentServerName,
  };
}

function toFriendProfile(acc: StoredAccount) {
  const pres = getPresenceForUser(acc.username.toLowerCase());
  return {
    username: acc.username,
    isOwner: acc.isOwner,
    avatar: acc.equipped,
    online: pres.online,
    currentGameId: pres.currentGameId,
    currentGameTitle: pres.currentGameTitle,
    currentRoomId: pres.currentRoomId,
    currentServerName: pres.currentServerName,
  };
}

interface PlayerState {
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

interface ChatMsg {
  id: string;
  username: string;
  text: string;
  isOwner: boolean;
  timestamp: number;
}

interface ServerRoom {
  roomId: string;
  gameId: string;
  name: string;
  kind: 'public' | 'vip' | 'custom';
  host: string;
  maxPlayers: number;
  players: Map<string, PlayerState>;
  chat: ChatMsg[];
}

const rooms = new Map<string, ServerRoom>();

function getOrCreateRoom(
  roomId: string,
  gameId: string,
  name = 'Server #1',
  kind: 'public' | 'vip' | 'custom' = 'public',
  host = 'BloxCraft',
  maxPlayers = 24
): ServerRoom {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      roomId,
      gameId,
      name,
      kind,
      host,
      maxPlayers,
      players: new Map(),
      chat: [
        {
          id: `sys-${Date.now()}`,
          username: 'BloxCraft',
          text: `Welcome to ${name}! Invite friends or chat with players online.`,
          isOwner: false,
          timestamp: Date.now(),
        },
      ],
    };
    rooms.set(roomId, room);
  }
  return room;
}

function getServersForGame(gameId: string) {
  getOrCreateRoom(`${gameId}::srv1`, gameId, 'Server #1 (Global)', 'public', 'BloxCraft', 24);
  getOrCreateRoom(`${gameId}::srv2`, gameId, 'Server #2 (Fast)', 'public', 'BloxCraft', 24);
  getOrCreateRoom(`${gameId}::vip`, gameId, 'VIP Club Server', 'vip', 'VIP Lounge', 12);

  const list: Array<{
    roomId: string;
    gameId: string;
    name: string;
    kind: 'public' | 'vip' | 'custom';
    host: string;
    playerCount: number;
    maxPlayers: number;
    ping: number;
  }> = [];

  for (const room of rooms.values()) {
    if (room.gameId === gameId) {
      list.push({
        roomId: room.roomId,
        gameId: room.gameId,
        name: room.name,
        kind: room.kind,
        host: room.host,
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
        ping: room.kind === 'vip' ? 28 : 34 + (room.name.length % 19),
      });
    }
  }
  return list;
}

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const studioResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Catchy family-friendly English game title (max 38 chars).',
    },
    description: {
      type: Type.STRING,
      description: 'Exciting 1-2 sentence English game description for players.',
    },
    category: {
      type: Type.STRING,
      description: 'One of: Obby, Tycoon, Town & RP, Survival, Adventure, Sci-Fi, Simulator, Minigames',
    },
    theme: {
      type: Type.STRING,
      description: 'One of: sunny_park, neon_obby, space_station, lava_island, candy_land, cyber_city, desert_canyon, haunted_manor',
    },
    skyColor: { type: Type.STRING, description: 'Hex sky color like #5CB8FF' },
    fogColor: { type: Type.STRING, description: 'Hex fog color matching sky horizon' },
    groundColor: { type: Type.STRING, description: 'Hex ground color like #4CAF50' },
    accentColor: { type: Type.STRING, description: 'Hex primary accent color like #00B06F' },
    gravity: { type: Type.NUMBER, description: 'Gravity between 14 and 28 (22 is standard)' },
    moveSpeed: { type: Type.NUMBER, description: 'Player walk speed between 8 and 16 (11 is standard)' },
    jumpPower: { type: Type.NUMBER, description: 'Jump impulse between 9 and 15 (11.5 is standard)' },
    collectibleName: { type: Type.STRING, description: 'English collectible item name like Star Coins or Sky Gems' },
    objectiveText: { type: Type.STRING, description: 'Short clear English goal instruction for the player HUD' },
    platforms: {
      type: Type.ARRAY,
      description: '8 to 16 3D platforms forming a playable course or arena starting near (0,0,0).',
      items: {
        type: Type.OBJECT,
        properties: {
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          z: { type: Type.NUMBER },
          w: { type: Type.NUMBER },
          h: { type: Type.NUMBER },
          d: { type: Type.NUMBER },
          color: { type: Type.STRING },
          type: {
            type: Type.STRING,
            description: 'One of: normal, neon, moving, bounce, checkpoint, goal, hazard',
          },
          label: { type: Type.STRING },
        },
        required: ['x', 'y', 'z', 'w', 'h', 'd', 'color', 'type'],
      },
    },
    props: {
      type: Type.ARRAY,
      description: '6 to 12 decorative 3D Roblox-style props placed on ground or platforms.',
      items: {
        type: Type.OBJECT,
        properties: {
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          z: { type: Type.NUMBER },
          kind: {
            type: Type.STRING,
            description: 'One of: tree, lamp, arch, crystal, house, crate, tower',
          },
          color: { type: Type.STRING },
          scale: { type: Type.NUMBER },
        },
        required: ['x', 'y', 'z', 'kind', 'color', 'scale'],
      },
    },
    collectibles: {
      type: Type.ARRAY,
      description: '6 to 12 collectible spawn positions placed above platforms or around the map.',
      items: {
        type: Type.OBJECT,
        properties: {
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          z: { type: Type.NUMBER },
        },
        required: ['x', 'y', 'z'],
      },
    },
  },
  required: [
    'title',
    'description',
    'category',
    'theme',
    'skyColor',
    'fogColor',
    'groundColor',
    'accentColor',
    'gravity',
    'moveSpeed',
    'jumpPower',
    'collectibleName',
    'objectiveText',
    'platforms',
    'props',
    'collectibles',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (_req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
    transports: ['websocket', 'polling'],
  });

  function notifyFriendsOfUser(lowerUsername: string) {
    const acc = db.accounts[lowerUsername];
    if (!acc) return;
    for (const friendLower of acc.friends) {
      io.to(`user:${friendLower}`).emit('friends:updated');
    }
    io.to(`user:${lowerUsername}`).emit('friends:updated');
  }

  // ==================== AUTH & ACCOUNT ROUTES ====================
  app.post('/api/auth/signup', (req, res) => {
    const rawUser = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (rawUser.length < 3 || rawUser.length > 20) {
      res.status(400).json({ error: 'Username must be 3 to 20 characters.' });
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(rawUser)) {
      res.status(400).json({ error: 'Username may only use letters, numbers, and underscores.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }

    const lower = rawUser.toLowerCase();
    if (db.accounts[lower]) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const account = createAccountRecord(rawUser, password);
    db.accounts[lower] = account;
    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = lower;
    persistDb();

    res.json({ token, account: sanitizeAccount(account) });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawUser = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const lower = rawUser.toLowerCase();
    const account = db.accounts[lower];

    if (!account) {
      res.status(404).json({ error: 'Account not found. Please check your username or sign up.' });
      return;
    }
    if (!verifyPassword(password, account.passwordHash)) {
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = lower;
    persistDb();

    res.json({ token, account: sanitizeAccount(account) });
  });

  app.get('/api/auth/me', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return;
    }
    res.json({ account: sanitizeAccount(account) });
  });

  app.post('/api/account/sync', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (account.isBanned) {
      res.status(403).json({ error: 'Account is suspended.' });
      return;
    }

    const body = req.body || {};
    if (typeof body.robux === 'number' && Number.isFinite(body.robux) && body.robux >= 0) {
      account.robux = Math.floor(body.robux);
    }
    if (Array.isArray(body.ownedItems)) {
      account.ownedItems = body.ownedItems.map((x: unknown) => String(x)).slice(0, 200);
    }
    if (body.equipped && typeof body.equipped === 'object') {
      account.equipped = {
        skinColor: String(body.equipped.skinColor || account.equipped.skinColor),
        shirtColor: String(body.equipped.shirtColor || account.equipped.shirtColor),
        pantsColor: String(body.equipped.pantsColor || account.equipped.pantsColor),
        faceStyle: String(body.equipped.faceStyle || account.equipped.faceStyle),
        hat: String(body.equipped.hat || account.equipped.hat),
        accessory: String(body.equipped.accessory || account.equipped.accessory),
        trail: String(body.equipped.trail || account.equipped.trail),
      };
    }
    if (body.stats && typeof body.stats === 'object') {
      account.stats = {
        gamesPlayed: Number(body.stats.gamesPlayed) || 0,
        coinsCollected: Number(body.stats.coinsCollected) || 0,
        goalsReached: Number(body.stats.goalsReached) || 0,
        itemsBought: Number(body.stats.itemsBought) || 0,
        gamesCreated: Number(body.stats.gamesCreated) || 0,
        chatSent: Number(body.stats.chatSent) || 0,
      };
    }
    if (Array.isArray(body.claimedQuests)) {
      account.claimedQuests = body.claimedQuests.map((x: unknown) => String(x));
    }
    if (typeof body.dailyStreak === 'number') {
      account.dailyStreak = Math.max(0, Math.floor(body.dailyStreak));
    }
    if (body.lastDailyClaim === null || typeof body.lastDailyClaim === 'string') {
      account.lastDailyClaim = body.lastDailyClaim;
    }

    persistDb();
    res.json({ account: sanitizeAccount(account) });
  });

  app.post('/api/redeem', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Please log in first.' });
      return;
    }
    const rawCode = String(req.body?.code || '').trim();
    const norm = rawCode.toLowerCase();
    if (!norm) {
      res.status(400).json({ error: 'Enter a code first.' });
      return;
    }

    if (norm === 'eissahamasa333') {
      account.isOwner = true;
      persistDb();
      res.json({
        ok: true,
        unlockOwner: true,
        message: 'OWNER Rank Unlocked! Crown badge & Owner Control Panel active.',
        account: sanitizeAccount(account),
      });
      return;
    }

    const upper = rawCode.toUpperCase();
    const bonus = SERVER_BONUS_CODES[upper];
    if (!bonus) {
      res.status(400).json({ error: 'Invalid code. Try WELCOME100, FREEBLOX, or OBBYPRO.' });
      return;
    }
    if (account.redeemedCodes.includes(upper)) {
      res.status(400).json({ error: 'You already redeemed this code on this account.' });
      return;
    }

    account.robux += bonus.robux;
    account.redeemedCodes.push(upper);
    persistDb();

    res.json({
      ok: true,
      robux: bonus.robux,
      message: bonus.label,
      account: sanitizeAccount(account),
    });
  });

  // ==================== FRIENDS & PLAYER SEARCH ====================
  app.get('/api/players/search', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const selfLower = account.username.toLowerCase();

    const results = Object.values(db.accounts)
      .filter((a) => {
        const l = a.username.toLowerCase();
        if (l === selfLower) return false;
        if (a.isBanned) return false;
        return !q || l.includes(q);
      })
      .slice(0, 20)
      .map((a) => {
        const l = a.username.toLowerCase();
        let relation: 'friend' | 'incoming' | 'outgoing' | 'none' = 'none';
        if (account.friends.includes(l)) relation = 'friend';
        else if (account.incomingRequests.includes(l)) relation = 'incoming';
        else if (account.outgoingRequests.includes(l)) relation = 'outgoing';
        return {
          ...toFriendProfile(a),
          relation,
        };
      });

    res.json({ players: results });
  });

  app.get('/api/friends', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const friends = account.friends
      .map((l) => db.accounts[l])
      .filter((a): a is StoredAccount => Boolean(a && !a.isBanned))
      .map(toFriendProfile);

    const incomingRequests = account.incomingRequests
      .map((l) => db.accounts[l])
      .filter((a): a is StoredAccount => Boolean(a && !a.isBanned))
      .map(toFriendProfile);

    const outgoingRequests = account.outgoingRequests
      .map((l) => db.accounts[l])
      .filter((a): a is StoredAccount => Boolean(a && !a.isBanned))
      .map(toFriendProfile);

    res.json({ friends, incomingRequests, outgoingRequests });
  });

  app.post('/api/friends/request', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetName = String(req.body?.targetUsername || '').trim();
    const targetLower = targetName.toLowerCase();
    const selfLower = account.username.toLowerCase();

    if (!targetLower || targetLower === selfLower) {
      res.status(400).json({ error: 'Invalid player username.' });
      return;
    }
    const target = db.accounts[targetLower];
    if (!target || target.isBanned) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (account.friends.includes(targetLower)) {
      res.json({ ok: true, message: `You are already friends with ${target.username}.` });
      return;
    }

    // Mutual request auto-accepts!
    if (account.incomingRequests.includes(targetLower)) {
      account.incomingRequests = account.incomingRequests.filter((u) => u !== targetLower);
      target.outgoingRequests = target.outgoingRequests.filter((u) => u !== selfLower);
      if (!account.friends.includes(targetLower)) account.friends.push(targetLower);
      if (!target.friends.includes(selfLower)) target.friends.push(selfLower);
      persistDb();
      io.to(`user:${selfLower}`).emit('friends:updated');
      io.to(`user:${targetLower}`).emit('friends:updated');
      res.json({ ok: true, accepted: true, message: `You and ${target.username} are now friends!` });
      return;
    }

    if (!account.outgoingRequests.includes(targetLower)) {
      account.outgoingRequests.push(targetLower);
    }
    if (!target.incomingRequests.includes(selfLower)) {
      target.incomingRequests.push(selfLower);
    }
    persistDb();
    io.to(`user:${selfLower}`).emit('friends:updated');
    io.to(`user:${targetLower}`).emit('friends:updated');
    io.to(`user:${targetLower}`).emit('friend:request_received', { fromUsername: account.username });

    res.json({ ok: true, message: `Friend request sent to ${target.username}!` });
  });

  app.post('/api/friends/accept', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetLower = String(req.body?.targetUsername || '').trim().toLowerCase();
    const selfLower = account.username.toLowerCase();
    const target = db.accounts[targetLower];
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    account.incomingRequests = account.incomingRequests.filter((u) => u !== targetLower);
    target.outgoingRequests = target.outgoingRequests.filter((u) => u !== selfLower);
    if (!account.friends.includes(targetLower)) account.friends.push(targetLower);
    if (!target.friends.includes(selfLower)) target.friends.push(selfLower);

    persistDb();
    io.to(`user:${selfLower}`).emit('friends:updated');
    io.to(`user:${targetLower}`).emit('friends:updated');
    res.json({ ok: true, message: `Accepted ${target.username}'s friend request!` });
  });

  app.post('/api/friends/decline', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetLower = String(req.body?.targetUsername || '').trim().toLowerCase();
    const selfLower = account.username.toLowerCase();
    const target = db.accounts[targetLower];

    account.incomingRequests = account.incomingRequests.filter((u) => u !== targetLower);
    account.outgoingRequests = account.outgoingRequests.filter((u) => u !== targetLower);
    if (target) {
      target.outgoingRequests = target.outgoingRequests.filter((u) => u !== selfLower);
      target.incomingRequests = target.incomingRequests.filter((u) => u !== selfLower);
    }

    persistDb();
    io.to(`user:${selfLower}`).emit('friends:updated');
    if (target) io.to(`user:${targetLower}`).emit('friends:updated');
    res.json({ ok: true });
  });

  app.post('/api/friends/remove', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetLower = String(req.body?.targetUsername || '').trim().toLowerCase();
    const selfLower = account.username.toLowerCase();
    const target = db.accounts[targetLower];

    account.friends = account.friends.filter((u) => u !== targetLower);
    if (target) {
      target.friends = target.friends.filter((u) => u !== selfLower);
    }

    persistDb();
    io.to(`user:${selfLower}`).emit('friends:updated');
    if (target) io.to(`user:${targetLower}`).emit('friends:updated');
    res.json({ ok: true });
  });

  // ==================== SHARED CATALOG & OWNER ROUTES ====================
  app.get('/api/games', (_req, res) => {
    res.json({
      customGames: db.customGames,
      deletedGameIds: db.deletedGameIds,
    });
  });

  app.post('/api/games', (req, res) => {
    const account = getAuthAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Please log in to publish games.' });
      return;
    }
    if (account.isBanned) {
      res.status(403).json({ error: 'Account is suspended.' });
      return;
    }
    const game = req.body?.game;
    if (!game || typeof game !== 'object' || !game.id || !game.title) {
      res.status(400).json({ error: 'Invalid game blueprint.' });
      return;
    }
    game.creator = account.username;
    db.customGames = [game, ...db.customGames.filter((g: unknown) => (g as { id?: string }).id !== game.id)];
    account.stats.gamesCreated += 1;
    persistDb();
    io.emit('games:updated', { customGames: db.customGames, deletedGameIds: db.deletedGameIds });
    res.json({ ok: true, game, account: sanitizeAccount(account) });
  });

  app.get('/api/owner/accounts', (req, res) => {
    const account = getAuthAccount(req);
    if (!account || !account.isOwner) {
      res.status(403).json({ error: 'Owner permission required.' });
      return;
    }
    const list = Object.values(db.accounts).map((a) => ({
      username: a.username,
      robux: a.robux,
      isOwner: a.isOwner,
      isBanned: a.isBanned,
      ownedItemsCount: a.ownedItems.length,
    }));
    res.json({ accounts: list });
  });

  app.post('/api/owner/robux', (req, res) => {
    const caller = getAuthAccount(req);
    if (!caller || !caller.isOwner) {
      res.status(403).json({ error: 'Owner permission required.' });
      return;
    }
    const targetLower = String(req.body?.targetUsername || '').trim().toLowerCase();
    const amount = Math.max(1, Math.floor(Number(req.body?.amount) || 0));
    const target = db.accounts[targetLower];
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    target.robux += amount;
    persistDb();
    io.to(`user:${targetLower}`).emit('account:updated', sanitizeAccount(target));
    res.json({ ok: true, target: sanitizeAccount(target) });
  });

  app.post('/api/owner/ban', (req, res) => {
    const caller = getAuthAccount(req);
    if (!caller || !caller.isOwner) {
      res.status(403).json({ error: 'Owner permission required.' });
      return;
    }
    const targetLower = String(req.body?.targetUsername || '').trim().toLowerCase();
    if (targetLower === caller.username.toLowerCase()) {
      res.status(400).json({ error: 'You cannot ban yourself.' });
      return;
    }
    const target = db.accounts[targetLower];
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    target.isBanned = !target.isBanned;
    persistDb();
    io.to(`user:${targetLower}`).emit('account:updated', sanitizeAccount(target));
    res.json({ ok: true, target: sanitizeAccount(target) });
  });

  app.post('/api/owner/delete-game', (req, res) => {
    const caller = getAuthAccount(req);
    if (!caller || !caller.isOwner) {
      res.status(403).json({ error: 'Owner permission required.' });
      return;
    }
    const gameId = String(req.body?.gameId || '').trim();
    if (!gameId) {
      res.status(400).json({ error: 'Missing gameId.' });
      return;
    }
    db.customGames = db.customGames.filter((g: unknown) => (g as { id?: string }).id !== gameId);
    if (!db.deletedGameIds.includes(gameId)) {
      db.deletedGameIds.push(gameId);
    }
    persistDb();
    io.emit('games:updated', { customGames: db.customGames, deletedGameIds: db.deletedGameIds });
    res.json({ ok: true });
  });

  // ==================== SERVER BROWSER ROUTES ====================
  app.get('/api/servers/:gameId', (req, res) => {
    const gameId = String(req.params.gameId || '').slice(0, 64);
    if (!gameId) {
      res.status(400).json({ error: 'Missing gameId' });
      return;
    }
    res.json({ servers: getServersForGame(gameId) });
  });

  app.post('/api/servers/create', (req, res) => {
    const { gameId, name, host, kind } = req.body || {};
    if (!gameId || typeof gameId !== 'string') {
      res.status(400).json({ error: 'Missing gameId' });
      return;
    }
    const cleanName = String(name || 'Custom Server').trim().slice(0, 32) || 'Custom Server';
    const cleanHost = String(host || 'Player').trim().slice(0, 24) || 'Player';
    const roomKind = kind === 'vip' ? 'vip' : 'custom';
    const roomId = `${gameId}::custom-${Date.now().toString(36)}`;
    const room = getOrCreateRoom(roomId, gameId, cleanName, roomKind, cleanHost, 16);
    io.emit('servers:updated', { gameId, servers: getServersForGame(gameId) });
    res.json({
      server: {
        roomId: room.roomId,
        gameId: room.gameId,
        name: room.name,
        kind: room.kind,
        host: room.host,
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
        ping: 24,
      },
    });
  });

  // ==================== AI GAME STUDIO ROUTE ====================
  app.post('/api/studio/generate', async (req, res) => {
    if (!aiClient) {
      res.status(503).json({
        error: 'Gemini AI key is not configured on the server. Set GEMINI_API_KEY in Secrets to enable AI generation.',
      });
      return;
    }

    const { prompt, currentConfig } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Please describe the game or tweak you want to build.' });
      return;
    }

    try {
      const systemInstruction = [
        'You are the BloxCraft AI Game Studio Architect.',
        'The user may write their prompt in English OR Arabic (or mixed). Understand both fluently.',
        'ALWAYS output 100% family-friendly, safe, positive ENGLISH text for title, description, category, collectibleName, objectiveText, and platform labels.',
        'Design a fun, playable 3D Roblox-style level layout in coordinates centered around spawn (x: 0, y: 1, z: 0).',
        'Include a large starting spawn platform around (0, -0.5, 0) with width >= 10 and depth >= 10 so the player starts safely.',
        'Place sequential platforms with reachable jump gaps (3 to 6 units apart, height steps <= 2.5 units) leading to a "goal" platform.',
        'Keep coordinates within x: [-45, 45], y: [-2, 30], z: [-90, 45].',
        'If currentConfig JSON is provided, modify/evolve it according to the user follow-up tweak while keeping everything playable and cohesive.',
      ].join(' ');

      const userContents = currentConfig
        ? `Current game config JSON:\n${JSON.stringify(currentConfig)}\n\nUser follow-up tweak request: ${prompt.trim()}`
        : `Create a brand new Roblox-style 3D game from this idea: ${prompt.trim()}`;

      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userContents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: studioResponseSchema,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty blueprint. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ config: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate game with AI.';
      console.error('AI Studio generation error:', err);
      res.status(500).json({ error: message });
    }
  });

  // ==================== SOCKET.IO REAL-TIME MULTIPLAYER & PRESENCE ====================
  io.on('connection', (socket) => {
    let currentRoomId: string | null = null;
    let identifiedLowerUser: string | null = null;

    socket.on('presence:identify', (payload: { token?: string }) => {
      const token = String(payload?.token || '').trim();
      const lower = db.sessions[token];
      if (!lower || !db.accounts[lower]) return;

      if (identifiedLowerUser && identifiedLowerUser !== lower) {
        socket.leave(`user:${identifiedLowerUser}`);
        const oldP = presenceMap.get(identifiedLowerUser);
        if (oldP) {
          oldP.sockets.delete(socket.id);
          if (oldP.sockets.size === 0) presenceMap.delete(identifiedLowerUser);
        }
        notifyFriendsOfUser(identifiedLowerUser);
      }

      identifiedLowerUser = lower;
      socket.join(`user:${lower}`);

      let p = presenceMap.get(lower);
      if (!p) {
        p = { sockets: new Set() };
        presenceMap.set(lower, p);
      }
      p.sockets.add(socket.id);
      notifyFriendsOfUser(lower);
    });

    socket.on('friend:invite', (payload: {
      targetUsername: string;
      gameId: string;
      gameTitle: string;
      roomId: string;
      serverName: string;
    }) => {
      if (!identifiedLowerUser) return;
      const sender = db.accounts[identifiedLowerUser];
      const targetLower = String(payload?.targetUsername || '').trim().toLowerCase();
      if (!sender || !targetLower || !sender.friends.includes(targetLower)) return;

      io.to(`user:${targetLower}`).emit('friend:invited', {
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromUsername: sender.username,
        gameId: String(payload.gameId || ''),
        gameTitle: String(payload.gameTitle || ''),
        roomId: String(payload.roomId || ''),
        serverName: String(payload.serverName || 'Server #1'),
        timestamp: Date.now(),
      });
    });

    socket.on('room:join', (payload: {
      roomId: string;
      gameId: string;
      gameTitle?: string;
      serverName?: string;
      player: Omit<PlayerState, 'socketId'>;
    }) => {
      try {
        if (!payload?.roomId || !payload?.gameId || !payload?.player) return;

        if (currentRoomId && rooms.has(currentRoomId)) {
          const prev = rooms.get(currentRoomId)!;
          prev.players.delete(socket.id);
          socket.leave(currentRoomId);
          socket.to(currentRoomId).emit('player:left', { socketId: socket.id });
          io.emit('servers:updated', { gameId: prev.gameId, servers: getServersForGame(prev.gameId) });
        }

        const room = getOrCreateRoom(
          payload.roomId,
          payload.gameId,
          payload.serverName || 'Server #1'
        );

        const state: PlayerState = {
          socketId: socket.id,
          username: String(payload.player.username || 'Player').slice(0, 24),
          x: Number(payload.player.x) || 0,
          y: Number(payload.player.y) || 1,
          z: Number(payload.player.z) || 0,
          rotY: Number(payload.player.rotY) || 0,
          animState: payload.player.animState || 'idle',
          isOwner: Boolean(payload.player.isOwner),
          avatar: payload.player.avatar,
        };

        room.players.set(socket.id, state);
        currentRoomId = room.roomId;
        socket.join(room.roomId);

        if (identifiedLowerUser) {
          const pres = presenceMap.get(identifiedLowerUser);
          if (pres) {
            pres.currentGameId = payload.gameId;
            pres.currentGameTitle = payload.gameTitle || payload.gameId;
            pres.currentRoomId = room.roomId;
            pres.currentServerName = room.name;
            notifyFriendsOfUser(identifiedLowerUser);
          }
        }

        const playersList = Array.from(room.players.values());
        socket.emit('room:state', {
          roomId: room.roomId,
          selfId: socket.id,
          players: playersList,
          chat: room.chat.slice(-25),
        });

        socket.to(room.roomId).emit('player:joined', state);
        io.emit('servers:updated', { gameId: room.gameId, servers: getServersForGame(room.gameId) });
      } catch (e) {
        console.error('room:join error', e);
      }
    });

    socket.on('player:move', (payload: {
      x: number;
      y: number;
      z: number;
      rotY: number;
      animState: 'idle' | 'walk' | 'jump' | 'fall';
    }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const p = room.players.get(socket.id);
      if (!p) return;

      p.x = Number(payload.x) || 0;
      p.y = Number(payload.y) || 0;
      p.z = Number(payload.z) || 0;
      p.rotY = Number(payload.rotY) || 0;
      p.animState = payload.animState || 'idle';

      socket.to(currentRoomId).emit('player:moved', {
        socketId: socket.id,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.rotY,
        animState: p.animState,
      });
    });

    socket.on('chat:send', (payload: { text: string }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const p = room.players.get(socket.id);
      if (!p) return;

      const text = String(payload?.text || '').trim().slice(0, 140);
      if (!text) return;

      const msg: ChatMsg = {
        id: `${socket.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        username: p.username,
        text,
        isOwner: p.isOwner,
        timestamp: Date.now(),
      };
      room.chat.push(msg);
      if (room.chat.length > 40) room.chat.shift();

      io.to(currentRoomId).emit('chat:message', msg);
    });

    const leaveRoomCleanup = () => {
      if (currentRoomId) {
        const room = rooms.get(currentRoomId);
        if (room) {
          room.players.delete(socket.id);
          socket.leave(currentRoomId);
          socket.to(currentRoomId).emit('player:left', { socketId: socket.id });
          io.emit('servers:updated', { gameId: room.gameId, servers: getServersForGame(room.gameId) });
        }
        currentRoomId = null;
      }
      if (identifiedLowerUser) {
        const pres = presenceMap.get(identifiedLowerUser);
        if (pres) {
          pres.currentGameId = undefined;
          pres.currentGameTitle = undefined;
          pres.currentRoomId = undefined;
          pres.currentServerName = undefined;
          notifyFriendsOfUser(identifiedLowerUser);
        }
      }
    };

    socket.on('room:leave', leaveRoomCleanup);

    socket.on('disconnect', () => {
      leaveRoomCleanup();
      if (identifiedLowerUser) {
        const pres = presenceMap.get(identifiedLowerUser);
        if (pres) {
          pres.sockets.delete(socket.id);
          if (pres.sockets.size === 0) {
            presenceMap.delete(identifiedLowerUser);
          }
        }
        notifyFriendsOfUser(identifiedLowerUser);
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BloxCraft server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
