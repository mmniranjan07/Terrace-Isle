import * as THREE from 'three';
import {
  ALL_RESOURCE_NODES,
  type IslandId,
  type ResourceNodeDef,
} from './archipelago';
import { GRID } from './constants';
import { cellToWorldXZ } from './worldModel';

interface ResourceNodeInstance {
  def: ResourceNodeDef;
  group: THREE.Group;
  haloMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  proxy: THREE.Mesh;
  phase: number;
  baseY: number;
  unlocked: boolean;
  respawnTimer: number; // 0 = ready, >0 = cooling down
  spawnAnim: number;
}

const RESPAWN_SECONDS = 32;

/**
 * Manages clickable low-poly Wood (stacked logs) and Stone (cut boulders)
 * resource nodes across outer archipelago islands. Harvests immediately and
 * respawns gently after a short cooldown.
 */
export class ResourceNodeManager {
  public readonly group = new THREE.Group();
  public readonly proxyMeshes: THREE.Mesh[] = [];

  private readonly nodes = new Map<string, ResourceNodeInstance>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly logMat: THREE.MeshStandardMaterial;
  private readonly logEndMat: THREE.MeshStandardMaterial;
  private readonly stoneMat: THREE.MeshStandardMaterial;
  private readonly stoneAltMat: THREE.MeshStandardMaterial;
  private readonly proxyMat = new THREE.MeshBasicMaterial({ visible: false });

  constructor() {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    this.logMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8e6243',
        roughness: 0.9,
        flatShading: true,
      }),
    );
    this.logEndMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d9bc94',
        roughness: 0.85,
        flatShading: true,
      }),
    );
    this.stoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#a8aaad',
        roughness: 0.9,
        flatShading: true,
      }),
    );
    this.stoneAltMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c7c4bc',
        roughness: 0.92,
        flatShading: true,
      }),
    );
    this.materials.push(this.proxyMat);

    const logGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 7));
    logGeo.rotateZ(Math.PI / 2);
    const logCapGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.58, 7));
    logCapGeo.rotateZ(Math.PI / 2);
    const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.22, 0));
    const haloGeo = trackGeo(new THREE.RingGeometry(0.28, 0.39, 16));
    haloGeo.rotateX(-Math.PI / 2);
    const proxyGeo = trackGeo(new THREE.BoxGeometry(0.78, 0.56, 0.78));
    proxyGeo.translate(0, 0.28, 0);

    ALL_RESOURCE_NODES.forEach((def, idx) => {
      const { x, z } = cellToWorldXZ(def.col, def.row);
      const ng = new THREE.Group();
      ng.position.set(x, GRID.tileTopY, z);
      ng.rotation.y = ((idx * 1.7) % 4) * 0.5 - 0.3;

      if (def.kind === 'wood') {
        const offsets: ReadonlyArray<[number, number, number]> = [
          [0, 0.11, -0.12],
          [0, 0.11, 0.12],
          [0, 0.29, 0],
        ];
        for (const [ox, oy, oz] of offsets) {
          const log = new THREE.Mesh(logGeo, this.logMat);
          log.position.set(ox, oy, oz);
          log.castShadow = true;
          log.receiveShadow = true;
          ng.add(log);

          const cap = new THREE.Mesh(logCapGeo, this.logEndMat);
          cap.position.set(ox, oy, oz);
          ng.add(cap);
        }
      } else {
        const r1 = new THREE.Mesh(rockGeo, this.stoneMat);
        r1.position.set(-0.1, 0.17, 0.04);
        r1.scale.set(1.15, 0.85, 1.0);
        r1.castShadow = true;
        r1.receiveShadow = true;
        ng.add(r1);

        const r2 = new THREE.Mesh(rockGeo, this.stoneAltMat);
        r2.position.set(0.16, 0.14, -0.1);
        r2.scale.set(0.85, 0.72, 0.8);
        r2.rotation.y = 0.8;
        r2.castShadow = true;
        ng.add(r2);

        const r3 = new THREE.Mesh(rockGeo, this.stoneMat);
        r3.position.set(0.06, 0.1, 0.16);
        r3.scale.set(0.62, 0.54, 0.58);
        r3.castShadow = true;
        ng.add(r3);
      }

      const haloMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: def.kind === 'wood' ? '#d4b07e' : '#cfe2e8',
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.position.y = 0.025;
      ng.add(haloMesh);

      const proxy = new THREE.Mesh(proxyGeo, this.proxyMat);
      proxy.position.set(x, GRID.tileTopY, z);
      proxy.userData = { nodeId: def.id, col: def.col, row: def.row };
      proxy.updateMatrixWorld(true);

      this.group.add(ng);
      this.group.add(proxy);

      this.nodes.set(def.id, {
        def,
        group: ng,
        haloMat,
        haloMesh,
        proxy,
        phase: idx * 1.37,
        baseY: GRID.tileTopY,
        unlocked: false,
        respawnTimer: 0,
        spawnAnim: 1,
      });
    });
  }

  public syncDiscovered(discovered: ReadonlySet<IslandId>): void {
    this.proxyMeshes.length = 0;
    for (const n of this.nodes.values()) {
      n.unlocked = discovered.has(n.def.islandId);
      if (n.unlocked && n.respawnTimer <= 0) {
        this.proxyMeshes.push(n.proxy);
      }
    }
  }

  public isReadyNodeAt(col: number, row: number): boolean {
    for (const n of this.nodes.values()) {
      if (n.respawnTimer <= 0 && n.def.col === col && n.def.row === row) {
        return true;
      }
    }
    return false;
  }

  public harvest(nodeId: string): ResourceNodeDef | null {
    const n = this.nodes.get(nodeId);
    if (!n || !n.unlocked || n.respawnTimer > 0) return null;
    n.respawnTimer = RESPAWN_SECONDS;
    n.group.visible = false;
    const idx = this.proxyMeshes.indexOf(n.proxy);
    if (idx !== -1) this.proxyMeshes.splice(idx, 1);
    return n.def;
  }

  public update(elapsed: number, dt: number): void {
    for (const n of this.nodes.values()) {
      if (n.respawnTimer > 0) {
        n.respawnTimer = Math.max(0, n.respawnTimer - dt);
        if (n.respawnTimer === 0) {
          n.spawnAnim = 0;
          n.group.visible = true;
          if (n.unlocked && !this.proxyMeshes.includes(n.proxy)) {
            this.proxyMeshes.push(n.proxy);
          }
        }
        continue;
      }

      if (n.spawnAnim < 1) {
        n.spawnAnim = Math.min(1, n.spawnAnim + dt / 0.35);
        const s = 0.2 + 0.8 * Math.sin(n.spawnAnim * Math.PI * 0.5);
        n.group.scale.setScalar(s);
      } else {
        n.group.scale.setScalar(1);
      }

      if (n.unlocked) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4 + n.phase);
        n.haloMat.opacity = 0.16 + pulse * 0.2;
        n.haloMesh.scale.setScalar(0.95 + pulse * 0.12);
      } else {
        n.haloMat.opacity = 0;
      }
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
