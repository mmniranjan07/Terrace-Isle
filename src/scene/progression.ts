import { getIslandAtCell, type IslandId } from './archipelago';
import type { SpecialBuildingId, ToolId } from './constants';
import { parseCellKey, type IslandState } from './worldModel';

export type UnlockableId =
  | 'bridge'
  | 'cafe'
  | 'windmill'
  | 'watertower'
  | 'solar'
  | 'hospital'
  | 'school'
  | 'hotel'
  | 'lighthouse'
  | 'townhall'
  | 'skyscraper'
  | 'eiffel'
  | 'taj';

export interface ResourceCost {
  credits: number;
  wood: number;
  stone: number;
}

export const STARTING_CREDITS = 150;
export const STARTING_WOOD = 15;
export const STARTING_STONE = 15;
export const ISLAND_DISCOVERY_BONUS = 500;
export const TREE_SOFT_CAP_PER_ISLAND = 8;

export const BASIC_HOUSE_COST: ResourceCost = { credits: 10, wood: 2, stone: 2 };
export const BRIDGE_TILE_COST: ResourceCost = { credits: 5, wood: 2, stone: 1 };
export const TREE_TILE_COST: ResourceCost = { credits: 15, wood: 0, stone: 0 };
export const ROAD_TILE_COST: ResourceCost = { credits: 2, wood: 0, stone: 0 };
export const EXPANSION_BLOCK_COST: ResourceCost = { credits: 500, wood: 0, stone: 0 };
export const CROP_PLOT_COST: ResourceCost = { credits: 12, wood: 4, stone: 0 };
export const MINE_COST: ResourceCost = { credits: 25, wood: 6, stone: 0 };
export const STONE_PER_MINE_PER_MIN = 6.0;

export type ShipyardStage = 0 | 1 | 2 | 3;

export type ShipId = 'skiff' | 'sloop' | 'clipper';
export type BlueprintId = 'sloop' | 'clipper' | 'eiffel' | 'taj';

export interface ShipDef {
  id: ShipId;
  name: string;
  tier: 1 | 2 | 3;
  description: string;
  credits: number;
  wood: number;
  stone: number;
  speed: number;
  revealRadius: number;
  speedLabel: string;
  revealLabel: string;
  requiredBlueprint?: BlueprintId;
  blueprintHint?: string;
}

export const SHIP_DEFS: ReadonlyArray<ShipDef> = [
  {
    id: 'skiff',
    name: 'Rowboat / Skiff',
    tier: 1,
    description: 'Slow & nimble. Explores Main Waters and salvages wrecks.',
    credits: 200,
    wood: 25,
    stone: 0,
    speed: 4.9,
    revealRadius: 8.5,
    speedLabel: 'Slow',
    revealLabel: 'Short',
  },
  {
    id: 'sloop',
    name: 'Sloop / Sailboat',
    tier: 2,
    description: 'Swift coastal sailer for Outer Sea islands & deeper wrecks.',
    credits: 450,
    wood: 45,
    stone: 20,
    speed: 7.5,
    revealRadius: 12.5,
    speedLabel: 'Fast',
    revealLabel: 'Medium',
    requiredBlueprint: 'sloop',
    blueprintHint: 'Search wrecks in Main Waters',
  },
  {
    id: 'clipper',
    name: 'Expedition Clipper',
    tier: 3,
    description: 'Tall-masted flagship. Unlocks deep relics & Landmark blueprints.',
    credits: 800,
    wood: 60,
    stone: 40,
    speed: 10.4,
    revealRadius: 18.0,
    speedLabel: 'Very Fast',
    revealLabel: 'Wide',
    requiredBlueprint: 'clipper',
    blueprintHint: 'Search wrecks in the Outer Sea',
  },
] as const;

const SHIP_DEF_MAP = new Map<ShipId, ShipDef>(SHIP_DEFS.map((s) => [s.id, s]));

export function getShipDef(id: ShipId): ShipDef {
  return SHIP_DEF_MAP.get(id) ?? SHIP_DEFS[0];
}

export function getRequiredBlueprint(id: UnlockableId): BlueprintId | null {
  if (id === 'eiffel') return 'eiffel';
  if (id === 'taj') return 'taj';
  return null;
}

export interface ShipyardStageDef {
  stage: 1 | 2 | 3;
  title: string;
  description: string;
  credits: number;
  wood: number;
  stone: number;
}

export const SHIPYARD_STAGES: ReadonlyArray<ShipyardStageDef> = [
  {
    stage: 1,
    title: 'Clear Debris & Rebuild Pier',
    description: 'Fresh timber dock planks replace ruins and straighten the crane.',
    credits: 150,
    wood: 20,
    stone: 0,
  },
  {
    stage: 2,
    title: 'Restore Drydock & Lanterns',
    description: 'Repaints the crane, lights harbour lanterns & moors a sailing skiff.',
    credits: 300,
    wood: 30,
    stone: 25,
  },
  {
    stage: 3,
    title: 'Upgrade Lighthouse Beacon',
    description: 'Activates a rotating warm beam that clears the ocean fog.',
    credits: 500,
    wood: 0,
    stone: 40,
  },
] as const;

export interface TownLevelDef {
  level: number;
  title: string;
  threshold: number;
  creditBonus: number;
  woodBonus: number;
  stoneBonus: number;
}

export const TOWN_LEVELS: ReadonlyArray<TownLevelDef> = [
  { level: 1, title: 'Cove Hamlet', threshold: 0, creditBonus: 0, woodBonus: 0, stoneBonus: 0 },
  { level: 2, title: 'Garden Village', threshold: 10, creditBonus: 120, woodBonus: 12, stoneBonus: 10 },
  { level: 3, title: 'Harbour Town', threshold: 26, creditBonus: 220, woodBonus: 18, stoneBonus: 16 },
  { level: 4, title: 'Coastal Port', threshold: 48, creditBonus: 350, woodBonus: 24, stoneBonus: 24 },
  { level: 5, title: 'Grand Archipelago', threshold: 75, creditBonus: 550, woodBonus: 35, stoneBonus: 35 },
] as const;

export interface StoreItemDef {
  id: UnlockableId;
  name: string;
  description: string;
  /** One-time initial cost to permanently unlock this item in the Build Store */
  price: number;
  /** Recurring Credit cost charged for 2nd+ copies (50% of initial price; Bridge is 5 Cr/tile) */
  buildCost: number;
  /** Recurring Wood cost charged for 2nd+ copies */
  buildWood: number;
  /** Recurring Stone cost charged for 2nd+ copies */
  buildStone: number;
  category: 'Transport' | 'Civic' | 'Wonders';
}

export const STORE_ITEMS: ReadonlyArray<StoreItemDef> = [
  {
    id: 'bridge',
    name: 'Bridges',
    description: 'Auto-connecting wooden walkways to reach outer islands.',
    price: 50,
    buildCost: 5,
    buildWood: 2,
    buildStone: 1,
    category: 'Transport',
  },
  {
    id: 'cafe',
    name: 'Café',
    description: 'Cozy corner café with pastel awnings and warm windows.',
    price: 100,
    buildCost: 50,
    buildWood: 10,
    buildStone: 5,
    category: 'Civic',
  },
  {
    id: 'watertower',
    name: 'Water Tower',
    description: 'Clean water tower supplying +20 Water capacity for residents.',
    price: 120,
    buildCost: 60,
    buildWood: 8,
    buildStone: 12,
    category: 'Civic',
  },
  {
    id: 'windmill',
    name: 'Windmill',
    description: 'Coastal windmill tower supplying +20 clean Power capacity.',
    price: 150,
    buildCost: 75,
    buildWood: 15,
    buildStone: 8,
    category: 'Civic',
  },
  {
    id: 'solar',
    name: 'Solar Grid',
    description: 'High-output photovoltaic array supplying +30 Power capacity.',
    price: 180,
    buildCost: 90,
    buildWood: 10,
    buildStone: 18,
    category: 'Civic',
  },
  {
    id: 'school',
    name: 'School',
    description: 'Academy supplying +20 Education, boosting Happiness (+10%/tier) & Rent.',
    price: 180,
    buildCost: 90,
    buildWood: 14,
    buildStone: 14,
    category: 'Civic',
  },
  {
    id: 'hospital',
    name: 'Hospital',
    description: 'Clinic supplying +25 Health capacity to prevent & cure Sickness.',
    price: 220,
    buildCost: 110,
    buildWood: 12,
    buildStone: 20,
    category: 'Civic',
  },
  {
    id: 'hotel',
    name: 'Hotel',
    description: 'Multi-tier resort with balconies, awnings & rooftop pool.',
    price: 200,
    buildCost: 100,
    buildWood: 15,
    buildStone: 10,
    category: 'Civic',
  },
  {
    id: 'lighthouse',
    name: 'Beacon',
    description: 'Striped coastal lighthouse with a glowing night lantern.',
    price: 250,
    buildCost: 125,
    buildWood: 10,
    buildStone: 20,
    category: 'Civic',
  },
  {
    id: 'townhall',
    name: 'Town Hall',
    description: 'Classic columned civic hall topped with a clock tower.',
    price: 350,
    buildCost: 175,
    buildWood: 20,
    buildStone: 20,
    category: 'Civic',
  },
  {
    id: 'skyscraper',
    name: 'Skyscraper',
    description: 'Tapered coastal tower with glowing night window grids.',
    price: 500,
    buildCost: 250,
    buildWood: 15,
    buildStone: 45,
    category: 'Civic',
  },
  {
    id: 'eiffel',
    name: 'Eiffel Tower',
    description: 'Low-poly iron lattice landmark with a warm lit beacon.',
    price: 900,
    buildCost: 450,
    buildWood: 25,
    buildStone: 65,
    category: 'Wonders',
  },
  {
    id: 'taj',
    name: 'Taj Mahal',
    description: 'Symmetrical ivory pavilion with onion dome & minarets.',
    price: 1200,
    buildCost: 600,
    buildWood: 20,
    buildStone: 85,
    category: 'Wonders',
  },
] as const;

const STORE_ITEM_MAP = new Map<UnlockableId, StoreItemDef>(
  STORE_ITEMS.map((item) => [item.id, item]),
);

const UNLOCKABLE_SET = new Set<string>(STORE_ITEMS.map((item) => item.id));

export function isUnlockableTool(tool: ToolId): tool is UnlockableId {
  return UNLOCKABLE_SET.has(tool);
}

/**
 * Every Civic or Wonder unlockable grants 1 free placement charge upon unlocking.
 */
export function grantsFreeCharge(id: UnlockableId): boolean {
  const item = STORE_ITEM_MAP.get(id);
  return Boolean(item && (item.category === 'Civic' || item.category === 'Wonders'));
}

export function getStoreItem(id: UnlockableId): StoreItemDef | undefined {
  return STORE_ITEM_MAP.get(id);
}

export function getToolUnlockPrice(tool: ToolId): number | null {
  if (!isUnlockableTool(tool)) return null;
  return STORE_ITEM_MAP.get(tool)?.price ?? null;
}

/**
 * Returns the recurring Credit cost charged for placing this tool (after any free charge).
 */
export function getToolBuildCost(tool: ToolId): number {
  return getToolPlacementCost(tool).credits;
}

/**
 * Returns the full { credits, wood, stone } placement cost for any tool
 * (ignoring any available free charge).
 */
export function getToolPlacementCost(tool: ToolId): ResourceCost {
  if (tool === 'house') return { ...BASIC_HOUSE_COST };
  if (tool === 'bridge') return { ...BRIDGE_TILE_COST };
  if (tool === 'tree') return { ...TREE_TILE_COST };
  if (tool === 'road') return { ...ROAD_TILE_COST };
  if (tool === 'expand') return { ...EXPANSION_BLOCK_COST };
  if (tool === 'crop') return { ...CROP_PLOT_COST };
  if (tool === 'mine') return { ...MINE_COST };
  if (isUnlockableTool(tool)) {
    const item = STORE_ITEM_MAP.get(tool);
    if (item) {
      return {
        credits: item.buildCost,
        wood: item.buildWood,
        stone: item.buildStone,
      };
    }
  }
  return { credits: 0, wood: 0, stone: 0 };
}

export function isToolUnlocked(
  tool: ToolId,
  unlockedItems: ReadonlySet<UnlockableId>,
): boolean {
  if (!isUnlockableTool(tool)) return true;
  return unlockedItems.has(tool);
}

export interface QuestStats {
  maxStackHeight: number;
  treeCount: number;
  civicCount: number;
  chestsOpened: number;
  discoveredOuterCount: number;
  discoveredSandy: boolean;
  bridgeUnlocked: boolean;
  bridgeCount: number;
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  reward: number;
  target: number;
  measure: (stats: QuestStats) => number;
}

export interface QuestSnapshot {
  id: string;
  title: string;
  description: string;
  reward: number;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
}

const CIVIC_SET = new Set<SpecialBuildingId>([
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
]);

export const QUEST_DEFS: ReadonlyArray<QuestDef> = [
  {
    id: 'stack-5',
    title: 'Build a 5-block tall stack',
    description: 'Stack your own blocks vertically up to level 5.',
    reward: 120,
    target: 5,
    measure: (s) => s.maxStackHeight,
  },
  {
    id: 'trees-5',
    title: 'Place 5 trees',
    description: 'Add 5 Park tiles anywhere across your islands.',
    reward: 80,
    target: 5,
    measure: (s) => s.treeCount,
  },
  {
    id: 'unlock-bridge',
    title: 'Unlock Bridges',
    description: 'Purchase Bridges in the Store to cross the sea.',
    reward: 100,
    target: 1,
    measure: (s) => (s.bridgeUnlocked ? 1 : 0),
  },
  {
    id: 'bridge-sandy',
    title: 'Connect a bridge to Sandy Cove',
    description: 'Build a bridge spanning out to Sandy Cove.',
    reward: 200,
    target: 1,
    measure: (s) => (s.discoveredSandy ? 1 : 0),
  },
  {
    id: 'chests-1',
    title: 'Open 1 Treasure Chest',
    description: 'Click a glowing chest on any discovered island.',
    reward: 150,
    target: 1,
    measure: (s) => s.chestsOpened,
  },
  {
    id: 'civic-4',
    title: 'Place 4 Civic buildings',
    description: 'Build your own Houses, Cafés, Windmills, or halls.',
    reward: 140,
    target: 4,
    measure: (s) => s.civicCount,
  },
  {
    id: 'discover-2',
    title: 'Discover 2 outer islands',
    description: 'Link bridges to two islands beyond Terrace Isle.',
    reward: 250,
    target: 2,
    measure: (s) => s.discoveredOuterCount,
  },
  {
    id: 'chests-3',
    title: 'Open 3 Treasure Chests',
    description: 'Gather golden rewards across the archipelago.',
    reward: 300,
    target: 3,
    measure: (s) => s.chestsOpened,
  },
  {
    id: 'discover-3',
    title: 'Discover all 3 islands',
    description: 'Unite Sandy Cove, Fertile Farm Island & Abandoned Shipyard.',
    reward: 400,
    target: 3,
    measure: (s) => s.discoveredOuterCount,
  },
] as const;

export function computeQuestStats(
  state: IslandState,
  discovered: ReadonlySet<IslandId>,
  claimedChests: ReadonlySet<string>,
  unlockedItems: ReadonlySet<UnlockableId>,
): QuestStats {
  let maxStackHeight = 0;
  let treeCount = 0;
  let civicCount = 0;

  for (const stack of Object.values(state.cells)) {
    let playerStackHeight = 0;
    for (let i = 0; i < stack.length; i++) {
      const entry = stack[i];
      // Preset entries never contribute to quest progress
      if (entry.isPreset) continue;
      playerStackHeight++;
      if (entry.kind === 'tree') {
        treeCount++;
      } else if (entry.kind === 'special' && CIVIC_SET.has(entry.building)) {
        civicCount++;
      }
    }
    if (playerStackHeight > maxStackHeight) {
      maxStackHeight = playerStackHeight;
    }
  }

  let discoveredOuterCount = 0;
  if (discovered.has('sandy')) discoveredOuterCount++;
  if (discovered.has('pine')) discoveredOuterCount++;
  if (discovered.has('cliff')) discoveredOuterCount++;

  return {
    maxStackHeight,
    treeCount,
    civicCount,
    chestsOpened: claimedChests.size,
    discoveredOuterCount,
    discoveredSandy: discovered.has('sandy'),
    bridgeUnlocked: unlockedItems.has('bridge'),
    bridgeCount: state.bridges.length,
  };
}

/**
 * Returns up to 3 active quests (the first 3 unclaimed quests in the list)
 * along with their current progress and completion status.
 */
export function getActiveQuests(
  stats: QuestStats,
  claimedQuests: ReadonlySet<string>,
  limit = 3,
): QuestSnapshot[] {
  const active: QuestSnapshot[] = [];
  for (let i = 0; i < QUEST_DEFS.length && active.length < limit; i++) {
    const q = QUEST_DEFS[i];
    if (claimedQuests.has(q.id)) continue;
    const raw = q.measure(stats);
    const progress = Math.min(q.target, raw);
    active.push({
      id: q.id,
      title: q.title,
      description: q.description,
      reward: q.reward,
      progress,
      target: q.target,
      completed: progress >= q.target,
      claimed: false,
    });
  }
  return active;
}

export function getQuestById(id: string): QuestDef | undefined {
  return QUEST_DEFS.find((q) => q.id === id);
}

export interface TownProgressInfo {
  level: number;
  title: string;
  score: number;
  nextThreshold: number | null;
  progressPct: number;
}

/**
 * Computes Town Level (1 -> 5) from player-placed buildings (excluding presets),
 * unique building types placed, and outer islands connected via bridges.
 */
export function computeTownProgress(
  state: IslandState,
  discovered: ReadonlySet<IslandId>,
): TownProgressInfo {
  let placedCount = 0;
  const uniqueTypes = new Set<string>();

  for (const stack of Object.values(state.cells)) {
    for (let i = 0; i < stack.length; i++) {
      const entry = stack[i];
      if (entry.isPreset) continue;
      placedCount++;
      if (entry.kind === 'tree') {
        uniqueTypes.add('tree');
      } else if (entry.kind === 'road') {
        uniqueTypes.add('road');
      } else if (entry.kind === 'block') {
        uniqueTypes.add(`block:${entry.color}`);
      } else {
        uniqueTypes.add(`special:${entry.building}`);
      }
    }
  }

  let outerDiscovered = 0;
  if (discovered.has('sandy')) outerDiscovered++;
  if (discovered.has('pine')) outerDiscovered++;
  if (discovered.has('cliff')) outerDiscovered++;

  const score = placedCount + uniqueTypes.size * 2 + outerDiscovered * 8;

  let current = TOWN_LEVELS[0];
  for (let i = TOWN_LEVELS.length - 1; i >= 0; i--) {
    if (score >= TOWN_LEVELS[i].threshold) {
      current = TOWN_LEVELS[i];
      break;
    }
  }

  const nextDef = TOWN_LEVELS.find((l) => l.level === current.level + 1) ?? null;
  if (!nextDef) {
    return {
      level: current.level,
      title: current.title,
      score,
      nextThreshold: null,
      progressPct: 100,
    };
  }

  const span = Math.max(1, nextDef.threshold - current.threshold);
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(((score - current.threshold) / span) * 100)),
  );
  return {
    level: current.level,
    title: current.title,
    score,
    nextThreshold: nextDef.threshold,
    progressPct,
  };
}

export interface IslandTreeSummary {
  islandId: IslandId;
  totalTrees: number;
  activeTrees: number;
  overgrown: boolean;
}

export interface ResourceRateSummary {
  woodPerMin: number;
  stonePerMin: number;
  baseWoodPerMin: number;
  baseStonePerMin: number;
  islandBonusPct: number;
  activeTreesTotal: number;
  maxActiveTreesTotal: number;
  mineCount: number;
  overgrownIslands: IslandId[];
  treesByIsland: Record<IslandId, IslandTreeSummary>;
}

/**
 * Computes balanced passive Wood & Stone generation rates per minute:
 * - Base starter income: +1 Wood / 15s (4/m); Stone is produced by Mines (+6/m each)
 * - Each active Tree/Park (soft cap 8 per discovered island): +1 Wood / 20s (3/m)
 *   - Over 8 trees on an island triggers Overgrown (-20% Wood yield on that island)
 * - Each discovered outer island: +15% global Wood & Stone bonus
 */
export function computeResourceRates(
  state: IslandState,
  discovered: ReadonlySet<IslandId>,
): ResourceRateSummary {
  const treeCounts: Record<IslandId, number> = {
    main: 0,
    sandy: 0,
    pine: 0,
    cliff: 0,
  };
  let mineCount = 0;

  for (const [key, stack] of Object.entries(state.cells)) {
    const [col, row] = parseCellKey(key);
    const islId: IslandId = getIslandAtCell(col, row)?.id ?? 'main';
    for (let level = 0; level < stack.length; level++) {
      const entry = stack[level];
      if (entry.kind === 'tree') {
        if (discovered.has(islId)) {
          treeCounts[islId]++;
        }
      } else if (entry.kind === 'special' && entry.building === 'mine') {
        if (discovered.has(islId)) {
          mineCount++;
        }
      }
    }
  }

  let outerDiscovered = 0;
  if (discovered.has('sandy')) outerDiscovered++;
  if (discovered.has('pine')) outerDiscovered++;
  if (discovered.has('cliff')) outerDiscovered++;

  const islandBonusPct = outerDiscovered * 15;
  const globalMult = 1 + outerDiscovered * 0.15;

  const baseWoodPerMin = 60 / 15; // 4.0/m
  const baseStonePerMin = 0; // Stone collection is determined by Mines

  let treeWoodRaw = 0;
  let activeTreesTotal = 0;
  let maxActiveTreesTotal = 0;
  const overgrownIslands: IslandId[] = [];
  const allIds: IslandId[] = ['main', 'sandy', 'pine', 'cliff'];
  const treesByIsland = {} as Record<IslandId, IslandTreeSummary>;

  for (const id of allIds) {
    const total = treeCounts[id];
    const active = Math.min(TREE_SOFT_CAP_PER_ISLAND, total);
    const overgrown = discovered.has(id) && total > TREE_SOFT_CAP_PER_ISLAND;
    if (discovered.has(id)) {
      maxActiveTreesTotal += TREE_SOFT_CAP_PER_ISLAND;
      activeTreesTotal += active;
      let islandWood = active * (60 / 20); // +1 Wood / 20s per active tree
      if (overgrown) {
        islandWood *= 0.8; // -20% wildlife crowding penalty until trimmed
        overgrownIslands.push(id);
      }
      treeWoodRaw += islandWood;
    }
    treesByIsland[id] = {
      islandId: id,
      totalTrees: total,
      activeTrees: active,
      overgrown,
    };
  }

  const woodPerMin = (baseWoodPerMin + treeWoodRaw) * globalMult;
  const stonePerMin = mineCount * STONE_PER_MINE_PER_MIN * globalMult;

  return {
    woodPerMin: Math.round(woodPerMin * 10) / 10,
    stonePerMin: Math.round(stonePerMin * 10) / 10,
    baseWoodPerMin,
    baseStonePerMin,
    islandBonusPct,
    activeTreesTotal,
    maxActiveTreesTotal,
    mineCount,
    overgrownIslands,
    treesByIsland,
  };
}

export const FERTILE_ISLAND_ID: IslandId = 'pine';
export const FERTILE_CROP_MULT = 2.5;
export const BASE_FOOD_PER_CROP_PER_MIN = 3.0;
export const FOOD_PER_RESIDENT_PER_MIN = 0.35;

export interface TownSimulationStats {
  population: number;
  peakPopulation: number;
  housingCap: number;
  waterCap: number;
  powerCap: number;
  healthCap: number;
  educationCap: number;
  sicknessActive: boolean;
  educationTier: number;
  food: number;
  foodPerMin: number;
  foodConsumptionPerMin: number;
  netFoodPerMin: number;
  normalCropCount: number;
  fertileCropCount: number;
  cafeCount: number;
  parkCount: number;
  hospitalCount: number;
  schoolCount: number;
  prestigeMult: number;
  happiness: number; // 0..100
  status: 'thriving' | 'balanced' | 'shortage';
  rentPerMin: number;
  canAttractSettler: boolean;
  shipyardReadyForSettlers: boolean;
  missingNeeds: string[];
  housingRatio: number; // 0..100
  foodRatio: number; // 0..100
  powerRatio: number; // 0..100
  waterRatio: number; // 0..100
  healthRatio: number; // 0..100
  educationRatio: number; // 0..100
}

/**
 * Computes full SimCity-style town needs, happiness, passive food balance,
 * passive rent income, health/sickness alerts, education boosts, and whether
 * Settler Ferries can deliver new residents.
 */
export function computeTownSimulation(
  state: IslandState,
  discovered: ReadonlySet<IslandId>,
  population: number,
  peakPopulation: number,
  food: number,
  shipyardStage: ShipyardStage,
): TownSimulationStats {
  let houseCount = 0;
  let hotelCount = 0;
  let waterTowerCount = 0;
  let windmillCount = 0;
  let solarCount = 0;
  let hospitalCount = 0;
  let schoolCount = 0;
  let normalCropCount = 0;
  let fertileCropCount = 0;
  let cafeCount = 0;
  let parkCount = 0;
  let townHallCount = 0;
  let skyscraperCount = 0;
  let wonderCount = 0;

  for (const [key, stack] of Object.entries(state.cells)) {
    const [col, row] = parseCellKey(key);
    const islId: IslandId = getIslandAtCell(col, row)?.id ?? 'main';
    const onDiscovered = discovered.has(islId);
    for (let i = 0; i < stack.length; i++) {
      const entry = stack[i];
      if (entry.kind === 'tree') {
        parkCount++;
      } else if (entry.kind === 'special') {
        switch (entry.building) {
          case 'house':
            houseCount++;
            break;
          case 'hotel':
            hotelCount++;
            break;
          case 'watertower':
            waterTowerCount++;
            break;
          case 'windmill':
            windmillCount++;
            break;
          case 'solar':
            solarCount++;
            break;
          case 'hospital':
            hospitalCount++;
            break;
          case 'school':
            schoolCount++;
            break;
          case 'crop':
            if (onDiscovered && islId === FERTILE_ISLAND_ID) {
              fertileCropCount++;
            } else {
              normalCropCount++;
            }
            break;
          case 'cafe':
            cafeCount++;
            break;
          case 'townhall':
            townHallCount++;
            break;
          case 'skyscraper':
            skyscraperCount++;
            break;
          case 'eiffel':
          case 'taj':
            wonderCount++;
            break;
        }
      }
    }
  }

  const housingCap = houseCount * 4 + hotelCount * 12;
  const waterCap = waterTowerCount * 20;
  const powerCap = windmillCount * 20 + solarCount * 30;
  const healthCap = hospitalCount * 25;
  const educationCap = schoolCount * 20;
  const foodPerMin =
    (normalCropCount + fertileCropCount * FERTILE_CROP_MULT) *
    BASE_FOOD_PER_CROP_PER_MIN;
  const foodConsumptionPerMin = population * FOOD_PER_RESIDENT_PER_MIN;
  const netFoodPerMin = foodPerMin - foodConsumptionPerMin;

  // Mild Sickness Alert triggers once population exceeds Health coverage (starting at 1+ residents)
  const sicknessActive = population > 0 && healthCap < population;

  // Need coverage ratios (0..100)
  const targetPop = Math.max(1, population + 1);
  const housingRatio =
    housingCap === 0
      ? 0
      : Math.min(100, Math.round((housingCap / Math.max(1, population || 4)) * 100));
  const waterRatio =
    waterCap === 0
      ? 0
      : Math.min(100, Math.round((waterCap / targetPop) * 100));
  const powerRatio =
    powerCap === 0
      ? 0
      : Math.min(100, Math.round((powerCap / targetPop) * 100));
  const healthRatio =
    healthCap === 0
      ? 0
      : Math.min(100, Math.round((healthCap / Math.max(1, population || 1)) * 100));
  const educationRatio =
    educationCap === 0
      ? 0
      : Math.min(100, Math.round((educationCap / Math.max(1, population || 1)) * 100));
  const foodRatio =
    population === 0
      ? food > 0 || foodPerMin > 0
        ? 100
        : 0
      : food <= 0.1
        ? 0
        : foodConsumptionPerMin <= 0.01
          ? 100
          : Math.min(100, Math.round((foodPerMin / foodConsumptionPerMin) * 100));

  // Amenity, education & prestige bonuses
  const requiredCafes = population >= 12 ? Math.floor(population / 12) : 0;
  const amenityBonus = Math.min(18, cafeCount * 6 + Math.min(8, parkCount) * 1.5);
  const cafePenalty =
    cafeCount < requiredCafes ? (requiredCafes - cafeCount) * 12 : 0;
  const educationTier =
    schoolCount === 0
      ? 0
      : Math.min(3, Math.floor(educationCap / 20));
  const educationHappinessBonus = Math.min(20, educationTier * 10);
  const sicknessPenalty = sicknessActive ? 18 : 0;
  const prestigeMult =
    1 +
    townHallCount * 0.25 +
    skyscraperCount * 0.3 +
    wonderCount * 0.6 +
    educationTier * 0.12;
  const prestigeHappiness = Math.min(
    18,
    townHallCount * 6 + skyscraperCount * 5 + wonderCount * 10,
  );

  let happiness = 30;
  if (housingCap >= Math.max(1, population)) happiness += 14;
  if (waterCap >= targetPop) happiness += 14;
  else if (waterCap > 0) happiness += Math.round(14 * (waterCap / targetPop));
  if (powerCap >= targetPop) happiness += 14;
  else if (powerCap > 0) happiness += Math.round(14 * (powerCap / targetPop));
  if (food > 0 || (population === 0 && foodPerMin > 0)) {
    happiness += foodConsumptionPerMin <= foodPerMin ? 14 : 7;
  }
  if (healthCap >= targetPop) happiness += 8;
  happiness = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        happiness +
          amenityBonus +
          prestigeHappiness +
          educationHappinessBonus -
          cafePenalty -
          sicknessPenalty,
      ),
    ),
  );

  const shipyardReadyForSettlers = shipyardStage >= 2;
  const missingNeeds: string[] = [];
  if (!shipyardReadyForSettlers) {
    missingNeeds.push('Repair the Abandoned Shipyard to Stage 2+ so Settler Ferries can dock.');
  }
  if (sicknessActive) {
    missingNeeds.push('Sickness Alert! Build a Hospital (+25 Health) to cure residents and restore full rent.');
  }
  if (housingCap <= population) {
    missingNeeds.push('Build more Houses (+4 pop) or Hotels (+12 pop) for Housing.');
  }
  if (waterCap < population + 1) {
    missingNeeds.push('Need more Water Towers (+20 Water) to attract new settlers.');
  }
  if (powerCap < population + 1) {
    missingNeeds.push('Need more Windmills (+20) or Solar Grids (+30) for Power.');
  }
  if (healthCap < population + 1 && !sicknessActive) {
    missingNeeds.push('Add a Hospital (+25 Health) to protect growing neighborhoods from sickness.');
  }
  if (educationCap < population + 1) {
    missingNeeds.push('Add a School (+20 Education) for +10% Happiness and higher rent.');
  }
  if (food <= 0 && foodPerMin <= 0) {
    missingNeeds.push('Build Crop Plots to grow Food (2.5× faster on Fertile Farm Island!).');
  } else if (population > 0 && netFoodPerMin < 0) {
    missingNeeds.push('Food running low — add more Crop Plots to keep residents fed.');
  }
  if (cafeCount < requiredCafes) {
    missingNeeds.push('Add a Café to keep growing neighborhoods happy (1 per 12 residents).');
  }

  const canAttractSettler =
    shipyardReadyForSettlers &&
    population < housingCap &&
    waterCap >= population + 1 &&
    powerCap >= population + 1 &&
    (food > 0.5 || foodPerMin > foodConsumptionPerMin) &&
    cafeCount >= requiredCafes &&
    happiness >= 48;

  const status: 'thriving' | 'balanced' | 'shortage' =
    sicknessActive ||
    (population > 0 && (waterCap < population || powerCap < population || food <= 0.1))
      ? 'shortage'
      : happiness >= 72 &&
          !sicknessActive &&
          housingCap > population &&
          waterCap >= population &&
          powerCap >= population &&
          (food > 0 || population === 0)
        ? 'thriving'
        : canAttractSettler || (shipyardReadyForSettlers && happiness >= 55)
          ? 'balanced'
          : 'shortage';

  const happinessFactor = 0.45 + (happiness / 100) * 0.85;
  const sicknessRentMult = sicknessActive ? 0.78 : 1;
  const rentPerMin =
    Math.round(population * 1.8 * happinessFactor * prestigeMult * sicknessRentMult * 10) /
    10;

  return {
    population,
    peakPopulation: Math.max(peakPopulation, population),
    housingCap,
    waterCap,
    powerCap,
    healthCap,
    educationCap,
    sicknessActive,
    educationTier,
    food: Math.round(food * 10) / 10,
    foodPerMin: Math.round(foodPerMin * 10) / 10,
    foodConsumptionPerMin: Math.round(foodConsumptionPerMin * 10) / 10,
    netFoodPerMin: Math.round(netFoodPerMin * 10) / 10,
    normalCropCount,
    fertileCropCount,
    cafeCount,
    parkCount,
    hospitalCount,
    schoolCount,
    prestigeMult: Math.round(prestigeMult * 100) / 100,
    happiness,
    status,
    rentPerMin,
    canAttractSettler,
    shipyardReadyForSettlers,
    missingNeeds,
    housingRatio,
    foodRatio,
    powerRatio,
    waterRatio,
    healthRatio,
    educationRatio,
  };
}
