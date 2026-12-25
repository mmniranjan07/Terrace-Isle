import type { BlockColorId } from './constants';
import {
  createEmptyState,
  setStackAt,
  type CellEntry,
  type IslandState,
} from './worldModel';

export type PresetId = 'lighthouse' | 'village';

export interface PresetOption {
  id: PresetId;
  name: string;
  description: string;
}

export const PRESET_OPTIONS: readonly PresetOption[] = [
  {
    id: 'lighthouse',
    name: 'Coastal Lighthouse',
    description: 'Tall beacon tower with keeper cottages & pines',
  },
  {
    id: 'village',
    name: 'Hilltop Village',
    description: 'Tiered pastel houses nestled around gardens',
  },
] as const;

function setStack(
  state: IslandState,
  col: number,
  row: number,
  entries: CellEntry[],
): void {
  setStackAt(state, col, row, entries);
}

const b = (color: BlockColorId): CellEntry => ({ kind: 'block', color });
const tree: CellEntry = { kind: 'tree' };

/**
 * Handcrafted Coastal Lighthouse diorama — inspires immediate exploration
 * with crisp elevation, slate + terracotta roofs, and glowing night windows.
 */
function buildCoastalLighthouse(): IslandState {
  const s = createEmptyState();

  // Tall Coastal Lighthouse beacon tower (6 levels high)
  setStack(s, 3, 3, [
    b('cream'),
    b('cream'),
    b('terracotta'),
    b('cream'),
    b('terracotta'),
    b('cream'),
  ]);

  // Keeper's cottage tucked beside the tower
  setStack(s, 4, 3, [b('cream'), b('blue'), b('blue')]);
  setStack(s, 4, 4, [b('cream'), b('cream')]);
  setStack(s, 3, 4, [b('blue'), b('blue')]);

  // Stone harbor courtyard terraces leading toward the edge
  setStack(s, 5, 4, [b('cream')]);
  setStack(s, 5, 5, [b('cream')]);
  setStack(s, 4, 5, [b('sage')]);
  setStack(s, 3, 5, [b('cream')]);

  // Cozy boathouse on the opposite corner
  setStack(s, 6, 5, [b('blue'), b('blue')]);
  setStack(s, 6, 4, [b('terracotta'), b('cream')]);

  // Coastal trees & garden pockets framing the headland
  setStack(s, 2, 3, [tree]);
  setStack(s, 2, 4, [b('sage'), tree]);
  setStack(s, 3, 2, [tree]);
  setStack(s, 5, 3, [tree]);
  setStack(s, 6, 6, [tree]);
  setStack(s, 4, 6, [b('sage')]);

  return s;
}

/**
 * Handcrafted Hilltop Village diorama — warm Mediterranean terraced roofs
 * stepping up around a quiet central cypress garden.
 */
function buildHilltopVillage(): IslandState {
  const s = createEmptyState();

  // Upper hilltop cluster (levels 3–5)
  setStack(s, 4, 3, [b('cream'), b('terracotta'), b('terracotta'), b('terracotta')]);
  setStack(s, 5, 3, [b('cream'), b('cream'), b('cream'), b('cream'), b('sage')]);
  setStack(s, 5, 4, [b('cream'), b('sage'), b('sage'), b('sage')]);
  setStack(s, 4, 4, [b('terracotta'), b('cream'), b('cream')]);

  // Mid-tier coastal lane homes
  setStack(s, 3, 4, [b('blue'), b('blue'), b('blue')]);
  setStack(s, 3, 5, [b('cream'), b('terracotta')]);
  setStack(s, 6, 4, [b('terracotta'), b('cream'), b('cream')]);
  setStack(s, 6, 5, [b('cream'), b('blue'), b('blue')]);

  // Lower courtyard terraces & gardens
  setStack(s, 4, 5, [b('cream')]);
  setStack(s, 5, 5, [b('sage'), tree]);
  setStack(s, 4, 6, [b('cream'), b('terracotta')]);
  setStack(s, 5, 6, [b('cream')]);

  // Flanking cypress & olive groves
  setStack(s, 3, 3, [tree]);
  setStack(s, 4, 2, [tree]);
  setStack(s, 6, 3, [b('sage'), tree]);
  setStack(s, 7, 4, [tree]);
  setStack(s, 2, 5, [tree]);

  return s;
}

export function createPresetState(preset: PresetId): IslandState {
  if (preset === 'village') return buildHilltopVillage();
  return buildCoastalLighthouse();
}
