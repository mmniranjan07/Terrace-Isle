import * as THREE from 'three';
import { createSeededRandom, GRID, PALETTE } from './constants';

export interface AmbientLife {
  group: THREE.Group;
  setStyle: (
    cloudColor: THREE.Color,
    cloudOpacity: number,
    lanternGlow: number,
  ) => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

interface CloudEntry {
  group: THREE.Group;
  speed: number;
  baseY: number;
  baseZ: number;
  bobPhase: number;
  shadowDisc?: THREE.Mesh;
}

interface BuoyEntry {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  phase: number;
}

/**
 * Adds serene ambient diorama life:
 * - 4 slowly drifting composite low-poly clouds with faint soft shadows
 * - 3 floating wooden/terracotta coastal water buoys gently bobbing & rocking
 *   with warm lantern beacons that glow at sunset & night
 */
export function buildAmbientLife(isSoftwareGl: boolean): AmbientLife {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ---- 1. Slowly Drifting Low-Poly Clouds ----
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fbf6ee',
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.9,
      flatShading: true,
    }),
  );

  const cloudShadowCanvas = document.createElement('canvas');
  cloudShadowCanvas.width = 128;
  cloudShadowCanvas.height = 128;
  const ctx = cloudShadowCanvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(65, 80, 88, 0.14)');
  grad.addColorStop(0.6, 'rgba(65, 80, 88, 0.05)');
  grad.addColorStop(1, 'rgba(65, 80, 88, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const cloudShadowTex = new THREE.CanvasTexture(cloudShadowCanvas);

  const cloudShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: cloudShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  const cloudShadowGeo = trackGeo(new THREE.PlaneGeometry(5.2, 3.6));
  cloudShadowGeo.rotateX(-Math.PI / 2);

  const puffGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
  const clouds: CloudEntry[] = [];

  const cloudSpecs = [
    { x: -11.5, y: 8.8, z: -7.5, scale: 1.05, speed: 0.34, seed: 101 },
    { x: 6.5, y: 9.6, z: -10.8, scale: 0.88, speed: 0.28, seed: 202 },
    { x: -2.0, y: 10.4, z: 9.2, scale: 0.92, speed: 0.24, seed: 303 },
    { x: 13.5, y: 8.3, z: 2.2, scale: 0.78, speed: 0.31, seed: 404 },
  ];

  for (const spec of cloudSpecs) {
    const rand = createSeededRandom(spec.seed);
    const cg = new THREE.Group();
    const puffs = 4 + Math.floor(rand() * 2);

    for (let i = 0; i < puffs; i++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const t = i / (puffs - 1) - 0.5;
      const sx = (0.95 + rand() * 0.45) * (1 - Math.abs(t) * 0.35);
      const sy = (0.48 + rand() * 0.2) * (1 - Math.abs(t) * 0.25);
      const sz = 0.75 + rand() * 0.32;
      m.scale.set(sx, sy, sz);
      m.position.set(
        t * 2.5 + (rand() - 0.5) * 0.25,
        (rand() - 0.35) * 0.34,
        (rand() - 0.5) * 0.55,
      );
      m.rotation.set(rand() * 0.3, rand() * Math.PI, rand() * 0.2);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = false;
      cg.add(m);
    }

    cg.scale.setScalar(spec.scale);
    cg.position.set(spec.x, spec.y, spec.z);
    group.add(cg);

    // Subtle soft projected shadow blob gliding faintly over the sea surface
    const sDisc = new THREE.Mesh(cloudShadowGeo, cloudShadowMat);
    sDisc.position.set(spec.x - 1.5, GRID.waterY + 0.04, spec.z - 1.2);
    sDisc.scale.setScalar(spec.scale);
    group.add(sDisc);

    clouds.push({
      group: cg,
      speed: spec.speed,
      baseY: spec.y,
      baseZ: spec.z,
      bobPhase: rand() * Math.PI * 2,
      shadowDisc: sDisc,
    });
  }

  // ---- 2. Gentle Floating Coastal Water Buoys ----
  const buoyFloatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.terracotta,
      roughness: 0.8,
      metalness: 0.0,
    }),
  );
  const buoyRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.creamCap,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );
  const buoyPostMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.bark,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const lanternMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffe8b8',
      emissive: new THREE.Color('#ffbd5c'),
      emissiveIntensity: 0.15,
      roughness: 0.35,
      metalness: 0.0,
    }),
  );

  const floatGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.3, 0.22, 8));
  const ringGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.045, 6, 10));
  ringGeo.rotateX(Math.PI / 2);
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.042, 0.42, 6));
  postGeo.translate(0, 0.28, 0);
  const lanternGeo = trackGeo(new THREE.DodecahedronGeometry(0.095, 0));
  lanternGeo.translate(0, 0.52, 0);
  const capGeo = trackGeo(new THREE.ConeGeometry(0.115, 0.1, 6));
  capGeo.translate(0, 0.62, 0);

  const buoySpecs = [
    { x: 6.8, z: 5.8, phase: 0.0 },
    { x: -7.1, z: 4.8, phase: 2.1 },
    { x: 5.9, z: -6.9, phase: 4.2 },
  ];

  const buoys: BuoyEntry[] = buoySpecs.map((b) => {
    const bg = new THREE.Group();
    const base = new THREE.Mesh(floatGeo, buoyFloatMat);
    base.castShadow = true;
    base.receiveShadow = true;
    bg.add(base);

    const stripe = new THREE.Mesh(ringGeo, buoyRingMat);
    stripe.position.y = 0.06;
    bg.add(stripe);

    const post = new THREE.Mesh(postGeo, buoyPostMat);
    post.castShadow = true;
    bg.add(post);

    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    bg.add(lantern);

    const cap = new THREE.Mesh(capGeo, buoyFloatMat);
    cap.castShadow = true;
    bg.add(cap);

    bg.position.set(b.x, GRID.waterY + 0.04, b.z);
    group.add(bg);

    return { group: bg, baseX: b.x, baseZ: b.z, phase: b.phase };
  });

  return {
    group,
    setStyle: (cloudColor, cloudOpacity, lanternGlow) => {
      cloudMat.color.copy(cloudColor);
      cloudMat.opacity = cloudOpacity;
      cloudShadowMat.opacity = Math.max(0.15, (cloudOpacity - 0.5) * 1.9);
      lanternMat.emissiveIntensity = lanternGlow;
    },
    update: (elapsed: number, dt: number) => {
      // Drift clouds slowly left-to-right across the sky and wrap cleanly at ±24
      for (const c of clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 24) {
          c.group.position.x = -24;
        }
        c.group.position.y =
          c.baseY + Math.sin(elapsed * 0.35 + c.bobPhase) * 0.16;
        if (c.shadowDisc) {
          c.shadowDisc.position.x = c.group.position.x - 1.5;
          c.shadowDisc.position.z = c.baseZ - 1.1;
        }
      }

      // Gently bob & rock water buoys on the calm wave swell
      for (const b of buoys) {
        b.group.position.y =
          GRID.waterY +
          0.03 +
          Math.sin(elapsed * 1.45 + b.phase) * 0.055 +
          Math.cos(elapsed * 0.9 + b.phase) * 0.025;
        b.group.rotation.z = Math.sin(elapsed * 1.1 + b.phase) * 0.085;
        b.group.rotation.x = Math.cos(elapsed * 0.85 + b.phase * 1.3) * 0.075;
      }
    },
    dispose: () => {
      cloudShadowTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
