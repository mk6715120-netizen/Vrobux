import * as THREE from 'three';
import { AvatarConfig } from '../types';

export interface RobloxRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  shadowPlane: THREE.Mesh;
  nameSprite?: THREE.Sprite;
  walkPhase: number;
  dispose: () => void;
}

function createFaceTexture(faceStyle: string, skinColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle top/bottom shading for authentic blocky feel
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (faceStyle === 'cool_shades') {
    // Sunglasses frames
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(46, 86, 68, 38);
    ctx.fillRect(142, 86, 68, 38);
    ctx.fillRect(110, 96, 36, 12);
    // White shine bars
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(54, 92);
    ctx.lineTo(72, 92);
    ctx.lineTo(60, 118);
    ctx.lineTo(48, 118);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(150, 92);
    ctx.lineTo(168, 92);
    ctx.lineTo(156, 118);
    ctx.lineTo(144, 118);
    ctx.closePath();
    ctx.fill();
    // Confident smirk
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(92, 168);
    ctx.quadraticCurveTo(138, 182, 168, 152);
    ctx.stroke();
  } else if (faceStyle === 'star_eyes') {
    const drawStar = (cx: number, cy: number, r: number) => {
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    drawStar(86, 106, 22);
    drawStar(170, 106, 22);

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(128, 146, 36, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (faceStyle === 'wink') {
    // Left open eye
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(86, 104, 11, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(82, 98, 4, 0, Math.PI * 2);
    ctx.fill();

    // Right wink arc
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(170, 108, 16, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Happy mouth
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(128, 152, 34, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(128, 174, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (faceStyle === 'cyber_visor') {
    // Sleek cyber visor band
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(34, 84, 188, 44);
    const visorGrad = ctx.createLinearGradient(40, 90, 216, 120);
    visorGrad.addColorStop(0, '#06B6D4');
    visorGrad.addColorStop(0.5, '#38BDF8');
    visorGrad.addColorStop(1, '#22D3EE');
    ctx.fillStyle = visorGrad;
    ctx.fillRect(42, 92, 172, 28);
    // Digital smile
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(96, 164);
    ctx.lineTo(160, 164);
    ctx.stroke();
  } else {
    // Classic Roblox smile!
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(88, 102, 10, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(168, 102, 10, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle eye gloss
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(84, 96, 3.5, 0, Math.PI * 2);
    ctx.arc(164, 96, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Classic curved smile
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(128, 134, 42, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createNameTagSprite(username: string, isOwner: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);

  const label = isOwner ? `👑 ${username} · OWNER` : username;
  ctx.font = 'bold 34px "Plus Jakarta Sans", system-ui, sans-serif';
  const metrics = ctx.measureText(label);
  const boxW = Math.min(480, Math.max(160, metrics.width + 52));
  const boxH = 62;
  const x = (512 - boxW) / 2;
  const y = 32;

  ctx.fillStyle = isOwner ? 'rgba(24, 24, 27, 0.88)' : 'rgba(17, 18, 20, 0.78)';
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 16);
  ctx.fill();

  ctx.strokeStyle = isOwner ? '#FACC15' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = isOwner ? 4 : 2;
  ctx.stroke();

  ctx.fillStyle = isOwner ? '#FACC15' : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, y + boxH / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  sprite.position.set(0, 4.15, 0);
  sprite.renderOrder = 10;
  return sprite;
}

function createBeveledBoxGeo(w: number, h: number, d: number, bevel = 0.06): THREE.BufferGeometry {
  const hw = w / 2 - bevel;
  const hh = h / 2 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - bevel * 2,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

function createClassicRobloxHeadGeo(): THREE.BufferGeometry {
  // Lathe profile for authentic smooth-topped cylindrical Roblox head
  const pts = [
    new THREE.Vector2(0, -0.44),
    new THREE.Vector2(0.32, -0.44),
    new THREE.Vector2(0.45, -0.34),
    new THREE.Vector2(0.47, 0.0),
    new THREE.Vector2(0.45, 0.34),
    new THREE.Vector2(0.32, 0.44),
    new THREE.Vector2(0, 0.44),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  return geo;
}

function buildHatGroup(hatType: string): THREE.Group {
  const group = new THREE.Group();
  if (hatType === 'none') return group;

  if (hatType === 'cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.49, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, metalness: 0.05 })
    );
    dome.position.y = 0.24;
    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.08, 0.56),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.05 })
    );
    brim.position.set(0, 0.24, 0.34);
    const button = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    button.position.set(0, 0.72, 0);
    group.add(dome, brim, button);
  } else if (hatType === 'tophat') {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.07, 24),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.1 })
    );
    brim.position.y = 0.42;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.12, 24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.85 })
    );
    band.position.y = 0.51;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.44, 0.56, 24),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.15 })
    );
    crown.position.y = 0.78;
    group.add(brim, band, crown);
  } else if (hatType === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.2,
      metalness: 0.9,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.44, 0.2, 16), goldMat);
    base.position.y = 0.46;
    group.add(base);
    const rubyMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.4,
      roughness: 0.1,
      metalness: 0.2,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 4), goldMat);
      spike.position.set(Math.cos(a) * 0.39, 0.68, Math.sin(a) * 0.39);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), rubyMat);
      gem.position.set(Math.cos(a) * 0.47, 0.46, Math.sin(a) * 0.47);
      group.add(spike, gem);
    }
  } else if (hatType === 'headphones') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.51, 0.06, 10, 24, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.5 })
    );
    band.position.y = 0.08;
    const cupGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.14, 16);
    cupGeo.rotateZ(Math.PI / 2);
    const cupMat = new THREE.MeshStandardMaterial({
      color: 0x00b06f,
      emissive: 0x00b06f,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.4,
    });
    const leftCup = new THREE.Mesh(cupGeo, cupMat);
    leftCup.position.set(-0.51, 0.02, 0);
    const rightCup = new THREE.Mesh(cupGeo, cupMat);
    rightCup.position.set(0.51, 0.02, 0);
    group.add(band, leftCup, rightCup);
  } else if (hatType === 'astro') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.64, 24, 18),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.42,
        roughness: 0.08,
        metalness: 0.1,
        depthWrite: false,
      })
    );
    shell.position.y = 0.04;
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.07, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.7 })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -0.36;
    group.add(shell, collar);
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
    }
  });
  return group;
}

function buildAccessoryGroup(accType: string): THREE.Group {
  const group = new THREE.Group();
  if (accType === 'none') return group;

  if (accType === 'jetpack') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3, metalness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
    });

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.18), darkMat);
    bridge.position.set(0, 0.1, -0.34);
    group.add(bridge);

    [-0.22, 0.22].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.78, 14), bodyMat);
      tank.position.set(tx, 0.1, -0.44);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), bodyMat);
      cap.position.set(tx, 0.49, -0.44);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.16, 12), darkMat);
      nozzle.position.set(tx, -0.34, -0.44);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 10), glowMat);
      flame.rotation.x = Math.PI;
      flame.position.set(tx, -0.5, -0.44);
      group.add(tank, cap, nozzle, flame);
    });
  } else if (accType === 'wings') {
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.1,
    });
    [-1, 1].forEach((side) => {
      const wing = new THREE.Group();
      const feather1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.08), wingMat);
      feather1.position.set(side * 0.56, 0.35, -0.35);
      feather1.rotation.z = side * 0.32;
      const feather2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.26, 0.08), wingMat);
      feather2.position.set(side * 0.46, 0.08, -0.35);
      feather2.rotation.z = side * 0.18;
      const feather3 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.08), wingMat);
      feather3.position.set(side * 0.34, -0.16, -0.35);
      feather3.rotation.z = side * 0.05;
      wing.rotation.y = side * -0.25;
      wing.add(feather1, feather2, feather3);
      group.add(wing);
    });
  } else if (accType === 'sword') {
    const swordGroup = new THREE.Group();
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.35, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.2, metalness: 0.88 })
    );
    blade.position.y = 0.25;
    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.1, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.85 })
    );
    guard.position.y = -0.4;
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    grip.position.y = -0.58;
    swordGroup.add(blade, guard, grip);
    swordGroup.position.set(0, 0.12, -0.34);
    swordGroup.rotation.z = -0.55;
    group.add(swordGroup);
  } else if (accType === 'cape') {
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.45, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.75, metalness: 0.02 })
    );
    cape.position.set(0, -0.15, -0.36);
    cape.rotation.x = 0.14;
    group.add(cape);
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = true;
  });
  return group;
}

export function createRobloxRig(
  avatar: AvatarConfig,
  username?: string,
  isOwner = false
): RobloxRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(avatar.skinColor),
    roughness: 0.42,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(avatar.shirtColor),
    roughness: 0.52,
    metalness: 0.06,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(avatar.pantsColor),
    roughness: 0.65,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.15,
  });

  // Legs (y = 0 to 1.25, hip pivot at 1.25)
  const legGeo = createBeveledBoxGeo(0.46, 1.05, 0.48, 0.04);
  const shoeGeo = createBeveledBoxGeo(0.48, 0.24, 0.54, 0.03);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.26, 1.25, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
  leftLegMesh.position.set(0, -0.52, 0);
  const leftShoeMesh = new THREE.Mesh(shoeGeo, shoeMat);
  leftShoeMesh.position.set(0, -1.13, 0.03);
  leftLegPivot.add(leftLegMesh, leftShoeMesh);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.26, 1.25, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rightLegMesh.position.set(0, -0.52, 0);
  const rightShoeMesh = new THREE.Mesh(shoeGeo, shoeMat);
  rightShoeMesh.position.set(0, -1.13, 0.03);
  rightLegPivot.add(rightLegMesh, rightShoeMesh);

  // Torso (y = 1.25 to 2.45)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.85, 0);
  const torsoMesh = new THREE.Mesh(createBeveledBoxGeo(1.02, 1.18, 0.52, 0.06), shirtMat);
  const beltMesh = new THREE.Mesh(
    createBeveledBoxGeo(1.05, 0.16, 0.55, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.45 })
  );
  beltMesh.position.set(0, -0.49, 0);
  const buckleMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.14, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.9 })
  );
  buckleMesh.position.set(0, -0.49, 0.26);
  torsoGroup.add(torsoMesh, beltMesh, buckleMesh);

  // Back Accessory
  const accessoryGroup = buildAccessoryGroup(avatar.accessory);
  torsoGroup.add(accessoryGroup);

  // Arms (shoulder pivot at y = 2.38)
  const sleeveGeo = createBeveledBoxGeo(0.44, 0.52, 0.46, 0.04);
  const forearmGeo = createBeveledBoxGeo(0.41, 0.56, 0.42, 0.04);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.76, 2.38, 0);
  const leftSleeve = new THREE.Mesh(sleeveGeo, shirtMat);
  leftSleeve.position.set(0, -0.22, 0);
  const leftForearm = new THREE.Mesh(forearmGeo, skinMat);
  leftForearm.position.set(0, -0.74, 0);
  leftArmPivot.add(leftSleeve, leftForearm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.76, 2.38, 0);
  const rightSleeve = new THREE.Mesh(sleeveGeo, shirtMat);
  rightSleeve.position.set(0, -0.22, 0);
  const rightForearm = new THREE.Mesh(forearmGeo, skinMat);
  rightForearm.position.set(0, -0.74, 0);
  rightArmPivot.add(rightSleeve, rightForearm);

  // Head (neck at y = 2.48, center at y = 2.94)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.94, 0);
  const headGeo = createClassicRobloxHeadGeo();
  const faceTex = createFaceTexture(avatar.faceStyle, avatar.skinColor);
  const headMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(avatar.skinColor),
    roughness: 0.36,
    metalness: 0.05,
  });
  const headMesh = new THREE.Mesh(headGeo, headMat);

  // Front face plate curved cleanly on +Z
  const facePlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.36,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  facePlate.position.set(0, 0, 0.468);

  const hatGroup = buildHatGroup(avatar.hat);
  headGroup.add(headMesh, facePlate, hatGroup);

  bodyGroup.add(leftLegPivot, rightLegPivot, torsoGroup, leftArmPivot, rightArmPivot, headGroup);

  bodyGroup.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  // Soft contact shadow disk at feet
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
  sGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  let nameSprite: THREE.Sprite | undefined;
  if (username) {
    nameSprite = createNameTagSprite(username, isOwner);
    root.add(nameSprite);
  }

  const dispose = () => {
    root.traverse((obj) => {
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
    if (nameSprite) {
      const sm = nameSprite.material as THREE.SpriteMaterial;
      if (sm.map) sm.map.dispose();
      sm.dispose();
    }
  };

  return {
    root,
    bodyGroup,
    headGroup,
    torsoGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    shadowPlane,
    nameSprite,
    walkPhase: 0,
    dispose,
  };
}

export function animateRobloxRig(
  rig: RobloxRig,
  animState: 'idle' | 'walk' | 'jump' | 'fall',
  dt: number,
  elapsed: number,
  speedRatio = 1
): void {
  const damp = 1 - Math.exp(-14 * dt);

  if (animState === 'walk') {
    rig.walkPhase += dt * (8.5 * Math.max(0.5, speedRatio));
    const swing = Math.sin(rig.walkPhase) * 0.78;
    rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.leftLegPivot.rotation.x, swing, damp);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rig.rightLegPivot.rotation.x, -swing, damp);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.x, -swing * 0.85, damp);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.x, swing * 0.85, damp);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.z, -0.06, damp);
    rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.z, 0.06, damp);
    rig.bodyGroup.position.y = THREE.MathUtils.lerp(
      rig.bodyGroup.position.y,
      Math.abs(Math.sin(rig.walkPhase)) * 0.08,
      damp
    );
  } else if (animState === 'jump' || animState === 'fall') {
    // Classic Roblox jump pose: arms raised slightly out, legs slightly bent
    rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.x, -2.1, damp);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.x, -2.1, damp);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.z, -0.25, damp);
    rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.z, 0.25, damp);
    rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.leftLegPivot.rotation.x, 0.32, damp);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rig.rightLegPivot.rotation.x, -0.25, damp);
    rig.bodyGroup.position.y = THREE.MathUtils.lerp(rig.bodyGroup.position.y, 0, damp);
  } else {
    const breath = Math.sin(elapsed * 2.2) * 0.04;
    rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.leftLegPivot.rotation.x, 0, damp);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rig.rightLegPivot.rotation.x, 0, damp);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.x, breath, damp);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.x, -breath, damp);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.z, -0.05, damp);
    rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.z, 0.05, damp);
    rig.bodyGroup.position.y = THREE.MathUtils.lerp(rig.bodyGroup.position.y, 0, damp);
  }
}
