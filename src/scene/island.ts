import * as THREE from 'three';
import type { IslandDef, IslandTheme } from './archipelago';
import { createSeededRandom, GRID, PALETTE } from './constants';
import type { ProceduralTextureSet } from './textures';

export interface IslandAssembly {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Creates a rounded beveled square tile geometry whose flat top rests at y = 0,
 * extending downward by `height`, so every 10x10 grass cell sits cleanly flush at GRID.tileTopY.
 */
function createBeveledTileGeometry(
  size: number,
  height: number,
  cornerRadius: number,
  bevelSize: number,
): THREE.BufferGeometry {
  const half = size / 2 - bevelSize;
  const r = Math.min(cornerRadius, half * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const depth = Math.max(0.02, height - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 4,
  });

  // Extrude runs along +Z; rotate so the flat beveled face points upward (+Y)
  geo.rotateX(-Math.PI / 2);

  // Align top face precisely at y = 0
  geo.computeBoundingBox();
  const maxY = geo.boundingBox!.max.y;
  geo.translate(0, -maxY, 0);

  // Normalize UVs across the tile footprint so the procedural grain maps crisply
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const invSize = 1 / size;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * invSize + 0.5, pos.getZ(i) * invSize + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a rounded square ring / plinth geometry with beveled top edges.
 */
function createRoundedSlabGeometry(
  width: number,
  depth: number,
  height: number,
  radius: number,
  bevel: number,
): THREE.BufferGeometry {
  const hw = width / 2 - bevel;
  const hd = depth / 2 - bevel;
  const r = Math.min(radius, hw * 0.45, hd * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, height - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const maxY = geo.boundingBox!.max.y;
  geo.translate(0, -maxY, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a faceted, naturally sculpted coastal cliff skirt beneath the square deck,
 * tapering organically below the waterline with deterministic rock facet jitter.
 */
function createSculptedRockTierGeometry(
  topHalf: number,
  bottomHalf: number,
  height: number,
  cornerRoundness: number,
  seed: number,
  jitterAmount: number,
): THREE.BufferGeometry {
  const rand = createSeededRandom(seed);
  const radialSegments = 48;
  const heightSegments = 4;

  // Build vertices around a rounded-square contour tapering downward
  const positions: number[] = [];
  const indices: number[] = [];

  const sampleRoundedSquare = (angle: number, half: number, power: number) => {
    const cx = Math.cos(angle);
    const sz = Math.sin(angle);
    // Superellipse curve blends crisply between square and soft coastal oval
    const x = Math.sign(cx) * Math.pow(Math.abs(cx), power) * half;
    const z = Math.sign(sz) * Math.pow(Math.abs(sz), power) * half;
    return { x, z };
  };

  for (let iy = 0; iy <= heightSegments; iy++) {
    const v = iy / heightSegments; // 0 = top, 1 = bottom
    const y = -v * height;
    const half = THREE.MathUtils.lerp(topHalf, bottomHalf, v);
    const power = THREE.MathUtils.lerp(cornerRoundness, Math.min(0.85, cornerRoundness + 0.25), v);

    for (let ir = 0; ir <= radialSegments; ir++) {
      const a = (ir / radialSegments) * Math.PI * 2;
      const base = sampleRoundedSquare(a, half, power);
      // Keep seams matched cleanly between ir=0 and ir=radialSegments
      const isSeam = ir === radialSegments;
      const n = isSeam ? 0 : (rand() - 0.5) * 2;
      const bulge =
        (Math.sin(a * 5 + v * 3.1 + seed) * 0.55 +
          Math.cos(a * 9 - v * 2.4) * 0.45 +
          n * 0.45) *
        jitterAmount *
        (0.35 + 0.65 * Math.sin(v * Math.PI * 0.9 + 0.25));

      const len = Math.hypot(base.x, base.z) || 1;
      const x = base.x + (base.x / len) * bulge;
      const z = base.z + (base.z / len) * bulge;
      const yJitter = v > 0 && v < 1 ? (rand() - 0.5) * 0.06 : 0;
      positions.push(x, y + yJitter, z);
    }
  }

  // Copy exact seam vertex positions so ring closes without cracks
  const stride = radialSegments + 1;
  for (let iy = 0; iy <= heightSegments; iy++) {
    const rowStart = iy * stride * 3;
    const seamStart = (iy * stride + radialSegments) * 3;
    positions[seamStart] = positions[rowStart];
    positions[seamStart + 1] = positions[rowStart + 1];
    positions[seamStart + 2] = positions[rowStart + 2];
  }

  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ir = 0; ir < radialSegments; ir++) {
      const a = iy * stride + ir;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward facing winding (CCW viewed from outside)
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap top so no light leaks into rock interior
  const topCenterIdx = positions.length / 3;
  positions.push(0, 0, 0);
  for (let ir = 0; ir < radialSegments; ir++) {
    indices.push(topCenterIdx, ir + 1, ir);
  }

  let geo: THREE.BufferGeometry = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);

  // Convert to non-indexed for crisp Monument Valley low-poly flat facet shading
  if (geo.index) {
    const nonIndexed = geo.toNonIndexed();
    geo.dispose();
    geo = nonIndexed;
  }
  geo.computeVertexNormals();

  // Simple cylindrical planar UVs for the rock strata bump map
  const posAttr = geo.attributes.position;
  const uvs = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    uvs[i * 2] = (Math.atan2(pz, px) / (Math.PI * 2) + 0.5) * 4.0;
    uvs[i * 2 + 1] = py * 0.9;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  return geo;
}

/**
 * Generates a faceted coastal boulder geometry pivoted at bottom-center.
 */
function createBoulderGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const rand = createSeededRandom(seed);
  const base = new THREE.DodecahedronGeometry(radius, 0);
  const nonIndexed = base.index ? base.toNonIndexed() : base;
  if (nonIndexed !== base) {
    base.dispose();
  }

  const pos = nonIndexed.attributes.position;
  // Quantized vertex perturbation keyed by rounded position keeps facets welded
  const offsetMap = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let off = offsetMap.get(key);
    if (!off) {
      off = new THREE.Vector3(
        (rand() - 0.5) * radius * 0.34,
        (rand() - 0.5) * radius * 0.25,
        (rand() - 0.5) * radius * 0.34,
      );
      offsetMap.set(key, off);
    }
    // Slightly flatten boulders vertically for natural coastal pebbles
    pos.setXYZ(i, x + off.x, (y + off.y) * 0.72, z + off.z);
  }
  nonIndexed.computeBoundingBox();
  const minY = nonIndexed.boundingBox!.min.y;
  nonIndexed.translate(0, -minY, 0);
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds the complete composite Phase 1 island diorama:
 * 1. 10x10 InstancedMesh beveled sage grass tiles (flat top at GRID.tileTopY)
 * 2. Beveled cream limestone coping deck & 4 terracotta-inlaid corner capstones
 * 3. Subtle terracotta recessed frieze band echoing Townscaper architecture
 * 4. Sculpted natural layered sandstone & coastal rock base tapering below water
 * 5. Tucked shoreline boulders & soft contact shadow grounding
 */
export function buildIsland(textures: ProceduralTextureSet): IslandAssembly {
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

  const rand = createSeededRandom(1337);

  // ---- Matte Pastel Materials (high roughness, zero glossy neon) ----
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff', // Per-instance tint supplies sage variation
      map: textures.grassMap,
      bumpMap: textures.grassBump,
      bumpScale: 0.012,
      roughness: 0.93,
      metalness: 0.0,
    }),
  );

  const creamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.creamWall,
      map: textures.stoneMap,
      bumpMap: textures.stoneBump,
      bumpScale: 0.014,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const creamCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.creamCap,
      map: textures.stoneMap,
      bumpMap: textures.stoneBump,
      bumpScale: 0.01,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.terracotta,
      map: textures.stoneMap,
      bumpMap: textures.stoneBump,
      bumpScale: 0.012,
      roughness: 0.82,
      metalness: 0.0,
    }),
  );

  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.sandLedge,
      bumpMap: textures.rockBump,
      bumpScale: 0.025,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    }),
  );

  const rockUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.rockUpper,
      bumpMap: textures.rockBump,
      bumpScale: 0.032,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
    }),
  );

  const rockMidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.rockMid,
      bumpMap: textures.rockBump,
      bumpScale: 0.036,
      roughness: 0.97,
      metalness: 0.0,
      flatShading: true,
    }),
  );

  const boulderLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.pebbleLight,
      bumpMap: textures.rockBump,
      bumpScale: 0.028,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    }),
  );

  const boulderDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.pebbleDark,
      bumpMap: textures.rockBump,
      bumpScale: 0.03,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    }),
  );

  // ---- 1. 10x10 Instanced Beveled Sage Grass Tiles ----
  const tileVisualSize = GRID.tileSize - GRID.tileGap;
  const tileGeo = trackGeo(
    createBeveledTileGeometry(tileVisualSize, GRID.tileHeight, 0.06, 0.024),
  );
  const tileCount = GRID.size * GRID.size;
  const tileMesh = new THREE.InstancedMesh(tileGeo, grassMat, tileCount);
  tileMesh.castShadow = true;
  tileMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const offsetStart = -GRID.halfSpan + GRID.tileSize / 2;

  let idx = 0;
  for (let row = 0; row < GRID.size; row++) {
    for (let col = 0; col < GRID.size; col++) {
      const x = offsetStart + col * GRID.tileSize;
      const z = offsetStart + row * GRID.tileSize;
      dummy.position.set(x, GRID.tileTopY, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tileMesh.setMatrixAt(idx, dummy.matrix);

      // Soft Townscaper-style tonal patchwork across the sage plateau
      const variantHex =
        PALETTE.grassVariants[Math.floor(rand() * PALETTE.grassVariants.length)];
      color.set(variantHex);
      // Slight gentle brightening near center for natural sunlit focus
      const distNorm =
        Math.hypot(col - 4.5, row - 4.5) / (GRID.size * 0.72);
      color.offsetHSL(
        (rand() - 0.5) * 0.012,
        (rand() - 0.5) * 0.02,
        (1 - distNorm) * 0.022 + (rand() - 0.5) * 0.016,
      );
      tileMesh.setColorAt(idx, color);
      idx++;
    }
  }
  tileMesh.instanceMatrix.needsUpdate = true;
  if (tileMesh.instanceColor) tileMesh.instanceColor.needsUpdate = true;
  tileMesh.computeBoundingSphere();
  group.add(tileMesh);

  // Dark soil/bed slab tucked directly beneath tiles so gaps read warmly, never see-through
  const soilBedY = GRID.tileTopY - GRID.tileHeight + 0.02;
  const soilGeo = trackGeo(
    createRoundedSlabGeometry(GRID.span + 0.06, GRID.span + 0.06, 0.14, 0.18, 0.02),
  );
  const soilMesh = new THREE.Mesh(soilGeo, sandMat);
  soilMesh.position.y = soilBedY + 0.04;
  soilMesh.receiveShadow = true;
  soilMesh.castShadow = true;
  group.add(soilMesh);

  // ---- 2. Cream Limestone Coping Frame & Corner Capstones ----
  const copingSpan = GRID.span + 0.64;
  const copingTopY = GRID.tileTopY - 0.04;
  const copingGeo = trackGeo(
    createRoundedSlabGeometry(copingSpan, copingSpan, 0.24, 0.28, 0.045),
  );
  const copingMesh = new THREE.Mesh(copingGeo, creamMat);
  copingMesh.position.y = copingTopY;
  copingMesh.castShadow = true;
  copingMesh.receiveShadow = true;
  group.add(copingMesh);

  // 4 delicate corner capstones topped with dusty terracotta tiles (clear of the 10x10 grid)
  const cornerDist = copingSpan / 2 - 0.13;
  const capGeo = trackGeo(createRoundedSlabGeometry(0.32, 0.32, 0.1, 0.05, 0.018));
  const inlayGeo = trackGeo(createRoundedSlabGeometry(0.18, 0.18, 0.04, 0.025, 0.008));
  const corners = [
    [-cornerDist, -cornerDist],
    [cornerDist, -cornerDist],
    [cornerDist, cornerDist],
    [-cornerDist, cornerDist],
  ];
  for (const [cx, cz] of corners) {
    const cap = new THREE.Mesh(capGeo, creamCapMat);
    cap.position.set(cx, GRID.tileTopY + 0.035, cz);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    const inlay = new THREE.Mesh(inlayGeo, terracottaMat);
    inlay.position.set(cx, GRID.tileTopY + 0.065, cz);
    inlay.castShadow = true;
    inlay.receiveShadow = true;
    group.add(inlay);
  }

  // ---- 3. Recessed Terracotta Accent Frieze Band ----
  const friezeTopY = copingTopY - 0.21;
  const friezeGeo = trackGeo(
    createRoundedSlabGeometry(GRID.span + 0.36, GRID.span + 0.36, 0.14, 0.24, 0.025),
  );
  const friezeMesh = new THREE.Mesh(friezeGeo, terracottaMat);
  friezeMesh.position.y = friezeTopY;
  friezeMesh.castShadow = true;
  friezeMesh.receiveShadow = true;
  group.add(friezeMesh);

  // Subtle cream foundation sill right below the terracotta frieze
  const sillTopY = friezeTopY - 0.12;
  const sillGeo = trackGeo(
    createRoundedSlabGeometry(GRID.span + 0.52, GRID.span + 0.52, 0.16, 0.34, 0.03),
  );
  const sillMesh = new THREE.Mesh(sillGeo, sandMat);
  sillMesh.position.y = sillTopY;
  sillMesh.castShadow = true;
  sillMesh.receiveShadow = true;
  group.add(sillMesh);

  // ---- 4. Sculpted Natural Layered Coastal Rock Base ----
  const rockTopY = sillTopY - 0.06;

  // Upper sandstone terrace rock tier
  const upperRockGeo = trackGeo(
    createSculptedRockTierGeometry(GRID.halfSpan + 0.42, GRID.halfSpan + 0.88, 0.62, 0.38, 701, 0.24),
  );
  const upperRock = new THREE.Mesh(upperRockGeo, rockUpperMat);
  upperRock.position.y = rockTopY;
  upperRock.castShadow = true;
  upperRock.receiveShadow = true;
  group.add(upperRock);

  // Lower coastal cliff tier descending beneath water level (y = -1.65)
  const lowerRockGeo = trackGeo(
    createSculptedRockTierGeometry(GRID.halfSpan + 0.82, GRID.halfSpan + 0.35, 1.45, 0.56, 919, 0.34),
  );
  const lowerRock = new THREE.Mesh(lowerRockGeo, rockMidMat);
  lowerRock.position.y = rockTopY - 0.54;
  lowerRock.castShadow = true;
  lowerRock.receiveShadow = true;
  group.add(lowerRock);

  // ---- 5. Tucked Coastal Boulders & Shoreline Pebble Outcrops ----
  const boulderSpecs: Array<{
    x: number;
    z: number;
    r: number;
    y: number;
    dark?: boolean;
    terracottaAccent?: boolean;
  }> = [
    { x: 5.55, z: 3.1, r: 0.46, y: -0.14 },
    { x: 5.82, z: 2.35, r: 0.28, y: -0.1, dark: true },
    { x: 4.3, z: 5.6, r: 0.52, y: -0.18, dark: true },
    { x: 3.55, z: 5.85, r: 0.29, y: -0.09 },
    { x: -2.4, z: 5.68, r: 0.48, y: -0.14 },
    { x: -3.15, z: 5.55, r: 0.26, y: -0.08, dark: true },
    { x: -5.65, z: 4.2, r: 0.5, y: -0.16, dark: true },
    { x: -5.72, z: -1.8, r: 0.44, y: -0.13 },
    { x: -5.55, z: -2.55, r: 0.28, y: -0.09, dark: true },
    { x: -4.1, z: -5.62, r: 0.46, y: -0.14 },
    { x: 1.9, z: -5.72, r: 0.54, y: -0.17, dark: true },
    { x: 2.7, z: -5.58, r: 0.31, y: -0.09 },
    { x: 5.65, z: -3.85, r: 0.45, y: -0.14 },
    { x: 5.52, z: -4.55, r: 0.25, y: -0.08, terracottaAccent: true },
    { x: -0.85, z: 5.8, r: 0.24, y: -0.08, terracottaAccent: true },
  ];

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.shadowDisc,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  shadowGeo.rotateX(-Math.PI / 2);

  boulderSpecs.forEach((b, i) => {
    const bGeo = trackGeo(createBoulderGeometry(b.r, 2000 + i * 31));
    const mat = b.terracottaAccent
      ? terracottaMat
      : b.dark
        ? boulderDarkMat
        : boulderLightMat;
    const boulder = new THREE.Mesh(bGeo, mat);
    boulder.position.set(b.x, b.y, b.z);
    boulder.rotation.y = rand() * Math.PI * 2;
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    group.add(boulder);

    // Subtle soft contact shadow disc sitting just above the water surface around the stone base
    const sMesh = new THREE.Mesh(shadowGeo, shadowMat);
    sMesh.position.set(b.x, GRID.waterY + 0.03, b.z);
    sMesh.scale.set(b.r * 2.5, 1, b.r * 2.5);
    group.add(sMesh);
  });

  // Small stepped coastal stair/ledge accents nestled on two opposite faces for diorama charm
  const stepGeo = trackGeo(createRoundedSlabGeometry(1.5, 0.36, 0.14, 0.05, 0.018));
  const stepMat = creamMat;
  const frontStep = new THREE.Mesh(stepGeo, stepMat);
  frontStep.position.set(0, sillTopY + 0.02, GRID.halfSpan + 0.48);
  frontStep.castShadow = true;
  frontStep.receiveShadow = true;
  group.add(frontStep);

  const sideStep = new THREE.Mesh(stepGeo, stepMat);
  sideStep.position.set(GRID.halfSpan + 0.48, sillTopY + 0.02, 0);
  sideStep.rotation.y = Math.PI / 2;
  sideStep.castShadow = true;
  sideStep.receiveShadow = true;
  group.add(sideStep);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface OuterIslandAssembly {
  id: IslandDef['id'];
  group: THREE.Group;
  setDiscovered: (discovered: boolean, instant?: boolean) => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

const OUTER_THEME_PALETTES: Record<
  Exclude<IslandTheme, 'meadow'>,
  {
    tiles: string[];
    coping: string;
    frieze: string;
    sand: string;
    rockUpper: string;
    rockMid: string;
    boulder: string;
    mist: string;
    rockDepth: number;
  }
> = {
  sandy: {
    tiles: ['#e9d8b3', '#e2cf9f', '#efe1c2', '#e6d3ab'],
    coping: '#f3e9d6',
    frieze: '#d9a480',
    sand: '#dfd0b2',
    rockUpper: '#cfb996',
    rockMid: '#b59d7e',
    boulder: '#d9c6a9',
    mist: '#dde4e8',
    rockDepth: 1.25,
  },
  pine: {
    tiles: ['#6b513e', '#624937', '#745945', '#5d4534'],
    coping: '#a9b583',
    frieze: '#7f624c',
    sand: '#8d7b64',
    rockUpper: '#7b6856',
    rockMid: '#645446',
    boulder: '#86725e',
    mist: '#d9e3d5',
    rockDepth: 1.45,
  },
  cliff: {
    tiles: ['#e2c3ae', '#e9cfc0', '#d8b69e', '#e5c9b6'],
    coping: '#f2e6d8',
    frieze: '#c87c60',
    sand: '#d8c2ad',
    rockUpper: '#c29982',
    rockMid: '#a17b68',
    boulder: '#c9a690',
    mist: '#e1dde4',
    rockDepth: 1.85,
  },
};

const CREATIVE_PINE_PALETTE = {
  tiles: ['#84a883', '#7ba07a', '#8eb28d', '#759974'],
  coping: '#d7dfd5',
  frieze: '#6b8577',
  sand: '#b2c0ae',
  rockUpper: '#8f9e98',
  rockMid: '#71807d',
  boulder: '#96a59e',
  mist: '#d2dce2',
  rockDepth: 1.5,
};

const _dimTint = new THREE.Color('#7f909e');
const _whiteTint = new THREE.Color('#ffffff');

/**
 * Builds a smaller themed outer island (Sandy Cove, Pine Outcrop, or Cliffside Terrace)
 * with a soft misty "Undiscovered" shroud and dimmed palette that smoothly brightens
 * into sunlit pastel hues when connected via a bridge.
 */
export function buildOuterIsland(
  def: IslandDef,
  textures: ProceduralTextureSet,
  creative = false,
): OuterIslandAssembly {
  const theme =
    creative && def.theme === 'pine'
      ? CREATIVE_PINE_PALETTE
      : OUTER_THEME_PALETTES[def.theme === 'meadow' ? 'sandy' : def.theme];
  const group = new THREE.Group();
  group.position.set(def.centerX, 0, def.centerZ);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const tintableMats: Array<{ mat: THREE.MeshStandardMaterial; base: THREE.Color }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTintMat = (hex: string, roughness: number, flatShading = false, map?: THREE.Texture, bumpMap?: THREE.Texture) => {
    const base = new THREE.Color(hex);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: base.clone(),
        ...(map ? { map } : {}),
        ...(bumpMap ? { bumpMap, bumpScale: 0.018 } : {}),
        roughness,
        metalness: 0.0,
        flatShading,
      }),
    );
    tintableMats.push({ mat, base });
    return mat;
  };

  const rand = createSeededRandom(def.seed);
  const spanX = def.maxCol - def.minCol + 1;
  const spanZ = def.maxRow - def.minRow + 1;
  const halfX = spanX / 2;
  const halfZ = spanZ / 2;

  // Instanced top tiles aligned identically to GRID.tileTopY so buildings & chests sit flush
  const tileMat = trackTintMat('#ffffff', 0.92, false, textures.grassMap, textures.grassBump);
  const tileVisualSize = GRID.tileSize - GRID.tileGap;
  const tileGeo = trackGeo(createBeveledTileGeometry(tileVisualSize, GRID.tileHeight, 0.06, 0.024));
  const tileMesh = new THREE.InstancedMesh(tileGeo, tileMat, spanX * spanZ);
  tileMesh.castShadow = true;
  tileMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let idx = 0;
  for (let row = 0; row < spanZ; row++) {
    for (let col = 0; col < spanX; col++) {
      const lx = -halfX + 0.5 + col * GRID.tileSize;
      const lz = -halfZ + 0.5 + row * GRID.tileSize;
      dummy.position.set(lx, GRID.tileTopY, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tileMesh.setMatrixAt(idx, dummy.matrix);

      c.set(theme.tiles[Math.floor(rand() * theme.tiles.length)]);
      c.offsetHSL((rand() - 0.5) * 0.015, (rand() - 0.5) * 0.02, (rand() - 0.5) * 0.02);
      tileMesh.setColorAt(idx, c);
      idx++;
    }
  }
  tileMesh.instanceMatrix.needsUpdate = true;
  if (tileMesh.instanceColor) tileMesh.instanceColor.needsUpdate = true;
  tileMesh.computeBoundingSphere();
  group.add(tileMesh);

  // Layered coping deck, frieze band & sculpted rock base
  const copingMat = trackTintMat(theme.coping, 0.88, false, textures.stoneMap, textures.stoneBump);
  const friezeMat = trackTintMat(theme.frieze, 0.84, false, textures.stoneMap, textures.stoneBump);
  const sandMat = trackTintMat(theme.sand, 0.95, true, undefined, textures.rockBump);
  const rockUpperMat = trackTintMat(theme.rockUpper, 0.95, true, undefined, textures.rockBump);
  const rockMidMat = trackTintMat(theme.rockMid, 0.97, true, undefined, textures.rockBump);
  const boulderMat = trackTintMat(theme.boulder, 0.94, true, undefined, textures.rockBump);

  const soilGeo = trackGeo(createRoundedSlabGeometry(spanX + 0.08, spanZ + 0.08, 0.14, 0.18, 0.02));
  const soil = new THREE.Mesh(soilGeo, sandMat);
  soil.position.y = GRID.tileTopY - GRID.tileHeight + 0.06;
  soil.receiveShadow = true;
  group.add(soil);

  const copingGeo = trackGeo(createRoundedSlabGeometry(spanX + 0.56, spanZ + 0.56, 0.22, 0.26, 0.04));
  const coping = new THREE.Mesh(copingGeo, copingMat);
  coping.position.y = GRID.tileTopY - 0.04;
  coping.castShadow = true;
  coping.receiveShadow = true;
  group.add(coping);

  const friezeGeo = trackGeo(createRoundedSlabGeometry(spanX + 0.34, spanZ + 0.34, 0.14, 0.22, 0.024));
  const frieze = new THREE.Mesh(friezeGeo, friezeMat);
  frieze.position.y = GRID.tileTopY - 0.24;
  frieze.castShadow = true;
  frieze.receiveShadow = true;
  group.add(frieze);

  const sillGeo = trackGeo(createRoundedSlabGeometry(spanX + 0.48, spanZ + 0.48, 0.16, 0.3, 0.028));
  const sill = new THREE.Mesh(sillGeo, sandMat);
  sill.position.y = GRID.tileTopY - 0.36;
  sill.receiveShadow = true;
  group.add(sill);

  const rockTopY = GRID.tileTopY - 0.42;
  const upperRockGeo = trackGeo(
    createSculptedRockTierGeometry(
      Math.max(halfX, halfZ) + 0.32,
      Math.max(halfX, halfZ) + 0.65,
      0.56,
      0.42,
      def.seed + 17,
      0.22,
    ),
  );
  const upperRock = new THREE.Mesh(upperRockGeo, rockUpperMat);
  upperRock.position.y = rockTopY;
  upperRock.castShadow = true;
  upperRock.receiveShadow = true;
  group.add(upperRock);

  const lowerRockGeo = trackGeo(
    createSculptedRockTierGeometry(
      Math.max(halfX, halfZ) + 0.6,
      Math.max(halfX, halfZ) + 0.2,
      theme.rockDepth,
      0.58,
      def.seed + 83,
      0.3,
    ),
  );
  const lowerRock = new THREE.Mesh(lowerRockGeo, rockMidMat);
  lowerRock.position.y = rockTopY - 0.48;
  lowerRock.receiveShadow = true;
  group.add(lowerRock);

  // Cute tucked coastal boulders around the perimeter
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + rand() * 0.45;
    const dist = Math.max(halfX, halfZ) + 0.56;
    const r = 0.26 + rand() * 0.22;
    const bGeo = trackGeo(createBoulderGeometry(r, def.seed + 500 + i * 29));
    const b = new THREE.Mesh(bGeo, boulderMat);
    b.position.set(Math.cos(angle) * dist, -0.11, Math.sin(angle) * dist);
    b.rotation.y = rand() * Math.PI * 2;
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // Soft low-poly coastal mist veil hovering over Undiscovered islands
  const mistGroup = new THREE.Group();
  const mistMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: theme.mist,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const mistVeilGeo = trackGeo(
    createRoundedSlabGeometry(spanX + 1.15, spanZ + 1.15, 0.28, 0.85, 0.1),
  );
  const mistVeil = new THREE.Mesh(mistVeilGeo, mistMat);
  mistVeil.position.y = GRID.tileTopY + 0.52;
  mistGroup.add(mistVeil);

  const puffGeo = trackGeo(new THREE.DodecahedronGeometry(0.95, 0));
  const mistPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }> = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand() * 0.3;
    const px = Math.cos(a) * (halfX * 0.68);
    const pz = Math.sin(a) * (halfZ * 0.68);
    const py = GRID.tileTopY + 0.65 + rand() * 0.22;
    const pm = new THREE.Mesh(puffGeo, mistMat);
    pm.position.set(px, py, pz);
    pm.scale.set(1.2 + rand() * 0.45, 0.42 + rand() * 0.16, 1.1 + rand() * 0.4);
    mistGroup.add(pm);
    mistPuffs.push({ mesh: pm, baseX: px, baseY: py, phase: rand() * Math.PI * 2 });
  }
  group.add(mistGroup);

  // Campaign mode: lush paddy-terrace accents on Fertile Farm Island.
  // Creative mode: scenic low-poly highland pine trees around the Pine Highland rim.
  if (def.theme === 'pine' && creative) {
    const pineLeafMat = trackTintMat('#5f8c60', 0.9, true);
    const pineBarkMat = trackTintMat(PALETTE.bark, 0.95, true);
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.06, 0.28, 5));
    const coneGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.64, 6));
    const rimSpots: Array<[number, number]> = [
      [-halfX - 0.16, -halfZ - 0.14],
      [halfX + 0.15, -halfZ - 0.16],
      [-halfX - 0.14, halfZ + 0.12],
      [halfX + 0.16, halfZ + 0.14],
    ];
    for (const [rx, rz] of rimSpots) {
      const tr = new THREE.Mesh(trunkGeo, pineBarkMat);
      tr.position.set(rx, GRID.tileTopY + 0.06, rz);
      group.add(tr);
      const co = new THREE.Mesh(coneGeo, pineLeafMat);
      co.position.set(rx, GRID.tileTopY + 0.43, rz);
      co.castShadow = true;
      group.add(co);
    }
  } else if (def.theme === 'pine') {
    const lushLeafMat = trackTintMat('#6f9f4c', 0.9, true);
    const soilTrimMat = trackTintMat('#523a2c', 0.96, true);
    const ditchWaterMat = trackTintMat('#63b0b2', 0.35, true);
    const bedGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.12, 0.42));
    const sproutGeo = trackGeo(new THREE.ConeGeometry(0.09, 0.24, 5));
    const ditchGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.06, 0.16));
    const rimSpots: Array<[number, number]> = [
      [-halfX - 0.15, -halfZ - 0.13],
      [halfX + 0.14, -halfZ - 0.15],
      [-halfX - 0.13, halfZ + 0.11],
      [halfX + 0.15, halfZ + 0.13],
    ];
    for (const [rx, rz] of rimSpots) {
      const bed = new THREE.Mesh(bedGeo, soilTrimMat);
      bed.position.set(rx, GRID.tileTopY - 0.02, rz);
      bed.receiveShadow = true;
      group.add(bed);
      const ditch = new THREE.Mesh(ditchGeo, ditchWaterMat);
      ditch.position.set(rx, GRID.tileTopY + 0.03, rz);
      group.add(ditch);
      for (const sx of [-0.1, 0.1]) {
        const sp = new THREE.Mesh(sproutGeo, lushLeafMat);
        sp.position.set(rx + sx, GRID.tileTopY + 0.14, rz + (sx < 0 ? -0.1 : 0.1));
        sp.castShadow = true;
        group.add(sp);
      }
    }
  }

  // Smooth discovery reveal interpolation (0 = misty undiscovered, 1 = sunlit unlocked)
  let targetBlend = 0;
  let currentBlend = 0;
  const applyBlend = (b: number) => {
    const dimMix = 0.5 + b * 0.5;
    for (let i = 0; i < tintableMats.length; i++) {
      const item = tintableMats[i];
      if (item.base.r === 1 && item.base.g === 1 && item.base.b === 1) {
        item.mat.color.copy(_dimTint).lerp(_whiteTint, b);
      } else {
        item.mat.color.copy(_dimTint).lerp(item.base, dimMix);
      }
    }
    const mistAlpha = Math.max(0, 1 - b);
    mistMat.opacity = mistAlpha * 0.36;
    mistGroup.visible = mistAlpha > 0.01;
    mistGroup.position.y = b * 0.7;
  };
  applyBlend(0);

  return {
    id: def.id,
    group,
    setDiscovered: (discovered: boolean, instant = false) => {
      targetBlend = discovered ? 1 : 0;
      if (instant) {
        currentBlend = targetBlend;
        applyBlend(currentBlend);
      }
    },
    update: (elapsed: number, dt: number) => {
      if (Math.abs(currentBlend - targetBlend) > 0.002) {
        currentBlend = THREE.MathUtils.damp(currentBlend, targetBlend, 3.8, dt);
        applyBlend(currentBlend);
      }
      if (mistGroup.visible) {
        for (let i = 0; i < mistPuffs.length; i++) {
          const mp = mistPuffs[i];
          mp.mesh.position.x = mp.baseX + Math.sin(elapsed * 0.35 + mp.phase) * 0.28;
          mp.mesh.position.y = mp.baseY + Math.cos(elapsed * 0.48 + mp.phase) * 0.08;
        }
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

interface ExpansionPalette {
  tiles: readonly string[];
  coping: string;
  frieze: string;
  sand: string;
  rockUpper: string;
  rockMid: string;
}

const MEADOW_EXPANSION_PALETTE: ExpansionPalette = {
  tiles: PALETTE.grassVariants,
  coping: PALETTE.creamCap,
  frieze: PALETTE.terracottaSoft,
  sand: PALETTE.sandLedge,
  rockUpper: PALETTE.rockUpper,
  rockMid: PALETTE.rockMid,
};

function resolveExpansionPalette(
  theme: IslandTheme,
  creative: boolean,
): ExpansionPalette {
  if (theme === 'meadow') return MEADOW_EXPANSION_PALETTE;
  if (creative && theme === 'pine') return CREATIVE_PINE_PALETTE;
  return OUTER_THEME_PALETTES[theme];
}

export function getIslandFloorHex(
  theme: IslandTheme,
  creative = false,
): string {
  return resolveExpansionPalette(theme, creative).tiles[0];
}

/**
 * Shared geometry & per-theme material library for 3x3 island expansion tiles.
 * Each tile sits flush at GRID.tileTopY and inherits the floor palette of the
 * island it expands.
 */
export class ExpansionTileLibrary {
  private readonly textures: ProceduralTextureSet;
  private readonly tileGeo: THREE.BufferGeometry;
  private readonly copingGeo: THREE.BufferGeometry;
  private readonly friezeGeo: THREE.BufferGeometry;
  private readonly rockGeo: THREE.BufferGeometry;
  private readonly materials: THREE.Material[] = [];
  private readonly themeMats = new Map<
    string,
    {
      tiles: THREE.MeshStandardMaterial[];
      coping: THREE.MeshStandardMaterial;
      frieze: THREE.MeshStandardMaterial;
      rock: THREE.MeshStandardMaterial;
    }
  >();

  constructor(textures: ProceduralTextureSet) {
    this.textures = textures;
    this.tileGeo = createBeveledTileGeometry(
      GRID.tileSize - 0.015,
      GRID.tileHeight,
      0.045,
      0.016,
    );
    this.copingGeo = createRoundedSlabGeometry(
      GRID.tileSize + 0.04,
      GRID.tileSize + 0.04,
      0.24,
      0.08,
      0.025,
    );
    this.friezeGeo = createRoundedSlabGeometry(
      GRID.tileSize + 0.02,
      GRID.tileSize + 0.02,
      0.16,
      0.08,
      0.02,
    );
    this.rockGeo = createSculptedRockTierGeometry(
      GRID.tileSize * 0.54,
      GRID.tileSize * 0.36,
      1.35,
      0.48,
      1217,
      0.08,
    );
  }

  private getThemeMaterials(theme: IslandTheme, creative: boolean) {
    const key = `${theme}:${creative ? 1 : 0}`;
    const existing = this.themeMats.get(key);
    if (existing) return existing;

    const pal = resolveExpansionPalette(theme, creative);
    const grassLike = theme === 'meadow' || (creative && theme === 'pine');

    const tiles = pal.tiles.map((hex) => {
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: grassLike ? 0.91 : 0.9,
        metalness: 0,
        ...(grassLike
          ? { map: this.textures.grassMap, bumpMap: this.textures.grassBump, bumpScale: 0.015 }
          : { map: this.textures.stoneMap, bumpMap: this.textures.stoneBump, bumpScale: 0.012 }),
      });
      this.materials.push(m);
      return m;
    });

    const coping = new THREE.MeshStandardMaterial({
      color: pal.coping,
      roughness: 0.85,
      metalness: 0,
      map: this.textures.stoneMap,
    });
    const frieze = new THREE.MeshStandardMaterial({
      color: pal.frieze,
      roughness: 0.86,
      metalness: 0,
      map: this.textures.stoneMap,
    });
    const rock = new THREE.MeshStandardMaterial({
      color: pal.rockMid,
      roughness: 0.94,
      metalness: 0,
      flatShading: true,
    });
    this.materials.push(coping, frieze, rock);

    const bundle = { tiles, coping, frieze, rock };
    this.themeMats.set(key, bundle);
    return bundle;
  }

  public buildTile(
    theme: IslandTheme,
    col: number,
    row: number,
    creative = false,
  ): THREE.Group {
    const mats = this.getThemeMaterials(theme, creative);
    const group = new THREE.Group();
    const x = -GRID.halfSpan + (col + 0.5) * GRID.tileSize;
    const z = -GRID.halfSpan + (row + 0.5) * GRID.tileSize;
    group.position.set(x, 0, z);

    const hash = Math.abs(col * 73856093 ^ row * 19349663) % mats.tiles.length;
    const tile = new THREE.Mesh(this.tileGeo, mats.tiles[hash]);
    tile.position.y = GRID.tileTopY;
    tile.castShadow = true;
    tile.receiveShadow = true;
    group.add(tile);

    const coping = new THREE.Mesh(this.copingGeo, mats.coping);
    coping.position.y = GRID.tileTopY - 0.045;
    coping.castShadow = true;
    coping.receiveShadow = true;
    group.add(coping);

    const frieze = new THREE.Mesh(this.friezeGeo, mats.frieze);
    frieze.position.y = GRID.tileTopY - 0.27;
    frieze.castShadow = true;
    frieze.receiveShadow = true;
    group.add(frieze);

    const rock = new THREE.Mesh(this.rockGeo, mats.rock);
    rock.position.y = GRID.tileTopY - 0.4;
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    return group;
  }

  public dispose(): void {
    this.tileGeo.dispose();
    this.copingGeo.dispose();
    this.friezeGeo.dispose();
    this.rockGeo.dispose();
    for (const m of this.materials) {
      m.dispose();
    }
    this.materials.length = 0;
    this.themeMats.clear();
  }
}

