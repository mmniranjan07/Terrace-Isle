import * as THREE from 'three';
import { ARCHIPELAGO_ISLANDS } from './archipelago';
import { createSeededRandom } from './constants';
import type { BlueprintId } from './progression';

export type OceanPoiKind = 'buoy' | 'wreck' | 'atoll' | 'ruin' | 'relic';
export type SailArea = 'main' | 'outer';

export interface OceanPoiDef {
  id: string;
  area: SailArea;
  kind: OceanPoiKind;
  name: string;
  description: string;
  x: number;
  z: number;
  /** Minimum ship tier required to safely salvage primary loot */
  requiredTier: 1 | 2 | 3;
  /** Optional ship or landmark blueprint salvaged at this site */
  blueprint?: BlueprintId;
  /** Minimum ship tier required to haul up the blueprint */
  blueprintMinTier?: 1 | 2 | 3;
  credits: number;
  wood: number;
  stone: number;
}

const COMPASS_LABELS = [
  'East',
  'South-East',
  'South',
  'South-West',
  'West',
  'North-West',
  'North',
  'North-East',
] as const;

export function compassDirection(dx: number, dz: number): string {
  const angle = Math.atan2(dz, dx); // 0 = +X (East), PI/2 = +Z (South)
  const idx = Math.round(angle / (Math.PI / 4));
  return COMPASS_LABELS[((idx % 8) + 8) % 8];
}

interface PoiInstance {
  def: OceanPoiDef;
  group: THREE.Group;
  fogGroup: THREE.Group;
  fogMats: THREE.MeshStandardMaterial[];
  beaconMat: THREE.MeshBasicMaterial;
  beaconMesh: THREE.Mesh;
  glowMat?: THREE.MeshStandardMaterial;
  floatingObj?: THREE.Object3D;
  fogAlpha: number;
  revealed: boolean;
  salvaged: boolean;
  blueprintClaimed: boolean;
  phase: number;
}

/**
 * Manages separated ocean exploration maps:
 * - Main Waters ('main'): clean archipelago sea containing 1 randomly spawned
 *   Sunken Wreck holding the Sailboat Blueprint.
 * - Outer Sea ('outer'): separate uncharted sea map around (0, 0) holding the
 *   Floating Market Buoy, Clipper Wreck, Volcanic Atoll, Distant Ruin Island
 *   (Eiffel Blueprint), and Deep-Sea Relic Site (Taj Mahal Blueprint).
 */
export class OceanPoiManager {
  public readonly group = new THREE.Group();
  public readonly pois: OceanPoiDef[] = [];

  private readonly instances: PoiInstance[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly outerAnchorBuoy = new THREE.Group();
  private activeArea: SailArea = 'main';
  private mainWreckPos: { x: number; z: number } = { x: 25, z: 0 };

  constructor(
    seed: number,
    savedMainWreckPos?: { x: number; z: number } | null,
  ) {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const rand = createSeededRandom(seed + 7919);

    // 1. Main Waters: exactly 1 randomly spawned Sunken Wreck with the Sailboat Blueprint
    let wx = 25;
    let wz = 0;
    if (
      savedMainWreckPos &&
      Number.isFinite(savedMainWreckPos.x) &&
      Number.isFinite(savedMainWreckPos.z)
    ) {
      wx = savedMainWreckPos.x;
      wz = savedMainWreckPos.z;
    } else {
      const baseMainAng = rand() * Math.PI * 2;
      wx = Math.cos(baseMainAng) * 25;
      wz = Math.sin(baseMainAng) * 25;
      for (let attempt = 0; attempt < 60; attempt++) {
        const ang = baseMainAng + rand() * Math.PI * 2;
        const dist = 21 + rand() * 8.5;
        const cx = Math.cos(ang) * dist;
        const cz = Math.sin(ang) * dist;
        const clearIslands = ARCHIPELAGO_ISLANDS.every((isl) => {
          const dx = cx - isl.centerX;
          const dz = cz - isl.centerZ;
          return Math.hypot(dx, dz) > Math.max(isl.halfWidth, isl.halfDepth) + 6.5;
        });
        if (clearIslands) {
          wx = cx;
          wz = cz;
          break;
        }
      }
    }
    this.mainWreckPos = { x: Math.round(wx * 100) / 100, z: Math.round(wz * 100) / 100 };
    this.pois.push({
      id: 'poi-main-wreck',
      area: 'main',
      kind: 'wreck',
      name: 'Sunken Wreck',
      description: 'Half-submerged merchant hull holding the Sailboat Blueprint.',
      x: this.mainWreckPos.x,
      z: this.mainWreckPos.z,
      requiredTier: 1,
      blueprint: 'sloop',
      blueprintMinTier: 1,
      credits: 160,
      wood: 20,
      stone: 10,
    });

    // 2. Outer Sea: separate uncharted ocean map centered at (0, 0)
    const outerSpecs: ReadonlyArray<{
      id: string;
      kind: OceanPoiKind;
      name: string;
      description: string;
      minDist: number;
      maxDist: number;
      requiredTier: 1 | 2 | 3;
      credits: number;
      wood: number;
      stone: number;
      blueprint?: BlueprintId;
      blueprintMinTier?: 1 | 2 | 3;
      angleOffset: number;
    }> = [
      {
        id: 'poi-buoy',
        kind: 'buoy',
        name: 'Floating Market Buoy',
        description: 'Bobbing harbour marker ringed with drifting timber crates.',
        minDist: 14,
        maxDist: 17,
        requiredTier: 1,
        credits: 200,
        wood: 25,
        stone: 10,
        angleOffset: 0.25,
      },
      {
        id: 'poi-clipper-wreck',
        kind: 'wreck',
        name: 'Clipper Graveyard Wreck',
        description: 'Storm-beached vessel carrying the Expedition Clipper Blueprint.',
        minDist: 19,
        maxDist: 23,
        requiredTier: 2,
        credits: 280,
        wood: 22,
        stone: 20,
        blueprint: 'clipper',
        blueprintMinTier: 2,
        angleOffset: 1.5,
      },
      {
        id: 'poi-atoll',
        kind: 'atoll',
        name: 'Volcanic Atoll',
        description: 'Ring-shaped basalt crater glowing softly over warm shallows.',
        minDist: 21,
        maxDist: 25,
        requiredTier: 2,
        credits: 340,
        wood: 0,
        stone: 35,
        angleOffset: 2.75,
      },
      {
        id: 'poi-ruin',
        kind: 'ruin',
        name: 'Distant Ruin Island',
        description: 'Ancient limestone arches guarding the Eiffel Tower Blueprint.',
        minDist: 26,
        maxDist: 30,
        requiredTier: 2,
        credits: 380,
        wood: 25,
        stone: 25,
        blueprint: 'eiffel',
        blueprintMinTier: 3,
        angleOffset: 4.0,
      },
      {
        id: 'poi-relic',
        kind: 'relic',
        name: 'Deep-Sea Relic Site',
        description: 'Submerged sandstone temple holding the Taj Mahal Blueprint.',
        minDist: 30,
        maxDist: 34,
        requiredTier: 3,
        credits: 500,
        wood: 30,
        stone: 35,
        blueprint: 'taj',
        blueprintMinTier: 3,
        angleOffset: 5.2,
      },
    ];

    const baseOuterAngle = rand() * Math.PI * 2;
    const placedOuterPos: Array<{ x: number; z: number }> = [];

    for (const s of outerSpecs) {
      let px = Math.cos(baseOuterAngle + s.angleOffset) * s.minDist;
      let pz = Math.sin(baseOuterAngle + s.angleOffset) * s.minDist;

      for (let attempt = 0; attempt < 40; attempt++) {
        const angle = baseOuterAngle + s.angleOffset + (rand() - 0.5) * 0.7;
        const dist = s.minDist + rand() * (s.maxDist - s.minDist);
        const cx = Math.cos(angle) * dist;
        const cz = Math.sin(angle) * dist;

        const clearOrigin = Math.hypot(cx, cz) > 11.5;
        const clearPois = placedOuterPos.every(
          (p) => Math.hypot(cx - p.x, cz - p.z) > 10.5,
        );
        if (clearOrigin && clearPois) {
          px = cx;
          pz = cz;
          break;
        }
      }

      placedOuterPos.push({ x: px, z: pz });
      this.pois.push({
        id: s.id,
        area: 'outer',
        kind: s.kind,
        name: s.name,
        description: s.description,
        x: px,
        z: pz,
        requiredTier: s.requiredTier,
        blueprint: s.blueprint,
        blueprintMinTier: s.blueprintMinTier,
        credits: s.credits,
        wood: s.wood,
        stone: s.stone,
      });
    }

    // Shared low-poly geometries
    const box = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const cyl = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));
    const cone = trackGeo(new THREE.ConeGeometry(0.5, 1, 7));
    const cloudPuffGeo = trackGeo(new THREE.DodecahedronGeometry(1.55, 1));
    const beaconGeo = trackGeo(new THREE.RingGeometry(1.8, 2.15, 28));
    beaconGeo.rotateX(-Math.PI / 2);

    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#9c6e4b', roughness: 0.9, flatShading: true }),
    );
    const weatheredWoodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#756354', roughness: 0.94, flatShading: true }),
    );
    const redMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#cf6f52', roughness: 0.78, flatShading: true }),
    );
    const creamMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f2e8d6', roughness: 0.82, flatShading: true }),
    );
    const basaltMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#585358', roughness: 0.96, flatShading: true }),
    );
    const sandMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#dfd0b4', roughness: 0.92, flatShading: true }),
    );
    const mossMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#7ea074', roughness: 0.94, flatShading: true }),
    );
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#d7b269', roughness: 0.35, metalness: 0.65 }),
    );

    this.pois.forEach((def, idx) => {
      const root = new THREE.Group();
      root.position.set(def.x, 0, def.z);

      let glowMat: THREE.MeshStandardMaterial | undefined;
      let floatingObj: THREE.Object3D | undefined;

      if (def.kind === 'buoy') {
        const g = new THREE.Group();
        const base = new THREE.Mesh(cyl, redMat);
        base.scale.set(0.95, 0.42, 0.95);
        base.position.y = 0.1;
        g.add(base);
        const stripe = new THREE.Mesh(cyl, creamMat);
        stripe.scale.set(0.68, 0.56, 0.68);
        stripe.position.y = 0.54;
        g.add(stripe);
        const top = new THREE.Mesh(cone, redMat);
        top.scale.set(0.56, 0.45, 0.56);
        top.position.y = 1.02;
        g.add(top);

        glowMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: '#ffe9a8',
            emissive: new THREE.Color('#ffbe47'),
            emissiveIntensity: 0.95,
            roughness: 0.2,
          }),
        );
        const lamp = new THREE.Mesh(box, glowMat);
        lamp.scale.set(0.24, 0.26, 0.24);
        lamp.position.y = 1.32;
        g.add(lamp);

        // Floating wooden crates around buoy
        for (let c = 0; c < 3; c++) {
          const ang = (c / 3) * Math.PI * 2 + 0.4;
          const crate = new THREE.Mesh(box, woodMat);
          crate.scale.set(0.42, 0.32, 0.42);
          crate.position.set(Math.cos(ang) * 1.15, 0.08, Math.sin(ang) * 1.15);
          crate.rotation.y = ang;
          crate.castShadow = true;
          g.add(crate);
        }
        floatingObj = g;
        root.add(g);
      } else if (def.kind === 'wreck') {
        const g = new THREE.Group();
        const sandbar = new THREE.Mesh(cyl, sandMat);
        sandbar.scale.set(3.2, 0.28, 2.5);
        sandbar.position.y = -0.02;
        g.add(sandbar);

        const hull = new THREE.Mesh(box, weatheredWoodMat);
        hull.scale.set(1.25, 0.65, 2.5);
        hull.position.set(0, 0.24, 0);
        hull.rotation.set(0.14, 0.42, -0.34);
        hull.castShadow = true;
        g.add(hull);

        const brokenMast = new THREE.Mesh(cyl, woodMat);
        brokenMast.scale.set(0.14, 1.95, 0.14);
        brokenMast.position.set(-0.2, 0.95, 0.1);
        brokenMast.rotation.set(0.2, 0, 0.42);
        brokenMast.castShadow = true;
        g.add(brokenMast);

        const chest = new THREE.Mesh(box, goldMat);
        chest.scale.set(0.44, 0.32, 0.32);
        chest.position.set(0.95, 0.22, 0.65);
        g.add(chest);

        root.add(g);
      } else if (def.kind === 'atoll') {
        const rimCount = 9;
        for (let r = 0; r < rimCount; r++) {
          const ang = (r / rimCount) * Math.PI * 2;
          const h = 0.65 + (r % 3) * 0.42 + (r === 2 ? 0.5 : 0);
          const rock = new THREE.Mesh(cone, basaltMat);
          rock.scale.set(1.55, h + 0.6, 1.45);
          rock.position.set(Math.cos(ang) * 1.9, h * 0.38, Math.sin(ang) * 1.9);
          rock.rotation.y = ang;
          rock.castShadow = true;
          root.add(rock);
        }

        glowMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: '#ff9d5c',
            emissive: new THREE.Color('#ff5e2b'),
            emissiveIntensity: 1.05,
            roughness: 0.4,
          }),
        );
        const core = new THREE.Mesh(cyl, glowMat);
        core.scale.set(1.9, 0.22, 1.9);
        core.position.y = 0.08;
        root.add(core);
      } else if (def.kind === 'ruin') {
        const base = new THREE.Mesh(cyl, sandMat);
        base.scale.set(4.1, 0.48, 4.1);
        base.position.y = 0.12;
        base.receiveShadow = true;
        root.add(base);

        const moss = new THREE.Mesh(cyl, mossMat);
        moss.scale.set(3.4, 0.18, 3.4);
        moss.position.y = 0.36;
        root.add(moss);

        // Broken classical limestone columns + arch lintel
        const colSpots: ReadonlyArray<[number, number, number]> = [
          [-0.95, 0.9, -0.55],
          [0.95, 1.15, -0.55],
          [-0.95, 0.62, 0.85],
          [0.95, 0.78, 0.85],
        ];
        for (const [cx, ch, cz] of colSpots) {
          const pillar = new THREE.Mesh(cyl, creamMat);
          pillar.scale.set(0.32, ch * 1.45, 0.32);
          pillar.position.set(cx, 0.4 + ch * 0.7, cz);
          pillar.castShadow = true;
          root.add(pillar);
        }

        const lintel = new THREE.Mesh(box, creamMat);
        lintel.scale.set(2.35, 0.28, 0.44);
        lintel.position.set(0, 2.02, -0.55);
        lintel.rotation.z = -0.06;
        lintel.castShadow = true;
        root.add(lintel);

        glowMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: '#c7f0ff',
            emissive: new THREE.Color('#6cccf2'),
            emissiveIntensity: 0.9,
            roughness: 0.2,
          }),
        );
        const relic = new THREE.Mesh(box, glowMat);
        relic.scale.set(0.38, 0.38, 0.38);
        relic.rotation.set(Math.PI / 4, Math.PI / 4, 0);
        relic.position.set(0, 1.12, 0.18);
        floatingObj = relic;
        root.add(relic);
      } else {
        // Deep-sea relic site (stepped sandstone ring + glowing crystal obelisk)
        const step1 = new THREE.Mesh(cyl, creamMat);
        step1.scale.set(4.4, 0.38, 4.4);
        step1.position.y = 0.08;
        root.add(step1);

        const step2 = new THREE.Mesh(cyl, goldMat);
        step2.scale.set(2.4, 0.26, 2.4);
        step2.position.y = 0.32;
        root.add(step2);

        glowMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: '#fff1b8',
            emissive: new THREE.Color('#ffd05c'),
            emissiveIntensity: 1.3,
            roughness: 0.15,
          }),
        );
        const obelisk = new THREE.Mesh(cone, glowMat);
        obelisk.scale.set(0.76, 2.45, 0.76);
        obelisk.position.y = 1.65;
        floatingObj = obelisk;
        root.add(obelisk);
      }

      // Subtle glowing ring beacon on the water when un-salvaged
      const beaconMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: def.blueprint ? '#96e4ff' : '#ffe082',
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.y = 0.08;
      root.add(beaconMesh);

      // Soft pastel mist/fog cloud cluster hiding the POI until ship sails near
      const fogGroup = new THREE.Group();
      const fogMats: THREE.MeshStandardMaterial[] = [];
      const puffCount = def.kind === 'buoy' ? 5 : 7;
      for (let p = 0; p < puffCount; p++) {
        const ang = (p / puffCount) * Math.PI * 2;
        const rad = p === 0 ? 0.0 : 2.1 + (p % 2) * 0.7;
        const fm = trackMat(
          new THREE.MeshStandardMaterial({
            color: p % 2 === 0 ? '#efe8dc' : '#dce6eb',
            roughness: 1.0,
            transparent: true,
            opacity: 0.88,
            depthWrite: false,
            flatShading: true,
          }),
        );
        fogMats.push(fm);
        const puff = new THREE.Mesh(cloudPuffGeo, fm);
        puff.position.set(
          Math.cos(ang) * rad,
          1.2 + (p % 3) * 0.55,
          Math.sin(ang) * rad,
        );
        const sc = p === 0 ? 1.75 : 1.05 + (p % 2) * 0.38;
        puff.scale.set(sc * 1.25, sc * 0.72, sc * 1.15);
        fogGroup.add(puff);
      }
      root.add(fogGroup);

      this.group.add(root);
      this.instances.push({
        def,
        group: root,
        fogGroup,
        fogMats,
        beaconMat,
        beaconMesh,
        glowMat,
        floatingObj,
        fogAlpha: 1,
        revealed: false,
        salvaged: false,
        blueprintClaimed: false,
        phase: idx * 1.4,
      });
    });
  }

  public getMainWreckPos(): { x: number; z: number } {
    return { ...this.mainWreckPos };
  }

  public getPoisInArea(area: SailArea): OceanPoiDef[] {
    return this.pois.filter((p) => p.area === area);
  }

  public setActiveArea(area: SailArea): void {
    this.activeArea = area;
    for (const inst of this.instances) {
      inst.group.visible = inst.def.area === area;
    }
    this.outerAnchorBuoy.visible = area === 'outer';
  }

  public syncState(
    revealedIds: ReadonlySet<string>,
    salvagedIds: ReadonlySet<string>,
    claimedBlueprints: ReadonlySet<BlueprintId>,
    instant = false,
  ): void {
    // Lazily assemble a gentle return compass buoy at (0, 0) in Outer Sea
    if (this.outerAnchorBuoy.children.length === 0) {
      const ringGeo = new THREE.RingGeometry(1.4, 1.72, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#8fd0e6',
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.geometries.push(ringGeo);
      this.materials.push(ringMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.08;
      this.outerAnchorBuoy.add(ring);
      this.outerAnchorBuoy.visible = this.activeArea === 'outer';
      this.group.add(this.outerAnchorBuoy);
    }

    for (const inst of this.instances) {
      inst.group.visible = inst.def.area === this.activeArea;
      inst.revealed = revealedIds.has(inst.def.id);
      inst.salvaged = salvagedIds.has(inst.def.id);
      inst.blueprintClaimed = inst.def.blueprint
        ? claimedBlueprints.has(inst.def.blueprint)
        : true;
      if (instant) {
        inst.fogAlpha = inst.revealed ? 0 : 1;
        this.applyFogAlpha(inst);
      }
    }
  }

  /**
   * Reveals any fogged POIs in the active sailing area within the ship's fog-reveal radius.
   */
  public tryRevealAround(x: number, z: number, radius: number): OceanPoiDef[] {
    const newly: OceanPoiDef[] = [];
    for (const inst of this.instances) {
      if (inst.def.area !== this.activeArea || inst.revealed) continue;
      if (Math.hypot(inst.def.x - x, inst.def.z - z) <= radius) {
        inst.revealed = true;
        newly.push(inst.def);
      }
    }
    return newly;
  }

  /**
   * Returns any POI in the active sailing area the ship is close enough to salvage.
   */
  public getInteractableAt(
    x: number,
    z: number,
  ): {
    def: OceanPoiDef;
    needsSalvage: boolean;
    needsBlueprint: boolean;
  } | null {
    for (const inst of this.instances) {
      if (inst.def.area !== this.activeArea) continue;
      const dist = Math.hypot(inst.def.x - x, inst.def.z - z);
      if (dist <= 4.1) {
        const needsSalvage = !inst.salvaged;
        const needsBlueprint = Boolean(inst.def.blueprint && !inst.blueprintClaimed);
        if (needsSalvage || needsBlueprint) {
          return { def: inst.def, needsSalvage, needsBlueprint };
        }
      }
    }
    return null;
  }

  public getNearestUnfinished(
    x: number,
    z: number,
    area: SailArea = this.activeArea,
  ): { def: OceanPoiDef; distance: number; angleRad: number } | null {
    let best: { def: OceanPoiDef; distance: number; angleRad: number } | null = null;
    for (const inst of this.instances) {
      if (inst.def.area !== area) continue;
      const hasMore =
        !inst.salvaged || Boolean(inst.def.blueprint && !inst.blueprintClaimed);
      if (!hasMore) continue;
      const dx = inst.def.x - x;
      const dz = inst.def.z - z;
      const d = Math.hypot(dx, dz);
      if (!best || d < best.distance) {
        best = { def: inst.def, distance: d, angleRad: Math.atan2(dx, dz) };
      }
    }
    return best;
  }

  public getBlueprintHint(
    blueprint: BlueprintId,
    fromX = 0,
    fromZ = 0,
  ): string {
    const inst = this.instances.find((i) => i.def.blueprint === blueprint);
    if (!inst) return 'Search uncharted waters';
    const dir = compassDirection(inst.def.x - fromX, inst.def.z - fromZ);
    if (inst.def.area === 'main') {
      return `Sail ${dir} in Main Waters · ${inst.def.name}`;
    }
    return `Outer Sea (${dir}) · ${inst.def.name}`;
  }

  private applyFogAlpha(inst: PoiInstance): void {
    const visible = inst.fogAlpha > 0.015;
    inst.fogGroup.visible = visible;
    if (!visible) return;
    const expand = 1 + (1 - inst.fogAlpha) * 0.55;
    inst.fogGroup.scale.setScalar(expand);
    inst.fogGroup.position.y = (1 - inst.fogAlpha) * 1.4;
    for (let i = 0; i < inst.fogMats.length; i++) {
      inst.fogMats[i].opacity = inst.fogAlpha * 0.88;
    }
  }

  public update(elapsed: number, dt: number): void {
    if (this.outerAnchorBuoy.visible) {
      this.outerAnchorBuoy.scale.setScalar(0.96 + 0.06 * Math.sin(elapsed * 2.1));
    }
    for (const inst of this.instances) {
      if (inst.def.area !== this.activeArea) continue;
      // Smooth mist dissolve once revealed
      const targetFog = inst.revealed ? 0 : 1;
      if (Math.abs(inst.fogAlpha - targetFog) > 0.005) {
        inst.fogAlpha = THREE.MathUtils.lerp(
          inst.fogAlpha,
          targetFog,
          1 - Math.exp(-2.8 * dt),
        );
        this.applyFogAlpha(inst);
      }

      // Gentle drift & bob on floating buoys / relic crystals
      if (inst.floatingObj) {
        if (inst.def.kind === 'buoy') {
          inst.floatingObj.position.y = Math.sin(elapsed * 2.0 + inst.phase) * 0.06;
          inst.floatingObj.rotation.z = Math.sin(elapsed * 1.5 + inst.phase) * 0.05;
        } else {
          inst.floatingObj.position.y =
            (inst.def.kind === 'relic' ? 1.65 : 1.18) +
            Math.sin(elapsed * 2.2 + inst.phase) * 0.14;
          inst.floatingObj.rotation.y += dt * 0.65;
        }
      }

      if (inst.fogGroup.visible) {
        inst.fogGroup.rotation.y += dt * 0.08;
      }

      // Water beacon ring pulses if salvage or blueprint still available
      const activeBeacon =
        !inst.salvaged || Boolean(inst.def.blueprint && !inst.blueprintClaimed);
      if (activeBeacon && inst.revealed) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0 + inst.phase);
        inst.beaconMesh.visible = true;
        inst.beaconMesh.scale.setScalar(0.95 + pulse * 0.24);
        inst.beaconMat.opacity = 0.22 + pulse * 0.34;
      } else {
        inst.beaconMesh.visible = false;
      }
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
