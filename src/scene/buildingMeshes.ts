import * as THREE from 'three';
import {
  BLOCK_COLOR_HEX,
  BUILDING,
  createSeededRandom,
  PALETTE,
  type BlockColorId,
} from './constants';
import type { ProceduralTextureSet } from './textures';
import { getStack, hasRoadConnectAt, hasSolidBlockAt, type IslandState } from './worldModel';

const _warmWindowColor = new THREE.Color('#ffcf78');

/**
 * Shared procedural geometries & matte PBR materials for all auto-styled
 * buildings, pitched roofs, windows, foundations, and park/tree props.
 */
export class BuildingAssetLibrary {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  // Shared materials
  public readonly wallMats: Record<BlockColorId, THREE.MeshStandardMaterial>;
  public readonly blockTopMats: Record<BlockColorId, THREE.MeshStandardMaterial>;
  public readonly stoneMat: THREE.MeshStandardMaterial;
  public readonly stoneDarkMat: THREE.MeshStandardMaterial;
  public readonly creamTrimMat: THREE.MeshStandardMaterial;
  public readonly windowPaneMat: THREE.MeshStandardMaterial;
  public readonly doorWoodMat: THREE.MeshStandardMaterial;
  public readonly roofTerracottaMat: THREE.MeshStandardMaterial;
  public readonly roofTerracottaRidgeMat: THREE.MeshStandardMaterial;
  public readonly roofSlateMat: THREE.MeshStandardMaterial;
  public readonly roofSlateRidgeMat: THREE.MeshStandardMaterial;
  public readonly parkTurfMat: THREE.MeshStandardMaterial;
  public readonly roadSurfaceMat: THREE.MeshStandardMaterial;
  public readonly roadCurbMat: THREE.MeshStandardMaterial;
  public readonly foliageLightMat: THREE.MeshStandardMaterial;
  public readonly foliageMidMat: THREE.MeshStandardMaterial;
  public readonly foliageCypressMat: THREE.MeshStandardMaterial;
  public readonly barkMat: THREE.MeshStandardMaterial;
  public readonly blossomMat: THREE.MeshStandardMaterial;

  // Shared geometries (all pivoted at bottom-center where appropriate)
  private readonly geoFoundationPlinth: THREE.BufferGeometry;
  private readonly geoFoundationBand: THREE.BufferGeometry;
  private readonly geoFoundationRim: THREE.BufferGeometry;
  private readonly geoFoundationGrass: THREE.BufferGeometry;
  private readonly geoStackedTopCap: THREE.BufferGeometry;
  private readonly geoStepStone: THREE.BufferGeometry;
  private readonly geoDoorFrame: THREE.BufferGeometry;
  private readonly geoDoorLeaf: THREE.BufferGeometry;

  private readonly geoWallBody: THREE.BufferGeometry;
  private readonly geoWallBaseTrim: THREE.BufferGeometry;
  private readonly geoWallTopTrim: THREE.BufferGeometry;
  private readonly geoWindowFrame: THREE.BufferGeometry;
  private readonly geoWindowPane: THREE.BufferGeometry;
  private readonly geoWindowSill: THREE.BufferGeometry;

  private readonly geoRoofSlope: THREE.BufferGeometry;
  private readonly geoRoofGable: THREE.BufferGeometry;
  private readonly geoRoofRidge: THREE.BufferGeometry;
  private readonly geoChimneyShaft: THREE.BufferGeometry;
  private readonly geoChimneyCap: THREE.BufferGeometry;

  private readonly geoParkCurb: THREE.BufferGeometry;
  private readonly geoParkTurf: THREE.BufferGeometry;
  private readonly geoRoadCenter: THREE.BufferGeometry;
  private readonly geoRoadArm: THREE.BufferGeometry;
  private readonly geoRoadCurb: THREE.BufferGeometry;
  private readonly geoRoadPaver: THREE.BufferGeometry;
  private readonly geoTrunk: THREE.BufferGeometry;
  private readonly geoCrownRound: THREE.BufferGeometry;
  private readonly geoCrownCypress: THREE.BufferGeometry;
  private readonly geoBush: THREE.BufferGeometry;
  private readonly geoBlossom: THREE.BufferGeometry;

  constructor(textures: ProceduralTextureSet) {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    // ---- Matte Pastel Materials (roughness >= 0.80, except glazing 0.36) ----
    const makeWallMat = (hex: string) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          map: textures.stoneMap,
          bumpMap: textures.stoneBump,
          bumpScale: 0.012,
          roughness: 0.9,
          metalness: 0.0,
        }),
      );

    this.wallMats = {
      terracotta: makeWallMat(BLOCK_COLOR_HEX.terracotta),
      cream: makeWallMat(BLOCK_COLOR_HEX.cream),
      sage: makeWallMat(BLOCK_COLOR_HEX.sage),
      blue: makeWallMat(BLOCK_COLOR_HEX.blue),
    };

    this.stoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.foundationStone,
        map: textures.stoneMap,
        bumpMap: textures.stoneBump,
        bumpScale: 0.018,
        roughness: 0.93,
        metalness: 0.0,
      }),
    );

    this.stoneDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.foundationShadow,
        bumpMap: textures.rockBump,
        bumpScale: 0.02,
        roughness: 0.95,
        metalness: 0.0,
      }),
    );

    this.creamTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.windowFrame,
        map: textures.stoneMap,
        roughness: 0.86,
        metalness: 0.0,
      }),
    );

    // Subtle recessed glazing contrast against matte plaster walls, warming up at sunset/night
    this.windowPaneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.windowDark,
        emissive: new THREE.Color('#ffcb73'),
        emissiveIntensity: 0.0,
        roughness: 0.36,
        metalness: 0.12,
      }),
    );

    this.doorWoodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.doorWood,
        roughness: 0.84,
        metalness: 0.0,
      }),
    );

    this.roofTerracottaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.roofTerracotta,
        map: textures.stoneMap,
        bumpMap: textures.stoneBump,
        bumpScale: 0.022,
        roughness: 0.83,
        metalness: 0.0,
      }),
    );

    this.roofTerracottaRidgeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.roofTerracottaRidge,
        roughness: 0.85,
        metalness: 0.0,
      }),
    );

    this.roofSlateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.roofSlate,
        map: textures.stoneMap,
        bumpMap: textures.stoneBump,
        bumpScale: 0.02,
        roughness: 0.8,
        metalness: 0.05,
      }),
    );

    this.roofSlateRidgeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.roofSlateRidge,
        roughness: 0.82,
        metalness: 0.05,
      }),
    );

    this.parkTurfMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.parkTurf,
        map: textures.grassMap,
        bumpMap: textures.grassBump,
        bumpScale: 0.015,
        roughness: 0.94,
        metalness: 0.0,
      }),
    );

    this.roadSurfaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.roadSurface,
        map: textures.stoneMap,
        bumpMap: textures.stoneBump,
        bumpScale: 0.016,
        roughness: 0.92,
        metalness: 0.0,
      }),
    );

    this.roadCurbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.roadCurb,
        map: textures.stoneMap,
        bumpMap: textures.stoneBump,
        bumpScale: 0.014,
        roughness: 0.9,
        metalness: 0.0,
      }),
    );

    const makeTopMat = (hex: string) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          map: textures.stoneMap,
          bumpMap: textures.stoneBump,
          bumpScale: 0.012,
          roughness: 0.88,
          metalness: 0.0,
        }),
      );

    this.blockTopMats = {
      terracotta: makeTopMat(BLOCK_COLOR_HEX.terracotta),
      cream: makeTopMat(BLOCK_COLOR_HEX.cream),
      sage: this.parkTurfMat, // proper grass texture for sage blocks
      blue: makeTopMat(BLOCK_COLOR_HEX.blue),
    };

    this.foliageLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.foliageLight,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
      }),
    );

    this.foliageMidMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.foliageMid,
        roughness: 0.94,
        metalness: 0.0,
        flatShading: true,
      }),
    );

    this.foliageCypressMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.foliageCypress,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
    );

    this.barkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.bark,
        roughness: 0.96,
        metalness: 0.0,
        flatShading: true,
      }),
    );

    this.blossomMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.terracottaSoft,
        roughness: 0.86,
        metalness: 0.0,
        flatShading: true,
      }),
    );

    // ---- Shared Geometries ----
    const boxAt = (w: number, h: number, d: number, yCenter: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(0, yCenter, 0);
      return trackGeo(g);
    };

    const fh = BUILDING.foundationHeight; // 0.46
    this.geoFoundationPlinth = boxAt(0.98, 0.24, 0.98, 0.12);
    this.geoFoundationBand = boxAt(0.94, 0.15, 0.94, 0.315);
    this.geoFoundationRim = boxAt(0.97, 0.07, 0.97, fh - 0.035);
    this.geoFoundationGrass = boxAt(0.84, 0.045, 0.84, fh + 0.005);
    this.geoStepStone = boxAt(0.24, 0.03, 0.18, fh + 0.024);
    this.geoDoorFrame = boxAt(0.28, 0.34, 0.05, 0.21);
    this.geoDoorLeaf = boxAt(0.19, 0.27, 0.055, 0.175);

    const wh = BUILDING.wallHeight; // 0.78
    this.geoStackedTopCap = boxAt(0.86, 0.045, 0.86, wh + 0.004);
    this.geoWallBody = boxAt(0.92, wh, 0.92, wh / 2);
    this.geoWallBaseTrim = boxAt(0.955, 0.07, 0.955, 0.035);
    this.geoWallTopTrim = boxAt(0.96, 0.08, 0.96, wh - 0.04);

    this.geoWindowFrame = boxAt(0.22, 0.28, 0.04, 0);
    this.geoWindowPane = boxAt(0.15, 0.21, 0.042, 0);
    this.geoWindowSill = boxAt(0.26, 0.04, 0.07, -0.145);

    // Pitched gable roof geometry aligned with ridge running along the X axis
    const roofSpan = 1.06; // Overhanging eaves front & back
    const roofLength = 1.06; // Overhanging eaves left & right
    const roofH = BUILDING.roofHeight; // 0.50
    const slopeLen = Math.hypot(roofSpan / 2 + 0.04, roofH);
    const slopeAngle = Math.atan2(roofH, roofSpan / 2);

    const rawSlope = new THREE.BoxGeometry(roofLength, 0.065, slopeLen);
    rawSlope.rotateX(slopeAngle);
    this.geoRoofSlope = trackGeo(rawSlope);

    // Gable wall triangle filling ends under roof slopes
    const triShape = new THREE.Shape();
    triShape.moveTo(-0.46, 0);
    triShape.lineTo(0.46, 0);
    triShape.lineTo(0, roofH - 0.03);
    triShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(triShape, {
      depth: 0.9,
      bevelEnabled: false,
    });
    gableGeo.rotateY(Math.PI / 2);
    gableGeo.translate(-0.45, 0, 0);
    gableGeo.computeVertexNormals();
    this.geoRoofGable = trackGeo(gableGeo);

    this.geoRoofRidge = boxAt(roofLength + 0.03, 0.068, 0.095, roofH + 0.015);
    this.geoChimneyShaft = boxAt(0.16, 0.34, 0.16, roofH * 0.65);
    this.geoChimneyCap = boxAt(0.21, 0.045, 0.21, roofH * 0.65 + 0.185);

    // Park / Tree prop geometries
    this.geoParkCurb = boxAt(0.95, 0.14, 0.95, 0.07);
    this.geoParkTurf = boxAt(0.84, 0.06, 0.84, 0.145);

    // Road deck geometries (auto-connecting cobblestone village street)
    const rh = BUILDING.roadHeight; // 0.08
    this.geoRoadCenter = boxAt(0.7, rh, 0.7, rh / 2);
    this.geoRoadArm = boxAt(0.7, rh, 0.16, rh / 2);
    this.geoRoadCurb = boxAt(0.78, rh + 0.025, 0.085, (rh + 0.025) / 2);
    this.geoRoadPaver = boxAt(0.18, 0.018, 0.12, rh + 0.008);

    const trunk = new THREE.CylinderGeometry(0.032, 0.052, 0.34, 6);
    trunk.translate(0, 0.17, 0);
    this.geoTrunk = trackGeo(trunk);

    const crownRound = new THREE.DodecahedronGeometry(0.23, 0);
    crownRound.scale(1, 0.92, 1);
    crownRound.computeVertexNormals();
    this.geoCrownRound = trackGeo(crownRound);

    const cypress = new THREE.ConeGeometry(0.14, 0.62, 6);
    cypress.translate(0, 0.31, 0);
    cypress.computeVertexNormals();
    this.geoCrownCypress = trackGeo(cypress);

    const bush = new THREE.DodecahedronGeometry(0.12, 0);
    bush.scale(1.15, 0.72, 1.0);
    bush.translate(0, 0.07, 0);
    bush.computeVertexNormals();
    this.geoBush = trackGeo(bush);

    const blossom = new THREE.DodecahedronGeometry(0.05, 0);
    this.geoBlossom = trackGeo(blossom);

    void slopeAngle;
  }

  /**
   * Builds a composite multi-part foundation block (level 0) pivoted at y = 0.
   */
  public buildFoundation(
    color: BlockColorId,
    col: number,
    row: number,
    isTop: boolean,
    state: IslandState,
    rotationY = 0,
  ): THREE.Group {
    const g = new THREE.Group();
    const rand = createSeededRandom(col * 97 + row * 193 + 11);

    const plinth = new THREE.Mesh(this.geoFoundationPlinth, this.stoneMat);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const band = new THREE.Mesh(this.geoFoundationBand, this.wallMats[color]);
    band.castShadow = true;
    band.receiveShadow = true;
    g.add(band);

    const rim = new THREE.Mesh(this.geoFoundationRim, this.stoneMat);
    rim.castShadow = true;
    rim.receiveShadow = true;
    g.add(rim);

    if (isTop) {
      // Exposed ground-level block displays its own color clearly on top (sage = grass)
      const topPad = new THREE.Mesh(this.geoFoundationGrass, this.blockTopMats[color]);
      topPad.receiveShadow = true;
      g.add(topPad);

      // Cute offset limestone stepping pavers on sage grass pads
      if (color === 'sage') {
        const s1 = new THREE.Mesh(this.geoStepStone, this.creamTrimMat);
        s1.position.set((rand() - 0.5) * 0.24, 0, -0.14);
        s1.rotation.y = (rand() - 0.5) * 0.14;
        s1.receiveShadow = true;
        g.add(s1);

        const s2 = new THREE.Mesh(this.geoStepStone, this.creamTrimMat);
        s2.position.set((rand() - 0.5) * 0.28, 0, 0.18);
        s2.scale.set(0.82, 1, 0.85);
        s2.receiveShadow = true;
        g.add(s2);
      }
    } else {
      // When supporting a house above, place a cozy timber doorway on one exposed face
      const faces: Array<{ dx: number; dz: number; rotY: number }> = [
        { dx: 0, dz: 1, rotY: 0 },
        { dx: 1, dz: 0, rotY: Math.PI / 2 },
        { dx: 0, dz: -1, rotY: Math.PI },
        { dx: -1, dz: 0, rotY: -Math.PI / 2 },
      ];
      const exposed = faces.filter(
        (f) => !hasSolidBlockAt(state, col + f.dx, row + f.dz, 0),
      );
      if (exposed.length > 0) {
        // Prefer user-chosen rotationY facing when exposed, else deterministic exposed side
        const normRot = ((rotationY % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const preferred = exposed.find(
          (f) => Math.abs((((f.rotY % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - normRot) < 0.1,
        );
        const chosen = preferred ?? exposed[(col + row) % exposed.length];
        const doorGroup = new THREE.Group();
        doorGroup.rotation.y = chosen.rotY;

        const frame = new THREE.Mesh(this.geoDoorFrame, this.creamTrimMat);
        frame.position.set(0, 0, 0.475);
        frame.castShadow = true;
        frame.receiveShadow = true;
        doorGroup.add(frame);

        const leaf = new THREE.Mesh(this.geoDoorLeaf, this.doorWoodMat);
        leaf.position.set(0, 0, 0.486);
        doorGroup.add(leaf);
        g.add(doorGroup);
      }
    }

    return g;
  }

  /**
   * Builds a pure colored stacked building block (level >= 1) with no windows
   * or pitched roof, showing its own color on the top surface when exposed.
   */
  public buildStackedBlock(color: BlockColorId, isTop: boolean): THREE.Group {
    const g = new THREE.Group();
    const wallMat = this.wallMats[color];

    const body = new THREE.Mesh(this.geoWallBody, wallMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const baseTrim = new THREE.Mesh(this.geoWallBaseTrim, this.creamTrimMat);
    baseTrim.castShadow = true;
    baseTrim.receiveShadow = true;
    g.add(baseTrim);

    const topTrim = new THREE.Mesh(this.geoWallTopTrim, this.creamTrimMat);
    topTrim.castShadow = true;
    topTrim.receiveShadow = true;
    g.add(topTrim);

    if (isTop) {
      const topPad = new THREE.Mesh(this.geoStackedTopCap, this.blockTopMats[color]);
      topPad.receiveShadow = true;
      g.add(topPad);
    }

    return g;
  }

  /**
   * Builds a clean stacked plaster wall storey (level >= 1) with neighbor-aware
   * recessed dark window accents and an optional automatic pitched roof cap.
   */
  public buildWallStorey(
    color: BlockColorId,
    col: number,
    row: number,
    level: number,
    isTop: boolean,
    state: IslandState,
    rotationY = 0,
  ): THREE.Group {
    const g = new THREE.Group();
    const wh = BUILDING.wallHeight;
    const wallMat = this.wallMats[color];

    const body = new THREE.Mesh(this.geoWallBody, wallMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const baseTrim = new THREE.Mesh(this.geoWallBaseTrim, this.creamTrimMat);
    baseTrim.castShadow = true;
    baseTrim.receiveShadow = true;
    g.add(baseTrim);

    const topTrim = new THREE.Mesh(this.geoWallTopTrim, this.creamTrimMat);
    topTrim.castShadow = true;
    topTrim.receiveShadow = true;
    g.add(topTrim);

    // Add tiny recessed dark windows on every exposed orthogonal wall face
    const faces: Array<{ dx: number; dz: number; rotY: number }> = [
      { dx: 0, dz: 1, rotY: 0 },
      { dx: 1, dz: 0, rotY: Math.PI / 2 },
      { dx: 0, dz: -1, rotY: Math.PI },
      { dx: -1, dz: 0, rotY: -Math.PI / 2 },
    ];

    const windowY = wh * 0.52;
    const windowOffsets = [-0.21, 0.21];

    for (const face of faces) {
      if (hasSolidBlockAt(state, col + face.dx, row + face.dz, level)) {
        continue; // Keep touching interior walls clean
      }
      const side = new THREE.Group();
      side.rotation.y = face.rotY;

      for (const ox of windowOffsets) {
        const frame = new THREE.Mesh(this.geoWindowFrame, this.creamTrimMat);
        frame.position.set(ox, windowY, 0.456);
        side.add(frame);

        const pane = new THREE.Mesh(this.geoWindowPane, this.windowPaneMat);
        pane.position.set(ox, windowY, 0.464);
        side.add(pane);

        const sill = new THREE.Mesh(this.geoWindowSill, this.creamTrimMat);
        sill.position.set(ox, windowY, 0.472);
        sill.castShadow = true;
        side.add(sill);
      }

      g.add(side);
    }

    // Automatically cap the topmost stacked block with a pitched terracotta or slate roof!
    if (isTop) {
      const roof = this.buildPitchedRoof(color, col, row, level, state, rotationY);
      roof.position.y = wh;
      g.add(roof);
    }

    return g;
  }

  private buildPitchedRoof(
    color: BlockColorId,
    col: number,
    row: number,
    level: number,
    state: IslandState,
    rotationY = 0,
  ): THREE.Group {
    const roof = new THREE.Group();
    const rand = createSeededRandom(col * 313 + row * 127 + level * 53);

    // Coastal Blue houses always wear cool slate; others wear warm terracotta (with subtle slate chance on tall cream)
    const useSlate =
      color === 'blue' || (color === 'cream' && rand() > 0.72);
    const slopeMat = useSlate ? this.roofSlateMat : this.roofTerracottaMat;
    const ridgeMat = useSlate
      ? this.roofSlateRidgeMat
      : this.roofTerracottaRidgeMat;

    if (rotationY > 0.01) {
      roof.rotation.y = rotationY;
    } else {
      // Align ridge nicely with same-height neighboring buildings when possible
      const sameH_EW =
        getStack(state, col + 1, row).length === level + 1 ||
        getStack(state, col - 1, row).length === level + 1;
      const sameH_NS =
        getStack(state, col, row + 1).length === level + 1 ||
        getStack(state, col, row - 1).length === level + 1;

      const rotateRidge = sameH_NS && !sameH_EW ? true : !sameH_EW && (col + row) % 2 === 1;
      if (rotateRidge) {
        roof.rotation.y = Math.PI / 2;
      }
    }

    // Gable end fill wall
    const gable = new THREE.Mesh(this.geoRoofGable, this.wallMats[color]);
    gable.castShadow = true;
    gable.receiveShadow = true;
    roof.add(gable);

    // Front and back pitched roof slopes
    const slopeHalfZ = 0.285;
    const slopeCenterY = BUILDING.roofHeight * 0.49;

    const frontSlope = new THREE.Mesh(this.geoRoofSlope, slopeMat);
    frontSlope.position.set(0, slopeCenterY, slopeHalfZ);
    frontSlope.castShadow = true;
    frontSlope.receiveShadow = true;
    roof.add(frontSlope);

    const backSlope = new THREE.Mesh(this.geoRoofSlope, slopeMat);
    backSlope.position.set(0, slopeCenterY, -slopeHalfZ);
    backSlope.rotation.y = Math.PI;
    backSlope.castShadow = true;
    backSlope.receiveShadow = true;
    roof.add(backSlope);

    // Ridge beam cap
    const ridge = new THREE.Mesh(this.geoRoofRidge, ridgeMat);
    ridge.castShadow = true;
    ridge.receiveShadow = true;
    roof.add(ridge);

    // Charming miniature chimney on stacks >= 3 levels high (or 45% of shorter roofs)
    if (level >= 2 || rand() > 0.55) {
      const chimneySide = rand() > 0.5 ? 1 : -1;
      const shaft = new THREE.Mesh(this.geoChimneyShaft, this.creamTrimMat);
      shaft.position.set(chimneySide * 0.24, 0, -0.18);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      roof.add(shaft);

      const cap = new THREE.Mesh(this.geoChimneyCap, ridgeMat);
      cap.position.set(chimneySide * 0.24, 0, -0.18);
      cap.castShadow = true;
      roof.add(cap);
    }

    return roof;
  }

  /**
   * Builds a composite multi-part Mediterranean Tree / Park prop pivoted at y = 0.
   */
  public buildTreePark(
    col: number,
    row: number,
    level: number,
    rotationY?: number,
  ): THREE.Group {
    const g = new THREE.Group();
    const rand = createSeededRandom(col * 419 + row * 257 + level * 71 + 9);

    const curb = new THREE.Mesh(this.geoParkCurb, this.stoneMat);
    curb.castShadow = true;
    curb.receiveShadow = true;
    g.add(curb);

    const turf = new THREE.Mesh(this.geoParkTurf, this.parkTurfMat);
    turf.receiveShadow = true;
    g.add(turf);

    const baseY = 0.16;

    // Hero rounded tree
    const mainTree = new THREE.Group();
    mainTree.position.set(-0.14 + (rand() - 0.5) * 0.08, baseY, 0.1 + (rand() - 0.5) * 0.08);
    mainTree.userData.swayPhase = rand() * Math.PI * 2;
    mainTree.userData.swayAmp = 0.045;
    const trunk = new THREE.Mesh(this.geoTrunk, this.barkMat);
    trunk.castShadow = true;
    mainTree.add(trunk);

    const crown1 = new THREE.Mesh(
      this.geoCrownRound,
      rand() > 0.4 ? this.foliageLightMat : this.foliageMidMat,
    );
    crown1.position.set(0, 0.46, 0);
    crown1.scale.setScalar(0.95 + rand() * 0.22);
    crown1.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.3);
    crown1.castShadow = true;
    crown1.receiveShadow = true;
    mainTree.add(crown1);

    const crown2 = new THREE.Mesh(this.geoCrownRound, this.foliageMidMat);
    crown2.position.set(0.11, 0.37, -0.07);
    crown2.scale.setScalar(0.62 + rand() * 0.15);
    crown2.castShadow = true;
    crown2.receiveShadow = true;
    mainTree.add(crown2);
    g.add(mainTree);

    // Secondary slender Mediterranean cypress spire
    const cypressGroup = new THREE.Group();
    cypressGroup.position.set(0.22 + (rand() - 0.5) * 0.06, baseY, -0.18 + (rand() - 0.5) * 0.06);
    cypressGroup.userData.swayPhase = rand() * Math.PI * 2;
    cypressGroup.userData.swayAmp = 0.06;
    const cTrunk = new THREE.Mesh(this.geoTrunk, this.barkMat);
    cTrunk.scale.set(0.7, 0.55, 0.7);
    cTrunk.castShadow = true;
    cypressGroup.add(cTrunk);

    const spire = new THREE.Mesh(this.geoCrownCypress, this.foliageCypressMat);
    spire.position.set(0, 0.14, 0);
    spire.scale.set(0.88 + rand() * 0.22, 0.9 + rand() * 0.32, 0.88 + rand() * 0.22);
    spire.castShadow = true;
    spire.receiveShadow = true;
    cypressGroup.add(spire);
    g.add(cypressGroup);

    // Cozy low shrub + subtle terracotta blossom accent
    const bush = new THREE.Mesh(this.geoBush, this.foliageLightMat);
    bush.position.set(-0.2 + rand() * 0.12, baseY, -0.22 + rand() * 0.08);
    bush.castShadow = true;
    bush.receiveShadow = true;
    g.add(bush);

    const blossom = new THREE.Mesh(this.geoBlossom, this.blossomMat);
    blossom.position.set(0.18, baseY + 0.06, 0.22);
    g.add(blossom);

    const paver = new THREE.Mesh(this.geoStepStone, this.creamTrimMat);
    paver.position.set(0.18, 0.168 - BUILDING.foundationHeight, 0.22);
    paver.scale.set(0.65, 0.9, 0.65);
    g.add(paver);

    // Honor explicit rotationY when rotated; otherwise deterministic natural angle
    g.rotation.y =
      rotationY !== undefined && rotationY > 0.01
        ? rotationY
        : Math.floor(rand() * 4) * (Math.PI / 2);

    return g;
  }

  /**
   * Builds an auto-connecting Mediterranean stone/cobble road tile pivoted at y = 0.
   * Connects seamlessly to adjacent roads, bridges, buildings, blocks, and parks.
   */
  public buildRoad(
    col: number,
    row: number,
    state: IslandState,
    rotationY = 0,
  ): THREE.Group {
    const g = new THREE.Group();
    const center = new THREE.Mesh(this.geoRoadCenter, this.roadSurfaceMat);
    center.receiveShadow = true;
    g.add(center);

    const dirs: ReadonlyArray<{ dx: number; dz: number; rotY: number }> = [
      { dx: 0, dz: 1, rotY: 0 }, // +Z south
      { dx: 1, dz: 0, rotY: Math.PI / 2 }, // +X east
      { dx: 0, dz: -1, rotY: Math.PI }, // -Z north
      { dx: -1, dz: 0, rotY: -Math.PI / 2 }, // -X west
    ];

    let anyConnected = false;
    for (const d of dirs) {
      const connected = hasRoadConnectAt(state, col + d.dx, row + d.dz);
      const side = new THREE.Group();
      side.rotation.y = d.rotY;
      if (connected) {
        anyConnected = true;
        const arm = new THREE.Mesh(this.geoRoadArm, this.roadSurfaceMat);
        arm.position.set(0, 0, 0.42);
        arm.receiveShadow = true;
        side.add(arm);

        // Subtle stepping cobble paver joining toward neighbor
        const paver = new THREE.Mesh(this.geoRoadPaver, this.creamTrimMat);
        paver.position.set(0, 0, 0.3);
        paver.receiveShadow = true;
        side.add(paver);
      } else {
        const curb = new THREE.Mesh(this.geoRoadCurb, this.roadCurbMat);
        curb.position.set(0, 0, 0.36);
        curb.castShadow = true;
        curb.receiveShadow = true;
        side.add(curb);
      }
      g.add(side);
    }

    // Center accent stepping stone
    const midPaver = new THREE.Mesh(this.geoRoadPaver, this.creamTrimMat);
    midPaver.scale.set(1.25, 1, 1.25);
    midPaver.rotation.y = anyConnected ? rotationY : rotationY + Math.PI / 4;
    midPaver.receiveShadow = true;
    g.add(midPaver);

    return g;
  }

  public setWindowGlow(intensity: number): void {
    this.windowPaneMat.emissiveIntensity = intensity;
    // Softly warm the window base color too so glowing panes read crisply even on software WebGL
    const t = Math.min(1, intensity / 1.4);
    this.windowPaneMat.color.set(PALETTE.windowDark).lerp(
      _warmWindowColor,
      t * 0.85,
    );
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
