import * as THREE from 'three';
import {
  BLOCK_COLOR_HEX,
  DEFAULT_SPECIAL_COLORS,
  PALETTE,
  type BlockColorId,
  type SpecialBuildingId,
} from './constants';
import type { ProceduralTextureSet } from './textures';

const _warmWinColor = new THREE.Color('#ffd07d');
const _nightClockColor = new THREE.Color('#ffe8b5');

/**
 * Shared matte procedural library for all 8 unlockable special & landmark buildings:
 * Hotel, Skyscraper, Town Hall, Café, Windmill, Lighthouse, Eiffel Tower, and Taj Mahal.
 * Every assembly is pivoted at bottom-center (y = 0) with its front facade facing +Z.
 */
export class SpecialBuildingLibrary {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly geoCache = new Map<string, THREE.BufferGeometry>();
  private readonly materials: THREE.Material[] = [];

  private cachedGeo<T extends THREE.BufferGeometry>(
    key: string,
    create: () => T,
  ): T {
    const existing = this.geoCache.get(key);
    if (existing) return existing as T;
    const g = create();
    this.geoCache.set(key, g);
    this.geometries.push(g);
    return g;
  }

  // Color-keyed materials so every building reflects the block color it sits in/uses
  private readonly wallMats!: Record<BlockColorId, THREE.MeshStandardMaterial>;
  private readonly accentMats!: Record<BlockColorId, THREE.MeshStandardMaterial>;
  private readonly glassMats!: Record<BlockColorId, THREE.MeshStandardMaterial>;
  private readonly ironMats!: Record<BlockColorId, THREE.MeshStandardMaterial>;
  private readonly ironTrimMats!: Record<BlockColorId, THREE.MeshStandardMaterial>;
  private readonly tajBodyMats!: Record<BlockColorId, THREE.MeshStandardMaterial>;
  private readonly tajAccentMats!: Record<BlockColorId, THREE.MeshStandardMaterial>;

  // Shared neutral materials
  private readonly creamMat: THREE.MeshStandardMaterial;
  private readonly stoneMat: THREE.MeshStandardMaterial;
  private readonly stoneDarkMat: THREE.MeshStandardMaterial;
  private readonly terracottaMat: THREE.MeshStandardMaterial;
  private readonly awningWhiteMat: THREE.MeshStandardMaterial;
  private readonly slateMat: THREE.MeshStandardMaterial;
  private readonly poolWaterMat: THREE.MeshStandardMaterial;
  private readonly ironMat: THREE.MeshStandardMaterial;
  private readonly tajDomeMat: THREE.MeshStandardMaterial;
  private readonly goldMat: THREE.MeshStandardMaterial;
  private readonly barkMat: THREE.MeshStandardMaterial;
  private readonly shrubMat: THREE.MeshStandardMaterial;
  private readonly sailCanvasMat: THREE.MeshStandardMaterial;
  private readonly waterTankMat: THREE.MeshStandardMaterial;
  private readonly solarPanelMat: THREE.MeshStandardMaterial;
  private readonly soilRichMat: THREE.MeshStandardMaterial;
  private readonly soilDarkMat: THREE.MeshStandardMaterial;
  private readonly cropLeafMat: THREE.MeshStandardMaterial;
  private readonly cropGoldMat: THREE.MeshStandardMaterial;

  // Dynamic glowing materials updated smoothly across Day / Sunset / Night
  private readonly windowGlowMat: THREE.MeshStandardMaterial;
  private readonly archGlowMat: THREE.MeshStandardMaterial;
  private readonly beaconGlowMat: THREE.MeshStandardMaterial;
  private readonly clockFaceMat: THREE.MeshStandardMaterial;

  // Shared geometries for landmarks/accents
  private readonly onionDomeGeo: THREE.BufferGeometry;
  private readonly miniDomeGeo: THREE.BufferGeometry;
  private readonly boxUnit = new THREE.BoxGeometry(1, 1, 1);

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

    const matte = (hex: string, roughness = 0.88, flatShading = false) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          map: textures.stoneMap,
          bumpMap: textures.stoneBump,
          bumpScale: 0.012,
          roughness,
          metalness: 0.0,
          flatShading,
        }),
      );

    this.creamMat = matte(PALETTE.hotelCream, 0.88);
    this.stoneMat = matte(PALETTE.civicStone, 0.92);
    this.stoneDarkMat = matte(PALETTE.foundationShadow, 0.95);
    this.terracottaMat = matte(PALETTE.hotelAwning, 0.84);
    this.awningWhiteMat = matte('#fbf4e8', 0.86);
    this.slateMat = matte(PALETTE.roofSlate, 0.82);

    this.wallMats = {
      terracotta: matte(BLOCK_COLOR_HEX.terracotta, 0.89),
      cream: matte(BLOCK_COLOR_HEX.cream, 0.89),
      sage: matte(BLOCK_COLOR_HEX.sage, 0.89),
      blue: matte(BLOCK_COLOR_HEX.blue, 0.89),
    };
    this.accentMats = {
      terracotta: matte('#b95f44', 0.83),
      cream: matte('#cf7458', 0.83),
      sage: matte('#6c8d62', 0.83),
      blue: matte('#557589', 0.83),
    };
    const makeGlass = (hex: string) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.32,
          metalness: 0.18,
        }),
      );
    this.glassMats = {
      terracotta: makeGlass('#c78d7a'),
      cream: makeGlass('#cdc3b0'),
      sage: makeGlass('#8ea896'),
      blue: makeGlass(PALETTE.skyGlass),
    };
    const makeIron = (hex: string, roughness = 0.66) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness,
          metalness: 0.3,
          flatShading: true,
        }),
      );
    this.ironMats = {
      terracotta: makeIron('#8b5947', 0.66),
      cream: makeIron('#9c8669', 0.66),
      sage: makeIron('#5c7d68', 0.66),
      blue: makeIron('#516c80', 0.66),
    };
    this.ironTrimMats = {
      terracotta: makeIron('#a9735e', 0.64),
      cream: makeIron('#b8a286', 0.64),
      sage: makeIron('#769982', 0.64),
      blue: makeIron('#6c889d', 0.64),
    };
    this.tajBodyMats = {
      terracotta: matte('#f2e2da', 0.86),
      cream: matte(PALETTE.tajIvory, 0.86),
      sage: matte('#e6efe4', 0.86),
      blue: matte('#e3ecf1', 0.86),
    };
    this.tajAccentMats = {
      terracotta: matte('#dfb6a6', 0.88),
      cream: matte(PALETTE.tajAccent, 0.88),
      sage: matte('#bfd0b8', 0.88),
      blue: matte('#b7cad6', 0.88),
    };

    this.barkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.bark,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
    );
    this.shrubMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.foliageLight,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
      }),
    );
    this.sailCanvasMat = matte('#f6eee0', 0.92);
    this.waterTankMat = matte(PALETTE.waterTankBlue, 0.72);
    this.solarPanelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.solarPanel,
        roughness: 0.24,
        metalness: 0.48,
      }),
    );
    this.soilRichMat = matte(PALETTE.soilRich, 0.97, true);
    this.soilDarkMat = matte(PALETTE.soilDark, 0.98, true);
    this.cropLeafMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.cropLeaf,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      }),
    );
    this.cropGoldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.cropGold,
        roughness: 0.88,
        metalness: 0.0,
        flatShading: true,
      }),
    );

    this.poolWaterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.poolTeal,
        roughness: 0.22,
        metalness: 0.08,
      }),
    );

    this.ironMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.eiffelIron,
        roughness: 0.68,
        metalness: 0.32,
        flatShading: true,
      }),
    );

    this.tajDomeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.tajDome,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );
    this.goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.brassGold,
        roughness: 0.36,
        metalness: 0.65,
      }),
    );

    // Night-responsive emissive materials
    this.windowGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.windowDark,
        emissive: new THREE.Color('#ffcb73'),
        emissiveIntensity: 0.0,
        roughness: 0.36,
        metalness: 0.12,
      }),
    );
    this.archGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b8a997',
        emissive: new THREE.Color('#ffbd63'),
        emissiveIntensity: 0.0,
        roughness: 0.85,
        metalness: 0.0,
      }),
    );
    this.beaconGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffebd0',
        emissive: new THREE.Color('#ffc45e'),
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.0,
      }),
    );
    this.clockFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: PALETTE.clockFace,
        emissive: new THREE.Color('#ffd98c'),
        emissiveIntensity: 0.0,
        roughness: 0.7,
        metalness: 0.0,
      }),
    );

    // Sculpted Taj Mahal onion dome via LatheGeometry
    const domePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.28, 0.09),
      new THREE.Vector2(0.31, 0.2),
      new THREE.Vector2(0.29, 0.32),
      new THREE.Vector2(0.21, 0.43),
      new THREE.Vector2(0.11, 0.52),
      new THREE.Vector2(0.03, 0.58),
      new THREE.Vector2(0.0, 0.6),
    ];
    this.onionDomeGeo = trackGeo(new THREE.LatheGeometry(domePts, 18));

    const miniPts = domePts.map((p) => new THREE.Vector2(p.x * 0.36, p.y * 0.36));
    this.miniDomeGeo = trackGeo(new THREE.LatheGeometry(miniPts, 12));
  }

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    yCenter: number,
    z: number,
    mat: THREE.Material,
    cast = true,
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.boxUnit, mat);
    m.scale.set(w, h, d);
    m.position.set(x, yCenter, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  public setNightGlow(windowGlow: number, lanternGlow: number): void {
    this.windowGlowMat.emissiveIntensity = windowGlow;
    const wt = Math.min(1, windowGlow / 1.4);
    this.windowGlowMat.color
      .set(PALETTE.windowDark)
      .lerp(_warmWinColor, wt * 0.85);

    this.archGlowMat.emissiveIntensity = windowGlow * 0.42;
    this.clockFaceMat.emissiveIntensity = windowGlow * 0.78;
    this.clockFaceMat.color
      .set(PALETTE.clockFace)
      .lerp(_nightClockColor, wt * 0.65);

    this.beaconGlowMat.emissiveIntensity = lanternGlow * 1.15;
  }

  public build(id: SpecialBuildingId, color?: BlockColorId): THREE.Group {
    const resolved = color ?? DEFAULT_SPECIAL_COLORS[id];
    switch (id) {
      case 'house':
        return this.buildHouse(resolved);
      case 'hotel':
        return this.buildHotel(resolved);
      case 'skyscraper':
        return this.buildSkyscraper(resolved);
      case 'townhall':
        return this.buildTownHall(resolved);
      case 'cafe':
        return this.buildCafe(resolved);
      case 'windmill':
        return this.buildWindmill(resolved);
      case 'lighthouse':
        return this.buildLighthouse(resolved);
      case 'watertower':
        return this.buildWaterTower(resolved);
      case 'solar':
        return this.buildSolarGrid(resolved);
      case 'crop':
        return this.buildCropPlot();
      case 'mine':
        return this.buildMine(resolved);
      case 'hospital':
        return this.buildHospital(resolved);
      case 'school':
        return this.buildSchool(resolved);
      case 'eiffel':
        return this.buildEiffelTower(resolved);
      case 'taj':
        return this.buildTajMahal(resolved);
    }
  }

  /** Cozy pitched-roof House tinted with the active or underlying block color */
  private buildHouse(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const wall = this.wallMats[color];
    const roof = this.accentMats[color];

    // Stone stoop plinth + front step (+Z)
    this.addBox(g, 0.94, 0.14, 0.94, 0, 0.07, 0, this.stoneMat);
    this.addBox(g, 0.28, 0.08, 0.12, 0, 0.04, 0.44, this.awningWhiteMat);

    // Main cozy plaster walls
    this.addBox(g, 0.84, 0.62, 0.78, 0, 0.45, -0.02, wall);
    this.addBox(g, 0.88, 0.06, 0.82, 0, 0.76, -0.02, this.awningWhiteMat);

    // Front timber door + warm glowing windows
    this.addBox(g, 0.19, 0.34, 0.04, 0, 0.31, 0.38, this.barkMat);
    this.addBox(g, 0.24, 0.045, 0.09, 0, 0.5, 0.4, roof, false);
    this.addBox(g, 0.14, 0.18, 0.035, -0.25, 0.48, 0.375, this.windowGlowMat, false);
    this.addBox(g, 0.14, 0.18, 0.035, 0.25, 0.48, 0.375, this.windowGlowMat, false);
    // Side & back windows
    this.addBox(g, 0.035, 0.18, 0.16, 0.425, 0.48, -0.04, this.windowGlowMat, false);
    this.addBox(g, 0.035, 0.18, 0.16, -0.425, 0.48, -0.04, this.windowGlowMat, false);
    this.addBox(g, 0.16, 0.18, 0.035, -0.2, 0.48, -0.415, this.windowGlowMat, false);
    this.addBox(g, 0.16, 0.18, 0.035, 0.2, 0.48, -0.415, this.windowGlowMat, false);

    // Pitched triangular gable roof
    const gableGeo = this.cachedGeo('house:gable', () => {
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-0.42, 0);
      gableShape.lineTo(0.42, 0);
      gableShape.lineTo(0, 0.4);
      gableShape.closePath();
      const geo = new THREE.ExtrudeGeometry(gableShape, {
        depth: 0.76,
        bevelEnabled: false,
      });
      geo.rotateY(Math.PI / 2);
      geo.translate(-0.38, 0.78, -0.02);
      return geo;
    });
    const gable = new THREE.Mesh(gableGeo, wall);
    gable.castShadow = true;
    gable.receiveShadow = true;
    g.add(gable);

    const slopeGeo = this.cachedGeo('house:slope', () => new THREE.BoxGeometry(0.94, 0.06, 0.62));
    const frontSlope = new THREE.Mesh(slopeGeo, roof);
    frontSlope.position.set(0, 0.96, 0.21);
    frontSlope.rotation.x = 0.74;
    frontSlope.castShadow = true;
    frontSlope.receiveShadow = true;
    g.add(frontSlope);

    const backSlope = new THREE.Mesh(slopeGeo, roof);
    backSlope.position.set(0, 0.96, -0.25);
    backSlope.rotation.x = -0.74;
    backSlope.castShadow = true;
    backSlope.receiveShadow = true;
    g.add(backSlope);

    this.addBox(g, 0.96, 0.055, 0.08, 0, 1.18, -0.02, this.awningWhiteMat);

    // Little chimney
    this.addBox(g, 0.14, 0.28, 0.14, 0.24, 1.07, -0.2, this.stoneMat);
    this.addBox(g, 0.18, 0.04, 0.18, 0.24, 1.22, -0.2, roof);

    // Tiny porch shrub
    const shrubGeo = this.cachedGeo('house:shrub', () => new THREE.DodecahedronGeometry(0.08, 0));
    const shrub = new THREE.Mesh(shrubGeo, this.shrubMat);
    shrub.position.set(-0.33, 0.18, 0.41);
    shrub.scale.set(1.1, 0.8, 0.9);
    g.add(shrub);

    return g;
  }

  /** Boutique multi-tier pastel Hotel with balconies, awnings & rooftop pool terrace */
  private buildHotel(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const wall = this.wallMats[color];
    const accent = this.accentMats[color];

    // Stone lobby plinth
    this.addBox(g, 0.96, 0.14, 0.96, 0, 0.07, 0, this.stoneMat);
    // Ground lobby
    this.addBox(g, 0.88, 0.42, 0.86, 0, 0.35, -0.02, wall);
    // Lobby glowing entrance + striped awning (+Z front)
    this.addBox(g, 0.36, 0.28, 0.04, 0, 0.28, 0.415, this.windowGlowMat, false);
    this.addBox(g, 0.52, 0.06, 0.2, 0, 0.45, 0.48, accent);
    this.addBox(g, 0.1, 0.062, 0.205, -0.14, 0.45, 0.48, this.awningWhiteMat, false);
    this.addBox(g, 0.1, 0.062, 0.205, 0.14, 0.45, 0.48, this.awningWhiteMat, false);

    // Tier 2 & 3 guest room stories
    this.addBox(g, 0.88, 0.46, 0.82, 0, 0.79, -0.03, wall);
    this.addBox(g, 0.92, 0.06, 0.86, 0, 0.57, -0.02, this.stoneMat);
    this.addBox(g, 0.88, 0.44, 0.78, 0, 1.24, -0.05, wall);
    this.addBox(g, 0.92, 0.06, 0.82, 0, 1.02, -0.04, this.stoneMat);

    // Front balconies + awnings + glowing balcony doors
    for (const yBase of [0.6, 1.05]) {
      this.addBox(g, 0.78, 0.045, 0.16, 0, yBase, 0.42, this.stoneMat);
      this.addBox(g, 0.78, 0.1, 0.03, 0, yBase + 0.07, 0.49, this.awningWhiteMat, false);
      for (const ox of [-0.24, 0, 0.24]) {
        this.addBox(g, 0.14, 0.24, 0.04, ox, yBase + 0.15, 0.37 + (yBase > 1 ? -0.03 : 0), this.windowGlowMat, false);
        this.addBox(g, 0.17, 0.04, 0.1, ox, yBase + 0.3, 0.4 + (yBase > 1 ? -0.03 : 0), accent, false);
      }
      // Side accent windows
      this.addBox(g, 0.04, 0.18, 0.16, 0.43, yBase + 0.16, -0.1, this.windowGlowMat, false);
      this.addBox(g, 0.04, 0.18, 0.16, -0.43, yBase + 0.16, -0.1, this.windowGlowMat, false);
    }

    // Rooftop terrace deck & low parapet walls
    const roofY = 1.46;
    this.addBox(g, 0.9, 0.06, 0.8, 0, roofY + 0.03, -0.05, this.stoneMat);
    this.addBox(g, 0.9, 0.12, 0.05, 0, roofY + 0.12, 0.325, this.awningWhiteMat);
    this.addBox(g, 0.9, 0.12, 0.05, 0, roofY + 0.12, -0.425, this.awningWhiteMat);
    this.addBox(g, 0.05, 0.12, 0.8, 0.425, roofY + 0.12, -0.05, this.awningWhiteMat);
    this.addBox(g, 0.05, 0.12, 0.8, -0.425, roofY + 0.12, -0.05, this.awningWhiteMat);

    // Rooftop turquoise swimming pool
    this.addBox(g, 0.48, 0.035, 0.4, -0.12, roofY + 0.065, -0.05, this.poolWaterMat, false);
    this.addBox(g, 0.54, 0.04, 0.46, -0.12, roofY + 0.05, -0.05, this.awningWhiteMat, false);

    // Tiny terracotta rooftop umbrella
    const poleGeo = this.cachedGeo('hotel:pole', () => new THREE.CylinderGeometry(0.012, 0.012, 0.24, 5));
    const pole = new THREE.Mesh(poleGeo, this.barkMat);
    pole.position.set(0.24, roofY + 0.18, -0.08);
    g.add(pole);

    const umbGeo = this.cachedGeo('hotel:umb', () => new THREE.ConeGeometry(0.14, 0.07, 6));
    const umb = new THREE.Mesh(umbGeo, accent);
    umb.position.set(0.24, roofY + 0.3, -0.08);
    umb.castShadow = true;
    g.add(umb);

    return g;
  }

  /** Tall tapered glass-and-pastel Skyscraper with glowing grid windows & spire */
  private buildSkyscraper(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const glass = this.glassMats[color];
    const trim = this.wallMats[color];
    const accent = this.accentMats[color];

    // Podium base
    this.addBox(g, 0.94, 0.36, 0.94, 0, 0.18, 0, this.stoneMat);
    this.addBox(g, 0.42, 0.24, 0.04, 0, 0.14, 0.47, this.windowGlowMat, false);
    this.addBox(g, 0.98, 0.06, 0.98, 0, 0.37, 0, trim);

    // Main glass shaft
    this.addBox(g, 0.72, 1.38, 0.72, 0, 1.08, 0, glass);
    // Corner vertical pilasters
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.addBox(g, 0.1, 1.42, 0.1, sx * 0.34, 1.08, sz * 0.34, trim);
      }
    }

    // Horizontal pastel floor bands & glowing window grid
    for (let fy = 0; fy < 5; fy++) {
      const y = 0.56 + fy * 0.26;
      this.addBox(g, 0.76, 0.045, 0.76, 0, y + 0.11, 0, this.creamMat, false);
      for (const ox of [-0.17, 0, 0.17]) {
        this.addBox(g, 0.1, 0.15, 0.025, ox, y, 0.36, this.windowGlowMat, false);
        this.addBox(g, 0.1, 0.15, 0.025, ox, y, -0.36, this.windowGlowMat, false);
        this.addBox(g, 0.025, 0.15, 0.1, 0.36, y, ox, this.windowGlowMat, false);
        this.addBox(g, 0.025, 0.15, 0.1, -0.36, y, ox, this.windowGlowMat, false);
      }
    }

    // Upper setback tier
    this.addBox(g, 0.56, 0.54, 0.56, 0, 2.04, 0, glass);
    this.addBox(g, 0.6, 0.06, 0.6, 0, 2.32, 0, trim);
    for (const ox of [-0.12, 0.12]) {
      this.addBox(g, 0.09, 0.16, 0.025, ox, 2.0, 0.28, this.windowGlowMat, false);
      this.addBox(g, 0.09, 0.16, 0.025, ox, 2.0, -0.28, this.windowGlowMat, false);
      this.addBox(g, 0.025, 0.16, 0.09, 0.28, 2.0, ox, this.windowGlowMat, false);
      this.addBox(g, 0.025, 0.16, 0.09, -0.28, 2.0, ox, this.windowGlowMat, false);
    }

    // Mechanical crown + spire + beacon tip
    this.addBox(g, 0.34, 0.14, 0.34, 0, 2.4, 0, accent);
    const spireGeo = this.cachedGeo('sky:spire', () => new THREE.CylinderGeometry(0.015, 0.036, 0.48, 6));
    const spire = new THREE.Mesh(spireGeo, this.creamMat);
    spire.position.y = 2.68;
    spire.castShadow = true;
    g.add(spire);

    const tipGeo = this.cachedGeo('sky:tip', () => new THREE.SphereGeometry(0.042, 8, 8));
    const tip = new THREE.Mesh(tipGeo, this.beaconGlowMat);
    tip.position.y = 2.94;
    g.add(tip);

    return g;
  }

  /** Classic wider Town Hall with front steps, columns, pitched roof & clock tower */
  private buildTownHall(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const wall = this.wallMats[color];
    const roof = this.accentMats[color];

    // Wide stepped limestone terrace + front stairs (+Z)
    this.addBox(g, 1.0, 0.12, 0.96, 0, 0.06, -0.02, this.stoneDarkMat);
    this.addBox(g, 0.94, 0.1, 0.82, 0, 0.17, -0.05, this.stoneMat);
    this.addBox(g, 0.56, 0.05, 0.12, 0, 0.13, 0.42, this.creamMat);
    this.addBox(g, 0.5, 0.05, 0.08, 0, 0.18, 0.37, this.creamMat);

    // Main civic hall body
    this.addBox(g, 0.92, 0.62, 0.62, 0, 0.53, -0.1, wall);
    // Warm recessed arched hall entrance & side windows
    this.addBox(g, 0.22, 0.32, 0.04, 0, 0.38, 0.22, this.windowGlowMat, false);
    for (const ox of [-0.3, 0.3]) {
      this.addBox(g, 0.14, 0.22, 0.04, ox, 0.52, 0.22, this.windowGlowMat, false);
      this.addBox(g, 0.14, 0.22, 0.04, ox, 0.52, -0.41, this.windowGlowMat, false);
    }

    // 4 classical front portico columns
    const colGeo = this.cachedGeo('hall:col', () => new THREE.CylinderGeometry(0.036, 0.042, 0.58, 8));
    for (const cx of [-0.36, -0.14, 0.14, 0.36]) {
      const col = new THREE.Mesh(colGeo, this.awningWhiteMat);
      col.position.set(cx, 0.51, 0.3);
      col.castShadow = true;
      col.receiveShadow = true;
      g.add(col);
    }

    // Entablature cornice
    this.addBox(g, 0.98, 0.08, 0.86, 0, 0.86, -0.04, this.stoneMat);

    // Pitched roof over hall
    const slopeGeo = this.cachedGeo('hall:slope', () => new THREE.BoxGeometry(1.02, 0.06, 0.5));
    const frontSlope = new THREE.Mesh(slopeGeo, roof);
    frontSlope.position.set(0, 1.0, 0.1);
    frontSlope.rotation.x = 0.52;
    frontSlope.castShadow = true;
    g.add(frontSlope);

    const backSlope = new THREE.Mesh(slopeGeo, roof);
    backSlope.position.set(0, 1.0, -0.26);
    backSlope.rotation.x = -0.52;
    backSlope.castShadow = true;
    g.add(backSlope);

    // Central clock tower
    this.addBox(g, 0.34, 0.72, 0.34, 0, 1.24, -0.08, wall);
    this.addBox(g, 0.4, 0.06, 0.4, 0, 1.6, -0.08, this.stoneMat);

    // Glowing clock faces on all 4 sides
    const dialGeo = this.cachedGeo('hall:dial', () => new THREE.CylinderGeometry(0.095, 0.095, 0.025, 14));
    const faces: Array<[number, number, number, number, number]> = [
      [0, 1.4, 0.09, Math.PI / 2, 0],
      [0, 1.4, -0.25, Math.PI / 2, 0],
      [0.17, 1.4, -0.08, 0, Math.PI / 2],
      [-0.17, 1.4, -0.08, 0, Math.PI / 2],
    ];
    for (const [fx, fy, fz, rx, rz] of faces) {
      const dial = new THREE.Mesh(dialGeo, this.clockFaceMat);
      dial.position.set(fx, fy, fz);
      dial.rotation.set(rx, 0, rz);
      g.add(dial);
    }

    // Pyramid slate belfry cap + gold finial
    const roofGeo = this.cachedGeo('hall:roof', () => {
      const geo = new THREE.ConeGeometry(0.28, 0.28, 4);
      geo.rotateY(Math.PI / 4);
      return geo;
    });
    const spire = new THREE.Mesh(roofGeo, this.slateMat);
    spire.position.set(0, 1.76, -0.08);
    spire.castShadow = true;
    g.add(spire);

    return g;
  }

  /** Cozy corner pastel Café with striped awning & outdoor umbrella table */
  private buildCafe(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const wall = this.wallMats[color];
    const awning = this.accentMats[color];

    // Stone sidewalk patio base
    this.addBox(g, 0.96, 0.1, 0.96, 0, 0.05, 0, this.stoneMat);
    // Bistro building tucked slightly back so front patio breathes
    this.addBox(g, 0.86, 0.62, 0.64, 0, 0.41, -0.14, wall);
    this.addBox(g, 0.92, 0.08, 0.7, 0, 0.74, -0.14, this.creamMat);
    // Flat parapet cap
    this.addBox(g, 0.84, 0.1, 0.62, 0, 0.82, -0.14, awning);

    // Glowing warm storefront window + door
    this.addBox(g, 0.36, 0.28, 0.04, -0.14, 0.32, 0.185, this.windowGlowMat, false);
    this.addBox(g, 0.2, 0.36, 0.04, 0.22, 0.28, 0.185, this.barkMat, false);

    // Slanted striped awning
    const awningGroup = new THREE.Group();
    awningGroup.position.set(0, 0.56, 0.29);
    awningGroup.rotation.x = 0.26;
    for (let i = 0; i < 5; i++) {
      this.addBox(
        awningGroup,
        0.165,
        0.05,
        0.24,
        -0.33 + i * 0.165,
        0,
        0,
        i % 2 === 0 ? awning : this.awningWhiteMat,
      );
    }
    g.add(awningGroup);

    // Outdoor café table + tiny cream umbrella on front-left patio
    const tblGeo = this.cachedGeo('cafe:tbl', () => new THREE.CylinderGeometry(0.11, 0.11, 0.025, 10));
    const tbl = new THREE.Mesh(tblGeo, this.awningWhiteMat);
    tbl.position.set(-0.22, 0.22, 0.34);
    g.add(tbl);

    const poleGeo = this.cachedGeo('cafe:pole', () => new THREE.CylinderGeometry(0.012, 0.014, 0.36, 5));
    const pole = new THREE.Mesh(poleGeo, this.barkMat);
    pole.position.set(-0.22, 0.28, 0.34);
    g.add(pole);

    const umbGeo = this.cachedGeo('cafe:umb', () => new THREE.ConeGeometry(0.16, 0.09, 6));
    const umb = new THREE.Mesh(umbGeo, this.awningWhiteMat);
    umb.position.set(-0.22, 0.48, 0.34);
    umb.castShadow = true;
    g.add(umb);

    return g;
  }

  /** Traditional coastal stone Windmill with gently spinning canvas sails */
  private buildWindmill(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const wall = this.wallMats[color];
    const capMat = this.accentMats[color];

    this.addBox(g, 0.88, 0.12, 0.88, 0, 0.06, 0, this.stoneMat);

    // Tapered stone tower
    const towerGeo = this.cachedGeo('wind:tower', () => new THREE.CylinderGeometry(0.24, 0.36, 1.18, 8));
    const tower = new THREE.Mesh(towerGeo, wall);
    tower.position.y = 0.71;
    tower.castShadow = true;
    tower.receiveShadow = true;
    g.add(tower);

    // Base door & tiny upper glowing window
    this.addBox(g, 0.16, 0.24, 0.06, 0, 0.24, 0.31, this.barkMat);
    this.addBox(g, 0.1, 0.14, 0.04, 0, 0.86, 0.28, this.windowGlowMat, false);

    // Dome cap
    const capGeo = this.cachedGeo('wind:cap', () => new THREE.ConeGeometry(0.3, 0.32, 8));
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 1.44;
    cap.castShadow = true;
    g.add(cap);

    // Spinning sail hub attached on +Z front face
    const hub = new THREE.Group();
    hub.position.set(0, 1.18, 0.31);
    hub.userData.spinSpeed = 0.78;

    const pinGeo = this.cachedGeo('wind:pin', () => {
      const geo = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 8);
      geo.rotateX(Math.PI / 2);
      return geo;
    });
    const pin = new THREE.Mesh(pinGeo, this.barkMat);
    hub.add(pin);

    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      this.addBox(arm, 0.032, 0.56, 0.025, 0, 0.28, 0.035, this.barkMat);
      this.addBox(arm, 0.14, 0.42, 0.012, 0.085, 0.31, 0.045, this.sailCanvasMat);
      hub.add(arm);
    }

    g.add(hub);
    return g;
  }

  /** Striped coastal Lighthouse with observation gallery & glowing lantern beacon */
  private buildLighthouse(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const stripe =
      color === 'cream' ? this.terracottaMat : this.wallMats[color];

    this.addBox(g, 0.9, 0.14, 0.9, 0, 0.07, 0, this.stoneMat);

    // Alternating cream & block-color tapering stripes
    const tiers = [
      { rTop: 0.32, rBot: 0.36, h: 0.38, y: 0.33, mat: this.creamMat },
      { rTop: 0.28, rBot: 0.32, h: 0.38, y: 0.71, mat: stripe },
      { rTop: 0.24, rBot: 0.28, h: 0.38, y: 1.09, mat: this.creamMat },
      { rTop: 0.2, rBot: 0.24, h: 0.36, y: 1.46, mat: stripe },
    ];
    for (let ti = 0; ti < tiers.length; ti++) {
      const t = tiers[ti];
      const geo = this.cachedGeo(`lh:tier:${ti}`, () => new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 10));
      const m = new THREE.Mesh(geo, t.mat);
      m.position.y = t.y;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }

    this.addBox(g, 0.15, 0.26, 0.06, 0, 0.27, 0.32, this.barkMat);
    this.addBox(g, 0.09, 0.12, 0.04, 0, 1.06, 0.25, this.windowGlowMat, false);

    // Observation deck gallery & railing
    const deckGeo = this.cachedGeo('lh:deck', () => new THREE.CylinderGeometry(0.29, 0.22, 0.08, 10));
    const deck = new THREE.Mesh(deckGeo, this.ironMat);
    deck.position.y = 1.68;
    deck.castShadow = true;
    g.add(deck);

    // Warm glowing lantern chamber
    const lampGeo = this.cachedGeo('lh:lamp', () => new THREE.CylinderGeometry(0.16, 0.16, 0.26, 8));
    const lamp = new THREE.Mesh(lampGeo, this.beaconGlowMat);
    lamp.position.y = 1.85;
    g.add(lamp);

    // Cupola dome cap + finial
    const roofGeo = this.cachedGeo('lh:roof', () => new THREE.ConeGeometry(0.22, 0.26, 10));
    const roof = new THREE.Mesh(roofGeo, this.accentMats[color]);
    roof.position.y = 2.11;
    roof.castShadow = true;
    g.add(roof);

    const finialGeo = this.cachedGeo('lh:finial', () => new THREE.SphereGeometry(0.036, 8, 8));
    const finial = new THREE.Mesh(finialGeo, this.goldMat);
    finial.position.y = 2.27;
    g.add(finial);

    return g;
  }

  /** Stylized low-poly Eiffel Tower landmark tinted by the block color */
  private buildEiffelTower(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const iron = this.ironMats[color];
    const ironTrim = this.ironTrimMats[color];

    // Stone promenade plaza base
    this.addBox(g, 0.96, 0.1, 0.96, 0, 0.05, 0, this.stoneMat);

    // Tiny corner park shrubs framing the legs
    const shrubGeo = this.cachedGeo('eiffel:shrub', () => new THREE.DodecahedronGeometry(0.085, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const s = new THREE.Mesh(shrubGeo, this.shrubMat);
        s.position.set(sx * 0.42, 0.13, sz * 0.42);
        s.scale.set(1, 0.72, 1);
        g.add(s);
      }
    }

    // 4 angled lower legs converging from plaza corners to first observation deck
    const makeStrut = (
      x1: number,
      y1: number,
      z1: number,
      x2: number,
      y2: number,
      z2: number,
      thick: number,
    ) => {
      const start = new THREE.Vector3(x1, y1, z1);
      const end = new THREE.Vector3(x2, y2, z2);
      const dir = new THREE.Vector3().subVectors(end, start);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const m = new THREE.Mesh(this.boxUnit, iron);
      m.scale.set(thick, len, thick);
      m.position.copy(mid);
      m.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.normalize(),
      );
      m.castShadow = true;
      g.add(m);
    };

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        // Lower wide sweep
        makeStrut(sx * 0.36, 0.09, sz * 0.36, sx * 0.21, 0.72, sz * 0.21, 0.11);
        // Middle taper
        makeStrut(sx * 0.2, 0.74, sz * 0.2, sx * 0.11, 1.42, sz * 0.11, 0.075);
        // Upper graceful spire leg
        makeStrut(sx * 0.1, 1.44, sz * 0.1, sx * 0.035, 2.18, sz * 0.035, 0.048);
      }
    }

    // Iconic semicircular base arches between legs on all 4 sides
    const archGeo = this.cachedGeo('eiffel:arch', () => new THREE.TorusGeometry(0.24, 0.036, 6, 12, Math.PI));
    const archPositions: Array<[number, number, number]> = [
      [0, 0.34, 0],
      [0, 0.34, Math.PI / 2],
      [0, 0.34, Math.PI],
      [0, 0.34, -Math.PI / 2],
    ];
    for (const [, ay, ry] of archPositions) {
      const a = new THREE.Mesh(archGeo, ironTrim);
      a.rotation.y = ry;
      a.position.set(Math.sin(ry) * 0.29, ay, Math.cos(ry) * 0.29);
      a.castShadow = true;
      g.add(a);
    }

    // Observation decks with faint warm uplight trim
    this.addBox(g, 0.56, 0.075, 0.56, 0, 0.72, 0, ironTrim);
    this.addBox(g, 0.44, 0.03, 0.44, 0, 0.77, 0, this.archGlowMat, false);

    this.addBox(g, 0.34, 0.065, 0.34, 0, 1.42, 0, ironTrim);
    this.addBox(g, 0.24, 0.028, 0.24, 0, 1.46, 0, this.archGlowMat, false);

    // Top observation gallery & beacon antenna
    this.addBox(g, 0.16, 0.09, 0.16, 0, 2.18, 0, ironTrim);
    const spireGeo = this.cachedGeo('eiffel:spire', () => new THREE.ConeGeometry(0.055, 0.26, 6));
    const spire = new THREE.Mesh(spireGeo, iron);
    spire.position.y = 2.34;
    spire.castShadow = true;
    g.add(spire);

    const tipGeo = this.cachedGeo('eiffel:tip', () => new THREE.SphereGeometry(0.048, 8, 8));
    const tip = new THREE.Mesh(tipGeo, this.beaconGlowMat);
    tip.position.y = 2.5;
    g.add(tip);

    return g;
  }

  /** Symmetrical ivory-pastel Taj Mahal landmark harmonized with block color accents */
  private buildTajMahal(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const body = this.tajBodyMats[color];
    const accent = this.tajAccentMats[color];

    // Stepped marble plinth & courtyard border
    this.addBox(g, 0.98, 0.1, 0.98, 0, 0.05, 0, accent);
    this.addBox(g, 0.92, 0.14, 0.92, 0, 0.17, 0, body);
    // Front entrance steps (+Z)
    this.addBox(g, 0.24, 0.08, 0.08, 0, 0.11, 0.48, body);

    // Main square mausoleum pavilion
    const bodyBaseY = 0.24;
    this.addBox(g, 0.62, 0.56, 0.62, 0, bodyBaseY + 0.28, 0, body);
    // Upper frieze parapet
    this.addBox(g, 0.65, 0.055, 0.65, 0, bodyBaseY + 0.57, 0, accent);

    // Tall recessed central arched iwans on all 4 sides (glow softly warm at night)
    for (let i = 0; i < 4; i++) {
      const side = new THREE.Group();
      side.rotation.y = (i * Math.PI) / 2;
      // Framing raised pishtaq arch header
      this.addBox(side, 0.34, 0.64, 0.045, 0, bodyBaseY + 0.32, 0.31, body);
      // Warm shadowed inner alcove
      this.addBox(side, 0.2, 0.38, 0.05, 0, bodyBaseY + 0.19, 0.315, this.archGlowMat, false);
      // Flanking smaller recessed side arches
      this.addBox(side, 0.085, 0.17, 0.04, -0.22, bodyBaseY + 0.16, 0.31, this.archGlowMat, false);
      this.addBox(side, 0.085, 0.17, 0.04, 0.22, bodyBaseY + 0.16, 0.31, this.archGlowMat, false);
      this.addBox(side, 0.085, 0.15, 0.04, -0.22, bodyBaseY + 0.38, 0.31, this.archGlowMat, false);
      this.addBox(side, 0.085, 0.15, 0.04, 0.22, bodyBaseY + 0.38, 0.31, this.archGlowMat, false);
      g.add(side);
    }

    // High cylindrical drum under central onion dome
    const drumGeo = this.cachedGeo('taj:drum', () => new THREE.CylinderGeometry(0.23, 0.24, 0.18, 16));
    const drum = new THREE.Mesh(drumGeo, body);
    drum.position.y = bodyBaseY + 0.66;
    drum.castShadow = true;
    g.add(drum);

    // Sculpted central onion dome
    const mainDome = new THREE.Mesh(this.onionDomeGeo, this.tajDomeMat);
    mainDome.position.y = bodyBaseY + 0.72;
    mainDome.castShadow = true;
    mainDome.receiveShadow = true;
    g.add(mainDome);

    // Brass-gold lotus spire finial
    const finialGeo = this.cachedGeo('taj:finial', () => new THREE.CylinderGeometry(0.008, 0.022, 0.2, 6));
    const finial = new THREE.Mesh(finialGeo, this.goldMat);
    finial.position.y = bodyBaseY + 1.4;
    g.add(finial);

    // 4 petite corner chhatri cupolas on the main roof
    for (const cx of [-0.21, 0.21]) {
      for (const cz of [-0.21, 0.21]) {
        const cap = new THREE.Mesh(this.miniDomeGeo, this.tajDomeMat);
        cap.position.set(cx, bodyBaseY + 0.61, cz);
        cap.castShadow = true;
        g.add(cap);
      }
    }

    // 4 graceful tapering corner minarets with balcony rings & gold tips
    const minaretGeo = this.cachedGeo('taj:minaret', () => new THREE.CylinderGeometry(0.032, 0.052, 0.78, 8));
    const ringGeo = this.cachedGeo('taj:ring', () => new THREE.CylinderGeometry(0.056, 0.056, 0.028, 8));
    const miniTipGeo = this.cachedGeo('taj:miniTip', () => new THREE.SphereGeometry(0.02, 6, 6));

    for (const mx of [-0.39, 0.39]) {
      for (const mz of [-0.39, 0.39]) {
        const shaft = new THREE.Mesh(minaretGeo, body);
        shaft.position.set(mx, bodyBaseY + 0.39, mz);
        shaft.castShadow = true;
        g.add(shaft);

        const r1 = new THREE.Mesh(ringGeo, accent);
        r1.position.set(mx, bodyBaseY + 0.44, mz);
        g.add(r1);

        const r2 = new THREE.Mesh(ringGeo, accent);
        r2.position.set(mx, bodyBaseY + 0.78, mz);
        g.add(r2);

        const md = new THREE.Mesh(this.miniDomeGeo, this.tajDomeMat);
        md.scale.setScalar(0.55);
        md.position.set(mx, bodyBaseY + 0.79, mz);
        md.castShadow = true;
        g.add(md);

        const mt = new THREE.Mesh(miniTipGeo, this.goldMat);
        mt.position.set(mx, bodyBaseY + 0.94, mz);
        g.add(mt);
      }
    }

    return g;
  }

  /** Stilted coastal Water Tower with rounded painted tank, timber struts, and conical roof */
  private buildWaterTower(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const tankAccent = this.accentMats[color];

    // Stone foundation pad
    this.addBox(g, 0.86, 0.12, 0.86, 0, 0.06, 0, this.stoneMat);

    // 4 slightly splayed timber/steel support legs + cross braces
    const legGeo = this.cachedGeo('wt:leg', () => new THREE.CylinderGeometry(0.036, 0.048, 0.94, 6));
    const legCoords: Array<[number, number]> = [
      [-0.24, -0.24],
      [0.24, -0.24],
      [-0.24, 0.24],
      [0.24, 0.24],
    ];
    for (const [lx, lz] of legCoords) {
      const leg = new THREE.Mesh(legGeo, this.barkMat);
      leg.position.set(lx, 0.56, lz);
      leg.rotation.z = lx > 0 ? 0.08 : -0.08;
      leg.rotation.x = lz > 0 ? -0.08 : 0.08;
      leg.castShadow = true;
      g.add(leg);
    }
    // Horizontal cross-braces
    this.addBox(g, 0.52, 0.04, 0.04, 0, 0.52, 0.24, this.ironMat);
    this.addBox(g, 0.52, 0.04, 0.04, 0, 0.52, -0.24, this.ironMat);
    this.addBox(g, 0.04, 0.04, 0.52, 0.24, 0.52, 0, this.ironMat);
    this.addBox(g, 0.04, 0.04, 0.52, -0.24, 0.52, 0, this.ironMat);

    // Central riser water pipe & small brass valve box
    const pipeGeo = this.cachedGeo('wt:pipe', () => new THREE.CylinderGeometry(0.065, 0.075, 0.98, 8));
    const pipe = new THREE.Mesh(pipeGeo, this.stoneDarkMat);
    pipe.position.set(0, 0.56, 0);
    pipe.castShadow = true;
    g.add(pipe);
    this.addBox(g, 0.22, 0.2, 0.2, 0.08, 0.22, 0.12, this.awningWhiteMat);

    // Timber walkway deck under tank
    const deckGeo = this.cachedGeo('wt:deck', () => new THREE.CylinderGeometry(0.4, 0.4, 0.06, 10));
    const deck = new THREE.Mesh(deckGeo, this.barkMat);
    deck.position.y = 1.02;
    deck.castShadow = true;
    g.add(deck);

    // Rounded painted water tank cylinder + hoop bands
    const tankGeo = this.cachedGeo('wt:tank', () => new THREE.CylinderGeometry(0.32, 0.33, 0.56, 12));
    const tank = new THREE.Mesh(tankGeo, this.waterTankMat);
    tank.position.y = 1.33;
    tank.castShadow = true;
    tank.receiveShadow = true;
    g.add(tank);

    const bandGeo = this.cachedGeo('wt:band', () => new THREE.CylinderGeometry(0.338, 0.338, 0.035, 12));
    for (const by of [1.18, 1.33, 1.48]) {
      const band = new THREE.Mesh(bandGeo, this.ironMat);
      band.position.y = by;
      g.add(band);
    }

    // Conical cap + finial
    const roofGeo = this.cachedGeo('wt:roof', () => new THREE.ConeGeometry(0.38, 0.28, 12));
    const roof = new THREE.Mesh(roofGeo, tankAccent);
    roof.position.y = 1.75;
    roof.castShadow = true;
    g.add(roof);

    const tipGeo = this.cachedGeo('wt:tip', () => new THREE.SphereGeometry(0.035, 6, 6));
    const tip = new THREE.Mesh(tipGeo, this.goldMat);
    tip.position.y = 1.9;
    g.add(tip);

    // Tiny access ladder up the front side
    this.addBox(g, 0.025, 1.15, 0.025, -0.06, 0.72, 0.34, this.ironMat, false);
    this.addBox(g, 0.025, 1.15, 0.025, 0.06, 0.72, 0.34, this.ironMat, false);

    return g;
  }

  /** Clean coastal Solar Power Station with angled photovoltaic arrays & brass inverter cabinet */
  private buildSolarGrid(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const trimMat = this.accentMats[color];

    // Cream concrete plinth pad
    this.addBox(g, 0.94, 0.12, 0.94, 0, 0.06, 0, this.stoneMat);
    this.addBox(g, 0.88, 0.04, 0.88, 0, 0.13, 0, this.awningWhiteMat, false);

    // Two angled solar panel banks facing south (+Z)
    for (const rowZ of [-0.18, 0.22]) {
      const bank = new THREE.Group();
      bank.position.set(-0.04, 0.15, rowZ);
      // Pedestal legs
      this.addBox(bank, 0.06, 0.26, 0.06, -0.22, 0.13, 0, this.ironMat);
      this.addBox(bank, 0.06, 0.26, 0.06, 0.22, 0.13, 0, this.ironMat);
      // Tilted frame + glossy slate-blue panel + subtle silver divider lines
      const panelPivot = new THREE.Group();
      panelPivot.position.set(0, 0.31, 0);
      panelPivot.rotation.x = 0.48;
      this.addBox(panelPivot, 0.7, 0.04, 0.32, 0, 0, 0, this.awningWhiteMat);
      this.addBox(panelPivot, 0.65, 0.025, 0.27, 0, 0.024, 0, this.solarPanelMat, false);
      this.addBox(panelPivot, 0.015, 0.03, 0.27, -0.16, 0.025, 0, this.awningWhiteMat, false);
      this.addBox(panelPivot, 0.015, 0.03, 0.27, 0.16, 0.025, 0, this.awningWhiteMat, false);
      this.addBox(panelPivot, 0.65, 0.03, 0.015, 0, 0.025, 0, this.awningWhiteMat, false);
      bank.add(panelPivot);
      g.add(bank);
    }

    // Small inverter battery cabinet & glowing charge indicator on the east edge
    this.addBox(g, 0.16, 0.34, 0.26, 0.35, 0.3, -0.22, this.awningWhiteMat);
    this.addBox(g, 0.18, 0.05, 0.28, 0.35, 0.49, -0.22, trimMat);
    this.addBox(g, 0.03, 0.06, 0.06, 0.435, 0.36, -0.22, this.beaconGlowMat, false);

    return g;
  }

  /** Cozy tilled Crop Plot with raised timber bed & gently swaying low-poly crop rows */
  private buildCropPlot(): THREE.Group {
    const g = new THREE.Group();

    // Raised timber garden border framing dark tilled soil
    this.addBox(g, 0.96, 0.1, 0.96, 0, 0.05, 0, this.barkMat);
    this.addBox(g, 0.86, 0.09, 0.86, 0, 0.07, 0, this.soilRichMat);

    // 3 plowed dark soil ridges
    const rowXs = [-0.26, 0, 0.26];
    const tuftGeo = this.cachedGeo('crop:tuft', () => new THREE.ConeGeometry(0.065, 0.18, 5));

    for (let ri = 0; ri < rowXs.length; ri++) {
      const rx = rowXs[ri];
      this.addBox(g, 0.16, 0.06, 0.78, rx, 0.125, 0, this.soilDarkMat);

      // Swaying crop row group so breeze gently ripples across the field
      const rowPivot = new THREE.Group();
      rowPivot.position.set(rx, 0.145, 0);
      rowPivot.userData.swayPhase = Math.random() * Math.PI * 2;
      rowPivot.userData.swayAmp = 0.075;

      const mat = ri === 1 ? this.cropGoldMat : this.cropLeafMat;
      for (const rz of [-0.27, -0.09, 0.09, 0.27]) {
        const sprout = new THREE.Mesh(tuftGeo, mat);
        sprout.position.set(0, 0.09, rz);
        sprout.rotation.y = (rz + rx) * 3.1;
        sprout.castShadow = true;
        rowPivot.add(sprout);
      }
      g.add(rowPivot);
    }

    return g;
  }

  /** Cozy Stone Mine / Quarry with timber portal, lantern, rail cart & quarried blocks */
  private buildMine(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const trim = this.accentMats[color];

    // Stone quarry pad plinth
    this.addBox(g, 0.96, 0.1, 0.96, 0, 0.05, 0, this.stoneMat);

    // Layered rocky cliff mound rising at the back (-Z)
    this.addBox(g, 0.86, 0.56, 0.52, 0, 0.36, -0.18, this.stoneDarkMat);
    this.addBox(g, 0.68, 0.34, 0.42, -0.05, 0.72, -0.22, this.stoneMat);
    this.addBox(g, 0.42, 0.22, 0.32, 0.14, 0.86, -0.24, this.stoneDarkMat);

    // Side rock shoulders framing the tunnel entrance
    this.addBox(g, 0.22, 0.46, 0.24, -0.32, 0.33, 0.1, this.stoneDarkMat);
    this.addBox(g, 0.22, 0.42, 0.24, 0.32, 0.31, 0.1, this.stoneMat);

    // Dark recessed tunnel mouth
    this.addBox(g, 0.38, 0.44, 0.12, 0, 0.31, 0.08, this.ironMat, false);

    // Timber portal frame & colored awning band
    this.addBox(g, 0.07, 0.5, 0.09, -0.21, 0.34, 0.16, this.barkMat);
    this.addBox(g, 0.07, 0.5, 0.09, 0.21, 0.34, 0.16, this.barkMat);
    this.addBox(g, 0.56, 0.09, 0.14, 0, 0.58, 0.16, this.barkMat);
    this.addBox(g, 0.48, 0.04, 0.16, 0, 0.635, 0.16, trim);

    // Warm mine lantern hanging above the entrance (glows at sunset/night)
    this.addBox(g, 0.08, 0.1, 0.08, 0, 0.5, 0.22, this.windowGlowMat, false);

    // Miniature timber rails leading out of the shaft
    this.addBox(g, 0.04, 0.03, 0.36, -0.1, 0.115, 0.28, this.ironMat, false);
    this.addBox(g, 0.04, 0.03, 0.36, 0.1, 0.115, 0.28, this.ironMat, false);
    for (const tz of [0.16, 0.26, 0.36, 0.44]) {
      this.addBox(g, 0.28, 0.02, 0.035, 0, 0.108, tz, this.barkMat, false);
    }

    // Ore cart carrying freshly cut limestone blocks
    this.addBox(g, 0.24, 0.14, 0.26, 0, 0.22, 0.3, this.ironMat);
    this.addBox(g, 0.06, 0.06, 0.06, -0.11, 0.145, 0.22, this.stoneDarkMat, false);
    this.addBox(g, 0.06, 0.06, 0.06, 0.11, 0.145, 0.22, this.stoneDarkMat, false);
    this.addBox(g, 0.06, 0.06, 0.06, -0.11, 0.145, 0.38, this.stoneDarkMat, false);
    this.addBox(g, 0.06, 0.06, 0.06, 0.11, 0.145, 0.38, this.stoneDarkMat, false);
    this.addBox(g, 0.12, 0.1, 0.12, -0.04, 0.31, 0.27, this.creamMat);
    this.addBox(g, 0.1, 0.09, 0.11, 0.05, 0.3, 0.34, this.stoneMat);

    // Stacked cut stone blocks beside the mine portal
    this.addBox(g, 0.14, 0.12, 0.14, 0.33, 0.16, 0.34, this.creamMat);
    this.addBox(g, 0.12, 0.1, 0.12, -0.34, 0.15, 0.36, this.stoneMat);
    this.addBox(g, 0.09, 0.09, 0.09, -0.32, 0.24, 0.34, this.creamMat);

    return g;
  }

  /** Cozy pastel Hospital / Clinic with portico, warm coral cross emblem & rooftop terrace */
  private buildHospital(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const trim = this.accentMats[color];
    const crossMat = this.terracottaMat;

    // Stone plinth & entry step
    this.addBox(g, 0.94, 0.14, 0.94, 0, 0.07, 0, this.stoneMat);
    this.addBox(g, 0.34, 0.08, 0.12, 0, 0.04, 0.44, this.awningWhiteMat);

    // Main bright cream clinical volume
    this.addBox(g, 0.86, 0.92, 0.78, 0, 0.6, -0.03, this.awningWhiteMat);
    this.addBox(g, 0.9, 0.08, 0.82, 0, 1.08, -0.03, trim);

    // Upper clinic pavilion wing
    this.addBox(g, 0.56, 0.32, 0.48, 0, 1.24, -0.06, this.awningWhiteMat);
    this.addBox(g, 0.62, 0.06, 0.54, 0, 1.42, -0.06, this.stoneMat);

    // Prominent soft coral cross emblem on front facade & rooftop sign
    this.addBox(g, 0.22, 0.075, 0.04, 0, 0.88, 0.37, crossMat, false);
    this.addBox(g, 0.075, 0.22, 0.04, 0, 0.88, 0.37, crossMat, false);
    this.addBox(g, 0.16, 0.055, 0.04, 0, 1.28, 0.19, crossMat, false);
    this.addBox(g, 0.055, 0.16, 0.04, 0, 1.28, 0.19, crossMat, false);

    // Ambulance canopy portico & front double doors
    this.addBox(g, 0.34, 0.05, 0.2, 0, 0.52, 0.42, trim);
    this.addBox(g, 0.04, 0.38, 0.04, -0.14, 0.33, 0.49, this.awningWhiteMat);
    this.addBox(g, 0.04, 0.38, 0.04, 0.14, 0.33, 0.49, this.awningWhiteMat);
    this.addBox(g, 0.22, 0.36, 0.04, 0, 0.32, 0.37, this.poolWaterMat, false);

    // Warm night-responsive windows on front/sides/back
    for (const wx of [-0.27, 0.27]) {
      this.addBox(g, 0.14, 0.18, 0.035, wx, 0.44, 0.365, this.windowGlowMat, false);
      this.addBox(g, 0.14, 0.16, 0.035, wx, 0.78, 0.365, this.windowGlowMat, false);
      this.addBox(g, 0.14, 0.16, 0.035, wx, 0.62, -0.425, this.windowGlowMat, false);
    }
    for (const wz of [-0.2, 0.12]) {
      this.addBox(g, 0.035, 0.18, 0.14, 0.435, 0.64, wz, this.windowGlowMat, false);
      this.addBox(g, 0.035, 0.18, 0.14, -0.435, 0.64, wz, this.windowGlowMat, false);
    }

    // Small roof planter accent
    this.addBox(g, 0.22, 0.09, 0.12, -0.18, 1.49, -0.1, this.shrubMat, false);

    return g;
  }

  /** Charming pastel School / Academy with pitched roof, bell cupola & brass bell */
  private buildSchool(color: BlockColorId): THREE.Group {
    const g = new THREE.Group();
    const wall = this.wallMats[color];
    const roof = this.accentMats[color];

    // Raised stone base & wide front steps
    this.addBox(g, 0.96, 0.14, 0.94, 0, 0.07, 0, this.stoneMat);
    this.addBox(g, 0.38, 0.08, 0.12, 0, 0.04, 0.44, this.awningWhiteMat);

    // Main horizontal schoolhouse wing
    this.addBox(g, 0.9, 0.64, 0.72, 0, 0.46, -0.02, wall);
    this.addBox(g, 0.94, 0.06, 0.76, 0, 0.79, -0.02, this.awningWhiteMat);

    // Front double doors + triangular awning pediment
    this.addBox(g, 0.24, 0.36, 0.04, 0, 0.32, 0.345, this.barkMat);
    this.addBox(g, 0.32, 0.055, 0.12, 0, 0.54, 0.38, this.awningWhiteMat);

    // Tall glowing classroom windows on front, sides, and back
    for (const wx of [-0.3, 0.3]) {
      this.addBox(g, 0.15, 0.24, 0.035, wx, 0.48, 0.345, this.windowGlowMat, false);
      this.addBox(g, 0.15, 0.24, 0.035, wx, 0.48, -0.385, this.windowGlowMat, false);
    }
    this.addBox(g, 0.035, 0.22, 0.18, 0.455, 0.48, -0.02, this.windowGlowMat, false);
    this.addBox(g, 0.035, 0.22, 0.18, -0.455, 0.48, -0.02, this.windowGlowMat, false);

    // Low-poly pitched roof slab
    const roofGeo = this.cachedGeo('school:roof', () => new THREE.BoxGeometry(0.96, 0.08, 0.48));
    const frontRoof = new THREE.Mesh(roofGeo, roof);
    frontRoof.position.set(0, 0.91, 0.16);
    frontRoof.rotation.x = 0.45;
    frontRoof.castShadow = true;
    g.add(frontRoof);

    const backRoof = new THREE.Mesh(roofGeo, roof);
    backRoof.position.set(0, 0.91, -0.2);
    backRoof.rotation.x = -0.45;
    backRoof.castShadow = true;
    g.add(backRoof);

    // Bell tower cupola + miniature clock + brass bell finial
    this.addBox(g, 0.26, 0.28, 0.26, 0, 1.12, -0.02, this.awningWhiteMat);
    const clockGeo = this.cachedGeo('school:clock', () => {
      const geo = new THREE.CylinderGeometry(0.065, 0.065, 0.025, 10);
      geo.rotateX(Math.PI / 2);
      return geo;
    });
    const clock = new THREE.Mesh(clockGeo, this.clockFaceMat);
    clock.position.set(0, 1.12, 0.115);
    g.add(clock);

    const capGeo = this.cachedGeo('school:cap', () => {
      const geo = new THREE.ConeGeometry(0.21, 0.24, 4);
      geo.rotateY(Math.PI / 4);
      return geo;
    });
    const cap = new THREE.Mesh(capGeo, roof);
    cap.position.set(0, 1.36, -0.02);
    cap.castShadow = true;
    g.add(cap);

    const bellTipGeo = this.cachedGeo('school:bellTip', () => new THREE.SphereGeometry(0.032, 6, 6));
    const bellTip = new THREE.Mesh(bellTipGeo, this.goldMat);
    bellTip.position.set(0, 1.49, -0.02);
    g.add(bellTip);

    return g;
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
