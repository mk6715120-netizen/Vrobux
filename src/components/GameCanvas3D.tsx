import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { io, Socket } from 'socket.io-client';
import {
  ChevronUp,
  Crosshair,
  LogOut,
  Menu,
  MessageSquare,
  RotateCcw,
  Send,
  Settings,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AvatarConfig,
  ChatMessage,
  FriendProfile,
  GameConfig,
  RemotePlayerState,
  ServerInfo,
} from '../types';
import { animateRobloxRig, createRobloxRig, RobloxRig } from '../three/robloxAvatar';
import { buildRobloxWorld, detectSoftwareWebGL } from '../three/worldBuilder';
import { API_BASE_URL } from '../utils/api';

interface GameCanvas3DProps {
  game: GameConfig;
  server: ServerInfo;
  token: string | null;
  username: string;
  isOwner: boolean;
  avatar: AvatarConfig;
  friends: FriendProfile[];
  onExit: () => void;
  onCollectReward: (robuxDelta: number) => void;
  onGoalReached: () => void;
  onChatSent: () => void;
}

interface TrailParticle {
  mesh: THREE.Mesh;
  life: number;
}

function playTone(freq: number, dur = 0.09, type: OscillatorType = 'sine', enabled = true) {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
    setTimeout(() => ctx.close(), Math.ceil(dur * 1000) + 60);
  } catch {
    // ignore audio block
  }
}

export default function GameCanvas3D({
  game,
  server,
  token,
  username,
  isOwner,
  avatar,
  friends,
  onExit,
  onCollectReward,
  onGoalReached,
  onChatSent,
}: GameCanvas3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Mobile input state refs (never trigger React re-renders per frame)
  const joyInputRef = useRef({ x: 0, y: 0 });
  const jumpPressedRef = useRef(false);
  const sprintRef = useRef(false);
  const shiftLockRef = useRef(false);
  const camOrbitRef = useRef({ yaw: 0, pitch: 0.42, distance: 10.5 });
  const soundEnabledRef = useRef(true);
  const sensitivityRef = useRef(1.0);
  const resetSignalRef = useRef(false);

  // Latest callbacks in refs
  const onCollectRef = useRef(onCollectReward);
  onCollectRef.current = onCollectReward;
  const onGoalRef = useRef(onGoalReached);
  onGoalRef.current = onGoalReached;

  // UI state
  const [shiftLock, setShiftLock] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<'players' | 'invite' | 'settings'>('players');
  const [invitedUsers, setInvitedUsers] = useState<Record<string, boolean>>({});
  const [chatOpen, setChatOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [playerList, setPlayerList] = useState<Array<{ id: string; username: string; isOwner: boolean; score: number }>>([]);
  const [collectedCount, setCollectedCount] = useState(0);
  const [totalCollectibles, setTotalCollectibles] = useState(game.collectibles.length);
  const [toast, setToast] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sensitivity, setSensitivity] = useState(1.0);
  const [connectionLabel, setConnectionLabel] = useState<'Connecting...' | 'Online' | 'Reconnecting...'>('Connecting...');
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const socketRef = useRef<Socket | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const joyCenterRef = useRef({ x: 0, y: 0 });
  const camTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);

  useEffect(() => {
    shiftLockRef.current = shiftLock;
    sprintRef.current = shiftLock;
  }, [shiftLock]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const world = buildRobloxWorld(scene, game, renderer, isSoftwareGl);
    setTotalCollectibles(world.collectibles.length);

    const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 450);

    // Local Player Rig
    const playerRig = createRobloxRig(avatar, username, isOwner);
    const spawnPos = { x: 0, y: 1.5, z: 0 };
    let checkpoint = { ...spawnPos };
    const playerState = {
      x: spawnPos.x,
      y: spawnPos.y,
      z: spawnPos.z,
      vx: 0,
      vy: 0,
      vz: 0,
      rotY: Math.PI,
      grounded: false,
      animState: 'idle' as 'idle' | 'walk' | 'jump' | 'fall',
      goalClaimed: false,
      score: 0,
    };
    playerRig.root.position.set(playerState.x, playerState.y, playerState.z);
    scene.add(playerRig.root);

    // Trail particles pool
    const trailParticles: TrailParticle[] = [];
    let trailTimer = 0;
    const trailColors =
      avatar.trail === 'emerald'
        ? [0x00b06f, 0x34d399]
        : avatar.trail === 'gold'
        ? [0xfacc15, 0xf59e0b]
        : [0xef4444, 0xf59e0b, 0x22c55e, 0x38bdf8, 0xa855f7];

    // Remote Players Map
    const remoteMap = new Map<string, { state: RemotePlayerState; rig: RobloxRig }>();

    const syncLeaderboard = () => {
      const list: Array<{ id: string; username: string; isOwner: boolean; score: number }> = [
        { id: 'self', username, isOwner, score: playerState.score },
      ];
      for (const [id, r] of remoteMap.entries()) {
        list.push({ id, username: r.state.username, isOwner: r.state.isOwner, score: 15 });
      }
      list.sort((a, b) => b.score - a.score);
      setPlayerList(list);
    };
    syncLeaderboard();

    // Socket.io real-time multiplayer connection
    const socket = API_BASE_URL
      ? io(API_BASE_URL, {
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 8,
          timeout: 5000,
        })
      : io({
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 8,
          timeout: 5000,
        });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionLabel('Online');
      if (token) {
        socket.emit('presence:identify', { token });
      }
      socket.emit('room:join', {
        roomId: server.roomId,
        gameId: game.id,
        gameTitle: game.title,
        serverName: server.name,
        player: {
          username,
          x: playerState.x,
          y: playerState.y,
          z: playerState.z,
          rotY: playerState.rotY,
          animState: 'idle',
          isOwner,
          avatar,
        },
      });
    });

    socket.on('connect_error', () => {
      setConnectionLabel('Reconnecting...');
    });

    socket.on('disconnect', () => {
      setConnectionLabel('Reconnecting...');
    });

    socket.on('room:state', (data: { selfId: string; players: RemotePlayerState[]; chat: ChatMessage[] }) => {
      setMessages(data.chat || []);
      for (const p of data.players || []) {
        if (p.socketId === data.selfId || p.socketId === socket.id) continue;
        if (!remoteMap.has(p.socketId)) {
          const rig = createRobloxRig(p.avatar, p.username, p.isOwner);
          rig.root.position.set(p.x, p.y, p.z);
          scene.add(rig.root);
          remoteMap.set(p.socketId, { state: p, rig });
        }
      }
      syncLeaderboard();
    });

    socket.on('player:joined', (p: RemotePlayerState) => {
      if (p.socketId === socket.id || remoteMap.has(p.socketId)) return;
      const rig = createRobloxRig(p.avatar, p.username, p.isOwner);
      rig.root.position.set(p.x, p.y, p.z);
      scene.add(rig.root);
      remoteMap.set(p.socketId, { state: p, rig });
      syncLeaderboard();
      showToast(`${p.username} joined the server!`);
    });

    socket.on('player:moved', (p: { socketId: string; x: number; y: number; z: number; rotY: number; animState: 'idle' | 'walk' | 'jump' | 'fall' }) => {
      const entry = remoteMap.get(p.socketId);
      if (!entry) return;
      entry.state.x = p.x;
      entry.state.y = p.y;
      entry.state.z = p.z;
      entry.state.rotY = p.rotY;
      entry.state.animState = p.animState;
    });

    socket.on('player:left', ({ socketId }: { socketId: string }) => {
      const entry = remoteMap.get(socketId);
      if (entry) {
        scene.remove(entry.rig.root);
        entry.rig.dispose();
        remoteMap.delete(socketId);
        syncLeaderboard();
      }
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      setMessages((prev) => [...prev.slice(-30), msg]);
    });

    // Resize listener
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Pre-allocated vectors for GC-free loop
    const _camTarget = new THREE.Vector3();
    const _desiredCamPos = new THREE.Vector3();
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let netTimer = 0;
    let coinsGot = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Update moving platforms
      for (const lp of world.platforms) {
        if (lp.def.type === 'moving') {
          const prevX = lp.currentX;
          lp.currentX = lp.baseX + Math.sin(elapsed * 1.3 + lp.phase) * 3.5;
          lp.deltaX = lp.currentX - prevX;
          lp.mesh.position.x = lp.currentX;
        }
      }

      // Animate clouds & trophy
      world.clouds.rotation.y += dt * 0.015;
      if (world.goalTrophy) {
        world.goalTrophy.rotation.y += dt * 1.4;
      }

      // Reset character request from menu
      if (resetSignalRef.current) {
        resetSignalRef.current = false;
        playerState.x = checkpoint.x;
        playerState.y = checkpoint.y + 1;
        playerState.z = checkpoint.z;
        playerState.vx = 0;
        playerState.vy = 0;
        playerState.vz = 0;
        showToast('Character respawned!');
      }

      // Movement from virtual thumbstick (camera-relative)
      const jx = joyInputRef.current.x;
      const jy = joyInputRef.current.y;
      const mag = Math.min(1, Math.hypot(jx, jy));
      const speedMult = sprintRef.current ? 1.4 : 1.0;
      const moveSpeed = game.moveSpeed * speedMult;

      if (mag > 0.08) {
        const yaw = camOrbitRef.current.yaw;
        const forwardX = -Math.sin(yaw);
        const forwardZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);

        const dirX = rightX * jx + forwardX * -jy;
        const dirZ = rightZ * jx + forwardZ * -jy;
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len;
        const nz = dirZ / len;

        playerState.vx = nx * moveSpeed * mag;
        playerState.vz = nz * moveSpeed * mag;

        if (!shiftLockRef.current) {
          const targetRot = Math.atan2(nx, nz);
          let diff = targetRot - playerState.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerState.rotY += diff * Math.min(1, dt * 12);
        }
      } else {
        playerState.vx *= Math.exp(-14 * dt);
        playerState.vz *= Math.exp(-14 * dt);
      }

      if (shiftLockRef.current) {
        playerState.rotY = camOrbitRef.current.yaw + Math.PI;
      }

      // Jump
      if (jumpPressedRef.current && playerState.grounded) {
        playerState.vy = game.jumpPower;
        playerState.grounded = false;
        playTone(440, 0.08, 'triangle', soundEnabledRef.current);
      }
      jumpPressedRef.current = false;

      // Apply gravity
      playerState.vy -= game.gravity * dt;

      const prevY = playerState.y;
      playerState.x += playerState.vx * dt;
      playerState.y += playerState.vy * dt;
      playerState.z += playerState.vz * dt;

      // Platform collision resolution (AABB top landing + side push-out)
      playerState.grounded = false;
      const playerRadius = 0.55;

      for (const lp of world.platforms) {
        const halfW = lp.def.w / 2 + playerRadius;
        const halfD = lp.def.d / 2 + playerRadius;
        const topY = lp.currentY + lp.def.h / 2;
        const bottomY = lp.currentY - lp.def.h / 2;

        const inXZ =
          Math.abs(playerState.x - lp.currentX) <= halfW &&
          Math.abs(playerState.z - lp.currentZ) <= halfD;

        if (inXZ && prevY >= topY - 0.35 && playerState.y <= topY && playerState.vy <= 0) {
          if (lp.def.type === 'hazard') {
            // Hazard lava/laser respawns player to checkpoint
            playerState.x = checkpoint.x;
            playerState.y = checkpoint.y + 1.2;
            playerState.z = checkpoint.z;
            playerState.vx = 0;
            playerState.vy = 0;
            playerState.vz = 0;
            playTone(180, 0.16, 'sawtooth', soundEnabledRef.current);
            showToast('Oops! Respawned at checkpoint');
            break;
          }

          playerState.y = topY;
          playerState.vy = 0;
          playerState.grounded = true;

          if (lp.def.type === 'moving') {
            playerState.x += lp.deltaX;
          } else if (lp.def.type === 'bounce') {
            playerState.vy = game.jumpPower * 1.62;
            playerState.grounded = false;
            playTone(620, 0.12, 'sine', soundEnabledRef.current);
          } else if (lp.def.type === 'checkpoint') {
            const cx = lp.currentX;
            const cy = topY + 0.5;
            const cz = lp.currentZ;
            if (Math.hypot(checkpoint.x - cx, checkpoint.z - cz) > 1.5) {
              checkpoint = { x: cx, y: cy, z: cz };
              playTone(540, 0.1, 'sine', soundEnabledRef.current);
              showToast(`Checkpoint saved${lp.def.label ? `: ${lp.def.label}` : '!'}`);
            }
          } else if (lp.def.type === 'goal' && !playerState.goalClaimed) {
            playerState.goalClaimed = true;
            playerState.score += 50;
            playTone(784, 0.18, 'triangle', soundEnabledRef.current);
            onCollectRef.current(50);
            onGoalRef.current();
            syncLeaderboard();
            showToast('Trophy Reached! +50 Free Robux');
          }
        } else if (
          inXZ &&
          playerState.y > bottomY - 2.6 &&
          playerState.y < topY - 0.35 &&
          lp.def.type !== 'hazard'
        ) {
          // Gentle horizontal push-out against solid platform sides
          const dx = playerState.x - lp.currentX;
          const dz = playerState.z - lp.currentZ;
          const penX = halfW - Math.abs(dx);
          const penZ = halfD - Math.abs(dz);
          if (penX < penZ) {
            playerState.x += dx >= 0 ? penX : -penX;
          } else {
            playerState.z += dz >= 0 ? penZ : -penZ;
          }
        }
      }

      // Out-of-bounds void fall respawn
      if (playerState.y < -14) {
        playerState.x = checkpoint.x;
        playerState.y = checkpoint.y + 1.5;
        playerState.z = checkpoint.z;
        playerState.vx = 0;
        playerState.vy = 0;
        playerState.vz = 0;
        playTone(210, 0.14, 'triangle', soundEnabledRef.current);
        showToast('Respawned at checkpoint');
      }

      // Collectibles spin & pickup
      for (const col of world.collectibles) {
        if (col.collected) continue;
        col.mesh.rotation.y += dt * 2.4;
        col.mesh.position.y = col.baseY + Math.sin(elapsed * 3 + col.x) * 0.25;

        const dist = Math.hypot(
          playerState.x - col.x,
          playerState.y + 1.4 - col.mesh.position.y,
          playerState.z - col.z
        );
        if (dist < 1.85) {
          col.collected = true;
          col.mesh.visible = false;
          coinsGot += 1;
          playerState.score += 15;
          setCollectedCount(coinsGot);
          onCollectRef.current(15);
          syncLeaderboard();
          playTone(880, 0.09, 'sine', soundEnabledRef.current);
          showToast(`+15 Free Robux (${game.collectibleName})`);
        }
      }

      // Animation state
      const horizSpeed = Math.hypot(playerState.vx, playerState.vz);
      if (!playerState.grounded) {
        playerState.animState = playerState.vy > 0 ? 'jump' : 'fall';
      } else if (horizSpeed > 0.7) {
        playerState.animState = 'walk';
      } else {
        playerState.animState = 'idle';
      }

      playerRig.root.position.set(playerState.x, playerState.y, playerState.z);
      playerRig.root.rotation.y = playerState.rotY;
      animateRobloxRig(playerRig, playerState.animState, dt, elapsed, horizSpeed / Math.max(1, game.moveSpeed));

      // Trail particles
      if (avatar.trail !== 'none' && horizSpeed > 1.2) {
        trailTimer += dt;
        if (trailTimer > 0.07) {
          trailTimer = 0;
          const colorHex = trailColors[Math.floor(Math.random() * trailColors.length)];
          const pMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.28, 0.28),
            new THREE.MeshStandardMaterial({
              color: colorHex,
              emissive: colorHex,
              emissiveIntensity: 0.7,
              transparent: true,
              opacity: 0.9,
            })
          );
          pMesh.position.set(
            playerState.x + (Math.random() - 0.5) * 0.4,
            playerState.y + 0.5 + Math.random() * 0.5,
            playerState.z + (Math.random() - 0.5) * 0.4
          );
          scene.add(pMesh);
          trailParticles.push({ mesh: pMesh, life: 0.55 });
        }
      }
      for (let i = trailParticles.length - 1; i >= 0; i--) {
        const tp = trailParticles[i];
        tp.life -= dt;
        tp.mesh.scale.setScalar(Math.max(0.01, tp.life / 0.55));
        (tp.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(0, tp.life / 0.55);
        if (tp.life <= 0) {
          scene.remove(tp.mesh);
          tp.mesh.geometry.dispose();
          (tp.mesh.material as THREE.Material).dispose();
          trailParticles.splice(i, 1);
        }
      }

      // Smooth third-person Roblox camera follow
      const { yaw, pitch, distance } = camOrbitRef.current;
      _camTarget.set(playerState.x, playerState.y + 2.3, playerState.z);
      const horizDist = Math.cos(pitch) * distance;
      const vertDist = Math.sin(pitch) * distance;
      _desiredCamPos.set(
        _camTarget.x + Math.sin(yaw) * horizDist,
        _camTarget.y + vertDist,
        _camTarget.z + Math.cos(yaw) * horizDist
      );
      camera.position.lerp(_desiredCamPos, 1 - Math.exp(-16 * dt));
      camera.lookAt(_camTarget);

      // Update remote players smoothly
      for (const entry of remoteMap.values()) {
        const { state, rig } = entry;
        rig.root.position.x = THREE.MathUtils.lerp(rig.root.position.x, state.x, 1 - Math.exp(-12 * dt));
        rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, state.y, 1 - Math.exp(-12 * dt));
        rig.root.position.z = THREE.MathUtils.lerp(rig.root.position.z, state.z, 1 - Math.exp(-12 * dt));
        rig.root.rotation.y = state.rotY;
        animateRobloxRig(rig, state.animState, dt, elapsed, 1);
      }

      // Emit position to Socket.io at ~20Hz
      netTimer += dt;
      if (netTimer >= 0.05 && socket.connected) {
        netTimer = 0;
        socket.emit('player:move', {
          x: playerState.x,
          y: playerState.y,
          z: playerState.z,
          rotY: playerState.rotY,
          animState: playerState.animState,
        });
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      socket.emit('room:leave');
      socket.disconnect();
      playerRig.dispose();
      for (const entry of remoteMap.values()) entry.rig.dispose();
      for (const tp of trailParticles) {
        tp.mesh.geometry.dispose();
        (tp.mesh.material as THREE.Material).dispose();
      }
      world.dispose();
      renderer.dispose();
    };
  }, [game, server, token, username, isOwner, avatar]);

  // Virtual Thumbstick Touch Handlers
  const updateJoystick = (clientX: number, clientY: number) => {
    const maxR = 46;
    const dx = clientX - joyCenterRef.current.x;
    const dy = clientY - joyCenterRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setJoyKnob({ x: kx, y: ky });
    joyInputRef.current = { x: kx / maxR, y: ky / maxR };
  };

  const handleJoyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (!t) return;
    joyTouchIdRef.current = t.identifier;
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(t.clientX, t.clientY);
  };

  const handleJoyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchIdRef.current) {
        updateJoystick(t.clientX, t.clientY);
      }
    }
  };

  const handleJoyTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyTouchIdRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    joyInputRef.current = { x: 0, y: 0 };
  };

  // Pointer fallback on thumbstick for single-pointer testing
  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(e.clientX, e.clientY);
  };
  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !e.buttons) return;
    updateJoystick(e.clientX, e.clientY);
  };
  const handleJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    setJoyKnob({ x: 0, y: 0 });
    joyInputRef.current = { x: 0, y: 0 };
  };

  // Camera Touch-Drag & Pinch-Zoom Handlers on open viewport
  const handleCamTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      camTouchesRef.current.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    if (camTouchesRef.current.size === 2) {
      const pts = Array.from(camTouchesRef.current.values());
      lastPinchDistRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const handleCamTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (camTouchesRef.current.size === 1) {
      const t = e.changedTouches[0];
      const prev = camTouchesRef.current.get(t.identifier);
      if (prev) {
        const dx = t.clientX - prev.x;
        const dy = t.clientY - prev.y;
        const sens = 0.0065 * sensitivityRef.current;
        camOrbitRef.current.yaw -= dx * sens;
        camOrbitRef.current.pitch = THREE.MathUtils.clamp(
          camOrbitRef.current.pitch + dy * sens,
          0.08,
          1.25
        );
        camTouchesRef.current.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    } else if (camTouchesRef.current.size >= 2) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (camTouchesRef.current.has(t.identifier)) {
          camTouchesRef.current.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
      }
      const pts = Array.from(camTouchesRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDistRef.current !== null) {
        const delta = lastPinchDistRef.current - dist;
        camOrbitRef.current.distance = THREE.MathUtils.clamp(
          camOrbitRef.current.distance + delta * 0.03,
          5,
          22
        );
      }
      lastPinchDistRef.current = dist;
    }
  };

  const handleCamTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      camTouchesRef.current.delete(e.changedTouches[i].identifier);
    }
    if (camTouchesRef.current.size < 2) {
      lastPinchDistRef.current = null;
    }
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim().slice(0, 120);
    if (!clean) return;
    if (socketRef.current?.connected) {
      socketRef.current.emit('chat:send', { text: clean });
    } else {
      setMessages((prev) => [
        ...prev.slice(-30),
        { id: `local-${Date.now()}`, username, text: clean, isOwner, timestamp: Date.now() },
      ]);
    }
    setChatInput('');
    onChatSent();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#111214] overflow-hidden select-none">
      {/* 3D WebGL Canvas */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {/* Touch-drag Camera Surface (sits behind HUD buttons, covers open screen) */}
      <div
        className="absolute inset-0 z-10 touch-none"
        onTouchStart={handleCamTouchStart}
        onTouchMove={handleCamTouchMove}
        onTouchEnd={handleCamTouchEnd}
        onTouchCancel={handleCamTouchEnd}
      />

      {/* Top-Left Roblox Mobile HUD Bar */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Roblox Menu"
          className="w-11 h-11 rounded-xl bg-[#191B1D]/92 border border-white/15 flex items-center justify-center active:scale-95 transition-transform"
        >
          <Menu className="w-5 h-5 text-white" />
        </button>

        <button
          type="button"
          onClick={() => setChatOpen((v) => !v)}
          aria-label="Toggle Chat"
          className={`h-11 px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap active:scale-95 transition-transform ${
            chatOpen
              ? 'bg-[#00B06F] border-[#00B06F] text-white'
              : 'bg-[#191B1D]/92 border-white/15 text-white'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>/</span>
        </button>

        <button
          type="button"
          onClick={() => setLeaderboardOpen((v) => !v)}
          aria-label="Toggle Leaderboard"
          className={`h-11 px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap active:scale-95 transition-transform ${
            leaderboardOpen
              ? 'bg-[#00B06F] border-[#00B06F] text-white'
              : 'bg-[#191B1D]/92 border-white/15 text-white'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>TAB</span>
        </button>
      </div>

      {/* Top-Right Objective & Server Pill-free Clean HUD */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1.5 pointer-events-none">
        <div className="bg-[#191B1D]/92 border border-white/15 rounded-xl px-3 py-1.5 text-right pointer-events-auto">
          <div className="text-[11px] font-semibold text-white truncate max-w-[175px]">
            {game.title}
          </div>
          <div className="text-[11px] text-zinc-300 font-mono-num">
            {collectedCount}/{totalCollectibles} {game.collectibleName} ·{' '}
            {connectionLabel === 'Online' ? `${playerList.length} Online` : connectionLabel}
          </div>
        </div>
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              camOrbitRef.current.distance = Math.max(5, camOrbitRef.current.distance - 2);
            }}
            aria-label="Zoom In"
            className="w-9 h-9 rounded-lg bg-[#191B1D]/92 border border-white/15 flex items-center justify-center text-white active:scale-95"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              camOrbitRef.current.distance = Math.min(22, camOrbitRef.current.distance + 2);
            }}
            aria-label="Zoom Out"
            className="w-9 h-9 rounded-lg bg-[#191B1D]/92 border border-white/15 flex items-center justify-center text-white active:scale-95"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Objective / Reward Toast */}
      {toast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-[#00B06F] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg whitespace-nowrap pointer-events-none">
          {toast}
        </div>
      )}

      {/* Compact Objective Banner */}
      <div className="absolute top-[66px] left-3 z-20 pointer-events-none max-w-[230px]">
        <div className="bg-[#191B1D]/85 border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-zinc-200 leading-snug">
          {game.objectiveText}
        </div>
      </div>

      {/* Collapsible In-Game Chat Panel */}
      {chatOpen && (
        <div className="absolute top-28 left-3 z-30 w-[265px] max-w-[78vw] bg-[#191B1D]/95 border border-white/15 rounded-2xl p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
            <span>Server Chat · {server.name}</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="p-1 text-zinc-400 hover:text-white"
              aria-label="Close Chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs pr-1">
            {messages.length === 0 ? (
              <p className="text-zinc-400">Say hello to the server!</p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  <span className={`font-bold ${m.isOwner ? 'text-amber-400' : 'text-[#00B06F]'}`}>
                    {m.isOwner ? '👑 ' : ''}
                    {m.username}:{' '}
                  </span>
                  <span className="text-zinc-100">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendChat} className="flex items-center gap-1.5">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Tap to chat..."
              maxLength={120}
              className="flex-1 min-w-0 bg-[#111214] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#00B06F]"
            />
            <button
              type="submit"
              className="w-9 h-9 rounded-lg bg-[#00B06F] flex items-center justify-center text-white shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Leaderboard Panel (TAB) */}
      {leaderboardOpen && (
        <div className="absolute top-24 right-3 z-30 w-56 bg-[#191B1D]/95 border border-white/15 rounded-2xl p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-white">Players ({playerList.length})</span>
            <button
              type="button"
              onClick={() => setLeaderboardOpen(false)}
              className="text-zinc-400 hover:text-white"
              aria-label="Close Leaderboard"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {playerList.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between text-xs bg-[#232527] rounded-lg px-2.5 py-1.5"
              >
                <span className={`truncate font-medium ${p.isOwner ? 'text-amber-400' : 'text-white'}`}>
                  {p.isOwner ? '👑 ' : ''}
                  {p.username}
                </span>
                <span className="font-mono-num text-zinc-300 ml-2">{p.score}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom-Left Virtual Thumbstick */}
      <div
        onTouchStart={handleJoyTouchStart}
        onTouchMove={handleJoyTouchMove}
        onTouchEnd={handleJoyTouchEnd}
        onTouchCancel={handleJoyTouchEnd}
        onPointerDown={handleJoyPointerDown}
        onPointerMove={handleJoyPointerMove}
        onPointerUp={handleJoyPointerUp}
        className="absolute bottom-6 left-5 z-20 w-32 h-32 rounded-full bg-white/10 border-2 border-white/25 flex items-center justify-center touch-none"
        aria-label="Movement Thumbstick"
      >
        <div
          style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
          className="w-14 h-14 rounded-full bg-white/85 shadow-lg border border-white transition-transform duration-75"
        />
      </div>

      {/* Bottom-Right Shift-Lock/Sprint & Jump Controls */}
      <div className="absolute bottom-6 right-5 z-20 flex flex-col items-end gap-3">
        <button
          type="button"
          onClick={() => setShiftLock((v) => !v)}
          className={`h-11 px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform ${
            shiftLock
              ? 'bg-[#00B06F] border-[#00B06F] text-white'
              : 'bg-[#191B1D]/90 border-white/25 text-zinc-200'
          }`}
        >
          <Crosshair className="w-4 h-4" />
          <span>{shiftLock ? 'Sprint Lock ON' : 'Shift Lock'}</span>
        </button>

        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            jumpPressedRef.current = true;
          }}
          onPointerDown={(e) => {
            if (e.pointerType !== 'touch') jumpPressedRef.current = true;
          }}
          aria-label="Jump"
          className="w-20 h-20 rounded-full bg-[#191B1D]/85 border-2 border-white/35 active:bg-[#00B06F] active:scale-95 flex flex-col items-center justify-center text-white shadow-xl transition-transform"
        >
          <ChevronUp className="w-8 h-8 stroke-[2.5]" />
          <span className="text-[11px] font-bold tracking-wide -mt-1">JUMP</span>
        </button>
      </div>

      {/* Roblox In-Game Menu Modal */}
      {menuOpen && (
        <div className="absolute inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#191B1D] border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 bg-[#232527] border-b border-white/10">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMenuTab('players')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                    menuTab === 'players' ? 'bg-[#00B06F] text-white' : 'text-zinc-300'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Players</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuTab('invite')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                    menuTab === 'invite' ? 'bg-[#00B06F] text-white' : 'text-zinc-300'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Invite</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuTab('settings')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                    menuTab === 'settings' ? 'bg-[#00B06F] text-white' : 'text-zinc-300'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                  <span>Settings</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="w-9 h-9 rounded-lg bg-[#191B1D] flex items-center justify-center text-zinc-300"
                aria-label="Close Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[60vh] overflow-y-auto">
              {menuTab === 'players' ? (
                <div className="space-y-2">
                  <div className="text-xs text-zinc-400">
                    {server.name} · {playerList.length} {playerList.length === 1 ? 'player' : 'players'} online
                  </div>
                  {playerList.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between bg-[#232527] rounded-xl px-3 py-2.5 text-sm"
                    >
                      <span className={`font-semibold ${p.isOwner ? 'text-amber-400' : 'text-white'}`}>
                        {p.isOwner ? '👑 ' : ''}
                        {p.username}
                      </span>
                      <span className="text-xs text-[#00B06F] font-semibold">
                        {p.id === 'self' ? 'You' : 'Online'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : menuTab === 'invite' ? (
                <div className="space-y-2">
                  <div className="text-xs text-zinc-400">
                    Invite friends to join {server.name}
                  </div>
                  {friends.length === 0 ? (
                    <div className="bg-[#232527] rounded-xl p-4 text-xs text-zinc-400 text-center">
                      No friends added yet. Add friends from the Friends tab in the lobby!
                    </div>
                  ) : (
                    friends.map((f) => {
                      const sent = Boolean(invitedUsers[f.username]);
                      return (
                        <div
                          key={f.username}
                          className="flex items-center justify-between bg-[#232527] rounded-xl px-3 py-2.5 text-sm"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {f.isOwner ? '👑 ' : ''}
                              {f.username}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              {f.online ? 'Online' : 'Offline'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!f.online || sent}
                            onClick={() => {
                              socketRef.current?.emit('friend:invite', {
                                targetUsername: f.username,
                                gameId: game.id,
                                gameTitle: game.title,
                                roomId: server.roomId,
                                serverName: server.name,
                              });
                              setInvitedUsers((prev) => ({ ...prev, [f.username]: true }));
                              showToast(`Invited ${f.username} to ${game.title}!`);
                            }}
                            className={`h-9 px-3 rounded-lg text-xs font-bold shrink-0 ${
                              sent
                                ? 'bg-[#111214] text-emerald-400'
                                : f.online
                                ? 'bg-[#00B06F] text-white'
                                : 'bg-[#111214] text-zinc-500'
                            }`}
                          >
                            {sent ? 'Invited' : f.online ? 'Invite' : 'Offline'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-[#232527] rounded-xl px-3.5 py-3">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {soundEnabled ? <Volume2 className="w-4 h-4 text-[#00B06F]" /> : <VolumeX className="w-4 h-4 text-zinc-400" />}
                      <span>Game Sound Effects</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((v) => !v)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        soundEnabled ? 'bg-[#00B06F] text-white' : 'bg-[#111214] text-zinc-400'
                      }`}
                    >
                      {soundEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="bg-[#232527] rounded-xl px-3.5 py-3 space-y-2">
                    <div className="flex justify-between text-xs font-medium">
                      <span>Touch Camera Sensitivity</span>
                      <span className="font-mono-num text-[#00B06F]">{sensitivity.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="2.0"
                      step="0.1"
                      value={sensitivity}
                      onChange={(e) => setSensitivity(parseFloat(e.target.value))}
                      className="w-full accent-[#00B06F]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    resetSignalRef.current = true;
                    setMenuOpen(false);
                  }}
                  className="h-11 rounded-xl bg-[#232527] hover:bg-[#2c2f33] border border-white/10 text-xs font-bold text-white flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Character</span>
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Leave Game</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
