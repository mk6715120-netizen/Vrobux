import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameConfig, PlatformDef, PropDef } from '../types';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function createStudTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle 2x2 Roblox studs
  const centers = [32, 96];
  for (const cx of centers) {
    for (const cy of centers) {
      // Soft drop rim
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.beginPath();
      ctx.arc(cx + 1, cy + 2, 18, 0, Math.PI * 2);
      ctx.fill();

      // Top face of stud
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();

      // Specular rim
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 15, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export interface LivePlatform {
  def: PlatformDef;
  mesh: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  deltaX: number;
  deltaZ: number;
  phase: number;
}

export interface LiveCollectible {
  mesh: THREE.Group;
  baseY: number;
  x: number;
  z: number;
  collected: boolean;
}

export interface BuiltWorld {
  platforms: LivePlatform[];
  collectibles: LiveCollectible[];
  goalTrophy?: THREE.Group;
  clouds: THREE.Group;
  dispose: () => void;
}

function createPropGroup(prop: PropDef, studTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const s = prop.scale || 1;

  if (prop.kind === 'tree') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 * s, 0.42 * s, 2.2 * s, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, metalness: 0.02 })
    );
    trunk.position.y = 1.1 * s;
    const crown1 = new THREE.Mesh(
      new THREE.BoxGeometry(2.1 * s, 1.4 * s, 2.1 * s),
      new THREE.MeshStandardMaterial({ color: prop.color, map: studTex, roughness: 0.55, metalness: 0.04 })
    );
    crown1.position.y = 2.6 * s;
    const crown2 = new THREE.Mesh(
      new THREE.BoxGeometry(1.4 * s, 1.0 * s, 1.4 * s),
      new THREE.MeshStandardMaterial({ color: prop.color, map: studTex, roughness: 0.45, metalness: 0.04 })
    );
    crown2.position.y = 3.6 * s;
    g.add(trunk, crown1, crown2);
  } else if (prop.kind === 'lamp') {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1 * s, 0.14 * s, 3.2 * s, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.75 })
    );
    post.position.y = 1.6 * s;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 * s, 0.38 * s, 0.28 * s, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 })
    );
    base.position.y = 0.14 * s;
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.45 * s, 0.45 * s, 0.45 * s),
      new THREE.MeshStandardMaterial({
        color: prop.color,
        emissive: new THREE.Color(prop.color),
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    bulb.position.y = 3.35 * s;
    g.add(base, post, bulb);
  } else if (prop.kind === 'arch') {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: prop.color,
      map: studTex,
      roughness: 0.35,
      metalness: 0.1,
    });
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.7 * s, 3.6 * s, 0.7 * s), pillarMat);
    left.position.set(-2.0 * s, 1.8 * s, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.7 * s, 3.6 * s, 0.7 * s), pillarMat);
    right.position.set(2.0 * s, 1.8 * s, 0);
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(5.2 * s, 0.7 * s, 0.9 * s),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: new THREE.Color(prop.color),
        emissiveIntensity: 0.2,
        roughness: 0.3,
      })
    );
    top.position.set(0, 3.9 * s, 0);
    g.add(left, right, top);
  } else if (prop.kind === 'crystal') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: prop.color,
      emissive: new THREE.Color(prop.color),
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.9 * s, 0), mat);
    main.scale.set(0.7, 1.6, 0.7);
    main.position.y = 1.4 * s;
    const sub = new THREE.Mesh(new THREE.OctahedronGeometry(0.55 * s, 0), mat);
    sub.scale.set(0.7, 1.4, 0.7);
    sub.position.set(0.55 * s, 0.85 * s, 0.2 * s);
    sub.rotation.z = -0.35;
    g.add(main, sub);
  } else if (prop.kind === 'house') {
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(4.4 * s, 3.2 * s, 4.4 * s),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, map: studTex, roughness: 0.6 })
    );
    walls.position.y = 1.6 * s;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.6 * s, 1.8 * s, 4),
      new THREE.MeshStandardMaterial({ color: prop.color, map: studTex, roughness: 0.45 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.1 * s;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.0 * s, 1.9 * s, 0.15 * s),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
    );
    door.position.set(0, 0.95 * s, 2.2 * s);
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.15,
    });
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.8 * s, 0.8 * s, 0.15 * s), winMat);
    winL.position.set(-1.2 * s, 1.9 * s, 2.2 * s);
    const winR = new THREE.Mesh(new THREE.BoxGeometry(0.8 * s, 0.8 * s, 0.15 * s), winMat);
    winR.position.set(1.2 * s, 1.9 * s, 2.2 * s);
    g.add(walls, roof, door, winL, winR);
  } else if (prop.kind === 'crate') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.5 * s, 1.5 * s, 1.5 * s),
      new THREE.MeshStandardMaterial({ color: prop.color, map: studTex, roughness: 0.65 })
    );
    box.position.y = 0.75 * s;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.56 * s, 0.25 * s, 1.56 * s),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.4 })
    );
    frame.position.y = 0.75 * s;
    g.add(box, frame);
  } else if (prop.kind === 'tower') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1 * s, 1.45 * s, 4.5 * s, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, map: studTex, roughness: 0.5 })
    );
    base.position.y = 2.25 * s;
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(1.24 * s, 1.35 * s, 1.4 * s, 12),
      new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.4 })
    );
    stripe.position.y = 2.1 * s;
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85 * s, 0.85 * s, 0.8 * s, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.85,
      })
    );
    beacon.position.y = 4.9 * s;
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(1.15 * s, 1.1 * s, 12),
      new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.35 })
    );
    cap.position.y = 5.85 * s;
    g.add(base, stripe, beacon, cap);
  }

  g.position.set(prop.x, prop.y, prop.z);
  g.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return g;
}

export function buildRobloxWorld(
  scene: THREE.Scene,
  game: GameConfig,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): BuiltWorld {
  scene.background = new THREE.Color(game.skyColor);
  scene.fog = new THREE.FogExp2(game.fogColor, game.theme === 'space_station' ? 0.006 : 0.0085);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const studTex = createStudTexture(renderer);

  // Crisp Roblox daylight + soft bounce fill
  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.72);
  hemi.position.set(0, 60, 0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfffbeb, 1.65);
  sun.position.set(32, 54, 28);
  if (!isSoftwareGl) {
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 160;
    const d = 48;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
  }
  scene.add(sun);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
  rimLight.position.set(-28, 22, -32);
  scene.add(rimLight);

  // Natural outer horizon backdrop (water / terrain / starfield)
  const bgGroup = new THREE.Group();
  if (game.theme === 'space_station') {
    const starCount = 320;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 240;
      positions[i * 3 + 1] = (Math.random() - 0.2) * 140;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 240;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.75, sizeAttenuation: true })
    );
    bgGroup.add(stars);
  } else {
    // Expansive lower horizon sea / mist plane so world never ends in an abrupt empty cut
    const seaColor =
      game.theme === 'lava_island'
        ? 0x0ea5e9
        : game.theme === 'cyber_city'
        ? 0x0f172a
        : game.theme === 'desert_canyon'
        ? 0xb45309
        : 0x38bdf8;
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.MeshStandardMaterial({
        color: seaColor,
        roughness: 0.3,
        metalness: 0.15,
      })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -6.5;
    sea.receiveShadow = true;
    bgGroup.add(sea);
  }
  scene.add(bgGroup);

  // Fluffy blocky Roblox sky clouds
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: game.theme === 'space_station' ? 0x38bdf8 : 0xffffff,
    roughness: 0.9,
    metalness: 0,
    transparent: game.theme === 'space_station',
    opacity: game.theme === 'space_station' ? 0.2 : 1,
  });
  for (let i = 0; i < 12; i++) {
    const cg = new THREE.Group();
    const w = 6 + (i % 4) * 3;
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, 3.5), cloudMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 1.2, 2.5), cloudMat);
    c2.position.y = 1.0;
    cg.add(c1, c2);
    cg.position.set(
      Math.cos(i * 1.1) * 55,
      26 + (i % 3) * 5,
      -20 + Math.sin(i * 1.3) * 55
    );
    clouds.add(cg);
  }
  scene.add(clouds);

  // Platforms
  const livePlatforms: LivePlatform[] = [];
  let goalTrophy: THREE.Group | undefined;

  game.platforms.forEach((def, idx) => {
    const group = new THREE.Group();
    const tex = studTex.clone();
    tex.repeat.set(Math.max(1, Math.round(def.w / 2)), Math.max(1, Math.round(def.d / 2)));
    tex.needsUpdate = true;

    const isNeon = def.type === 'neon' || def.type === 'bounce' || def.type === 'hazard';
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.color),
      map: tex,
      roughness: isNeon ? 0.22 : 0.42,
      metalness: isNeon ? 0.15 : 0.06,
      emissive: isNeon ? new THREE.Color(def.color) : new THREE.Color(0x000000),
      emissiveIntensity: def.type === 'hazard' ? 0.65 : isNeon ? 0.35 : 0,
    });

    const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), mat);
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    group.add(mainMesh);

    if (def.type === 'checkpoint') {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.12, 2.2),
        new THREE.MeshStandardMaterial({
          color: 0x00b06f,
          emissive: 0x00b06f,
          emissiveIntensity: 0.45,
          roughness: 0.25,
        })
      );
      pad.position.y = def.h / 2 + 0.06;
      group.add(pad);
    } else if (def.type === 'bounce') {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.min(def.w, def.d) * 0.34, Math.min(def.w, def.d) * 0.38, 0.22, 16),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.55,
          roughness: 0.2,
        })
      );
      ring.position.y = def.h / 2 + 0.11;
      group.add(ring);
    } else if (def.type === 'goal') {
      const trophy = new THREE.Group();
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.18,
        metalness: 0.92,
      });
      const ped = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.5, 1.6),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
      );
      ped.position.y = 0.25;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.35, 1.1, 14), goldMat);
      cup.position.y = 1.35;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.5, 12), goldMat);
      stem.position.y = 0.72;
      trophy.add(ped, stem, cup);
      trophy.position.y = def.h / 2;
      group.add(trophy);
      goalTrophy = trophy;
    }

    group.position.set(def.x, def.y, def.z);
    scene.add(group);

    livePlatforms.push({
      def,
      mesh: group,
      baseX: def.x,
      baseY: def.y,
      baseZ: def.z,
      currentX: def.x,
      currentY: def.y,
      currentZ: def.z,
      deltaX: 0,
      deltaZ: 0,
      phase: idx * 1.4,
    });
  });

  // Props
  const propGroups: THREE.Group[] = [];
  game.props.forEach((p) => {
    const pg = createPropGroup(p, studTex);
    scene.add(pg);
    propGroups.push(pg);
  });

  // Collectibles
  const liveCollectibles: LiveCollectible[] = [];
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.85,
  });

  game.collectibles.forEach((c) => {
    const cg = new THREE.Group();
    const coin = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), coinMat);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.06, 8, 20),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(game.accentColor),
        emissive: new THREE.Color(game.accentColor),
        emissiveIntensity: 0.6,
      })
    );
    cg.add(coin, ring);
    cg.position.set(c.x, c.y, c.z);
    scene.add(cg);
    liveCollectibles.push({
      mesh: cg,
      baseY: c.y,
      x: c.x,
      z: c.z,
      collected: false,
    });
  });

  const dispose = () => {
    studTex.dispose();
    envTex.dispose();
    scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map) std.map.dispose();
          mat.dispose();
        });
      }
    });
  };

  return {
    platforms: livePlatforms,
    collectibles: liveCollectibles,
    goalTrophy,
    clouds,
    dispose,
  };
}
