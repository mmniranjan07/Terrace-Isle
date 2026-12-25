import * as THREE from 'three';
import { isLandCell } from './archipelago';
import { GRID, PALETTE } from './constants';
import type { ProceduralTextureSet } from './textures';
import { cellKey } from './worldModel';

export const BRIDGE_DECK_Y = GRID.tileTopY - 0.14; // Cozy slight step down from island rim

/**
 * Shared procedural geometry & matte material library for auto-connecting
 * wooden & stone archipelago bridges with timber pilings, side rails,
 * stone abutment ramps meeting islands, and warm night-glowing lanterns.
 */
export class BridgeLibrary {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly woodDeckMat: THREE.MeshStandardMaterial;
  private readonly woodPlankAltMat: THREE.MeshStandardMaterial;
  private readonly woodRailMat: THREE.MeshStandardMaterial;
  private readonly stoneTrimMat: THREE.MeshStandardMaterial;
  private readonly postCapMat: THREE.MeshStandardMaterial;
  private readonly lanternGlowMat: THREE.MeshStandardMaterial;

  private readonly boxUnit = new THREE.BoxGeometry(1, 1, 1);
  private readonly pilingGeo: THREE.BufferGeometry;
  private readonly lanternGeo: THREE.BufferGeometry;

  constructor(textures: ProceduralTextureSet) {
    this.geometries.push(this.boxUnit);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const matte = (hex: string, roughness = 0.9, map?: THREE.Texture) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          ...(map ? { map } : {}),
          ...(textures.stoneBump ? { bumpMap: textures.stoneBump, bumpScale: 0.012 } : {}),
          roughness,
          metalness: 0.0,
        }),
      );

    this.woodDeckMat = matte('#b88f68', 0.9);
    this.woodPlankAltMat = matte('#ab815b', 0.92);
    this.woodRailMat = matte('#8c6648', 0.88);
    this.stoneTrimMat = matte(PALETTE.creamWall, 0.9, textures.stoneMap);
    this.postCapMat = matte(PALETTE.terracotta, 0.84);
    this.lanternGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe9b8',
        emissive: new THREE.Color('#ffc45c'),
        emissiveIntensity: 0.18,
        roughness: 0.3,
        metalness: 0.0,
      }),
    );

    this.pilingGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.078, 1.38, 6));
    this.lanternGeo = trackGeo(new THREE.DodecahedronGeometry(0.068, 0));
  }

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cast = true,
  ): void {
    const m = new THREE.Mesh(this.boxUnit, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
  }

  public setNightGlow(lanternGlow: number): void {
    this.lanternGlowMat.emissiveIntensity = lanternGlow * 1.1;
  }

  /**
   * Builds a single bridge tile at local (0, 0, 0) whose deck surface sits at
   * BRIDGE_DECK_Y, auto-connecting seamlessly to adjacent bridges & islands.
   */
  public buildSegment(
    col: number,
    row: number,
    bridges: ReadonlySet<string>,
  ): THREE.Group {
    const g = new THREE.Group();
    const deckY = BRIDGE_DECK_Y;

    const connE = bridges.has(cellKey(col + 1, row)) || isLandCell(col + 1, row);
    const connW = bridges.has(cellKey(col - 1, row)) || isLandCell(col - 1, row);
    const connS = bridges.has(cellKey(col, row + 1)) || isLandCell(col, row + 1);
    const connN = bridges.has(cellKey(col, row - 1)) || isLandCell(col, row - 1);

    const landE = isLandCell(col + 1, row);
    const landW = isLandCell(col - 1, row);
    const landS = isLandCell(col, row + 1);
    const landN = isLandCell(col, row - 1);

    // Underlying stone support beam slightly narrower than tile
    this.addBox(g, 0.96, 0.14, 0.96, 0, deckY - 0.11, 0, this.stoneTrimMat);

    // Cozy timber boardwalk planks (alternating subtle warm wood grain tones)
    const runNS = (connN || connS) && !(connE || connW);
    const plankCount = 5;
    for (let i = 0; i < plankCount; i++) {
      const offset = -0.38 + i * 0.19;
      const mat = i % 2 === 0 ? this.woodDeckMat : this.woodPlankAltMat;
      if (runNS) {
        this.addBox(g, 0.94, 0.06, 0.165, 0, deckY - 0.02, offset, mat);
      } else {
        this.addBox(g, 0.165, 0.06, 0.94, offset, deckY - 0.02, 0, mat);
      }
    }

    // Extend small stone/wood connectors & abutment lips toward adjacent bridges or land
    const addSideConnector = (dx: number, dz: number, isLand: boolean) => {
      const isEW = dx !== 0;
      const dist = isLand ? 0.56 : 0.49;
      const mat = isLand ? this.stoneTrimMat : this.woodDeckMat;
      if (isEW) {
        this.addBox(g, isLand ? 0.24 : 0.08, 0.1, 0.88, dx * dist, deckY - (isLand ? 0.02 : 0.05), 0, mat);
      } else {
        this.addBox(g, 0.88, 0.1, isLand ? 0.24 : 0.08, 0, deckY - (isLand ? 0.02 : 0.05), dz * dist, mat);
      }
    };
    if (connE) addSideConnector(1, 0, landE);
    if (connW) addSideConnector(-1, 0, landW);
    if (connS) addSideConnector(0, 1, landS);
    if (connN) addSideConnector(0, -1, landN);

    // Timber pilings anchoring the bridge into the sea bed
    const postDist = 0.42;
    const pilingCoords: Array<[number, number]> = [
      [-postDist, -postDist],
      [postDist, -postDist],
      [-postDist, postDist],
      [postDist, postDist],
    ];
    for (const [px, pz] of pilingCoords) {
      const p = new THREE.Mesh(this.pilingGeo, this.woodRailMat);
      p.position.set(px, deckY - 0.72, pz);
      p.castShadow = true;
      g.add(p);
    }

    // Auto-connecting side handrails on every OPEN (non-connected) edge
    const addRailing = (edge: 'N' | 'S' | 'E' | 'W') => {
      const railY = deckY + 0.24;
      const midRailY = deckY + 0.12;
      const half = 0.44;
      if (edge === 'N' || edge === 'S') {
        const z = edge === 'S' ? half : -half;
        this.addBox(g, 0.92, 0.048, 0.048, 0, railY, z, this.woodRailMat);
        this.addBox(g, 0.92, 0.032, 0.032, 0, midRailY, z, this.woodRailMat);
        this.addBox(g, 0.08, 0.29, 0.08, -half, deckY + 0.13, z, this.woodRailMat);
        this.addBox(g, 0.08, 0.29, 0.08, half, deckY + 0.13, z, this.woodRailMat);
      } else {
        const x = edge === 'E' ? half : -half;
        this.addBox(g, 0.048, 0.048, 0.92, x, railY, 0, this.woodRailMat);
        this.addBox(g, 0.032, 0.032, 0.92, x, midRailY, 0, this.woodRailMat);
        this.addBox(g, 0.08, 0.29, 0.08, x, deckY + 0.13, -half, this.woodRailMat);
        this.addBox(g, 0.08, 0.29, 0.08, x, deckY + 0.13, half, this.woodRailMat);
      }
    };

    if (!connN) addRailing('N');
    if (!connS) addRailing('S');
    if (!connE) addRailing('E');
    if (!connW) addRailing('W');

    // Cozy corner post caps + warm lantern glow on shoreline abutment segments
    const hasLand = landN || landS || landE || landW;
    if (hasLand) {
      const lx = !connW ? -postDist : !connE ? postDist : postDist;
      const lz = !connN ? -postDist : !connS ? postDist : postDist;
      this.addBox(g, 0.055, 0.22, 0.055, lx, deckY + 0.34, lz, this.woodRailMat);
      const lamp = new THREE.Mesh(this.lanternGeo, this.lanternGlowMat);
      lamp.position.set(lx, deckY + 0.46, lz);
      g.add(lamp);
      this.addBox(g, 0.12, 0.035, 0.12, lx, deckY + 0.53, lz, this.postCapMat);
    } else if (!connN || !connS || !connE || !connW) {
      // Subtle terracotta post finials on open bridge corners
      for (const [px, pz] of pilingCoords) {
        if ((px < 0 && !connW) || (px > 0 && !connE) || (pz < 0 && !connN) || (pz > 0 && !connS)) {
          this.addBox(g, 0.095, 0.036, 0.095, px, deckY + 0.29, pz, this.postCapMat);
        }
      }
    }

    return g;
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
