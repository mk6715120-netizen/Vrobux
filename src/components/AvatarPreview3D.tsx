import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AvatarConfig } from '../types';
import { animateRobloxRig, createRobloxRig, RobloxRig } from '../three/robloxAvatar';
import { detectSoftwareWebGL } from '../three/worldBuilder';

interface AvatarPreview3DProps {
  avatar: AvatarConfig;
  username: string;
  isOwner: boolean;
}

export default function AvatarPreview3D({ avatar, username, isOwner }: AvatarPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<RobloxRig | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 320;
    const height = container.clientHeight || 280;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1B1E23');
    scene.fog = new THREE.Fog('#1B1E23', 10, 26);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 2.35, 5.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.75, 0);
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 8.5;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 1.1;
    controls.update();

    // Studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.75);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffbeb, 1.5);
    key.position.set(4, 7, 5);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.width = 1024;
      key.shadow.mapSize.height = 1024;
      key.shadow.bias = -0.0005;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rim.position.set(-4, 4, -5);
    scene.add(rim);

    // Pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.24, 32),
      new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.35, metalness: 0.45 })
    );
    ped.position.y = -0.12;
    ped.receiveShadow = true;
    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.48, 0.04, 10, 40),
      new THREE.MeshStandardMaterial({
        color: 0x00b06f,
        emissive: 0x00b06f,
        emissiveIntensity: 0.55,
      })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.01;
    scene.add(ped, pedRing);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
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
      if (rigRef.current) {
        animateRobloxRig(rigRef.current, 'idle', dt, elapsed, 1);
      }
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      envTex.dispose();
      ped.geometry.dispose();
      (ped.material as THREE.Material).dispose();
      pedRing.geometry.dispose();
      (pedRing.material as THREE.Material).dispose();
      renderer.dispose();
    };
  }, []);

  // Rebuild rig cleanly whenever avatar config or username changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
      rigRef.current = null;
    }
    const rig = createRobloxRig(avatar, username, isOwner);
    scene.add(rig.root);
    rigRef.current = rig;
  }, [avatar, username, isOwner]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
      aria-label="3D Avatar Preview"
    />
  );
}
