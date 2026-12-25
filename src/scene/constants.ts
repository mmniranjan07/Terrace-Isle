/**
 * Shared palette tokens, isometric metrics, and deterministic math utilities
 * for the Terrace Isle Phase 1 diorama.
 */

export const PALETTE = {
  // Sky gradient & horizon fog (warm sunlit apricot-cream to soft coastal blue)
  skyZenith: '#d6e5e8',
  skyMid: '#efe8dd',
  skyHorizon: '#f6e3cc',
  fog: '#f0e2cf',
  sunGlow: '#fff5e2',

  // Lights
  sunLight: '#fff0d8',
  hemiSky: '#dfeef2',
  hemiGround: '#d8be9e',
  rimLight: '#d4e4e8',

  // Grass plateau (soft sage matte variants)
  grassBase: '#9fb88f',
  grassVariants: ['#9fb88f', '#a7bf97', '#96af87', '#a2ba93', '#9bb48c'],

  // Cream limestone & terracotta architectural base
  creamWall: '#efe4cf',
  creamCap: '#f5ecda',
  terracotta: '#cf7a5d',
  terracottaSoft: '#d98f75',

  // Natural layered coastal rock
  sandLedge: '#dfd1b9',
  rockUpper: '#cab9a5',
  rockMid: '#b6a492',
  rockLower: '#9e8e7e',
  pebbleLight: '#d6c8b5',
  pebbleDark: '#a79787',

  // Water & shoreline foam
  waterShallow: '#79bdb9',
  waterDeep: '#4e939a',
  waterHorizon: '#8fc0bd',
  foam: '#faf6ee',

  // Hover highlight
  hoverFill: '#fff7e8',
  hoverEdge: '#cf7a5d',
  hoverCorner: '#f7ece0',
  hoverDeleteFill: '#d96b59',
  hoverDeleteEdge: '#b84b3a',

  // Phase 2 Building Palette (matte Townscaper / Monument Valley pastels)
  buildTerracotta: '#d47f62',
  buildCream: '#f0e5d0',
  buildSage: '#9fb88f',
  buildCoastalBlue: '#7ba4b5',

  // Roofs & architectural accents
  roofTerracotta: '#c96b4d',
  roofTerracottaRidge: '#b55b3f',
  roofSlate: '#627482',
  roofSlateRidge: '#4f606d',
  windowDark: '#3f4c57',
  windowFrame: '#f4ecdc',
  doorWood: '#8c654d',
  foundationStone: '#dfd5c3',
  foundationShadow: '#c7b9a2',
  roadSurface: '#d5ccbc',
  roadCurb: '#bfb19a',
  parkTurf: '#8fb07e',
  foliageLight: '#9ebd86',
  foliageMid: '#7fa16d',
  foliageCypress: '#64855c',
  bark: '#8b6f58',

  // New architectural & landmark matte pastel tones
  hotelCream: '#f3e9d8',
  hotelAwning: '#cf7458',
  poolTeal: '#5fb7ba',
  skyGlass: '#7ba4b8',
  skyTrim: '#ede4d3',
  civicStone: '#e9e0ce',
  clockFace: '#fbf5e8',
  eiffelIron: '#6d5c50',
  eiffelTrim: '#8a7666',
  tajIvory: '#f6efe4',
  tajAccent: '#e2d4c0',
  tajDome: '#faf5ec',
  brassGold: '#c9a66b',
  cafeMint: '#90b4a6',
  soilRich: '#5e4535',
  soilDark: '#4a3528',
  cropLeaf: '#7ba656',
  cropGold: '#d8b65c',
  waterTankBlue: '#8ab4c4',
  solarPanel: '#35506b',
} as const;

export type GameMode = 'campaign' | 'creative';
export type BlockColorId = 'terracotta' | 'cream' | 'sage' | 'blue';
export type SpecialBuildingId =
  | 'house'
  | 'hotel'
  | 'skyscraper'
  | 'townhall'
  | 'cafe'
  | 'windmill'
  | 'lighthouse'
  | 'watertower'
  | 'solar'
  | 'crop'
  | 'mine'
  | 'hospital'
  | 'school'
  | 'eiffel'
  | 'taj';

export type ToolId =
  | BlockColorId
  | 'tree'
  | 'road'
  | 'expand'
  | 'bridge'
  | SpecialBuildingId
  | 'delete';
export type DockCategory = 'blocks' | 'civic' | 'wonders';

export const BLOCK_COLOR_HEX: Record<BlockColorId, string> = {
  terracotta: PALETTE.buildTerracotta,
  cream: PALETTE.buildCream,
  sage: PALETTE.buildSage,
  blue: PALETTE.buildCoastalBlue,
};

export const BLOCK_COLOR_OPTIONS: ReadonlyArray<{
  id: BlockColorId;
  label: string;
  shortLabel: string;
}> = [
  { id: 'terracotta', label: 'Terracotta', shortLabel: 'Terracotta' },
  { id: 'cream', label: 'Cream', shortLabel: 'Cream' },
  { id: 'sage', label: 'Sage', shortLabel: 'Sage' },
  { id: 'blue', label: 'Coastal Blue', shortLabel: 'Blue' },
] as const;

export const DEFAULT_SPECIAL_COLORS: Record<SpecialBuildingId, BlockColorId> = {
  house: 'terracotta',
  hotel: 'cream',
  skyscraper: 'blue',
  townhall: 'cream',
  cafe: 'sage',
  windmill: 'cream',
  lighthouse: 'terracotta',
  watertower: 'blue',
  solar: 'blue',
  crop: 'sage',
  mine: 'terracotta',
  hospital: 'cream',
  school: 'terracotta',
  eiffel: 'terracotta',
  taj: 'cream',
};

export const SPECIAL_BUILDING_TINTS: Record<SpecialBuildingId, string> = {
  house: PALETTE.buildTerracotta,
  hotel: PALETTE.hotelCream,
  skyscraper: PALETTE.skyGlass,
  townhall: PALETTE.civicStone,
  cafe: PALETTE.cafeMint,
  windmill: PALETTE.buildCream,
  lighthouse: PALETTE.buildTerracotta,
  watertower: PALETTE.waterTankBlue,
  solar: PALETTE.solarPanel,
  crop: PALETTE.cropLeaf,
  mine: PALETTE.rockMid,
  hospital: '#f5ece0',
  school: '#d98f75',
  eiffel: PALETTE.eiffelIron,
  taj: PALETTE.tajIvory,
};

export interface ToolOption {
  id: ToolId;
  label: string;
  swatch?: string;
}

export const TOOL_OPTIONS: readonly ToolOption[] = [
  { id: 'terracotta', label: 'Terracotta', swatch: PALETTE.buildTerracotta },
  { id: 'cream', label: 'Cream', swatch: PALETTE.buildCream },
  { id: 'sage', label: 'Sage', swatch: PALETTE.buildSage },
  { id: 'blue', label: 'Coastal Blue', swatch: PALETTE.buildCoastalBlue },
  { id: 'tree', label: 'Park' },
  { id: 'road', label: 'Road' },
  { id: 'expand', label: 'Expand 3×3' },
  { id: 'delete', label: 'Delete' },
] as const;

export const SPECIAL_OPTIONS: ReadonlyArray<{
  id: SpecialBuildingId;
  label: string;
  category: Exclude<DockCategory, 'blocks'>;
}> = [
  { id: 'house', label: 'House', category: 'civic' },
  { id: 'hotel', label: 'Hotel', category: 'civic' },
  { id: 'skyscraper', label: 'Tower', category: 'civic' },
  { id: 'townhall', label: 'Town Hall', category: 'civic' },
  { id: 'cafe', label: 'Café', category: 'civic' },
  { id: 'windmill', label: 'Windmill', category: 'civic' },
  { id: 'watertower', label: 'Water Tower', category: 'civic' },
  { id: 'solar', label: 'Solar Grid', category: 'civic' },
  { id: 'crop', label: 'Crop Plot', category: 'civic' },
  { id: 'mine', label: 'Mine', category: 'civic' },
  { id: 'hospital', label: 'Hospital', category: 'civic' },
  { id: 'school', label: 'School', category: 'civic' },
  { id: 'lighthouse', label: 'Beacon', category: 'civic' },
  { id: 'eiffel', label: 'Eiffel', category: 'wonders' },
  { id: 'taj', label: 'Taj Mahal', category: 'wonders' },
] as const;

export const SPECIAL_HEIGHTS: Record<SpecialBuildingId, number> = {
  house: 1.18,
  hotel: 1.66,
  skyscraper: 2.75,
  townhall: 1.72,
  cafe: 0.96,
  windmill: 1.62,
  watertower: 1.9,
  solar: 0.96,
  crop: 0.34,
  mine: 1.08,
  hospital: 1.56,
  school: 1.44,
  lighthouse: 2.35,
  eiffel: 2.55,
  taj: 1.88,
};

/**
 * High-rise / tall Civic buildings, towers, windmill, water tower, and Wonders
 * can now be placed directly without requiring a Building Block foundation first.
 */
export const FOUNDATION_REQUIRED_BUILDINGS: ReadonlySet<SpecialBuildingId> =
  new Set<SpecialBuildingId>([]);

export function requiresFoundationBlock(_tool: ToolId | null): boolean {
  return false;
}

export const BUILDING = {
  maxLevels: 6,
  foundationHeight: 0.46,
  wallHeight: 0.78,
  roofHeight: 0.5,
  roadHeight: 0.08,
  treeHeight: 1.05,
} as const;

export const GRID = {
  size: 10,
  tileSize: 1.0,
  tileGap: 0.035,
  tileHeight: 0.24,
  /** World Y height of the water surface plane */
  waterY: 0,
  /** World Y height of the top flat surface of every grass tile */
  tileTopY: 0.92,
  /** Total span of the 10x10 grid in world units */
  get span() {
    return this.size * this.tileSize;
  },
  get halfSpan() {
    return (this.size * this.tileSize) / 2;
  },
} as const;

export const CAMERA_CONFIG = {
  /** True isometric elevation ~35.26° above horizon -> polar = atan(sqrt(2)) */
  initialPolar: Math.atan(Math.SQRT2),
  initialAzimuth: Math.PI / 4,
  minPolar: 0.56,
  maxPolar: 1.24,
  initialFrustum: 28.0,
  minFrustum: 6.2,
  maxFrustum: 56.0,
  orbitKeySpeed: 1.35, // radians / sec
  orbitDragSpeed: 0.0065, // radians / px
  dampingLambda: 9.0,
  distance: 58,
} as const;

/**
 * Deterministic PRNG so the sculpted rock base and grass tint variations
 * remain identical across reloads and GPUs.
 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
