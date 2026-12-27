import {
  applyArchipelagoSeed,
  createRandomArchipelagoSeed,
  getArchipelagoSeed,
  getExpandedCellsSnapshot,
  getIslandAtCell,
  isBaseLandCell,
  isInArchipelagoBounds,
  setExpandedCells,
  type IslandId,
} from './archipelago';
import {
  BUILDING,
  GRID,
  SPECIAL_HEIGHTS,
  type BlockColorId,
  type GameMode,
  type SpecialBuildingId,
} from './constants';
import {
  grantsFreeCharge,
  STARTING_CREDITS,
  STARTING_STONE,
  STARTING_WOOD,
  STORE_ITEMS,
  type BlueprintId,
  type ResourceCost,
  type ShipId,
  type ShipyardStage,
  type UnlockableId,
} from './progression';

export type CellEntry =
  | {
      kind: 'block';
      color: BlockColorId;
      rotationY?: number;
      isPreset?: boolean;
      paidFree?: boolean;
      paidCost?: ResourceCost;
    }
  | {
      kind: 'tree';
      rotationY?: number;
      isPreset?: boolean;
      paidFree?: boolean;
      paidCost?: ResourceCost;
    }
  | {
      kind: 'road';
      rotationY?: number;
      isPreset?: boolean;
      paidFree?: boolean;
      paidCost?: ResourceCost;
    }
  | {
      kind: 'special';
      building: SpecialBuildingId;
      color?: BlockColorId;
      rotationY?: number;
      isPreset?: boolean;
      paidFree?: boolean;
      paidCost?: ResourceCost;
    };

export function markCellsAsPreset(cells: Record<string, CellEntry[]>): void {
  for (const stack of Object.values(cells)) {
    for (let i = 0; i < stack.length; i++) {
      stack[i].isPreset = true;
    }
  }
}

/**
 * Sparse archipelago world state keyed by "col,row".
 * - cells: stacks of 0..BUILDING.maxLevels entries on any island cell
 * - bridges: set of water cell keys ("col,row") holding wooden/stone bridge spans
 */
export interface IslandState {
  cells: Record<string, CellEntry[]>;
  bridges: string[];
  expansions?: Record<string, IslandId>;
  expansionPatches?: number;
}

export interface ArchipelagoProgress {
  discovered: IslandId[];
  claimedChests: string[];
  credits: number;
  wood: number;
  stone: number;
  food: number;
  population: number;
  peakPopulation: number;
  townLevel: number;
  shipyardStage: ShipyardStage;
  ownedShips: ShipId[];
  activeShip: ShipId | null;
  revealedPois: string[];
  salvagedPois: string[];
  salvagedBlueprints: BlueprintId[];
  hasSeaChart: boolean;
  mainWreckPos: { x: number; z: number } | null;
  seenInventoryKeys: string[];
  archipelagoSeed: number;
  unlockedItems: UnlockableId[];
  freeCharges: Partial<Record<UnlockableId, number>>;
  placedCounts: Partial<Record<UnlockableId, number>>;
  rewardedSlots: string[];
  claimedQuests: string[];
  notifiedQuests: string[];
}

export interface ArchipelagoSave {
  state: IslandState;
  progress: ArchipelagoProgress;
}

export function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function parseCellKey(key: string): [number, number] {
  const parts = key.split(',');
  return [Number(parts[0]), Number(parts[1])];
}

export function columnIndex(col: number, row: number): number {
  return row * GRID.size + col;
}

export function inGridBounds(col: number, row: number): boolean {
  return isInArchipelagoBounds(col, row);
}

export function createEmptyState(): IslandState {
  return { cells: {}, bridges: [] };
}

export function createDefaultProgress(seed?: number): ArchipelagoProgress {
  return {
    discovered: ['main'],
    claimedChests: [],
    credits: STARTING_CREDITS,
    wood: STARTING_WOOD,
    stone: STARTING_STONE,
    food: 12,
    population: 0,
    peakPopulation: 0,
    townLevel: 1,
    shipyardStage: 0,
    ownedShips: [],
    activeShip: null,
    revealedPois: [],
    salvagedPois: [],
    salvagedBlueprints: [],
    hasSeaChart: false,
    mainWreckPos: null,
    seenInventoryKeys: [],
    archipelagoSeed: seed ?? createRandomArchipelagoSeed(),
    unlockedItems: [],
    freeCharges: {},
    placedCounts: {},
    rewardedSlots: [],
    claimedQuests: [],
    notifiedQuests: [],
  };
}

export function cloneState(state: IslandState): IslandState {
  const nextCells: Record<string, CellEntry[]> = {};
  for (const key of Object.keys(state.cells)) {
    const stack = state.cells[key];
    if (stack && stack.length > 0) {
      nextCells[key] = stack.map((entry) => ({
        ...entry,
        ...(entry.paidCost ? { paidCost: { ...entry.paidCost } } : {}),
      }));
    }
  }
  return {
    cells: nextCells,
    bridges: [...state.bridges],
    ...(state.expansions ? { expansions: { ...state.expansions } } : {}),
    ...(state.expansionPatches ? { expansionPatches: state.expansionPatches } : {}),
  };
}

export function getStack(
  state: IslandState,
  col: number,
  row: number,
): CellEntry[] {
  const key = cellKey(col, row);
  return state.cells[key] ?? [];
}

export function ensureStack(
  state: IslandState,
  col: number,
  row: number,
): CellEntry[] {
  const key = cellKey(col, row);
  if (!state.cells[key]) {
    state.cells[key] = [];
  }
  return state.cells[key];
}

export function setStackAt(
  state: IslandState,
  col: number,
  row: number,
  entries: CellEntry[],
): void {
  const key = cellKey(col, row);
  if (entries.length === 0) {
    delete state.cells[key];
  } else {
    state.cells[key] = entries;
  }
}

export function getColumnHeight(
  state: IslandState,
  col: number,
  row: number,
): number {
  return getStack(state, col, row).length;
}

export function getEntryHeight(entry: CellEntry, level: number): number {
  if (entry.kind === 'tree') return BUILDING.treeHeight;
  if (entry.kind === 'road') return BUILDING.roadHeight;
  if (entry.kind === 'special') return SPECIAL_HEIGHTS[entry.building];
  return level === 0 ? BUILDING.foundationHeight : BUILDING.wallHeight;
}

export function getLevelBottomY(stack: CellEntry[], level: number): number {
  let y = GRID.tileTopY;
  for (let i = 0; i < level && i < stack.length; i++) {
    y += getEntryHeight(stack[i], i);
  }
  return y;
}

export function getStackTopY(stack: CellEntry[]): number {
  return getLevelBottomY(stack, stack.length);
}

export function countAllEntries(state: IslandState): number {
  let total = state.bridges.length;
  for (const key of Object.keys(state.cells)) {
    total += state.cells[key].length;
  }
  return total;
}

export function canPlaceAt(
  state: IslandState,
  col: number,
  row: number,
  discovered?: ReadonlySet<IslandId>,
): boolean {
  const isl = getIslandAtCell(col, row);
  if (!isl) return false;
  if (discovered && !discovered.has(isl.id)) return false;

  const stack = getStack(state, col, row);
  if (stack.length >= BUILDING.maxLevels) return false;
  if (stack.length > 0) {
    const topKind = stack[stack.length - 1].kind;
    if (topKind === 'tree' || topKind === 'road' || topKind === 'special') return false;
  }
  return true;
}

export function hasSolidBlockAt(
  state: IslandState,
  col: number,
  row: number,
  level: number,
): boolean {
  const stack = getStack(state, col, row);
  const entry = stack[level];
  return Boolean(entry && entry.kind === 'block');
}

export function hasRoadConnectAt(
  state: IslandState,
  col: number,
  row: number,
): boolean {
  const key = cellKey(col, row);
  if (state.bridges.includes(key)) return true;
  const stack = state.cells[key];
  return Boolean(stack && stack.length > 0);
}

export function cellToWorldXZ(col: number, row: number): { x: number; z: number } {
  const start = -GRID.halfSpan + GRID.tileSize / 2;
  return {
    x: start + col * GRID.tileSize,
    z: start + row * GRID.tileSize,
  };
}

/**
 * Lightweight bounded Undo / Redo history manager using immutable snapshots.
 */
export class HistoryManager {
  private undoStack: IslandState[] = [];
  private redoStack: IslandState[] = [];
  private readonly maxSnapshots: number;

  constructor(maxSnapshots = 100) {
    this.maxSnapshots = maxSnapshots;
  }

  public pushSnapshot(prevState: IslandState): void {
    this.undoStack.push(cloneState(prevState));
    if (this.undoStack.length > this.maxSnapshots) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  public peekUndo(): IslandState | null {
    return this.undoStack.length > 0
      ? this.undoStack[this.undoStack.length - 1]
      : null;
  }

  public peekRedo(): IslandState | null {
    return this.redoStack.length > 0
      ? this.redoStack[this.redoStack.length - 1]
      : null;
  }

  public undo(currentState: IslandState): IslandState | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(cloneState(currentState));
    return prev;
  }

  public redo(currentState: IslandState): IslandState | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(cloneState(currentState));
    return next;
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public get undoCount(): number {
    return this.undoStack.length;
  }

  public get redoCount(): number {
    return this.redoStack.length;
  }

  public clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }
}

export type SaveSlotIndex = 0 | 1 | 2;

export interface SaveSlotSummary {
  slot: SaveSlotIndex;
  mode: GameMode;
  exists: boolean;
  savedAt: number | null;
  buildingCount: number;
  population: number;
  credits: number;
  townLevel: number;
}

const STORAGE_KEY = 'terrace-isle:save:v1';
const CREATIVE_STORAGE_KEY = 'terrace-isle:creative:v1';

export function getStorageKeyForMode(
  mode: GameMode,
  slot: SaveSlotIndex = 0,
): string {
  const base = mode === 'creative' ? CREATIVE_STORAGE_KEY : STORAGE_KEY;
  if (slot === 0) return base;
  return `${base}:slot${slot + 1}`;
}

export function hasExistingSave(
  mode: GameMode,
  slot: SaveSlotIndex = 0,
): boolean {
  try {
    return window.localStorage.getItem(getStorageKeyForMode(mode, slot)) !== null;
  } catch {
    return false;
  }
}

export function hasAnySave(mode: GameMode): boolean {
  return (
    hasExistingSave(mode, 0) ||
    hasExistingSave(mode, 1) ||
    hasExistingSave(mode, 2)
  );
}

export function deleteSaveSlot(mode: GameMode, slot: SaveSlotIndex): void {
  try {
    window.localStorage.removeItem(getStorageKeyForMode(mode, slot));
  } catch {
    // ignore storage errors
  }
}

export function listSaveSlots(mode: GameMode): SaveSlotSummary[] {
  const slots: SaveSlotIndex[] = [0, 1, 2];
  return slots.map((slot) => {
    try {
      const raw = window.localStorage.getItem(getStorageKeyForMode(mode, slot));
      if (!raw) {
        return {
          slot,
          mode,
          exists: false,
          savedAt: null,
          buildingCount: 0,
          population: 0,
          credits: 0,
          townLevel: 1,
        };
      }
      const parsed = JSON.parse(raw) as Omit<Partial<SavedPayloadV3>, 'version'> & {
        version?: unknown;
        state?: unknown;
      };
      const isV1 =
        parsed.version === 1 &&
        Array.isArray(parsed.state) &&
        parsed.state.length === GRID.size * GRID.size;
      const isV2V3 =
        (parsed.version === 2 || parsed.version === 3) &&
        Boolean(parsed.cells) &&
        typeof parsed.cells === 'object';
      if (!isV1 && !isV2V3) {
        return {
          slot,
          mode,
          exists: false,
          savedAt: null,
          buildingCount: 0,
          population: 0,
          credits: 0,
          townLevel: 1,
        };
      }
      let buildingCount = Array.isArray(parsed.bridges) ? parsed.bridges.length : 0;
      if (isV1 && Array.isArray(parsed.state)) {
        for (const stack of parsed.state) {
          if (Array.isArray(stack)) buildingCount += stack.length;
        }
      } else if (parsed.cells && typeof parsed.cells === 'object') {
        for (const stack of Object.values(parsed.cells)) {
          if (Array.isArray(stack)) buildingCount += stack.length;
        }
      }
      return {
        slot,
        mode,
        exists: true,
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : null,
        buildingCount,
        population: typeof parsed.population === 'number' ? Math.floor(parsed.population) : 0,
        credits: typeof parsed.credits === 'number' ? Math.floor(parsed.credits) : STARTING_CREDITS,
        townLevel: typeof parsed.townLevel === 'number' ? Math.floor(parsed.townLevel) : 1,
      };
    } catch {
      return {
        slot,
        mode,
        exists: false,
        savedAt: null,
        buildingCount: 0,
        population: 0,
        credits: 0,
        townLevel: 1,
      };
    }
  });
}

const VALID_COLORS = new Set<BlockColorId>([
  'terracotta',
  'cream',
  'sage',
  'blue',
]);
const VALID_SPECIALS = new Set<SpecialBuildingId>([
  'house',
  'hotel',
  'skyscraper',
  'townhall',
  'cafe',
  'windmill',
  'watertower',
  'solar',
  'crop',
  'mine',
  'hospital',
  'school',
  'lighthouse',
  'eiffel',
  'taj',
]);
const VALID_ISLANDS = new Set<IslandId>(['main', 'sandy', 'pine', 'cliff']);

function normalizeRotation(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  const quarters = Math.round(raw / (Math.PI / 2)) % 4;
  return ((quarters + 4) % 4) * (Math.PI / 2);
}

function validateStack(raw: unknown): CellEntry[] {
  if (!Array.isArray(raw)) return [];
  const cleanCol: CellEntry[] = [];
  for (let j = 0; j < Math.min(raw.length, BUILDING.maxLevels); j++) {
    const entry = raw[j] as Partial<
      | { kind: 'block'; color: BlockColorId; rotationY?: number; isPreset?: boolean }
      | { kind: 'tree'; rotationY?: number; isPreset?: boolean }
      | { kind: 'road'; rotationY?: number; isPreset?: boolean }
      | {
          kind: 'special';
          building: SpecialBuildingId;
          color?: BlockColorId;
          rotationY?: number;
          isPreset?: boolean;
          paidFree?: boolean;
          paidCost?: ResourceCost;
        }
    > | null;
    if (!entry || typeof entry !== 'object') continue;
    const rot = normalizeRotation(entry.rotationY);
    const isPreset = entry.isPreset === true;
    const paidFree = (entry as { paidFree?: unknown }).paidFree === true;
    const rawCost = (entry as { paidCost?: unknown }).paidCost;
    const paidCost = sanitizeCost(rawCost);
    const costMeta = {
      ...(paidFree ? { paidFree: true } : {}),
      ...(paidCost ? { paidCost } : {}),
    };
    if (entry.kind === 'tree') {
      cleanCol.push({
        kind: 'tree',
        ...(rot ? { rotationY: rot } : {}),
        ...(isPreset ? { isPreset: true } : {}),
        ...costMeta,
      });
    } else if (entry.kind === 'road') {
      cleanCol.push({
        kind: 'road',
        ...(rot ? { rotationY: rot } : {}),
        ...(isPreset ? { isPreset: true } : {}),
        ...costMeta,
      });
    } else if (
      entry.kind === 'block' &&
      'color' in entry &&
      entry.color &&
      VALID_COLORS.has(entry.color)
    ) {
      cleanCol.push({
        kind: 'block',
        color: entry.color,
        ...(rot ? { rotationY: rot } : {}),
        ...(isPreset ? { isPreset: true } : {}),
        ...costMeta,
      });
    } else if (
      entry.kind === 'special' &&
      'building' in entry &&
      entry.building &&
      VALID_SPECIALS.has(entry.building)
    ) {
      const validColor =
        'color' in entry && entry.color && VALID_COLORS.has(entry.color)
          ? entry.color
          : undefined;
      cleanCol.push({
        kind: 'special',
        building: entry.building,
        ...(validColor ? { color: validColor } : {}),
        rotationY: rot,
        ...(isPreset ? { isPreset: true } : {}),
        ...costMeta,
      });
    }
  }
  return cleanCol;
}

function sanitizeCost(raw: unknown): ResourceCost | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const credits =
    typeof o.credits === 'number' && Number.isFinite(o.credits) && o.credits >= 0
      ? Math.floor(o.credits)
      : 0;
  const wood =
    typeof o.wood === 'number' && Number.isFinite(o.wood) && o.wood >= 0
      ? Math.floor(o.wood)
      : 0;
  const stone =
    typeof o.stone === 'number' && Number.isFinite(o.stone) && o.stone >= 0
      ? Math.floor(o.stone)
      : 0;
  if (credits === 0 && wood === 0 && stone === 0) return undefined;
  return { credits, wood, stone };
}

function sanitizeUnlockableCountMap(
  raw: unknown,
): Partial<Record<UnlockableId, number>> {
  const out: Partial<Record<UnlockableId, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_UNLOCKABLES.has(k as UnlockableId)) continue;
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k as UnlockableId] = Math.floor(v);
    }
  }
  return out;
}

const VALID_UNLOCKABLES = new Set<UnlockableId>(STORE_ITEMS.map((i) => i.id));
const VALID_SHIPS = new Set<ShipId>(['skiff', 'sloop', 'clipper']);
const VALID_BLUEPRINTS = new Set<BlueprintId>(['sloop', 'clipper', 'eiffel', 'taj']);

interface SavedPayloadV3 {
  version: 3;
  savedAt?: number;
  mode?: GameMode;
  cells: Record<string, CellEntry[]>;
  bridges: string[];
  expansions?: Record<string, IslandId>;
  expansionPatches?: number;
  discovered: IslandId[];
  claimedChests: string[];
  credits: number;
  wood: number;
  stone: number;
  food?: number;
  population?: number;
  peakPopulation?: number;
  townLevel: number;
  shipyardStage: ShipyardStage;
  ownedShips: ShipId[];
  activeShip: ShipId | null;
  revealedPois: string[];
  salvagedPois: string[];
  salvagedBlueprints: BlueprintId[];
  hasSeaChart?: boolean;
  mainWreckPos?: { x: number; z: number } | null;
  seenInventoryKeys?: string[];
  archipelagoSeed: number;
  unlockedItems: UnlockableId[];
  freeCharges?: Partial<Record<UnlockableId, number>>;
  placedCounts?: Partial<Record<UnlockableId, number>>;
  rewardedSlots: string[];
  claimedQuests: string[];
  notifiedQuests: string[];
}

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((item): item is string => typeof item === 'string')),
  );
}

/**
 * Safely persists archipelago buildings, bridges, discovered islands,
 * claimed chests, credit total, store unlocks, free placement charges,
 * rewarded tile slots, quest state, and the unique archipelago scatter seed.
 */
export function saveIslandState(
  state: IslandState,
  progress?: ArchipelagoProgress,
): void {
  saveModeState('campaign', state, progress);
}

function buildPayloadV3(
  mode: GameMode,
  state: IslandState,
  progress?: ArchipelagoProgress,
): SavedPayloadV3 {
  const p = progress ?? createDefaultProgress();
  return {
    version: 3,
    savedAt: Date.now(),
    mode,
    cells: state.cells,
    bridges: state.bridges,
    ...(state.expansions && Object.keys(state.expansions).length > 0
      ? { expansions: state.expansions }
      : {}),
    ...(state.expansionPatches && state.expansionPatches > 0
      ? { expansionPatches: state.expansionPatches }
      : {}),
    discovered: p.discovered,
    claimedChests: p.claimedChests,
    credits: p.credits,
    wood: p.wood,
    stone: p.stone,
    food: p.food,
    population: p.population,
    peakPopulation: p.peakPopulation,
    townLevel: p.townLevel,
    shipyardStage: p.shipyardStage,
    ownedShips: p.ownedShips,
    activeShip: p.activeShip,
    revealedPois: p.revealedPois,
    salvagedPois: p.salvagedPois,
    salvagedBlueprints: p.salvagedBlueprints,
    hasSeaChart: p.hasSeaChart,
    mainWreckPos: p.mainWreckPos,
    seenInventoryKeys: p.seenInventoryKeys,
    archipelagoSeed: p.archipelagoSeed,
    unlockedItems: p.unlockedItems,
    freeCharges: p.freeCharges,
    placedCounts: p.placedCounts,
    rewardedSlots: p.rewardedSlots,
    claimedQuests: p.claimedQuests,
    notifiedQuests: p.notifiedQuests,
  };
}

export function saveModeState(
  mode: GameMode,
  state: IslandState,
  progress?: ArchipelagoProgress,
  slot: SaveSlotIndex = 0,
): void {
  try {
    const payload = buildPayloadV3(mode, state, progress);
    window.localStorage.setItem(
      getStorageKeyForMode(mode, slot),
      JSON.stringify(payload),
    );
  } catch {
    // Ignore quota or private-browsing storage errors gracefully
  }
}

export function exportSaveJson(
  mode: GameMode,
  state: IslandState,
  progress?: ArchipelagoProgress,
): string {
  const payload = buildPayloadV3(mode, state, progress);
  return JSON.stringify(payload, null, 2);
}

/**
 * Loads the persisted archipelago save from localStorage, activating its
 * saved archipelagoSeed BEFORE filtering island/bridge coordinates.
 * Seamlessly migrates legacy v1 and v2 saves.
 */
export function loadArchipelagoSave(): ArchipelagoSave | null {
  return loadModeSave('campaign', 0);
}

export function loadModeSave(
  mode: GameMode,
  slot: SaveSlotIndex = 0,
): ArchipelagoSave | null {
  try {
    const raw = window.localStorage.getItem(getStorageKeyForMode(mode, slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parseArchipelagoPayload(parsed);
  } catch {
    return null;
  }
}

export function parseAndValidateImportedSave(
  jsonText: string,
  expectedMode?: GameMode,
): { ok: true; save: ArchipelagoSave } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'File does not contain a valid Terrace Isle save.' };
    }
    if (
      expectedMode &&
      (parsed.mode === 'campaign' || parsed.mode === 'creative') &&
      parsed.mode !== expectedMode
    ) {
      const fromLabel = parsed.mode === 'creative' ? 'Creative Build' : 'Island Life Sim';
      const toLabel = expectedMode === 'creative' ? 'Creative Build' : 'Island Life Sim';
      return {
        ok: false,
        error: `This save is from ${fromLabel} and cannot be imported into ${toLabel}.`,
      };
    }
    const save = parseArchipelagoPayload(parsed);
    if (!save) {
      return { ok: false, error: 'Unrecognized or corrupted save format.' };
    }
    return { ok: true, save };
  } catch {
    return { ok: false, error: 'Could not read JSON file.' };
  }
}

function parseArchipelagoPayload(
  parsed: Record<string, unknown>,
): ArchipelagoSave | null {
  const prevSeed = getArchipelagoSeed();
  const prevExpansions = getExpandedCellsSnapshot();
  try {

    // Migrate legacy v1 10x10 array save -> fresh scattered archipelago
    if (
      parsed.version === 1 &&
      Array.isArray(parsed.state) &&
      parsed.state.length === GRID.size * GRID.size
    ) {
      const seed = createRandomArchipelagoSeed();
      applyArchipelagoSeed(seed);
      const cells: Record<string, CellEntry[]> = {};
      for (let i = 0; i < parsed.state.length; i++) {
        const clean = validateStack(parsed.state[i]);
        if (clean.length > 0) {
          const col = i % GRID.size;
          const row = Math.floor(i / GRID.size);
          cells[cellKey(col, row)] = clean;
        }
      }
      return {
        state: { cells, bridges: [] },
        progress: createDefaultProgress(seed),
      };
    }

    if (
      (parsed.version !== 2 && parsed.version !== 3) ||
      !parsed.cells ||
      typeof parsed.cells !== 'object'
    ) {
      return null;
    }

    const rawSeed = parsed.archipelagoSeed;
    const seed =
      typeof rawSeed === 'number' && Number.isFinite(rawSeed) && rawSeed > 0
        ? Math.floor(rawSeed)
        : createRandomArchipelagoSeed();
    applyArchipelagoSeed(seed);

    const expansions: Record<string, IslandId> = {};
    if (parsed.expansions && typeof parsed.expansions === 'object') {
      for (const [k, rawIsl] of Object.entries(parsed.expansions as Record<string, unknown>)) {
        if (typeof rawIsl !== 'string' || !VALID_ISLANDS.has(rawIsl as IslandId)) continue;
        const [col, row] = parseCellKey(k);
        if (
          !Number.isInteger(col) ||
          !Number.isInteger(row) ||
          !isInArchipelagoBounds(col, row) ||
          isBaseLandCell(col, row)
        ) {
          continue;
        }
        expansions[cellKey(col, row)] = rawIsl as IslandId;
      }
    }
    const expansionCount = Object.keys(expansions).length;
    const expansionPatches =
      expansionCount > 0 &&
      typeof parsed.expansionPatches === 'number' &&
      Number.isFinite(parsed.expansionPatches) &&
      parsed.expansionPatches > 0
        ? Math.floor(parsed.expansionPatches)
        : 0;
    setExpandedCells(expansions);

    const cells: Record<string, CellEntry[]> = {};
    for (const [k, rawStack] of Object.entries(parsed.cells as Record<string, unknown>)) {
      const [col, row] = parseCellKey(k);
      if (!Number.isInteger(col) || !Number.isInteger(row)) continue;
      if (!getIslandAtCell(col, row)) continue;
      const clean = validateStack(rawStack);
      if (clean.length > 0) {
        cells[cellKey(col, row)] = clean;
      }
    }

    const bridgeSet = new Set<string>();
    if (Array.isArray(parsed.bridges)) {
      for (const bk of parsed.bridges) {
        if (typeof bk !== 'string') continue;
        const [col, row] = parseCellKey(bk);
        if (
          Number.isInteger(col) &&
          Number.isInteger(row) &&
          isInArchipelagoBounds(col, row) &&
          !getIslandAtCell(col, row)
        ) {
          bridgeSet.add(cellKey(col, row));
        }
      }
    }

    const discoveredSet = new Set<IslandId>(['main']);
    if (Array.isArray(parsed.discovered)) {
      for (const id of parsed.discovered) {
        if (typeof id === 'string' && VALID_ISLANDS.has(id as IslandId)) {
          discoveredSet.add(id as IslandId);
        }
      }
    }

    const claimedChests = sanitizeStringArray(parsed.claimedChests);
    const unlockedItems = sanitizeStringArray(parsed.unlockedItems).filter(
      (id): id is UnlockableId => VALID_UNLOCKABLES.has(id as UnlockableId),
    );
    const rewardedSlots = sanitizeStringArray(parsed.rewardedSlots);
    const claimedQuests = sanitizeStringArray(parsed.claimedQuests);
    const notifiedQuests = sanitizeStringArray(parsed.notifiedQuests);

    const credits =
      typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) && parsed.credits >= 0
        ? Math.floor(parsed.credits)
        : STARTING_CREDITS;
    const wood =
      typeof parsed.wood === 'number' && Number.isFinite(parsed.wood) && parsed.wood >= 0
        ? Math.floor(parsed.wood)
        : STARTING_WOOD;
    const stone =
      typeof parsed.stone === 'number' && Number.isFinite(parsed.stone) && parsed.stone >= 0
        ? Math.floor(parsed.stone)
        : STARTING_STONE;
    const food =
      typeof parsed.food === 'number' && Number.isFinite(parsed.food) && parsed.food >= 0
        ? Math.round(parsed.food * 10) / 10
        : 12;
    const population =
      typeof parsed.population === 'number' &&
      Number.isFinite(parsed.population) &&
      parsed.population >= 0
        ? Math.floor(parsed.population)
        : 0;
    const peakPopulation =
      typeof parsed.peakPopulation === 'number' &&
      Number.isFinite(parsed.peakPopulation) &&
      parsed.peakPopulation >= population
        ? Math.floor(parsed.peakPopulation)
        : population;
    const townLevel =
      typeof parsed.townLevel === 'number' &&
      Number.isFinite(parsed.townLevel) &&
      parsed.townLevel >= 1
        ? Math.min(5, Math.floor(parsed.townLevel))
        : 1;
    const rawStage = parsed.shipyardStage;
    const shipyardStage: ShipyardStage =
      rawStage === 1 || rawStage === 2 || rawStage === 3 ? rawStage : 0;
    const ownedShips = sanitizeStringArray(parsed.ownedShips).filter(
      (id): id is ShipId => VALID_SHIPS.has(id as ShipId),
    );
    const activeShip: ShipId | null =
      typeof parsed.activeShip === 'string' &&
      VALID_SHIPS.has(parsed.activeShip as ShipId) &&
      ownedShips.includes(parsed.activeShip as ShipId)
        ? (parsed.activeShip as ShipId)
        : ownedShips.length > 0
          ? ownedShips[ownedShips.length - 1]
          : null;
    const revealedPois = sanitizeStringArray(parsed.revealedPois);
    const salvagedPois = sanitizeStringArray(parsed.salvagedPois);
    const salvagedBlueprints = sanitizeStringArray(
      parsed.salvagedBlueprints,
    ).filter((id): id is BlueprintId => VALID_BLUEPRINTS.has(id as BlueprintId));
    const hasSeaChart = parsed.hasSeaChart === true;
    const rawWreckPos = parsed.mainWreckPos;
    let mainWreckPos: { x: number; z: number } | null = null;
    if (
      rawWreckPos &&
      typeof rawWreckPos === 'object' &&
      typeof (rawWreckPos as { x?: unknown }).x === 'number' &&
      Number.isFinite((rawWreckPos as { x: number }).x) &&
      typeof (rawWreckPos as { z?: unknown }).z === 'number' &&
      Number.isFinite((rawWreckPos as { z: number }).z)
    ) {
      mainWreckPos = {
        x: (rawWreckPos as { x: number }).x,
        z: (rawWreckPos as { z: number }).z,
      };
    }
    const rawHasSeenInv = Array.isArray(parsed.seenInventoryKeys);
    const seenInventoryKeys = rawHasSeenInv
      ? sanitizeStringArray(parsed.seenInventoryKeys)
      : [
          ...(hasSeaChart ? ['map:sea-chart'] : []),
          ...salvagedBlueprints.map((b) => `bp:${b}`),
          ...ownedShips.map((s) => `ship:${s}`),
          ...salvagedPois.map((p) => `poi:${p}`),
        ];

    const rawHasFreeCharges =
      parsed.freeCharges !== undefined &&
      parsed.freeCharges !== null &&
      typeof parsed.freeCharges === 'object';
    const freeCharges = sanitizeUnlockableCountMap(parsed.freeCharges);
    const placedCounts = sanitizeUnlockableCountMap(parsed.placedCounts);

    // Reconcile placed counts from non-preset buildings & grant 1 free charge to legacy unlocks
    const observedCounts: Partial<Record<UnlockableId, number>> = {};
    for (const stack of Object.values(cells)) {
      for (const entry of stack) {
        if (entry.isPreset) continue;
        if (entry.kind === 'special' && VALID_UNLOCKABLES.has(entry.building as UnlockableId)) {
          const bid = entry.building as UnlockableId;
          observedCounts[bid] = (observedCounts[bid] ?? 0) + 1;
        }
      }
    }
    observedCounts.bridge = bridgeSet.size;
    for (const id of unlockedItems) {
      if (placedCounts[id] === undefined) {
        placedCounts[id] = observedCounts[id] ?? 0;
      }
      if (!rawHasFreeCharges && grantsFreeCharge(id) && (observedCounts[id] ?? 0) === 0) {
        freeCharges[id] = 1;
      }
    }

    return {
      state: {
        cells,
        bridges: Array.from(bridgeSet),
        ...(Object.keys(expansions).length > 0 ? { expansions } : {}),
        ...(expansionPatches > 0 ? { expansionPatches } : {}),
      },
      progress: {
        discovered: Array.from(discoveredSet),
        claimedChests,
        credits,
        wood,
        stone,
        food,
        population,
        peakPopulation,
        townLevel,
        shipyardStage,
        ownedShips,
        activeShip,
        revealedPois,
        salvagedPois,
        salvagedBlueprints,
        hasSeaChart,
        mainWreckPos,
        seenInventoryKeys,
        archipelagoSeed: seed,
        unlockedItems,
        freeCharges,
        placedCounts,
        rewardedSlots,
        claimedQuests,
        notifiedQuests,
      },
    };
  } catch {
    return null;
  } finally {
    // Never leave module-global archipelago seed/expansions mutated by speculative parsing or failed imports.
    applyArchipelagoSeed(prevSeed);
    setExpandedCells(prevExpansions);
  }
}
