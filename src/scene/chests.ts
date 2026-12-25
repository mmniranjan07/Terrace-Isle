import * as THREE from 'three';
import { ALL_CHESTS, type ChestDef, type IslandId } from './archipelago';
import { GRID, PALETTE } from './constants';
import { cellToWorldXZ } from './worldModel';

interface ChestInstance {
  def: ChestDef;
  group: THREE.Group;
  lidPivot: THREE.Group;
  glowMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  proxy: THREE.Mesh;
  phase: number;
  baseY: number;
  unlocked: boolean;
  claimed: boolean;
  openingAge: number;
  opening: boolean;
}

/**
 * Manages glowing low-poly treasure chests scattered across outer archipelago islands.
 * Chests sleep dimmed while their island is Undiscovered, glow & bob softly once
 * unlocked, and flip open with a bounce/shrink exit when clicked.
 */
export class ChestManager {
  public readonly group = new THREE.Group();
  public readonly proxyMeshes: THREE.Mesh[] = [];

  private readonly chests = new Map<string, ChestInstance>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly woodMat: THREE.MeshStandardMaterial;
  private readonly woodDarkMat: THREE.MeshStandardMaterial;
  private readonly goldMat: THREE.MeshStandardMaterial;
  private readonly proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  private readonly boxUnit = new THREE.BoxGeometry(1, 1, 1);

  constructor() {
    this.geometries.push(this.boxUnit);
    this.materials.push(this.proxyMat);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    this.woodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8f5e3f',
        roughness: 0.85,
        metalness: 0.0,
        flatShading: true,
      }),
    );
    this.woodDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6e452d',
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      }),
    );
    this.goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.brassGold,
        roughness: 0.34,
        metalness: 0.68,
      }),
    );

    const haloGeo = trackGeo(new THREE.RingGeometry(0.28, 0.41, 16));
    haloGeo.rotateX(-Math.PI / 2);
    const proxyGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.72, 0.84));
    proxyGeo.translate(0, 0.36, 0);

    ALL_CHESTS.forEach((def, idx) => {
      const { x, z } = cellToWorldXZ(def.col, def.row);
      const cg = new THREE.Group();
      cg.position.set(x, GRID.tileTopY, z);
      cg.rotation.y = ((idx * 1.1) % 4) * (Math.PI / 2) * 0.5 - 0.35;

      // Stone plinth rim subtly anchoring chest
      const bodyBase = new THREE.Mesh(this.boxUnit, this.woodDarkMat);
      bodyBase.scale.set(0.54, 0.06, 0.42);
      bodyBase.position.y = 0.03;
      bodyBase.castShadow = true;
      cg.add(bodyBase);

      // Chest lower box
      const body = new THREE.Mesh(this.boxUnit, this.woodMat);
      body.scale.set(0.48, 0.24, 0.36);
      body.position.y = 0.16;
      body.castShadow = true;
      body.receiveShadow = true;
      cg.add(body);

      // Gold reinforcement corner straps
      for (const sx of [-0.21, 0.21]) {
        const strap = new THREE.Mesh(this.boxUnit, this.goldMat);
        strap.scale.set(0.055, 0.26, 0.38);
        strap.position.set(sx, 0.16, 0);
        cg.add(strap);
      }

      // Hinged arched lid pivoted cleanly along back edge
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.28, -0.18);

      const lid = new THREE.Mesh(this.boxUnit, this.woodMat);
      lid.scale.set(0.5, 0.14, 0.38);
      lid.position.set(0, 0.07, 0.18);
      lid.castShadow = true;
      lidPivot.add(lid);

      const lidCrown = new THREE.Mesh(this.boxUnit, this.woodDarkMat);
      lidCrown.scale.set(0.42, 0.05, 0.24);
      lidCrown.position.set(0, 0.155, 0.18);
      lidPivot.add(lidCrown);

      for (const sx of [-0.21, 0.21]) {
        const lStrap = new THREE.Mesh(this.boxUnit, this.goldMat);
        lStrap.scale.set(0.06, 0.15, 0.4);
        lStrap.position.set(sx, 0.07, 0.18);
        lidPivot.add(lStrap);
      }

      // Front brass clasp
      const clasp = new THREE.Mesh(this.boxUnit, this.goldMat);
      clasp.scale.set(0.11, 0.11, 0.05);
      clasp.position.set(0, 0.02, 0.38);
      lidPivot.add(clasp);

      cg.add(lidPivot);

      // Warm glowing golden jewel floating softly above the clasp
      const glowMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffe59c',
          emissive: new THREE.Color('#ffbf3f'),
          emissiveIntensity: 0.2,
          roughness: 0.2,
          metalness: 0.1,
        }),
      );
      const jewel = new THREE.Mesh(this.boxUnit, glowMat);
      jewel.scale.set(0.11, 0.11, 0.11);
      jewel.rotation.set(Math.PI / 4, Math.PI / 4, 0);
      jewel.position.set(0, 0.56, 0);
      jewel.userData.isJewel = true;
      cg.add(jewel);

      // Subtle golden ground halo ring
      const haloMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#ffd670',
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.position.y = 0.025;
      cg.add(haloMesh);

      const proxy = new THREE.Mesh(proxyGeo, this.proxyMat);
      proxy.position.set(x, GRID.tileTopY, z);
      proxy.userData = { chestId: def.id, col: def.col, row: def.row };
      proxy.updateMatrixWorld(true);

      this.group.add(cg);
      this.group.add(proxy);
      this.proxyMeshes.push(proxy);

      this.chests.set(def.id, {
        def,
        group: cg,
        lidPivot,
        glowMat,
        haloMesh,
        haloMat,
        proxy,
        phase: idx * 1.15,
        baseY: GRID.tileTopY,
        unlocked: false,
        claimed: false,
        openingAge: 0,
        opening: false,
      });
    });
  }

  public syncState(
    discovered: ReadonlySet<IslandId>,
    claimedChests: ReadonlySet<string>,
  ): void {
    this.proxyMeshes.length = 0;
    for (const c of this.chests.values()) {
      c.unlocked = discovered.has(c.def.islandId);
      const wasClaimed = c.claimed;
      c.claimed = claimedChests.has(c.def.id);

      if (c.claimed && !c.opening) {
        c.group.visible = false;
        c.proxy.visible = false;
      } else if (!c.claimed) {
        if (wasClaimed) {
          c.opening = false;
          c.openingAge = 0;
          c.group.scale.setScalar(1);
          c.lidPivot.rotation.x = 0;
        }
        c.group.visible = true;
        c.group.position.y = c.baseY;
        if (c.unlocked) {
          this.proxyMeshes.push(c.proxy);
        }
      }
    }
  }

  public isUnclaimedChestAt(col: number, row: number): boolean {
    for (const c of this.chests.values()) {
      if (!c.claimed && c.def.col === col && c.def.row === row) return true;
    }
    return false;
  }

  public claimChest(id: string): ChestDef | null {
    const c = this.chests.get(id);
    if (!c || c.claimed || !c.unlocked || c.opening) return null;
    c.claimed = true;
    c.opening = true;
    c.openingAge = 0;
    const idx = this.proxyMeshes.indexOf(c.proxy);
    if (idx !== -1) this.proxyMeshes.splice(idx, 1);
    return c.def;
  }

  public update(elapsed: number, dt: number): void {
    for (const c of this.chests.values()) {
      if (c.opening) {
        c.openingAge += dt;
        const t = Math.min(1, c.openingAge / 0.42);
        // Flip lid open while chest hops up gently then shrinks away
        c.lidPivot.rotation.x = -Math.min(1.65, t * 3.1);
        const hopY = Math.sin(Math.min(1, t * 1.4) * Math.PI) * 0.42;
        c.group.position.y = c.baseY + hopY;
        const scale = t < 0.45 ? 1 + (t / 0.45) * 0.22 : Math.max(0.001, 1.22 * (1 - (t - 0.45) / 0.55));
        c.group.scale.setScalar(scale);
        c.haloMat.opacity = (1 - t) * 0.85;
        if (t >= 1) {
          c.opening = false;
          c.group.visible = false;
        }
        continue;
      }

      if (c.claimed || !c.group.visible) continue;

      if (c.unlocked) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0 + c.phase);
        c.glowMat.emissiveIntensity = 0.9 + pulse * 0.95;
        c.haloMat.opacity = 0.28 + pulse * 0.34;
        const haloScale = 0.92 + pulse * 0.22;
        c.haloMesh.scale.setScalar(haloScale);
        c.group.position.y = c.baseY + Math.sin(elapsed * 2.2 + c.phase) * 0.045;
      } else {
        c.glowMat.emissiveIntensity = 0.08;
        c.haloMat.opacity = 0.0;
        c.group.position.y = c.baseY;
      }
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
