/**
 * Spatial layout, seeded random scatter, themes, chest placements, and
 * connectivity rules for the Terrace Isle cozy archipelago world.
 *
 * Grid coordinates are integer (col, row) where the main 10x10 island
 * always occupies [0..9, 0..9] (world center 0, 0). The 3 outer islands are
 * scattered uniquely per seed at a longer distance (5–8+ water tiles away).
 */

import { createSeededRandom } from './constants';

export type IslandId = 'main' | 'sandy' | 'pine' | 'cliff';
export type IslandTheme = 'meadow' | 'sandy' | 'pine' | 'cliff';

export interface ChestDef {
  id: string;
  islandId: Exclude<IslandId, 'main'>;
  col: number;
  row: number;
  reward: number;
}

export type ResourceKind = 'wood' | 'stone';

export interface ResourceNodeDef {
  id: string;
  islandId: Exclude<IslandId, 'main'>;
  col: number;
  row: number;
  kind: ResourceKind;
  amount: number;
}

export interface IslandDef {
  id: IslandId;
  name: string;
  theme: IslandTheme;
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  discoveryBonus: number;
  /** World-space center XZ (computed from cell bounds) */
  centerX: number;
  centerZ: number;
  halfWidth: number;
  halfDepth: number;
  seed: number;
  chests: ReadonlyArray<ChestDef>;
  resourceNodes: ReadonlyArray<ResourceNodeDef>;
}

const OUTER_DISCOVERY_BONUS = 500;
const RESOURCE_NODE_AMOUNT = 8;
const CHEST_REWARD_TIERS = [100, 125, 150, 175, 200, 225, 250] as const;

export const ARCHIPELAGO_BOUNDS = {
  minCol: -22,
  maxCol: 31,
  minRow: -22,
  maxRow: 31,
};

function makeIslandDef(
  id: IslandId,
  name: string,
  theme: IslandTheme,
  minCol: number,
  maxCol: number,
  minRow: number,
  maxRow: number,
  discoveryBonus: number,
  seed: number,
  chests: ReadonlyArray<ChestDef>,
  resourceNodes: ReadonlyArray<ResourceNodeDef> = [],
): IslandDef {
  // cellToWorldXZ(c, r) = (-4.5 + c, -4.5 + r)
  const centerX = -4.5 + (minCol + maxCol) / 2;
  const centerZ = -4.5 + (minRow + maxRow) / 2;
  const halfWidth = (maxCol - minCol + 1) / 2;
  const halfDepth = (maxRow - minRow + 1) / 2;
  return {
    id,
    name,
    theme,
    minCol,
    maxCol,
    minRow,
    maxRow,
    discoveryBonus,
    centerX,
    centerZ,
    halfWidth,
    halfDepth,
    seed,
    chests,
    resourceNodes,
  };
}

function rectsHaveGap(
  a: { minCol: number; maxCol: number; minRow: number; maxRow: number },
  b: { minCol: number; maxCol: number; minRow: number; maxRow: number },
  gap: number,
): boolean {
  return (
    a.maxCol + gap < b.minCol ||
    b.maxCol + gap < a.minCol ||
    a.maxRow + gap < b.minRow ||
    b.maxRow + gap < a.minRow
  );
}

function generateOuterIslandsForSeed(seed: number): IslandDef[] {
  const rand = createSeededRandom(seed);
  const mainRect = { minCol: 0, maxCol: 9, minRow: 0, maxRow: 9 };

  // Rotate the 3 sectors randomly around the main island so every player gets a unique scatter
  const baseAngle = rand() * Math.PI * 2;
  const specs: Array<{
    id: Exclude<IslandId, 'main'>;
    name: string;
    theme: Exclude<IslandTheme, 'meadow'>;
    sectorOffset: number;
    islandSeed: number;
  }> = [
    {
      id: 'sandy',
      name: 'Sandy Cove',
      theme: 'sandy',
      sectorOffset: 0,
      islandSeed: Math.floor(rand() * 90000) + 1000,
    },
    {
      id: 'pine',
      name: 'Fertile Farm Island',
      theme: 'pine',
      sectorOffset: (Math.PI * 2) / 3,
      islandSeed: Math.floor(rand() * 90000) + 1000,
    },
    {
      id: 'cliff',
      name: 'Abandoned Shipyard',
      theme: 'cliff',
      sectorOffset: (Math.PI * 4) / 3,
      islandSeed: Math.floor(rand() * 90000) + 1000,
    },
  ];

  const placed: IslandDef[] = [];

  for (const spec of specs) {
    const width = 4 + Math.floor(rand() * 2); // 4 or 5 tiles
    const depth = 4 + Math.floor(rand() * 2); // 4 or 5 tiles

    let chosenMinCol = 15;
    let chosenMinRow = 2;

    for (let attempt = 0; attempt < 40; attempt++) {
      const jitter = (rand() - 0.5) * 0.92; // ±26° sector scatter
      const angle = baseAngle + spec.sectorOffset + jitter;
      // Longer water distance: center ~15.5–19.5 units away (giving ~6–10 water tiles gap!)
      const dist = 15.2 + rand() * 4.4;
      const worldX = Math.cos(angle) * dist;
      const worldZ = Math.sin(angle) * dist;

      const minCol = Math.round(worldX + 4.5 - (width - 1) / 2);
      const minRow = Math.round(worldZ + 4.5 - (depth - 1) / 2);
      const rect = {
        minCol,
        maxCol: minCol + width - 1,
        minRow,
        maxRow: minRow + depth - 1,
      };

      // Guarantee generous sea separation from the main island (>= 5 water tiles)
      // and from other outer islands (>= 5 water tiles)
      const clearMain = rectsHaveGap(rect, mainRect, 5);
      const clearOthers = placed.every((p) => rectsHaveGap(rect, p, 5));
      if (clearMain && clearOthers) {
        chosenMinCol = minCol;
        chosenMinRow = minRow;
        break;
      }
    }

    const maxCol = chosenMinCol + width - 1;
    const maxRow = chosenMinRow + depth - 1;

    // Place 2 glowing treasure chests tucked inside distinct tiles (100–250 Credits each)
    const chestCount = 2;
    const chests: ChestDef[] = [];
    const usedCoords = new Set<string>();
    for (let i = 0; i < chestCount; i++) {
      let cc = chosenMinCol + 1;
      let cr = chosenMinRow + 1;
      for (let t = 0; t < 20; t++) {
        const candC = chosenMinCol + 1 + Math.floor(rand() * Math.max(1, width - 2));
        const candR = chosenMinRow + 1 + Math.floor(rand() * Math.max(1, depth - 2));
        const k = `${candC},${candR}`;
        if (!usedCoords.has(k)) {
          usedCoords.add(k);
          cc = candC;
          cr = candR;
          break;
        }
      }
      // Guarantee distinct chest positions even on 4x4 interiors
      if (i === 1 && usedCoords.size === 1) {
        cc = Math.min(maxCol - 1, cc + 1);
        cr = Math.min(maxRow - 1, cr + (cc === chests[0]?.col ? 1 : 0));
      }
      const reward =
        CHEST_REWARD_TIERS[Math.floor(rand() * CHEST_REWARD_TIERS.length)];
      chests.push({
        id: `${spec.id}-${i + 1}`,
        islandId: spec.id,
        col: cc,
        row: cr,
        reward,
      });
    }

    // Place 2 collectible Wood/Stone resource nodes on distinct outer island tiles
    const resourceNodes: ResourceNodeDef[] = [];
    const nodeKinds: ResourceKind[] =
      spec.id === 'pine'
        ? ['wood', 'wood']
        : spec.id === 'cliff'
          ? ['stone', 'wood']
          : ['wood', 'stone'];

    for (let i = 0; i < nodeKinds.length; i++) {
      let nc = chosenMinCol;
      let nr = chosenMinRow;
      let picked = false;
      for (let t = 0; t < 32; t++) {
        const candC = chosenMinCol + Math.floor(rand() * width);
        const candR = chosenMinRow + Math.floor(rand() * depth);
        const k = `${candC},${candR}`;
        if (!usedCoords.has(k)) {
          usedCoords.add(k);
          nc = candC;
          nr = candR;
          picked = true;
          break;
        }
      }
      if (!picked) {
        for (let r = chosenMinRow; r <= maxRow && !picked; r++) {
          for (let c = chosenMinCol; c <= maxCol && !picked; c++) {
            const k = `${c},${r}`;
            if (!usedCoords.has(k)) {
              usedCoords.add(k);
              nc = c;
              nr = r;
              picked = true;
            }
          }
        }
      }
      resourceNodes.push({
        id: `${spec.id}-res-${i + 1}`,
        islandId: spec.id,
        col: nc,
        row: nr,
        kind: nodeKinds[i],
        amount: RESOURCE_NODE_AMOUNT,
      });
    }

    placed.push(
      makeIslandDef(
        spec.id,
        spec.name,
        spec.theme,
        chosenMinCol,
        maxCol,
        chosenMinRow,
        maxRow,
        OUTER_DISCOVERY_BONUS,
        spec.islandSeed,
        chests,
        resourceNodes,
      ),
    );
  }

  return placed;
}

export function createRandomArchipelagoSeed(): number {
  return Math.floor(Math.random() * 900_000_000) + 1000;
}

export const ARCHIPELAGO_ISLANDS: IslandDef[] = [];
export const OUTER_ISLANDS: IslandDef[] = [];
export const ALL_CHESTS: ChestDef[] = [];
export const ALL_RESOURCE_NODES: ResourceNodeDef[] = [];

let activeSeed = 42077;

export function getArchipelagoSeed(): number {
  return activeSeed;
}

/**
 * Generates and activates the archipelago island layout for the given seed.
 * Must be called before constructing the water shader, outer islands, and chests.
 */
const expandedCells = new Map<string, IslandId>();

export function setExpandedCells(expansions?: Record<string, IslandId>): void {
  expandedCells.clear();
  if (!expansions) return;
  for (const [key, islandId] of Object.entries(expansions)) {
    expandedCells.set(key, islandId);
  }
}

export function getExpandedCellsSnapshot(): Record<string, IslandId> {
  const out: Record<string, IslandId> = {};
  for (const [key, islandId] of expandedCells.entries()) {
    out[key] = islandId;
  }
  return out;
}

export function applyArchipelagoSeed(seed: number): void {
  activeSeed = Math.floor(Math.abs(seed)) || 42077;
  expandedCells.clear();
  const main = makeIslandDef('main', 'Terrace Isle', 'meadow', 0, 9, 0, 9, 0, 1337, [], []);
  const outers = generateOuterIslandsForSeed(activeSeed);

  ARCHIPELAGO_ISLANDS.length = 0;
  ARCHIPELAGO_ISLANDS.push(main, ...outers);

  OUTER_ISLANDS.length = 0;
  OUTER_ISLANDS.push(...outers);

  ALL_CHESTS.length = 0;
  ALL_RESOURCE_NODES.length = 0;
  for (const isl of outers) {
    ALL_CHESTS.push(...isl.chests);
    ALL_RESOURCE_NODES.push(...isl.resourceNodes);
  }

  // Fit bounds snugly around all generated islands with a generous water border
  let minCol = main.minCol;
  let maxCol = main.maxCol;
  let minRow = main.minRow;
  let maxRow = main.maxRow;
  for (const isl of outers) {
    minCol = Math.min(minCol, isl.minCol);
    maxCol = Math.max(maxCol, isl.maxCol);
    minRow = Math.min(minRow, isl.minRow);
    maxRow = Math.max(maxRow, isl.maxRow);
  }
  ARCHIPELAGO_BOUNDS.minCol = minCol - 3;
  ARCHIPELAGO_BOUNDS.maxCol = maxCol + 3;
  ARCHIPELAGO_BOUNDS.minRow = minRow - 3;
  ARCHIPELAGO_BOUNDS.maxRow = maxRow + 3;
}

// Initialize a valid default layout immediately at module load
applyArchipelagoSeed(activeSeed);

export function getIslandById(id: IslandId): IslandDef {
  return ARCHIPELAGO_ISLANDS.find((i) => i.id === id) ?? ARCHIPELAGO_ISLANDS[0];
}

export function getIslandAtCell(col: number, row: number): IslandDef | null {
  for (let i = 0; i < ARCHIPELAGO_ISLANDS.length; i++) {
    const isl = ARCHIPELAGO_ISLANDS[i];
    if (
      col >= isl.minCol &&
      col <= isl.maxCol &&
      row >= isl.minRow &&
      row <= isl.maxRow
    ) {
      return isl;
    }
  }
  const expandedId = expandedCells.get(`${col},${row}`);
  if (expandedId) {
    return getIslandById(expandedId);
  }
  return null;
}

export function isBaseLandCell(col: number, row: number): boolean {
  for (let i = 0; i < ARCHIPELAGO_ISLANDS.length; i++) {
    const isl = ARCHIPELAGO_ISLANDS[i];
    if (
      col >= isl.minCol &&
      col <= isl.maxCol &&
      row >= isl.minRow &&
      row <= isl.maxRow
    ) {
      return true;
    }
  }
  return false;
}

export function isLandCell(col: number, row: number): boolean {
  return getIslandAtCell(col, row) !== null;
}

export function isInArchipelagoBounds(col: number, row: number): boolean {
  return (
    col >= ARCHIPELAGO_BOUNDS.minCol &&
    col <= ARCHIPELAGO_BOUNDS.maxCol &&
    row >= ARCHIPELAGO_BOUNDS.minRow &&
    row <= ARCHIPELAGO_BOUNDS.maxRow
  );
}

export function isWaterCell(col: number, row: number): boolean {
  return isInArchipelagoBounds(col, row) && !isLandCell(col, row);
}

export function getChestAtCell(col: number, row: number): ChestDef | null {
  for (let i = 0; i < ALL_CHESTS.length; i++) {
    const c = ALL_CHESTS[i];
    if (c.col === col && c.row === row) return c;
  }
  return null;
}

export function getResourceNodeAtCell(col: number, row: number): ResourceNodeDef | null {
  for (let i = 0; i < ALL_RESOURCE_NODES.length; i++) {
    const n = ALL_RESOURCE_NODES[i];
    if (n.col === col && n.row === row) return n;
  }
  return null;
}

/**
 * BFS flood-fill from the main island across placed bridge tiles (and any
 * already-reached islands). Returns the full set of island IDs connected
 * to the main island right now.
 */
export function findConnectedIslands(bridges: ReadonlySet<string>): Set<IslandId> {
  const discovered = new Set<IslandId>(['main']);
  const visitedCells = new Set<string>();
  const queue: Array<[number, number]> = [];

  const main = ARCHIPELAGO_ISLANDS[0];
  for (let col = main.minCol; col <= main.maxCol; col++) {
    for (let row = main.minRow; row <= main.maxRow; row++) {
      if (
        col === main.minCol ||
        col === main.maxCol ||
        row === main.minRow ||
        row === main.maxRow
      ) {
        const key = `${col},${row}`;
        visitedCells.add(key);
        queue.push([col, row]);
      }
    }
  }

  const dirs: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let head = 0;
  while (head < queue.length) {
    const [col, row] = queue[head++];
    for (let i = 0; i < dirs.length; i++) {
      const nc = col + dirs[i][0];
      const nr = row + dirs[i][1];
      const nkey = `${nc},${nr}`;
      if (visitedCells.has(nkey)) continue;

      const isl = getIslandAtCell(nc, nr);
      if (isl) {
        if (!discovered.has(isl.id)) {
          discovered.add(isl.id);
          for (let ic = isl.minCol; ic <= isl.maxCol; ic++) {
            for (let ir = isl.minRow; ir <= isl.maxRow; ir++) {
              const ik = `${ic},${ir}`;
              if (!visitedCells.has(ik)) {
                visitedCells.add(ik);
                queue.push([ic, ir]);
              }
            }
          }
        }
        continue;
      }

      if (bridges.has(nkey)) {
        visitedCells.add(nkey);
        queue.push([nc, nr]);
      }
    }
  }

  return discovered;
}

/**
 * Returns true if placing a bridge at water cell (col, row) connects orthogonally
 * to either a discovered island edge OR an existing bridge cell that is itself
 * connected back to a discovered island (never floating or starting from a locked island).
 */
export function isBridgeConnected(
  col: number,
  row: number,
  bridges: ReadonlySet<string>,
  discovered: ReadonlySet<IslandId>,
): boolean {
  const dirs: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  const queue: Array<[number, number]> = [];
  const visited = new Set<string>();

  for (let i = 0; i < dirs.length; i++) {
    const nc = col + dirs[i][0];
    const nr = row + dirs[i][1];
    const isl = getIslandAtCell(nc, nr);
    if (isl) {
      if (discovered.has(isl.id)) return true;
      continue;
    }
    const nkey = `${nc},${nr}`;
    if (bridges.has(nkey) && !visited.has(nkey)) {
      visited.add(nkey);
      queue.push([nc, nr]);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const [bc, br] = queue[head++];
    for (let i = 0; i < dirs.length; i++) {
      const nc = bc + dirs[i][0];
      const nr = br + dirs[i][1];
      const isl = getIslandAtCell(nc, nr);
      if (isl) {
        if (discovered.has(isl.id)) return true;
        continue;
      }
      const nkey = `${nc},${nr}`;
      if (bridges.has(nkey) && !visited.has(nkey)) {
        visited.add(nkey);
        queue.push([nc, nr]);
      }
    }
  }

  return false;
}

