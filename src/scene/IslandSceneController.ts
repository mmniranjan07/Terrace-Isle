import * as THREE from 'three';
import { buildAmbientLife } from './ambientLife';
import {
  applyArchipelagoSeed,
  createRandomArchipelagoSeed,
  findConnectedIslands,
  getIslandAtCell,
  getIslandById,
  isBridgeConnected,
  isInArchipelagoBounds,
  isLandCell,
  isWaterCell,
  OUTER_ISLANDS,
  setExpandedCells,
  type IslandId,
  type IslandTheme,
} from './archipelago';
import { buildAtmosphere, type TimeOfDay } from './atmosphere';
import { CozyAudio } from './audio';
import { BRIDGE_DECK_Y, BridgeLibrary } from './bridges';
import { BuildingAssetLibrary } from './buildingMeshes';
import { ChestManager } from './chests';
import {
  BLOCK_COLOR_HEX,
  BUILDING,
  CAMERA_CONFIG,
  DEFAULT_SPECIAL_COLORS,
  GRID,
  PALETTE,
  SPECIAL_HEIGHTS,
  type BlockColorId,
  type GameMode,
  type SpecialBuildingId,
  type ToolId,
} from './constants';
import { buildHoverPreview, type HoverTarget } from './hoverPreview';
import {
  buildIsland,
  buildOuterIsland,
  ExpansionTileLibrary,
  getIslandFloorHex,
  type OuterIslandAssembly,
} from './island';
import { compassDirection, OceanPoiManager, type SailArea } from './oceanPois';
import { createPresetState, type PresetId } from './presets';
import {
  BRIDGE_TILE_COST,
  computeQuestStats,
  computeResourceRates,
  computeTownProgress,
  computeTownSimulation,
  EXPANSION_BLOCK_COST,
  FERTILE_ISLAND_ID,
  getActiveQuests,
  getQuestById,
  getRequiredBlueprint,
  getShipDef,
  getStoreItem,
  getToolPlacementCost,
  grantsFreeCharge,
  isToolUnlocked,
  isUnlockableTool,
  SHIPYARD_STAGES,
  STARTING_CREDITS,
  STARTING_STONE,
  STARTING_WOOD,
  TOWN_LEVELS,
  type BlueprintId,
  type QuestSnapshot,
  type ResourceCost,
  type ResourceRateSummary,
  type ShipId,
  type ShipyardStage,
  type TownSimulationStats,
  type UnlockableId,
} from './progression';
import { ResourceNodeManager } from './resourceNodes';
import { HarborTrafficManager, ShipController } from './ships';
import { ShipyardAssembly } from './shipyard';
import { SpecialBuildingLibrary } from './specialBuildings';
import { createProceduralTextures } from './textures';
import { TownsfolkSystem } from './townsfolk';
import { buildWater } from './water';
import {
  WeatherController,
  type WeatherKind,
} from './weather';
import {
  canPlaceAt,
  cellKey,
  cellToWorldXZ,
  countAllEntries,
  createDefaultProgress,
  createEmptyState,
  deleteSaveSlot,
  ensureStack,
  exportSaveJson,
  getEntryHeight,
  getLevelBottomY,
  getStack,
  getStackTopY,
  HistoryManager,
  inGridBounds,
  listSaveSlots,
  loadModeSave,
  parseAndValidateImportedSave,
  parseCellKey,
  saveModeState,
  setStackAt,
  type ArchipelagoProgress,
  type IslandState,
  type SaveSlotIndex,
  type SaveSlotSummary,
} from './worldModel';

export interface SalvageEvent {
  poiId: string;
  name: string;
  description: string;
  credits: number;
  wood: number;
  stone: number;
  blueprint?: BlueprintId;
  blueprintNeedsClipper?: boolean;
  blueprintNeedsTier?: 2 | 3;
  blockedByTier?: 2 | 3;
}

export interface IslandFocusInfo {
  id: IslandId;
  name: string;
  shortName: string;
  theme: IslandTheme;
  discovered: boolean;
}

export interface MainObjectiveStep {
  id: string;
  label: string;
  detail: string;
  done: boolean;
}

export interface SceneHudState {
  mode: GameMode;
  saveSlot: SaveSlotIndex;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  weatherLabel: string;
  weatherShortNote: string;
  weatherCropMultiplier: number;
  muted: boolean;
  ambientEnabled: boolean;
  musicEnabled: boolean;
  weatherAudioEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  hasBlocks: boolean;
  blockCount: number;
  rotationDeg: number;
  activeColor: BlockColorId;
  credits: number;
  wood: number;
  stone: number;
  food: number;
  population: number;
  peakPopulation: number;
  townSim: TownSimulationStats;
  clipperOwned: boolean;
  townLevel: number;
  townLevelTitle: string;
  townScore: number;
  townNextThreshold: number | null;
  townProgressPct: number;
  shipyardStage: ShipyardStage;
  shipyardDiscovered: boolean;
  ownedShips: ShipId[];
  activeShip: ShipId | null;
  sailMode: boolean;
  sailArea: SailArea;
  hasSeaChart: boolean;
  revealedPoiCount: number;
  salvagedPoiCount: number;
  salvagedPois: string[];
  totalPoiCount: number;
  mainPoiCount: number;
  mainPoiRevealedCount: number;
  outerPoiCount: number;
  outerPoiRevealedCount: number;
  salvagedBlueprints: BlueprintId[];
  unseenInventoryCount: number;
  blueprintHints: Record<BlueprintId, string>;
  nearestPoiName: string | null;
  nearestPoiDist: number | null;
  discoveredCount: number;
  totalOuterCount: number;
  islands: IslandFocusInfo[];
  focusedIsland: IslandId | null;
  showcasePreset: PresetId | null;
  unlockedItems: UnlockableId[];
  freeCharges: Partial<Record<UnlockableId, number>>;
  placedCounts: Partial<Record<UnlockableId, number>>;
  resourceRates: ResourceRateSummary;
  activeQuests: QuestSnapshot[];
  readyQuestCount: number;
  mainObjectives: MainObjectiveStep[];
}

export type SceneToastEvent =
  | { kind: 'discovered'; islandName: string; bonus: number }
  | { kind: 'treasure'; reward: number }
  | { kind: 'questReady'; title: string; reward: number }
  | { kind: 'unlocked'; itemName: string }
  | { kind: 'insufficientCredits'; itemName: string; cost: number }
  | {
      kind: 'insufficientResources';
      itemName: string;
      missing?: Array<'credits' | 'wood' | 'stone'>;
      cost?: ResourceCost;
    }
  | {
      kind: 'levelUp';
      level: number;
      title: string;
      credits: number;
      wood: number;
      stone: number;
    }
  | { kind: 'shipyardStage'; stage: 1 | 2 | 3; title: string }
  | { kind: 'resourceCollected'; resource: 'wood' | 'stone'; amount: number }
  | { kind: 'shipBuilt'; shipName: string }
  | { kind: 'poiRevealed'; poiName: string }
  | { kind: 'blueprintRequired'; itemName: string }
  | { kind: 'seaChartFound' }
  | { kind: 'settlerArrived'; count: number; population: number }
  | { kind: 'fertileCropPlaced' }
  | { kind: 'clipperRequired' }
  | { kind: 'foundationRequired'; itemName: string };

function isBlockColorTool(tool: ToolId | null): tool is BlockColorId {
  return (
    tool === 'terracotta' ||
    tool === 'cream' ||
    tool === 'sage' ||
    tool === 'blue'
  );
}

function isSpecialTool(tool: ToolId | null): tool is SpecialBuildingId {
  return (
    tool !== null &&
    tool !== 'tree' &&
    tool !== 'road' &&
    tool !== 'expand' &&
    tool !== 'bridge' &&
    tool !== 'delete' &&
    !isBlockColorTool(tool)
  );
}

interface ActivePopAnim {
  obj: THREE.Object3D;
  age: number;
  duration: number;
}

interface ExitPopAnim {
  obj: THREE.Object3D;
  age: number;
  duration: number;
  baseY: number;
}

interface DustPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
  active: boolean;
}

interface ConfettiPiece {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  age: number;
  life: number;
  active: boolean;
}

interface PickAction {
  kind:
    | 'place'
    | 'delete'
    | 'expand'
    | 'bridge'
    | 'deleteBridge'
    | 'chest'
    | 'resource'
    | 'shipyard';
  col: number;
  row: number;
  level: number;
  bottomY: number;
  height: number;
  chestId?: string;
  nodeId?: string;
}

// Module-scope reusable scratch objects (zero per-frame allocations)
const _ndc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();
const _target = new THREE.Vector3(0, 0.5, -1.2);
const _gridPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -GRID.tileTopY);
const _waterPlane = new THREE.Plane(
  new THREE.Vector3(0, 1, 0),
  -(BRIDGE_DECK_Y - 0.04),
);
const _worldNormal = new THREE.Vector3();
const _normalMatrix = new THREE.Matrix3();
const _puffColor = new THREE.Color();
const _creamMix = new THREE.Color('#fbf6ee');
const _shipyardProj = new THREE.Vector3();
const _shipyardCenter = new THREE.Vector3();
const _launchPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3(0, 0.5, -1.2);
const _islandHomeTarget = new THREE.Vector3(0, 0.5, -1.2);
const _sailWaterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
const CONFETTI_COLORS = ['#ffd463', '#f4b544', '#fff0c2', '#e08963', '#f6c86b'];

/** Classic easeOutBack curve for snappy spring/bounce placement juice */
function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * Isolated Three.js scene controller for the Terrace Isle cozy archipelago:
 * - Main 10x10 island + 3 themed outer islands (Sandy Cove, Pine Outcrop, Cliffside Terrace)
 * - Auto-connecting wooden/stone Bridge tool with BFS island discovery & mist reveal
 * - Glowing treasure chests on outer islands with lid-flip animation & golden confetti
 * - Full building, stacking, rotation, auto-styling, Undo/Redo, audio, Day/Sunset/Night,
 *   Photo Mode, Starter Presets, and localStorage persistence.
 */
export class IslandSceneController {
  private readonly container: HTMLElement;
  private readonly onHudChange: (hud: SceneHudState) => void;
  private readonly onToast?: (event: SceneToastEvent) => void;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver;

  private readonly atmosphere: ReturnType<typeof buildAtmosphere>;
  private readonly textures: ReturnType<typeof createProceduralTextures>;
  private readonly island: ReturnType<typeof buildIsland>;
  private readonly outerIslands: OuterIslandAssembly[] = [];
  private water: ReturnType<typeof buildWater>;
  private readonly ambientLife: ReturnType<typeof buildAmbientLife>;
  private readonly hoverPreview: ReturnType<typeof buildHoverPreview>;
  private readonly assets: BuildingAssetLibrary;
  private readonly specialAssets: SpecialBuildingLibrary;
  private readonly bridgeLib: BridgeLibrary;
  private readonly expansionLib: ExpansionTileLibrary;
  private chestManager: ChestManager;
  private resourceNodes: ResourceNodeManager;
  private shipyard: ShipyardAssembly;
  private oceanPois: OceanPoiManager;
  private readonly shipController = new ShipController();
  private readonly harborTraffic: HarborTrafficManager;
  private readonly showcaseRoot = new THREE.Group();
  private showcasePreset: PresetId | null = null;
  private readonly audio = new CozyAudio();

  // World state, archipelago discovery, progression & history
  private mode: GameMode = 'campaign';
  private manualTimeOfDay: TimeOfDay = 'day';
  private lastEmittedTimeOfDay: TimeOfDay = 'day';
  private state: IslandState = createEmptyState();
  private archipelagoSeed = 42077;
  private discovered = new Set<IslandId>(['main']);
  private claimedChests = new Set<string>();
  private unlockedItems = new Set<UnlockableId>();
  private freeCharges: Partial<Record<UnlockableId, number>> = {};
  private rewardedSlots = new Set<string>();
  private claimedQuests = new Set<string>();
  private notifiedQuests = new Set<string>();
  private credits = STARTING_CREDITS;
  private wood = STARTING_WOOD;
  private stone = STARTING_STONE;
  private food = 12;
  private population = 0;
  private peakPopulation = 0;
  private townLevel = 1;
  private shipyardStage: ShipyardStage = 0;
  private ownedShips = new Set<ShipId>();
  private activeShip: ShipId | null = null;
  private revealedPois = new Set<string>();
  private salvagedPois = new Set<string>();
  private salvagedBlueprints = new Set<BlueprintId>();
  private hasSeaChart = false;
  private savedMainWreckPos: { x: number; z: number } | null = null;
  private seenInventoryKeys = new Set<string>();
  private sailMode = false;
  private sailArea: SailArea = 'main';
  private lastNotifiedPoiId: string | null = null;
  private nearestHudTimer = 0;
  private woodTickTimer = 0;
  private stoneTickTimer = 0;
  private foodTickTimer = 0;
  private rentTickTimer = 0;
  private settlerTimer = 8;
  private lastClipperToastAt = 0;
  private settlerFerryGroup: THREE.Group | null = null;
  private settlerFerryPhase: 'idle' | 'approaching' | 'docked' | 'departing' = 'idle';
  private settlerFerryT = 0;
  private settlerFerryOrigin = new THREE.Vector3();
  private settlerFerryDock = new THREE.Vector3();
  private settlerFerryBatch = 1;
  private shipyardBadgeEl: HTMLElement | null = null;
  private blockedHintEl: HTMLElement | null = null;
  private blockedReason: string | null = null;
  private blockedWorldPos = new THREE.Vector3();
  private readonly activeSlotByMode: Record<GameMode, SaveSlotIndex> = {
    campaign: 0,
    creative: 0,
  };
  private get saveSlot(): SaveSlotIndex {
    return this.activeSlotByMode[this.mode];
  }
  private set saveSlot(slot: SaveSlotIndex) {
    this.activeSlotByMode[this.mode] = slot;
  }
  private weather: WeatherController;
  private townsfolk: TownsfolkSystem;
  private lastTownsfolkKey = '';
  private worldRevision = 0;
  private lastRainIntensity = 0;
  private onShipyardClick: (() => void) | null = null;
  private onSalvageEvent: ((ev: SalvageEvent) => void) | null = null;
  private readonly histories: Record<GameMode, HistoryManager> = {
    campaign: new HistoryManager(100),
    creative: new HistoryManager(100),
  };
  private get history(): HistoryManager {
    return this.histories[this.mode];
  }
  private readonly cameraStateByMode: Record<
    GameMode,
    {
      azimuth: number;
      polar: number;
      frustum: number;
      panX: number;
      panZ: number;
      focusedIsland: IslandId | null;
    }
  > = {
    campaign: {
      azimuth: CAMERA_CONFIG.initialAzimuth,
      polar: CAMERA_CONFIG.initialPolar,
      frustum: CAMERA_CONFIG.initialFrustum,
      panX: _islandHomeTarget.x,
      panZ: _islandHomeTarget.z,
      focusedIsland: 'main',
    },
    creative: {
      azimuth: CAMERA_CONFIG.initialAzimuth,
      polar: CAMERA_CONFIG.initialPolar,
      frustum: CAMERA_CONFIG.initialFrustum,
      panX: _islandHomeTarget.x,
      panZ: _islandHomeTarget.z,
      focusedIsland: 'main',
    },
  };
  private tool: ToolId | null = 'terracotta';
  private activeColor: BlockColorId = 'terracotta';
  private rotationQuarter = 0; // 0..3 -> 0°, 90°, 180°, 270°
  private shiftHeld = false;
  private photoMode = false;
  private inputPaused = false;

  // Dynamic building & bridge meshes keyed by "col,row"
  private readonly expansionsRoot = new THREE.Group();
  private readonly buildingsRoot = new THREE.Group();
  private readonly bridgesRoot = new THREE.Group();
  private readonly exitRoot = new THREE.Group();
  private readonly proxiesRoot = new THREE.Group();
  private readonly bridgeProxiesRoot = new THREE.Group();
  private readonly columnGroups = new Map<string, THREE.Group>();
  private readonly bridgeGroups = new Map<string, THREE.Group>();
  private readonly swayTargets: THREE.Object3D[] = [];
  private readonly spinTargets: THREE.Object3D[] = [];
  private readonly proxyMeshes: THREE.Mesh[] = [];
  private readonly bridgeProxies: THREE.Mesh[] = [];
  private readonly proxyGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly proxyMat = new THREE.MeshBasicMaterial({ visible: false });

  // Tactile animations, pastel dust puffs & golden treasure confetti pool
  private readonly popAnims: ActivePopAnim[] = [];
  private readonly exitAnims: ExitPopAnim[] = [];
  private readonly dustGroup = new THREE.Group();
  private readonly dustGeo = new THREE.DodecahedronGeometry(0.115, 0);
  private readonly dustPool: DustPuff[] = [];
  private readonly confettiGroup = new THREE.Group();
  private readonly confettiGeo = new THREE.PlaneGeometry(0.14, 0.085);
  private readonly confettiPool: ConfettiPiece[] = [];

  // Camera orbit & zoom state (smoothly exponentially damped)
  private currentAzimuth: number = CAMERA_CONFIG.initialAzimuth;
  private targetAzimuth: number = CAMERA_CONFIG.initialAzimuth;
  private currentPolar: number = CAMERA_CONFIG.initialPolar;
  private targetPolar: number = CAMERA_CONFIG.initialPolar;
  private orbitMode = false;
  private currentFrustum: number = CAMERA_CONFIG.initialFrustum;
  private targetFrustum: number = CAMERA_CONFIG.initialFrustum;
  private panTargetX: number = _islandHomeTarget.x;
  private panTargetZ: number = _islandHomeTarget.z;
  private focusedIsland: IslandId | null = 'main';
  private appliedFrustum = -1;
  private aspect = 1;

  // Input state
  private readonly heldKeys = new Set<string>();
  private isRightDown = false;
  private rightMovedBeyondClick = false;
  private rightDownX = 0;
  private rightDownY = 0;
  private isPanning = false;
  private lastDragX = 0;
  private lastDragY = 0;

  private isLeftDown = false;
  private leftDownX = 0;
  private leftDownY = 0;

  private pointerInside = false;
  private lastPointerEvent: PointerEvent | null = null;
  private needsHoverRaycast = false;
  private currentPick: PickAction | null = null;

  // Animation loop state
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private elapsedSeconds = 0;

  constructor(
    container: HTMLElement,
    onHudChange: (hud: SceneHudState) => void,
    onToast?: (event: SceneToastEvent) => void,
  ) {
    this.container = container;
    this.onHudChange = onHudChange;
    this.onToast = onToast;
    this.harborTraffic = new HarborTrafficManager(this.shipController);
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.aspect = width / height;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.camera = new THREE.OrthographicCamera(
      (-this.currentFrustum * this.aspect) / 2,
      (this.currentFrustum * this.aspect) / 2,
      this.currentFrustum / 2,
      -this.currentFrustum / 2,
      0.5,
      260,
    );
    this.updateCameraTransform();

    // Load persisted archipelago save BEFORE creating outer islands, water SDF & chests
    // so each player's unique scattered layout stays aligned across reloads.
    const saved = loadModeSave(this.mode);
    if (saved) {
      this.archipelagoSeed = saved.progress.archipelagoSeed;
      applyArchipelagoSeed(this.archipelagoSeed);
      this.state = saved.state;
      setExpandedCells(this.state.expansions);
      this.discovered = new Set<IslandId>(['main', ...saved.progress.discovered]);
      this.claimedChests = new Set<string>(saved.progress.claimedChests);
      this.unlockedItems = new Set<UnlockableId>(saved.progress.unlockedItems);
      this.freeCharges = { ...saved.progress.freeCharges };
      this.rewardedSlots = new Set<string>(saved.progress.rewardedSlots);
      this.claimedQuests = new Set<string>(saved.progress.claimedQuests);
      this.notifiedQuests = new Set<string>(saved.progress.notifiedQuests);
      this.credits = saved.progress.credits;
      this.wood = saved.progress.wood;
      this.stone = saved.progress.stone;
      this.food = saved.progress.food;
      this.population = saved.progress.population;
      this.peakPopulation = saved.progress.peakPopulation;
      this.townLevel = saved.progress.townLevel;
      this.shipyardStage = saved.progress.shipyardStage;
      this.ownedShips = new Set<ShipId>(saved.progress.ownedShips);
      this.activeShip = saved.progress.activeShip;
      this.revealedPois = new Set<string>(saved.progress.revealedPois);
      this.salvagedPois = new Set<string>(saved.progress.salvagedPois);
      this.salvagedBlueprints = new Set<BlueprintId>(
        saved.progress.salvagedBlueprints,
      );
      this.hasSeaChart = saved.progress.hasSeaChart;
      this.savedMainWreckPos = saved.progress.mainWreckPos;
      this.seenInventoryKeys = new Set<string>(saved.progress.seenInventoryKeys);
    } else {
      const freshSeed = createRandomArchipelagoSeed();
      applyArchipelagoSeed(freshSeed);
      this.state = createEmptyState();
      const def = createDefaultProgress(freshSeed);
      this.archipelagoSeed = def.archipelagoSeed;
      this.discovered = new Set<IslandId>(def.discovered);
      this.claimedChests = new Set<string>(def.claimedChests);
      this.unlockedItems = new Set<UnlockableId>(def.unlockedItems);
      this.freeCharges = {};
      this.rewardedSlots = new Set<string>();
      this.claimedQuests = new Set<string>(def.claimedQuests);
      this.notifiedQuests = new Set<string>(def.notifiedQuests);
      this.credits = def.credits;
      this.wood = def.wood;
      this.stone = def.stone;
      this.food = def.food;
      this.population = def.population;
      this.peakPopulation = def.peakPopulation;
      this.townLevel = def.townLevel;
      this.shipyardStage = def.shipyardStage;
      this.ownedShips = new Set<ShipId>();
      this.activeShip = null;
      this.revealedPois = new Set<string>();
      this.salvagedPois = new Set<string>();
      this.salvagedBlueprints = new Set<BlueprintId>();
      this.hasSeaChart = false;
      this.savedMainWreckPos = null;
      this.seenInventoryKeys = new Set<string>();
      this.markStateSlotsRewarded(this.state);
    }

    // Build static diorama atmosphere, main island, 3 uniquely scattered outer islands & animated sea
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.atmosphere = buildAtmosphere(
      this.scene,
      this.renderer,
      this.isSoftwareGl,
    );
    this.textures = createProceduralTextures(maxAnisotropy);
    this.island = buildIsland(this.textures);
    this.scene.add(this.island.group);

    for (const def of OUTER_ISLANDS) {
      const outer = buildOuterIsland(def, this.textures, this.mode === 'creative');
      this.outerIslands.push(outer);
      this.scene.add(outer.group);
    }

    this.water = buildWater(this.atmosphere.sunDirection);
    this.scene.add(this.water.mesh);

    this.ambientLife = buildAmbientLife(this.isSoftwareGl);
    this.scene.add(this.ambientLife.group);

    // Building, bridge & chest managers
    this.assets = new BuildingAssetLibrary(this.textures);
    this.specialAssets = new SpecialBuildingLibrary(this.textures);
    this.bridgeLib = new BridgeLibrary(this.textures);
    this.expansionLib = new ExpansionTileLibrary(this.textures);
    this.chestManager = new ChestManager();
    this.resourceNodes = new ResourceNodeManager();
    this.shipyard = new ShipyardAssembly(getIslandById('cliff'));
    this.oceanPois = new OceanPoiManager(
      this.archipelagoSeed,
      this.savedMainWreckPos,
    );
    this.savedMainWreckPos = this.oceanPois.getMainWreckPos();

    this.scene.add(this.expansionsRoot);
    this.scene.add(this.buildingsRoot);
    this.showcaseRoot.visible = false;
    this.scene.add(this.showcaseRoot);
    this.scene.add(this.bridgesRoot);
    this.scene.add(this.chestManager.group);
    this.scene.add(this.resourceNodes.group);
    this.scene.add(this.shipyard.group);
    this.scene.add(this.oceanPois.group);
    this.scene.add(this.harborTraffic.group);
    this.scene.add(this.harborTraffic.wakeGroup);
    this.scene.add(this.shipController.group);
    this.scene.add(this.shipController.wakeGroup);
    this.scene.add(this.shipController.waypointMesh);
    this.scene.add(this.exitRoot);
    this.scene.add(this.proxiesRoot);
    this.scene.add(this.bridgeProxiesRoot);

    // Lightweight pooled pastel dust puffs
    this.scene.add(this.dustGroup);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: PALETTE.creamCap,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.visible = false;
      this.dustGroup.add(mesh);
      this.dustPool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.36,
        startScale: 1,
        active: false,
      });
    }

    // Golden confetti burst pool for treasure chests & island discovery
    this.scene.add(this.confettiGroup);
    for (let i = 0; i < 72; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.visible = false;
      this.confettiGroup.add(mesh);
      this.confettiPool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        age: 0,
        life: 1.2,
        active: false,
      });
    }

    this.hoverPreview = buildHoverPreview();
    this.scene.add(this.hoverPreview.group);
    this.weather = new WeatherController({
      onThunder: () => this.audio.playThunder(),
      onWeatherChange: () => this.emitHud(),
    });
    this.scene.add(this.weather.rainLines);
    this.townsfolk = new TownsfolkSystem(this.isSoftwareGl);
    this.scene.add(this.townsfolk.group);
    this.settlerFerryGroup = this.buildSettlerFerryMesh();
    this.settlerFerryGroup.visible = false;
    this.scene.add(this.settlerFerryGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.atmosphere.setFogExpanded(this.shipyardStage >= 3);
    this.atmosphere.setAutoCycle(this.mode === 'campaign');
    this.weather.setAutoCycle(this.mode === 'campaign');
    this.syncOuterIslands(true);
    this.chestManager.syncState(this.discovered, this.claimedChests);
    this.resourceNodes.syncDiscovered(this.discovered);
    this.shipyard.setStage(this.shipyardStage, true);
    this.shipyard.setDiscovered(this.discovered.has('cliff'), true);
    this.oceanPois.syncState(
      this.revealedPois,
      this.salvagedPois,
      this.salvagedBlueprints,
      true,
    );
    if (this.activeShip) {
      this.shipController.setShip(this.activeShip);
      const pose = this.shipyard.getLaunchPose(_launchPos);
      this.shipController.dockAt(pose.x, pose.z, pose.yaw);
      this.shipyard.setHideMooredBoat(true);
    }
    this.syncHarborTraffic();
    this.rebuildAllExpansions();
    this.rebuildAllColumns();
    this.rebuildAllBridges();

    if (!saved) {
      this.persist();
    }
    this.emitHud();
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private markStateSlotsRewarded(targetState: IslandState): void {
    for (const [k, stack] of Object.entries(targetState.cells)) {
      for (let level = 0; level < stack.length; level++) {
        this.rewardedSlots.add(`${k},${level}`);
      }
    }
    for (const bk of targetState.bridges) {
      this.rewardedSlots.add(`bridge:${bk}`);
    }
  }

  private computePlacedCounts(): Partial<Record<UnlockableId, number>> {
    const counts: Partial<Record<UnlockableId, number>> = {};
    for (const stack of Object.values(this.state.cells)) {
      for (let i = 0; i < stack.length; i++) {
        const entry = stack[i];
        if (entry.isPreset) continue;
        if (entry.kind === 'special' && isUnlockableTool(entry.building)) {
          counts[entry.building] = (counts[entry.building] ?? 0) + 1;
        }
      }
    }
    if (this.state.bridges.length > 0) {
      counts.bridge = this.state.bridges.length;
    }
    return counts;
  }

  private getMissingResources(cost: ResourceCost): Array<'credits' | 'wood' | 'stone'> {
    const missing: Array<'credits' | 'wood' | 'stone'> = [];
    if (this.credits < cost.credits) missing.push('credits');
    if (this.wood < cost.wood) missing.push('wood');
    if (this.stone < cost.stone) missing.push('stone');
    return missing;
  }

  private tallyStateEconomy(state: IslandState): {
    credits: number;
    wood: number;
    stone: number;
    freeUsed: Partial<Record<UnlockableId, number>>;
  } {
    let credits = 0;
    let wood = 0;
    let stone = 0;
    const freeUsed: Partial<Record<UnlockableId, number>> = {};
    for (const stack of Object.values(state.cells)) {
      for (let i = 0; i < stack.length; i++) {
        const entry = stack[i];
        if (entry.kind === 'special' && entry.paidFree && isUnlockableTool(entry.building)) {
          freeUsed[entry.building] = (freeUsed[entry.building] ?? 0) + 1;
        } else if (entry.paidCost) {
          credits += entry.paidCost.credits;
          wood += entry.paidCost.wood;
          stone += entry.paidCost.stone;
        }
      }
    }
    // Track bridges uniformly at BRIDGE_TILE_COST and expansions at EXPANSION_BLOCK_COST (500 Cr)
    credits += state.bridges.length * BRIDGE_TILE_COST.credits;
    wood += state.bridges.length * BRIDGE_TILE_COST.wood;
    stone += state.bridges.length * BRIDGE_TILE_COST.stone;
    credits += (state.expansionPatches ?? 0) * EXPANSION_BLOCK_COST.credits;
    return { credits, wood, stone, freeUsed };
  }

  private canApplyEconomyDiff(prevState: IslandState, nextState: IslandState): boolean {
    if (this.mode === 'creative') return true;
    const prev = this.tallyStateEconomy(prevState);
    const next = this.tallyStateEconomy(nextState);
    if (this.credits + (prev.credits - next.credits) < 0) return false;
    if (this.wood + (prev.wood - next.wood) < 0) return false;
    if (this.stone + (prev.stone - next.stone) < 0) return false;
    return true;
  }

  private applyEconomyDiff(prevState: IslandState, nextState: IslandState): void {
    if (this.mode === 'creative') return;
    const prev = this.tallyStateEconomy(prevState);
    const next = this.tallyStateEconomy(nextState);
    this.credits = Math.max(0, Math.min(999999, this.credits + (prev.credits - next.credits)));
    this.wood = Math.max(0, Math.min(9999, this.wood + (prev.wood - next.wood)));
    this.stone = Math.max(0, Math.min(9999, this.stone + (prev.stone - next.stone)));

    const ids = new Set<UnlockableId>([
      ...(Object.keys(prev.freeUsed) as UnlockableId[]),
      ...(Object.keys(next.freeUsed) as UnlockableId[]),
    ]);
    for (const id of ids) {
      const delta = (prev.freeUsed[id] ?? 0) - (next.freeUsed[id] ?? 0);
      if (delta !== 0) {
        const updated = Math.max(0, (this.freeCharges[id] ?? 0) + delta);
        if (updated > 0) {
          this.freeCharges[id] = updated;
        } else {
          delete this.freeCharges[id];
        }
      }
    }
  }

  private getProgress(): ArchipelagoProgress {
    return {
      discovered: Array.from(this.discovered),
      claimedChests: Array.from(this.claimedChests),
      credits: this.credits,
      wood: this.wood,
      stone: this.stone,
      food: Math.round(this.food * 10) / 10,
      population: this.population,
      peakPopulation: Math.max(this.peakPopulation, this.population),
      townLevel: this.townLevel,
      shipyardStage: this.shipyardStage,
      ownedShips: Array.from(this.ownedShips),
      activeShip: this.activeShip,
      revealedPois: Array.from(this.revealedPois),
      salvagedPois: Array.from(this.salvagedPois),
      salvagedBlueprints: Array.from(this.salvagedBlueprints),
      hasSeaChart: this.hasSeaChart,
      mainWreckPos: this.savedMainWreckPos,
      seenInventoryKeys: Array.from(this.seenInventoryKeys),
      archipelagoSeed: this.archipelagoSeed,
      unlockedItems: Array.from(this.unlockedItems),
      freeCharges: { ...this.freeCharges },
      placedCounts: this.computePlacedCounts(),
      rewardedSlots: Array.from(this.rewardedSlots),
      claimedQuests: Array.from(this.claimedQuests),
      notifiedQuests: Array.from(this.notifiedQuests),
    };
  }

  private persist(): void {
    saveModeState(this.mode, this.state, this.getProgress(), this.saveSlot);
  }

  public setBlockedHintEl(el: HTMLElement | null): void {
    this.blockedHintEl = el;
  }

  public getSaveSlots(mode: GameMode = this.mode): SaveSlotSummary[] {
    return listSaveSlots(mode);
  }

  public loadSaveSlot(slot: SaveSlotIndex): void {
    if (slot !== this.saveSlot) {
      this.persist();
    }
    this.saveSlot = slot;
    this.applySavedSlot(this.mode, slot, false);
  }

  public createNewInSlot(slot: SaveSlotIndex): void {
    this.persist();
    this.saveSlot = slot;
    this.applySavedSlot(this.mode, slot, true);
  }

  public removeSaveSlot(mode: GameMode, slot: SaveSlotIndex): void {
    deleteSaveSlot(mode, slot);
    if (mode === this.mode && slot === this.saveSlot) {
      this.applySavedSlot(mode, slot, true);
    } else {
      this.emitHud();
    }
  }

  public exportCurrentSave(): string {
    return exportSaveJson(this.mode, this.state, this.getProgress());
  }

  public importSaveIntoSlot(
    slot: SaveSlotIndex,
    jsonText: string,
  ): { ok: true } | { ok: false; error: string } {
    const res = parseAndValidateImportedSave(jsonText, this.mode);
    if (!res.ok) return res;
    if (slot !== this.saveSlot) {
      this.persist();
    }
    this.saveSlot = slot;
    saveModeState(this.mode, res.save.state, res.save.progress, slot);
    this.applySavedSlot(this.mode, slot, false);
    return { ok: true };
  }

  private saveCurrentModeCamera(): void {
    this.cameraStateByMode[this.mode] = {
      azimuth: this.targetAzimuth,
      polar:
        this.mode === 'creative'
          ? this.targetPolar
          : CAMERA_CONFIG.initialPolar,
      frustum: this.targetFrustum,
      panX: this.panTargetX,
      panZ: this.panTargetZ,
      focusedIsland: this.focusedIsland,
    };
  }

  private applyModeCamera(mode: GameMode, snapAngles = true): void {
    const saved = this.cameraStateByMode[mode];
    const az = saved.azimuth;
    const pol =
      mode === 'creative' ? saved.polar : CAMERA_CONFIG.initialPolar;
    this.targetAzimuth = az;
    this.targetPolar = pol;
    if (snapAngles) {
      this.currentAzimuth = az;
      this.currentPolar = pol;
    }
    this.targetFrustum = saved.frustum;
    this.panTargetX = saved.panX;
    this.panTargetZ = saved.panZ;
    this.focusedIsland = saved.focusedIsland;
    this.updateCameraTransform();
  }

  private applySavedSlot(
    targetMode: GameMode,
    slot: SaveSlotIndex,
    forceFresh: boolean,
    clearHistory = true,
  ): void {
    this.exitPresetShowcase();
    this.saveCurrentModeCamera();
    this.mode = targetMode;
    this.saveSlot = slot;
    this.sailMode = false;
    this.sailArea = 'main';
    this.lastNotifiedPoiId = null;
    if (clearHistory) {
      this.history.clear();
    }

    const saved = forceFresh ? null : loadModeSave(targetMode, slot);
    const isCreative = targetMode === 'creative';
    if (saved) {
      this.archipelagoSeed = saved.progress.archipelagoSeed;
      applyArchipelagoSeed(this.archipelagoSeed);
      this.state = saved.state;
      setExpandedCells(this.state.expansions);
      this.discovered = isCreative
        ? new Set<IslandId>(['main', 'sandy', 'pine', 'cliff'])
        : new Set<IslandId>(['main', ...saved.progress.discovered]);
      this.claimedChests = new Set<string>(saved.progress.claimedChests);
      this.unlockedItems = new Set<UnlockableId>(saved.progress.unlockedItems);
      this.freeCharges = { ...saved.progress.freeCharges };
      this.rewardedSlots = new Set<string>(saved.progress.rewardedSlots);
      this.claimedQuests = new Set<string>(saved.progress.claimedQuests);
      this.notifiedQuests = new Set<string>(saved.progress.notifiedQuests);
      this.credits = saved.progress.credits;
      this.wood = saved.progress.wood;
      this.stone = saved.progress.stone;
      this.food = saved.progress.food;
      this.population = saved.progress.population;
      this.peakPopulation = saved.progress.peakPopulation;
      this.townLevel = saved.progress.townLevel;
      this.shipyardStage = saved.progress.shipyardStage;
      this.ownedShips = new Set<ShipId>(saved.progress.ownedShips);
      this.activeShip = saved.progress.activeShip;
      this.revealedPois = new Set<string>(saved.progress.revealedPois);
      this.salvagedPois = new Set<string>(saved.progress.salvagedPois);
      this.salvagedBlueprints = new Set<BlueprintId>(saved.progress.salvagedBlueprints);
      this.hasSeaChart = saved.progress.hasSeaChart;
      this.savedMainWreckPos = saved.progress.mainWreckPos;
      this.seenInventoryKeys = new Set<string>(saved.progress.seenInventoryKeys);
    } else {
      const freshSeed = createRandomArchipelagoSeed();
      this.archipelagoSeed = freshSeed;
      applyArchipelagoSeed(freshSeed);
      this.state = createEmptyState();
      const def = createDefaultProgress(freshSeed);
      this.discovered = isCreative
        ? new Set<IslandId>(['main', 'sandy', 'pine', 'cliff'])
        : new Set<IslandId>(def.discovered);
      this.claimedChests = new Set<string>();
      this.unlockedItems = new Set<UnlockableId>();
      this.freeCharges = {};
      this.rewardedSlots = new Set<string>();
      this.claimedQuests = new Set<string>();
      this.notifiedQuests = new Set<string>();
      this.credits = def.credits;
      this.wood = def.wood;
      this.stone = def.stone;
      this.food = def.food;
      this.population = def.population;
      this.peakPopulation = def.peakPopulation;
      this.townLevel = def.townLevel;
      this.shipyardStage = 0;
      this.ownedShips = new Set<ShipId>();
      this.activeShip = null;
      this.revealedPois = new Set<string>();
      this.salvagedPois = new Set<string>();
      this.salvagedBlueprints = new Set<BlueprintId>();
      this.hasSeaChart = false;
      this.savedMainWreckPos = null;
      this.seenInventoryKeys = new Set<string>();
      this.markStateSlotsRewarded(this.state);
    }

    this.woodTickTimer = 0;
    this.stoneTickTimer = 0;
    this.foodTickTimer = 0;
    this.rentTickTimer = 0;
    this.settlerTimer = 8;
    this.settlerFerryPhase = 'idle';
    if (this.settlerFerryGroup) this.settlerFerryGroup.visible = false;

    for (const outer of this.outerIslands) {
      this.scene.remove(outer.group);
      outer.dispose();
    }
    this.outerIslands.length = 0;
    for (const islDef of OUTER_ISLANDS) {
      const outer = buildOuterIsland(islDef, this.textures, isCreative);
      this.outerIslands.push(outer);
      this.scene.add(outer.group);
    }

    this.scene.remove(this.water.mesh);
    this.water.dispose();
    this.water = buildWater(this.atmosphere.sunDirection);
    this.scene.add(this.water.mesh);

    this.scene.remove(this.chestManager.group);
    this.chestManager.dispose();
    this.chestManager = new ChestManager();
    this.scene.add(this.chestManager.group);

    this.scene.remove(this.resourceNodes.group);
    this.resourceNodes.dispose();
    this.resourceNodes = new ResourceNodeManager();
    this.scene.add(this.resourceNodes.group);

    this.scene.remove(this.shipyard.group);
    this.shipyard.dispose();
    this.shipyard = new ShipyardAssembly(getIslandById('cliff'));
    this.scene.add(this.shipyard.group);

    this.scene.remove(this.oceanPois.group);
    this.oceanPois.dispose();
    this.oceanPois = new OceanPoiManager(this.archipelagoSeed, this.savedMainWreckPos);
    this.savedMainWreckPos = this.oceanPois.getMainWreckPos();
    this.scene.add(this.oceanPois.group);
    this.oceanPois.syncState(
      this.revealedPois,
      this.salvagedPois,
      this.salvagedBlueprints,
      true,
    );

    if (!isCreative && this.activeShip) {
      this.shipController.setShip(this.activeShip);
      const pose = this.shipyard.getLaunchPose(_launchPos);
      this.shipController.dockAt(pose.x, pose.z, pose.yaw);
    } else {
      this.shipController.setShip(null);
      this.shipController.clearWake();
    }

    this.atmosphere.setFogExpanded(isCreative || this.shipyardStage >= 3);
    this.atmosphere.setAutoCycle(!isCreative);
    this.weather.setAutoCycle(!isCreative);
    if (!isCreative && this.orbitMode) {
      this.setOrbitMode(false);
    }
    if (isCreative) {
      this.atmosphere.setTimeOfDay(this.manualTimeOfDay);
    }
    this.lastEmittedTimeOfDay = this.atmosphere.getTimeOfDay();
    this.shipyard.setStage(isCreative ? 0 : this.shipyardStage, true);
    this.shipyard.setDiscovered(!isCreative && this.discovered.has('cliff'), true);
    this.syncOuterIslands(true);
    this.chestManager.syncState(this.discovered, this.claimedChests);
    this.resourceNodes.syncDiscovered(this.discovered);
    this.applyAreaSceneVisibility('main');
    this.syncHarborTraffic();
    this.rebuildAllExpansions();
    this.rebuildAllColumns();
    this.rebuildAllBridges();
    this.lastTownsfolkKey = '';
    this.syncTownsfolkIfNeeded();

    this.applyModeCamera(targetMode, true);
    this.needsHoverRaycast = this.pointerInside;
    this.persist();
    this.emitHud();
  }

  private syncTownsfolkIfNeeded(): void {
    const expCount = Object.keys(this.state.expansions ?? {}).length;
    const key = `${this.mode}|${this.population}|${this.worldRevision}|${Object.keys(this.state.cells).length}|${this.state.bridges.length}|${expCount}|${this.discovered.size}`;
    if (key === this.lastTownsfolkKey) return;
    this.lastTownsfolkKey = key;
    const isCreative = this.mode === 'creative';
    this.townsfolk.syncWorld(
      this.state,
      this.discovered,
      this.population,
      isCreative,
      isCreative
        ? undefined
        : (col, row) => this.shipyard.isBlockedCell(col, row),
    );
  }

  private syncOuterIslands(instant = false): void {
    for (const outer of this.outerIslands) {
      outer.setDiscovered(this.discovered.has(outer.id), instant);
    }
    this.shipyard.setDiscovered(this.discovered.has('cliff'), instant);
    this.resourceNodes.syncDiscovered(this.discovered);
  }

  private getActiveQuestSnapshots(): QuestSnapshot[] {
    const stats = computeQuestStats(
      this.state,
      this.discovered,
      this.claimedChests,
      this.unlockedItems,
    );
    return getActiveQuests(stats, this.claimedQuests, 3);
  }

  private checkQuests(silent = false): void {
    if (this.mode === 'creative') return;
    const active = this.getActiveQuestSnapshots();
    let changed = false;

    for (const q of active) {
      if (q.completed && !this.notifiedQuests.has(q.id)) {
        this.notifiedQuests.add(q.id);
        changed = true;
        if (!silent) {
          this.audio.playQuestComplete();
          this.onToast?.({
            kind: 'questReady',
            title: q.title,
            reward: q.reward,
          });
        }
      }
    }

    if (changed) {
      this.persist();
    }
  }

  private checkTownLevel(silent = false): void {
    if (this.mode === 'creative') return;
    const info = computeTownProgress(this.state, this.discovered);
    if (info.level <= this.townLevel) return;

    let bonusCredits = 0;
    let bonusWood = 0;
    let bonusStone = 0;
    for (let lv = this.townLevel + 1; lv <= info.level; lv++) {
      const def = TOWN_LEVELS.find((l) => l.level === lv);
      if (def) {
        bonusCredits += def.creditBonus;
        bonusWood += def.woodBonus;
        bonusStone += def.stoneBonus;
      }
    }
    this.townLevel = info.level;
    this.credits += bonusCredits;
    this.wood += bonusWood;
    this.stone += bonusStone;

    if (!silent) {
      this.audio.playDiscoveryFanfare();
      this.spawnConfettiBurst(0, GRID.tileTopY + 1.9, 0, 32, 2.2);
      this.onToast?.({
        kind: 'levelUp',
        level: info.level,
        title: info.title,
        credits: bonusCredits,
        wood: bonusWood,
        stone: bonusStone,
      });
    }
  }

  // ---- Public UI Controls ----

  public setShipyardBadgeElement(el: HTMLElement | null): void {
    this.shipyardBadgeEl = el;
  }

  public setShipyardClickHandler(cb: (() => void) | null): void {
    this.onShipyardClick = cb;
  }

  public setSalvageHandler(cb: ((ev: SalvageEvent) => void) | null): void {
    this.onSalvageEvent = cb;
  }

  private getOwnedInventoryKeys(): string[] {
    const keys: string[] = [];
    if (this.hasSeaChart) keys.push('map:sea-chart');
    for (const bp of this.salvagedBlueprints) keys.push(`bp:${bp}`);
    for (const ship of this.ownedShips) keys.push(`ship:${ship}`);
    for (const poiId of this.salvagedPois) keys.push(`poi:${poiId}`);
    return keys;
  }

  public markInventorySeen(): void {
    const keys = this.getOwnedInventoryKeys();
    let changed = false;
    for (let i = 0; i < keys.length; i++) {
      if (!this.seenInventoryKeys.has(keys[i])) {
        this.seenInventoryKeys.add(keys[i]);
        changed = true;
      }
    }
    if (changed) {
      this.persist();
      this.emitHud();
    }
  }

  private applyAreaSceneVisibility(area: SailArea): void {
    const isCreative = this.mode === 'creative';
    const showMain = area === 'main';
    this.island.group.visible = showMain;
    for (const outer of this.outerIslands) {
      outer.group.visible = showMain;
    }
    this.expansionsRoot.visible = showMain;
    this.buildingsRoot.visible = showMain;
    this.bridgesRoot.visible = showMain;
    this.chestManager.group.visible = showMain && !isCreative;
    this.resourceNodes.group.visible = showMain && !isCreative;
    this.shipyard.group.visible = showMain && !isCreative;
    if (this.settlerFerryGroup && (!showMain || isCreative)) {
      this.settlerFerryGroup.visible = false;
    }
    // Outer Sea has no cloud shadow blobs, no Main Isle buoys, and no directional shadows
    this.ambientLife.group.visible = showMain;
    this.townsfolk.setVisible(showMain);
    this.townsfolk.setShadowsEnabled(showMain && !this.isSoftwareGl);
    this.atmosphere.setShadowsEnabled(showMain);
    this.shipController.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = showMain;
        obj.receiveShadow = showMain;
      }
    });
    this.oceanPois.group.visible = !isCreative;
    this.oceanPois.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = showMain;
        obj.receiveShadow = showMain;
      }
    });
    this.water.setSeaMode(area);
    this.oceanPois.setActiveArea(area);
  }

  private syncHarborTraffic(): void {
    // Keep boats strictly anchored stationary at the Shipyard dock in Build Mode.
    // Disable autonomous harbor patrolling and idle wake trails completely.
    this.harborTraffic.group.visible = false;
    this.harborTraffic.wakeGroup.visible = false;
    const hasShip = this.mode !== 'creative' && this.activeShip !== null;
    this.shipController.group.visible = hasShip;
    if (!this.sailMode || this.mode === 'creative') {
      this.shipController.waypointMesh.visible = false;
    }
    this.shipyard.setHideMooredBoat(this.ownedShips.size > 0);
  }

  public buildShip(id: ShipId): boolean {
    if (this.mode === 'creative') return false;
    if (this.shipyardStage < 2 || this.ownedShips.has(id)) return false;
    const def = getShipDef(id);
    if (
      def.requiredBlueprint &&
      !this.salvagedBlueprints.has(def.requiredBlueprint)
    ) {
      this.audio.playSoftTick(false);
      this.onToast?.({ kind: 'blueprintRequired', itemName: def.name });
      return false;
    }
    if (
      this.credits < def.credits ||
      this.wood < def.wood ||
      this.stone < def.stone
    ) {
      this.audio.playSoftTick(false);
      this.onToast?.({ kind: 'insufficientResources', itemName: def.name });
      return false;
    }

    this.credits -= def.credits;
    this.wood -= def.wood;
    this.stone -= def.stone;
    this.ownedShips.add(id);
    this.activeShip = id;
    this.shipController.setShip(id);
    const pose = this.shipyard.getLaunchPose(_launchPos);
    this.shipController.dockAt(pose.x, pose.z, pose.yaw);
    this.shipController.clearWake();
    this.syncHarborTraffic();

    this.spawnConfettiBurst(pose.x, 1.0, pose.z, 26, 1.2);
    this.audio.playDiscoveryFanfare();
    this.onToast?.({ kind: 'shipBuilt', shipName: def.name });
    this.persist();
    this.emitHud();
    return true;
  }

  public selectShip(id: ShipId): void {
    if (this.mode === 'creative') return;
    if (!this.ownedShips.has(id)) return;
    if (this.activeShip === id) return;
    this.activeShip = id;
    this.shipController.setShip(id);
    if (!this.sailMode) {
      const pose = this.shipyard.getLaunchPose(_launchPos);
      this.shipController.dockAt(pose.x, pose.z, pose.yaw);
      this.shipController.clearWake();
    }
    this.syncHarborTraffic();
    this.audio.playSoftTick(true);
    this.persist();
    this.emitHud();
  }

  public enterSailMode(area: SailArea = 'main'): void {
    if (!this.activeShip) return;
    if (area === 'outer' && !this.hasSeaChart) {
      this.audio.playSoftTick(false);
      return;
    }
    if (this.showcasePreset) {
      this.exitPresetShowcase();
    }
    this.sailArea = area;
    this.sailMode = true;
    this.lastNotifiedPoiId = null;
    this.applyAreaSceneVisibility(area);
    this.shipController.clearWake();
    if (area === 'main') {
      const pose = this.shipyard.getLaunchPose(_launchPos);
      this.shipController.dockAt(pose.x, pose.z, pose.yaw);
      this.panTargetX = pose.x;
      this.panTargetZ = pose.z;
    } else {
      this.shipController.dockAt(0, 0, 0);
      this.panTargetX = 0;
      this.panTargetZ = 0;
    }
    this.currentPick = null;
    this.hoverPreview.setTarget(null);
    this.targetFrustum = Math.max(this.targetFrustum, 24);
    this.syncHarborTraffic();
    this.audio.playSoftTick(true);
    this.emitHud();
  }

  public setInputPaused(paused: boolean): void {
    this.inputPaused = paused;
    if (paused) {
      this.heldKeys.clear();
      this.shiftHeld = false;
    }
  }

  public exitSailMode(): void {
    if (!this.sailMode) return;
    this.returnToDock();
  }

  public returnToDock(): void {
    this.sailMode = false;
    this.sailArea = 'main';
    this.applyAreaSceneVisibility('main');
    this.shipController.clearTarget();
    this.shipController.clearWake();
    if (this.activeShip) {
      const pose = this.shipyard.getLaunchPose(_launchPos);
      this.shipController.dockAt(pose.x, pose.z, pose.yaw);
    }
    this.lastNotifiedPoiId = null;
    this.syncHarborTraffic();
    const cliff = getIslandById('cliff');
    this.panTargetX = cliff.centerX;
    this.panTargetZ = cliff.centerZ;
    this.focusedIsland = 'cliff';
    this.needsHoverRaycast = this.pointerInside;
    this.audio.playSoftTick(true);
    this.emitHud();
  }

  public focusIsland(id: IslandId): void {
    if (this.sailMode) {
      this.sailMode = false;
      this.sailArea = 'main';
      this.applyAreaSceneVisibility('main');
      this.shipController.clearTarget();
      this.shipController.clearWake();
      if (this.activeShip) {
        const pose = this.shipyard.getLaunchPose(_launchPos);
        this.shipController.dockAt(pose.x, pose.z, pose.yaw);
      }
      this.syncHarborTraffic();
    }
    if (id === 'main') {
      this.panTargetX = _islandHomeTarget.x;
      this.panTargetZ = _islandHomeTarget.z;
      this.targetFrustum = THREE.MathUtils.clamp(
        this.targetFrustum,
        18,
        34,
      );
    } else {
      const def = getIslandById(id);
      this.panTargetX = def.centerX;
      this.panTargetZ = def.centerZ;
      this.targetFrustum = THREE.MathUtils.clamp(
        this.targetFrustum,
        15,
        24,
      );
    }
    this.focusedIsland = id;
    this.needsHoverRaycast = this.pointerInside;
    this.audio.playSoftTick(true);
    this.emitHud();
  }

  /** Smooth camera helpers exposed to Creative Build's full camera bar */
  public orbitBy(deltaRad: number): void {
    if (this.mode !== 'creative') return;
    this.targetAzimuth += deltaRad;
    this.audio.playSoftTick(true);
  }

  public orbitByPixels(dx: number, dy: number): void {
    if (this.mode !== 'creative') return;
    this.targetAzimuth -= dx * CAMERA_CONFIG.orbitDragSpeed;
    this.targetPolar = THREE.MathUtils.clamp(
      this.targetPolar - dy * CAMERA_CONFIG.orbitDragSpeed * 0.85,
      CAMERA_CONFIG.minPolar,
      CAMERA_CONFIG.maxPolar,
    );
  }

  public setOrbitMode(enabled: boolean): void {
    const next = this.mode === 'creative' ? enabled : false;
    this.orbitMode = next;
    if (next) {
      this.currentPick = null;
      this.hoverPreview.setTarget(null);
      this.renderer.domElement.style.cursor = 'grab';
    } else if (!this.photoMode) {
      this.renderer.domElement.style.cursor = 'default';
      this.needsHoverRaycast = this.pointerInside;
    }
  }

  public zoomBy(factor: number): void {
    this.targetFrustum = THREE.MathUtils.clamp(
      this.targetFrustum * factor,
      CAMERA_CONFIG.minFrustum,
      CAMERA_CONFIG.maxFrustum,
    );
  }

  public resetCameraView(): void {
    this.targetAzimuth = CAMERA_CONFIG.initialAzimuth;
    this.targetPolar = CAMERA_CONFIG.initialPolar;
    this.targetFrustum = CAMERA_CONFIG.initialFrustum;
    this.panTargetX = _islandHomeTarget.x;
    this.panTargetZ = _islandHomeTarget.z;
    this.focusedIsland = 'main';
    this.audio.playSoftTick(true);
    this.emitHud();
  }

  public setCameraPreset(preset: 'iso' | 'high' | 'low' | 'front'): void {
    if (this.mode !== 'creative' && preset !== 'iso') return;
    switch (preset) {
      case 'iso':
        this.targetAzimuth = CAMERA_CONFIG.initialAzimuth;
        this.targetPolar = CAMERA_CONFIG.initialPolar;
        this.targetFrustum = CAMERA_CONFIG.initialFrustum;
        break;
      case 'high':
        this.targetPolar = CAMERA_CONFIG.minPolar + 0.04;
        this.targetFrustum = 34;
        break;
      case 'low':
        this.targetPolar = CAMERA_CONFIG.maxPolar - 0.06;
        this.targetFrustum = 22;
        break;
      case 'front':
        this.targetAzimuth = 0;
        this.targetPolar = CAMERA_CONFIG.initialPolar + 0.06;
        this.targetFrustum = 24;
        break;
    }
    this.audio.playSoftTick(true);
  }

  /**
   * Switches cleanly between Island Life Sim ('campaign') and Creative Build ('creative'),
   * preserving each mode's own save slot, camera state, and undo/redo history independently.
   */
  public switchMode(nextMode: GameMode): void {
    if (nextMode === this.mode) return;
    this.exitPresetShowcase();
    this.persist();
    this.applySavedSlot(nextMode, this.activeSlotByMode[nextMode], false, false);
  }

  public repairShipyard(): boolean {
    if (this.mode === 'creative') return false;
    if (!this.discovered.has('cliff') || this.shipyardStage >= 3) return false;
    const nextStageDef = SHIPYARD_STAGES[this.shipyardStage];
    if (!nextStageDef) return false;

    if (
      this.credits < nextStageDef.credits ||
      this.wood < nextStageDef.wood ||
      this.stone < nextStageDef.stone
    ) {
      this.audio.playSoftTick(false);
      this.onToast?.({
        kind: 'insufficientResources',
        itemName: nextStageDef.title,
      });
      return false;
    }

    this.credits -= nextStageDef.credits;
    this.wood -= nextStageDef.wood;
    this.stone -= nextStageDef.stone;
    this.shipyardStage = nextStageDef.stage;
    this.shipyard.setStage(this.shipyardStage, false);

    if (this.shipyardStage >= 3) {
      this.atmosphere.setFogExpanded(true);
    }

    this.shipyard.getCenterWorldPos(_shipyardCenter);
    this.spawnConfettiBurst(
      _shipyardCenter.x,
      _shipyardCenter.y,
      _shipyardCenter.z,
      this.shipyardStage === 3 ? 46 : 30,
      2.2,
    );
    this.audio.playDiscoveryFanfare();
    this.onToast?.({
      kind: 'shipyardStage',
      stage: nextStageDef.stage,
      title: nextStageDef.title,
    });
    this.persist();
    this.emitHud();
    return true;
  }

  public setTool(tool: ToolId | null): void {
    if (tool === null) {
      this.tool = null;
      this.currentPick = null;
      this.hoverPreview.setTarget(null);
      this.needsHoverRaycast = false;
      this.renderer.domElement.style.cursor = this.orbitMode || this.photoMode ? 'grab' : 'default';
      return;
    }
    if (this.mode !== 'creative' && !isToolUnlocked(tool, this.unlockedItems)) return;
    if (isBlockColorTool(tool)) {
      this.activeColor = tool;
      this.emitHud();
    }
    if (this.tool === tool) return;
    this.tool = tool;
    this.needsHoverRaycast = this.pointerInside;
  }

  public purchaseItem(id: UnlockableId): boolean {
    if (this.mode === 'creative') return false;
    if (this.unlockedItems.has(id)) return false;
    const reqBlueprint = getRequiredBlueprint(id);
    const item = getStoreItem(id);
    if (!item) return false;
    if (reqBlueprint && !this.salvagedBlueprints.has(reqBlueprint)) {
      this.audio.playSoftTick(false);
      this.onToast?.({ kind: 'blueprintRequired', itemName: item.name });
      return false;
    }
    if (this.credits < item.price) return false;

    this.credits -= item.price;
    this.unlockedItems.add(id);
    if (grantsFreeCharge(id)) {
      this.freeCharges[id] = (this.freeCharges[id] ?? 0) + 1;
    }
    this.audio.playPurchase();
    this.onToast?.({ kind: 'unlocked', itemName: item.name });
    this.checkQuests();
    this.persist();
    this.emitHud();
    return true;
  }

  public claimQuest(id: string): boolean {
    if (this.mode === 'creative') return false;
    if (this.claimedQuests.has(id)) return false;
    const active = this.getActiveQuestSnapshots();
    const target = active.find((q) => q.id === id);
    if (!target || !target.completed) return false;

    const def = getQuestById(id);
    if (!def) return false;

    this.claimedQuests.add(id);
    this.notifiedQuests.add(id);
    this.credits += def.reward;
    this.audio.playTreasureChime();
    this.spawnConfettiBurst(0, GRID.tileTopY + 1.5, 0, 22, 1.8);
    this.onToast?.({ kind: 'treasure', reward: def.reward });
    // Check if the newly revealed quest slot is already completed
    this.checkQuests(true);
    this.persist();
    this.emitHud();
    return true;
  }

  public startNewGame(): void {
    this.exitPresetShowcase();
    this.sailMode = false;
    this.lastNotifiedPoiId = null;
    this.history.clear();

    const newSeed = createRandomArchipelagoSeed();
    this.archipelagoSeed = newSeed;
    applyArchipelagoSeed(newSeed);

    const def = createDefaultProgress(newSeed);
    this.state = createEmptyState();
    setExpandedCells(undefined);
    this.discovered = new Set<IslandId>(def.discovered);
    this.claimedChests = new Set<string>(def.claimedChests);
    this.unlockedItems = new Set<UnlockableId>(def.unlockedItems);
    this.freeCharges = {};
    this.rewardedSlots = new Set<string>();
    this.claimedQuests = new Set<string>(def.claimedQuests);
    this.notifiedQuests = new Set<string>(def.notifiedQuests);
    this.credits = def.credits;
    this.wood = def.wood;
    this.stone = def.stone;
    this.food = def.food;
    this.population = def.population;
    this.peakPopulation = def.peakPopulation;
    this.woodTickTimer = 0;
    this.stoneTickTimer = 0;
    this.foodTickTimer = 0;
    this.rentTickTimer = 0;
    this.settlerTimer = 8;
    this.settlerFerryPhase = 'idle';
    if (this.settlerFerryGroup) this.settlerFerryGroup.visible = false;
    this.townLevel = def.townLevel;
    this.shipyardStage = def.shipyardStage;
    this.ownedShips = new Set<ShipId>();
    this.activeShip = null;
    this.revealedPois = new Set<string>();
    this.salvagedPois = new Set<string>();
    this.salvagedBlueprints = new Set<BlueprintId>();
    this.hasSeaChart = false;
    this.savedMainWreckPos = null;
    this.seenInventoryKeys = new Set<string>();
    this.sailMode = false;
    this.sailArea = 'main';
    this.markStateSlotsRewarded(this.state);
    this.shipController.setShip(null);
    this.shipController.clearWake();

    // Rebuild outer islands, water SDF aprons, chests, resources, shipyard & ocean POIs
    for (const outer of this.outerIslands) {
      this.scene.remove(outer.group);
      outer.dispose();
    }
    this.outerIslands.length = 0;
    const isCreative = this.mode === 'creative';
    if (isCreative) {
      this.discovered = new Set<IslandId>(['main', 'sandy', 'pine', 'cliff']);
    }
    for (const islDef of OUTER_ISLANDS) {
      const outer = buildOuterIsland(islDef, this.textures, isCreative);
      this.outerIslands.push(outer);
      this.scene.add(outer.group);
    }

    this.scene.remove(this.water.mesh);
    this.water.dispose();
    this.water = buildWater(this.atmosphere.sunDirection);
    this.scene.add(this.water.mesh);

    this.scene.remove(this.chestManager.group);
    this.chestManager.dispose();
    this.chestManager = new ChestManager();
    this.scene.add(this.chestManager.group);

    this.scene.remove(this.resourceNodes.group);
    this.resourceNodes.dispose();
    this.resourceNodes = new ResourceNodeManager();
    this.scene.add(this.resourceNodes.group);

    this.scene.remove(this.shipyard.group);
    this.shipyard.dispose();
    this.shipyard = new ShipyardAssembly(getIslandById('cliff'));
    this.scene.add(this.shipyard.group);

    this.scene.remove(this.oceanPois.group);
    this.oceanPois.dispose();
    this.oceanPois = new OceanPoiManager(this.archipelagoSeed, null);
    this.savedMainWreckPos = this.oceanPois.getMainWreckPos();
    this.scene.add(this.oceanPois.group);
    this.oceanPois.syncState(
      this.revealedPois,
      this.salvagedPois,
      this.salvagedBlueprints,
      true,
    );

    this.applyAreaSceneVisibility('main');
    this.atmosphere.setFogExpanded(isCreative);
    this.shipyard.setStage(0, true);
    this.shipyard.setDiscovered(false, true);
    this.syncHarborTraffic();
    this.syncOuterIslands(true);
    this.chestManager.syncState(this.discovered, this.claimedChests);
    this.resourceNodes.syncDiscovered(this.discovered);
    this.rebuildAllExpansions();
    this.rebuildAllColumns();
    this.rebuildAllBridges();

    this.panTargetX = _islandHomeTarget.x;
    this.panTargetZ = _islandHomeTarget.z;
    this.targetFrustum = CAMERA_CONFIG.initialFrustum;
    this.focusedIsland = 'main';

    this.spawnDustBurst(4.5, 4.5, GRID.tileTopY + 0.5, '#f5ecda', 12, true);
    this.audio.playDiscoveryFanfare();
    this.persist();
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  public setBlockColor(color: BlockColorId): void {
    if (this.activeColor === color) return;
    this.activeColor = color;
    if (isBlockColorTool(this.tool)) {
      this.tool = color;
    }
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  public rotatePlacement(): void {
    this.rotationQuarter = (this.rotationQuarter + 1) % 4;
    this.audio.playSoftTick(true);
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  public setTimeOfDay(mode: TimeOfDay): void {
    this.manualTimeOfDay = mode;
    this.atmosphere.setTimeOfDay(mode);
  }

  public setAmbientEnabled(enabled: boolean): void {
    this.audio.unlock();
    this.audio.setAmbientEnabled(enabled);
    this.emitHud();
  }

  public setMuted(muted: boolean): void {
    this.audio.unlock();
    this.audio.setMuted(muted);
    this.emitHud();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.audio.unlock();
    this.audio.setMusicEnabled(enabled);
    this.emitHud();
  }

  public setWeatherAudioEnabled(enabled: boolean): void {
    this.audio.unlock();
    this.audio.setWeatherAudioEnabled(enabled);
    this.emitHud();
  }

  public cycleWeather(): void {
    if (this.mode !== 'creative') return;
    this.weather.cycleNext();
    this.emitHud();
  }

  public setWeather(kind: WeatherKind): void {
    if (this.mode !== 'creative') return;
    this.weather.setWeather(kind);
    this.emitHud();
  }

  public setPhotoMode(active: boolean): void {
    this.photoMode = active;
    if (active) {
      this.currentPick = null;
      this.hoverPreview.setTarget(null);
      this.renderer.domElement.style.cursor = 'grab';
    } else {
      this.renderer.domElement.style.cursor = 'default';
      this.needsHoverRaycast = this.pointerInside;
    }
  }

  public capturePhotoPng(): void {
    const prevVisible = this.hoverPreview.group.visible;
    this.hoverPreview.group.visible = false;
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    this.hoverPreview.group.visible = prevVisible;

    const link = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    link.download = `terrace-isle-${stamp}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.audio.playSoftTick(true);
  }

  /**
   * Non-destructive showcase preview: renders the preset model inside showcaseRoot
   * while hiding the player's buildingsRoot, without mutating state or localStorage.
   */
  public previewPreset(preset: PresetId): void {
    if (this.sailMode) {
      this.sailMode = false;
      this.sailArea = 'main';
      this.applyAreaSceneVisibility('main');
      this.shipController.clearTarget();
      this.shipController.clearWake();
      if (this.activeShip) {
        const pose = this.shipyard.getLaunchPose(_launchPos);
        this.shipController.dockAt(pose.x, pose.z, pose.yaw);
      }
      this.syncHarborTraffic();
    }
    while (this.showcaseRoot.children.length > 0) {
      this.showcaseRoot.remove(this.showcaseRoot.children[0]);
    }

    const demoState = createPresetState(preset);
    for (const [key, stack] of Object.entries(demoState.cells)) {
      const [col, row] = parseCellKey(key);
      const { x, z } = cellToWorldXZ(col, row);
      let yCursor = GRID.tileTopY;
      for (let level = 0; level < stack.length; level++) {
        const entry = stack[level];
        const isTop = level === stack.length - 1;
        let piece: THREE.Group;
        if (entry.kind === 'tree') {
          piece = this.assets.buildTreePark(col, row, level, entry.rotationY);
        } else if (entry.kind === 'road') {
          piece = this.assets.buildRoad(col, row, demoState, entry.rotationY);
        } else if (entry.kind === 'special') {
          piece = this.specialAssets.build(entry.building, entry.color);
          piece.rotation.y = entry.rotationY ?? 0;
        } else if (level === 0) {
          piece = this.assets.buildFoundation(
            entry.color,
            col,
            row,
            isTop,
            demoState,
            entry.rotationY ?? 0,
          );
        } else {
          piece = this.assets.buildWallStorey(
            entry.color,
            col,
            row,
            level,
            isTop,
            demoState,
            entry.rotationY ?? 0,
          );
        }
        piece.position.set(x, yCursor, z);
        this.showcaseRoot.add(piece);
        yCursor += getEntryHeight(entry, level);
      }
    }

    this.showcasePreset = preset;
    this.buildingsRoot.visible = false;
    this.expansionsRoot.visible = false;
    this.bridgesRoot.visible = false;
    this.townsfolk.setVisible(false);
    this.chestManager.group.visible = false;
    this.resourceNodes.group.visible = false;
    this.shipyard.group.visible = false;
    if (this.settlerFerryGroup) this.settlerFerryGroup.visible = false;
    this.showcaseRoot.visible = true;
    this.currentPick = null;
    this.hoverPreview.setTarget(null);
    this.panTargetX = _islandHomeTarget.x;
    this.panTargetZ = _islandHomeTarget.z;
    this.focusedIsland = 'main';
    this.targetFrustum = THREE.MathUtils.clamp(this.targetFrustum, 19, 30);
    this.audio.playSoftTick(true);
    this.emitHud();
  }

  public exitPresetShowcase(): void {
    if (!this.showcasePreset) return;
    while (this.showcaseRoot.children.length > 0) {
      this.showcaseRoot.remove(this.showcaseRoot.children[0]);
    }
    const isCreative = this.mode === 'creative';
    this.showcaseRoot.visible = false;
    this.buildingsRoot.visible = true;
    this.expansionsRoot.visible = true;
    this.bridgesRoot.visible = true;
    this.townsfolk.setVisible(true);
    this.chestManager.group.visible = !isCreative;
    this.resourceNodes.group.visible = !isCreative;
    this.shipyard.group.visible = !isCreative;
    this.showcasePreset = null;
    this.needsHoverRaycast = this.pointerInside;
    this.audio.playSoftTick(false);
    this.emitHud();
  }

  public undo(): void {
    if (this.showcasePreset !== null || this.sailMode) return;
    const candidate = this.history.peekUndo();
    if (!candidate) return;
    if (!this.canApplyEconomyDiff(this.state, candidate)) {
      this.audio.playSoftTick(false);
      this.onToast?.({
        kind: 'insufficientResources',
        itemName: 'Undo',
      });
      return;
    }
    const prev = this.history.undo(this.state);
    if (!prev) return;
    this.applyEconomyDiff(this.state, prev);
    this.state = prev;
    setExpandedCells(this.state.expansions);
    this.persist();
    this.rebuildAllExpansions();
    this.rebuildAllColumns();
    this.rebuildAllBridges();
    this.audio.playSoftTick(false);
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  public redo(): void {
    if (this.showcasePreset !== null || this.sailMode) return;
    const candidate = this.history.peekRedo();
    if (!candidate) return;
    if (!this.canApplyEconomyDiff(this.state, candidate)) {
      this.audio.playSoftTick(false);
      this.onToast?.({
        kind: 'insufficientResources',
        itemName: 'Redo',
      });
      return;
    }
    const next = this.history.redo(this.state);
    if (!next) return;
    this.applyEconomyDiff(this.state, next);
    this.state = next;
    setExpandedCells(this.state.expansions);
    this.persist();
    this.rebuildAllExpansions();
    this.rebuildAllColumns();
    this.rebuildAllBridges();
    if (this.mode !== 'creative') {
      this.checkDiscoveries();
    }
    this.audio.playSoftTick(true);
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  public clearIsland(): void {
    if (this.showcasePreset !== null || this.sailMode) return;
    const hasExpansions =
      (this.state.expansionPatches ?? 0) > 0 ||
      Object.keys(this.state.expansions ?? {}).length > 0;
    if (countAllEntries(this.state) === 0 && !hasExpansions) return;
    this.history.pushSnapshot(this.state);
    const next = createEmptyState();
    this.applyEconomyDiff(this.state, next);
    this.state = next;
    setExpandedCells(this.state.expansions);
    this.persist();
    this.rebuildAllExpansions();
    this.rebuildAllColumns();
    this.rebuildAllBridges();
    this.spawnDustBurst(4.5, 4.5, GRID.tileTopY + 0.4, '#f7ece0', 12, true);
    this.audio.playSoftTick(false);
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private emitHud(): void {
    const blockCount = countAllEntries(this.state);
    const outerDiscovered = OUTER_ISLANDS.filter((i) =>
      this.discovered.has(i.id),
    ).length;
    const activeQuests =
      this.mode === 'creative' ? [] : this.getActiveQuestSnapshots();
    const readyQuestCount = activeQuests.filter((q) => q.completed).length;
    const town = computeTownProgress(this.state, this.discovered);
    const townTitle =
      TOWN_LEVELS.find((l) => l.level === this.townLevel)?.title ?? town.title;
    const nextDef =
      TOWN_LEVELS.find((l) => l.level === this.townLevel + 1) ?? null;
    const curDef =
      TOWN_LEVELS.find((l) => l.level === this.townLevel) ?? TOWN_LEVELS[0];
    const townProgressPct = nextDef
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((town.score - curDef.threshold) /
                Math.max(1, nextDef.threshold - curDef.threshold)) *
                100,
            ),
          ),
        )
      : 100;

    const mainPois = this.oceanPois.getPoisInArea('main');
    const outerPois = this.oceanPois.getPoisInArea('outer');
    const mainPoiRevealedCount = mainPois.filter((p) => this.revealedPois.has(p.id)).length;
    const outerPoiRevealedCount = outerPois.filter((p) => this.revealedPois.has(p.id)).length;

    const nearest =
      this.activeShip !== null && this.sailMode
        ? this.oceanPois.getNearestUnfinished(
            this.shipController.x,
            this.shipController.z,
            this.sailArea,
          )
        : null;

    const isCreative = this.mode === 'creative';
    const islands: IslandFocusInfo[] = [
      {
        id: 'main',
        name: isCreative ? 'Terraced Grasslands' : 'Main Isle',
        shortName: isCreative ? 'Grasslands' : 'Main',
        theme: 'meadow',
        discovered: true,
      },
      ...OUTER_ISLANDS.map((isl) => ({
        id: isl.id,
        name: isCreative
          ? isl.id === 'sandy'
            ? 'Sandy Coastal Cove'
            : isl.id === 'pine'
              ? 'Pine Highland'
              : 'Cliffside Plateau'
          : isl.name,
        shortName: isCreative
          ? isl.id === 'sandy'
            ? 'Sandy'
            : isl.id === 'pine'
              ? 'Pine'
              : 'Cliffside'
          : isl.id === 'cliff'
            ? 'Shipyard'
            : isl.id === 'sandy'
              ? 'Sandy'
              : 'Farm',
        theme: isl.theme,
        discovered: isCreative || this.discovered.has(isl.id),
      })),
    ];

    const cliffDef = getIslandById('cliff');
    const shipyardDir = compassDirection(cliffDef.centerX, cliffDef.centerZ);
    let hasPlacedWonder = false;
    for (const stack of Object.values(this.state.cells)) {
      if (
        stack.some(
          (e) =>
            e.kind === 'special' &&
            (e.building === 'eiffel' || e.building === 'taj'),
        )
      ) {
        hasPlacedWonder = true;
        break;
      }
    }
    const blueprintHints: Record<BlueprintId, string> = {
      sloop: this.oceanPois.getBlueprintHint('sloop', 0, 0),
      clipper: this.oceanPois.getBlueprintHint('clipper', 0, 0),
      eiffel: this.oceanPois.getBlueprintHint('eiffel', 0, 0),
      taj: this.oceanPois.getBlueprintHint('taj', 0, 0),
    };
    const hasLandmarkBp =
      this.salvagedBlueprints.has('eiffel') || this.salvagedBlueprints.has('taj');
    const mainObjectives: MainObjectiveStep[] = [
      {
        id: 'obj-bridge-shipyard',
        label: 'Bridge to the Abandoned Shipyard',
        detail: this.discovered.has('cliff')
          ? 'Connected — claim the chest for the Sea Chart'
          : `Build bridges ${shipyardDir} across the water`,
        done: this.discovered.has('cliff'),
      },
      {
        id: 'obj-repair-shipyard',
        label: 'Repair the Shipyard (Stage 1 → 2)',
        detail:
          this.shipyardStage >= 2
            ? 'Drydock unlocked'
            : `Stage ${this.shipyardStage}/2`,
        done: this.shipyardStage >= 2,
      },
      {
        id: 'obj-build-skiff',
        label: 'Build your first Skiff',
        detail:
          this.ownedShips.size > 0
            ? `${this.ownedShips.size}/3 ships owned`
            : 'Open the Shipyard Dock',
        done: this.ownedShips.size > 0,
      },
      {
        id: 'obj-salvage-wreck',
        label: 'Sail out and salvage the wreck',
        detail:
          this.salvagedPois.size > 0
            ? `${this.salvagedPois.size} site${this.salvagedPois.size === 1 ? '' : 's'} salvaged`
            : 'Open Shipyard Dock → Set Sail → Main Waters',
        done: this.salvagedPois.size > 0,
      },
      {
        id: 'obj-wonder',
        label: 'Recover a Wonder Blueprint & build it',
        detail: !this.hasSeaChart
          ? 'Collect the Sea Chart from the Shipyard chest'
          : !hasLandmarkBp
            ? 'Sail to the Outer Sea with the Clipper'
            : hasPlacedWonder
              ? 'Wonder standing tall!'
              : 'Unlock & place Eiffel or Taj Mahal',
        done: hasLandmarkBp && hasPlacedWonder,
      },
      {
        id: 'obj-metropolis',
        label: 'Build a thriving island metropolis',
        detail:
          this.population > 0
            ? `Pop ${this.population} (Peak ${Math.max(this.peakPopulation, this.population)})`
            : 'Repair Shipyard, build Houses, Crops & Utilities',
        done: this.population >= 40,
      },
    ];

    const townSim = computeTownSimulation(
      this.state,
      this.discovered,
      this.population,
      this.peakPopulation,
      this.food,
      this.shipyardStage,
    );

    const ownedInvKeys = this.getOwnedInventoryKeys();
    let unseenInventoryCount = 0;
    for (let i = 0; i < ownedInvKeys.length; i++) {
      if (!this.seenInventoryKeys.has(ownedInvKeys[i])) {
        unseenInventoryCount++;
      }
    }

    this.syncTownsfolkIfNeeded();
    const weatherMeta = this.weather.getMeta();

    this.onHudChange({
      mode: this.mode,
      saveSlot: this.saveSlot,
      timeOfDay: this.atmosphere.getTimeOfDay(),
      weather: this.weather.getWeather(),
      weatherLabel: weatherMeta.label,
      weatherShortNote: weatherMeta.shortNote,
      weatherCropMultiplier: weatherMeta.cropMultiplier,
      muted: this.audio.isMuted,
      ambientEnabled: this.audio.isAmbientEnabled,
      musicEnabled: this.audio.isMusicEnabled,
      weatherAudioEnabled: this.audio.isWeatherAudioEnabled,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      undoCount: this.history.undoCount,
      redoCount: this.history.redoCount,
      hasBlocks: blockCount > 0,
      blockCount,
      rotationDeg: this.rotationQuarter * 90,
      activeColor: this.activeColor,
      credits: this.credits,
      wood: this.wood,
      stone: this.stone,
      food: Math.floor(this.food),
      population: this.population,
      peakPopulation: Math.max(this.peakPopulation, this.population),
      townSim,
      clipperOwned: this.ownedShips.has('clipper'),
      townLevel: this.townLevel,
      townLevelTitle: townTitle,
      townScore: town.score,
      townNextThreshold: nextDef?.threshold ?? null,
      townProgressPct,
      shipyardStage: this.shipyardStage,
      shipyardDiscovered: this.discovered.has('cliff'),
      ownedShips: Array.from(this.ownedShips),
      activeShip: this.activeShip,
      sailMode: this.sailMode,
      sailArea: this.sailArea,
      hasSeaChart: this.hasSeaChart,
      revealedPoiCount: this.revealedPois.size,
      salvagedPoiCount: this.salvagedPois.size,
      salvagedPois: Array.from(this.salvagedPois),
      totalPoiCount: this.oceanPois.pois.length,
      mainPoiCount: mainPois.length,
      mainPoiRevealedCount,
      outerPoiCount: outerPois.length,
      outerPoiRevealedCount,
      salvagedBlueprints: Array.from(this.salvagedBlueprints),
      unseenInventoryCount,
      blueprintHints,
      nearestPoiName: nearest?.def.name ?? null,
      nearestPoiDist: nearest ? Math.round(nearest.distance) : null,
      discoveredCount: outerDiscovered,
      totalOuterCount: OUTER_ISLANDS.length,
      islands,
      focusedIsland: this.focusedIsland,
      showcasePreset: this.showcasePreset,
      unlockedItems: Array.from(this.unlockedItems),
      freeCharges: { ...this.freeCharges },
      placedCounts: this.computePlacedCounts(),
      resourceRates: computeResourceRates(this.state, this.discovered),
      activeQuests,
      readyQuestCount,
      mainObjectives,
    });
  }

  // ---- Column Mesh, Bridge & Proxy Reconciliation ----

  private refreshSwayTargets(): void {
    this.swayTargets.length = 0;
    this.spinTargets.length = 0;
    this.buildingsRoot.traverse((obj) => {
      if (obj.userData && typeof obj.userData.swayPhase === 'number') {
        this.swayTargets.push(obj);
      }
      if (obj.userData && typeof obj.userData.spinSpeed === 'number') {
        this.spinTargets.push(obj);
      }
    });
  }

  private rebuildAllColumns(): void {
    this.popAnims.length = 0;
    for (const colGroup of this.columnGroups.values()) {
      this.buildingsRoot.remove(colGroup);
    }
    this.columnGroups.clear();

    for (const key of Object.keys(this.state.cells)) {
      const [col, row] = parseCellKey(key);
      this.rebuildColumn(col, row);
    }
    this.refreshSwayTargets();
    this.rebuildProxyMeshes();
    this.worldRevision++;
  }

  private rebuildColumnWithNeighbors(
    col: number,
    row: number,
    animateTopLevel = -1,
  ): void {
    this.rebuildColumn(col, row, animateTopLevel);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nc = col + dx;
      const nr = row + dz;
      if (inGridBounds(nc, nr) && getStack(this.state, nc, nr).length > 0) {
        this.rebuildColumn(nc, nr);
      }
    }
    this.refreshSwayTargets();
    this.rebuildProxyMeshes();
    this.worldRevision++;
  }

  private rebuildColumn(col: number, row: number, animateLevel = -1): void {
    const key = cellKey(col, row);
    let colGroup = this.columnGroups.get(key);
    if (colGroup) {
      while (colGroup.children.length > 0) {
        colGroup.remove(colGroup.children[0]);
      }
    }

    const stack = getStack(this.state, col, row);
    if (stack.length === 0) {
      if (colGroup) {
        this.buildingsRoot.remove(colGroup);
        this.columnGroups.delete(key);
      }
      return;
    }

    if (!colGroup) {
      colGroup = new THREE.Group();
      this.buildingsRoot.add(colGroup);
      this.columnGroups.set(key, colGroup);
    }

    const { x, z } = cellToWorldXZ(col, row);
    let yCursor = GRID.tileTopY;

    for (let level = 0; level < stack.length; level++) {
      const entry = stack[level];
      const isTop = level === stack.length - 1;
      let piece: THREE.Group;

      if (entry.kind === 'tree') {
        piece = this.assets.buildTreePark(col, row, level, entry.rotationY);
      } else if (entry.kind === 'road') {
        piece = this.assets.buildRoad(col, row, this.state, entry.rotationY);
      } else if (entry.kind === 'special') {
        piece = this.specialAssets.build(entry.building, entry.color);
        piece.rotation.y = entry.rotationY ?? 0;
      } else if (level === 0) {
        piece = this.assets.buildFoundation(
          entry.color,
          col,
          row,
          isTop,
          this.state,
          entry.rotationY ?? 0,
        );
      } else if (entry.isPreset) {
        piece = this.assets.buildWallStorey(
          entry.color,
          col,
          row,
          level,
          isTop,
          this.state,
          entry.rotationY ?? 0,
        );
      } else {
        piece = this.assets.buildStackedBlock(entry.color, isTop);
      }

      piece.position.set(x, yCursor, z);
      colGroup.add(piece);

      if (level === animateLevel) {
        piece.scale.set(0.01, 0.01, 0.01);
        this.popAnims.push({ obj: piece, age: 0, duration: 0.34 });
      }

      yCursor += getEntryHeight(entry, level);
    }
  }

  private rebuildProxyMeshes(): void {
    while (this.proxiesRoot.children.length > 0) {
      this.proxiesRoot.remove(this.proxiesRoot.children[0]);
    }
    this.proxyMeshes.length = 0;

    for (const [key, stack] of Object.entries(this.state.cells)) {
      if (stack.length === 0) continue;
      const [col, row] = parseCellKey(key);
      const { x, z } = cellToWorldXZ(col, row);
      let yCursor = GRID.tileTopY;

      for (let level = 0; level < stack.length; level++) {
        const h = getEntryHeight(stack[level], level);
        const proxy = new THREE.Mesh(this.proxyGeo, this.proxyMat);
        proxy.position.set(x, yCursor + h / 2, z);
        proxy.scale.set(GRID.tileSize - 0.02, h, GRID.tileSize - 0.02);
        proxy.userData = { col, row, level };
        proxy.updateMatrixWorld(true);
        this.proxiesRoot.add(proxy);
        this.proxyMeshes.push(proxy);
        yCursor += h;
      }
    }
  }

  private rebuildAllBridges(): void {
    for (const g of this.bridgeGroups.values()) {
      this.bridgesRoot.remove(g);
    }
    this.bridgeGroups.clear();

    const bridgeSet = new Set(this.state.bridges);
    for (const key of bridgeSet) {
      const [col, row] = parseCellKey(key);
      this.rebuildSingleBridge(col, row, bridgeSet, false);
    }
    this.rebuildBridgeProxies();
    this.worldRevision++;
  }

  private rebuildBridgeWithNeighbors(
    col: number,
    row: number,
    animateCenter: boolean,
  ): void {
    const bridgeSet = new Set(this.state.bridges);
    this.rebuildSingleBridge(col, row, bridgeSet, animateCenter);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nc = col + dx;
      const nr = row + dz;
      if (bridgeSet.has(cellKey(nc, nr))) {
        this.rebuildSingleBridge(nc, nr, bridgeSet, false);
      }
    }
    this.rebuildBridgeProxies();
    this.worldRevision++;
  }

  private rebuildSingleBridge(
    col: number,
    row: number,
    bridgeSet: ReadonlySet<string>,
    animate: boolean,
  ): void {
    const key = cellKey(col, row);
    const prev = this.bridgeGroups.get(key);
    if (prev) {
      this.bridgesRoot.remove(prev);
      this.bridgeGroups.delete(key);
    }
    if (!bridgeSet.has(key)) return;

    const seg = this.bridgeLib.buildSegment(col, row, bridgeSet);
    const { x, z } = cellToWorldXZ(col, row);
    seg.position.set(x, 0, z);
    this.bridgesRoot.add(seg);
    this.bridgeGroups.set(key, seg);

    if (animate) {
      seg.scale.set(0.01, 0.01, 0.01);
      this.popAnims.push({ obj: seg, age: 0, duration: 0.3 });
    }
  }

  private rebuildBridgeProxies(): void {
    while (this.bridgeProxiesRoot.children.length > 0) {
      this.bridgeProxiesRoot.remove(this.bridgeProxiesRoot.children[0]);
    }
    this.bridgeProxies.length = 0;

    for (const key of this.state.bridges) {
      const [col, row] = parseCellKey(key);
      const { x, z } = cellToWorldXZ(col, row);
      const proxy = new THREE.Mesh(this.proxyGeo, this.proxyMat);
      proxy.position.set(x, BRIDGE_DECK_Y - 0.02, z);
      proxy.scale.set(GRID.tileSize - 0.02, 0.56, GRID.tileSize - 0.02);
      proxy.userData = { col, row, isBridge: true };
      proxy.updateMatrixWorld(true);
      this.bridgeProxiesRoot.add(proxy);
      this.bridgeProxies.push(proxy);
    }
  }

  // ---- Particles (Pastel Dust + Golden Treasure Confetti) ----

  private spawnDustBurst(
    col: number,
    row: number,
    y: number,
    tintHex: string,
    count = 7,
    wideSpread = false,
  ): void {
    const { x, z } = cellToWorldXZ(col, row);
    _puffColor.set(tintHex).lerp(_creamMix, 0.52);

    let spawned = 0;
    for (let i = 0; i < this.dustPool.length && spawned < count; i++) {
      const p = this.dustPool[i];
      if (p.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + Math.random() * 0.48;
      const speed = (wideSpread ? 1.8 : 0.95) + Math.random() * 0.85;
      p.active = true;
      p.age = 0;
      p.life = 0.32 + Math.random() * 0.16;
      p.startScale = (wideSpread ? 1.15 : 0.78) + Math.random() * 0.52;
      p.vx = Math.cos(angle) * speed;
      p.vy = 0.55 + Math.random() * 0.6;
      p.vz = Math.sin(angle) * speed;
      p.mat.color.copy(_puffColor);
      p.mat.opacity = 0.8;
      p.mesh.position.set(
        x + Math.cos(angle) * (wideSpread ? 1.2 : 0.36),
        y + 0.08,
        z + Math.sin(angle) * (wideSpread ? 1.2 : 0.36),
      );
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.visible = true;
      spawned++;
    }
  }

  private spawnConfettiBurst(
    worldX: number,
    worldY: number,
    worldZ: number,
    count = 26,
    spread = 0.35,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.confettiPool.length && spawned < count; i++) {
      const c = this.confettiPool[i];
      if (c.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.4 + Math.random() * 2.2;
      c.active = true;
      c.age = 0;
      c.life = 0.95 + Math.random() * 0.65;
      c.vx = Math.cos(angle) * speed;
      c.vy = 2.8 + Math.random() * 2.2;
      c.vz = Math.sin(angle) * speed;
      c.rx = (Math.random() - 0.5) * 9;
      c.ry = (Math.random() - 0.5) * 9;
      c.rz = (Math.random() - 0.5) * 9;
      c.mat.color.set(
        CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      );
      c.mat.opacity = 1;
      c.mesh.position.set(
        worldX + (Math.random() - 0.5) * spread,
        worldY + 0.2,
        worldZ + (Math.random() - 0.5) * spread,
      );
      c.mesh.scale.setScalar(0.85 + Math.random() * 0.65);
      c.mesh.visible = true;
      spawned++;
    }
  }

  // ---- Discovery Logic ----

  private checkDiscoveries(): void {
    if (this.mode === 'creative') return;
    const connected = findConnectedIslands(new Set(this.state.bridges));
    let newlyFound = false;

    for (const islId of connected) {
      if (this.discovered.has(islId)) continue;
      this.discovered.add(islId);
      newlyFound = true;

      const def = getIslandById(islId);
      this.credits += def.discoveryBonus;
      this.syncOuterIslands(false);
      this.chestManager.syncState(this.discovered, this.claimedChests);
      this.spawnConfettiBurst(def.centerX, GRID.tileTopY + 1.0, def.centerZ, 34, 2.2);
      this.audio.playDiscoveryFanfare();
      this.onToast?.({
        kind: 'discovered',
        islandName: def.name,
        bonus: def.discoveryBonus,
      });
    }

    if (newlyFound) {
      this.syncHarborTraffic();
      this.checkTownLevel();
      this.persist();
      this.emitHud();
    }
  }

  // ---- Place / Bridge / Chest / Resource / Remove Actions ----

  private tryHarvestResourceNode(nodeId: string): void {
    if (this.mode === 'creative') return;
    const def = this.resourceNodes.harvest(nodeId);
    if (!def) return;
    if (def.kind === 'wood') {
      this.wood = Math.min(9999, this.wood + def.amount);
    } else {
      this.stone = Math.min(9999, this.stone + def.amount);
    }
    this.spawnDustBurst(
      def.col,
      def.row,
      GRID.tileTopY + 0.28,
      def.kind === 'wood' ? '#c9a16f' : '#cbd3d8',
      9,
    );
    this.audio.playPlace(def.kind === 'wood' ? 2 : 1, def.kind === 'wood');
    this.onToast?.({
      kind: 'resourceCollected',
      resource: def.kind,
      amount: def.amount,
    });
    this.persist();
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private tryClaimChest(chestId: string): void {
    if (this.mode === 'creative') return;
    const def = this.chestManager.claimChest(chestId);
    if (!def) return;
    this.claimedChests.add(def.id);
    this.credits += def.reward;
    const { x, z } = cellToWorldXZ(def.col, def.row);
    this.spawnConfettiBurst(x, GRID.tileTopY + 0.45, z, 28, 0.35);
    this.audio.playTreasureChime();
    if (def.islandId === 'cliff' && !this.hasSeaChart) {
      this.hasSeaChart = true;
      this.onToast?.({ kind: 'seaChartFound' });
    } else {
      this.onToast?.({ kind: 'treasure', reward: def.reward });
    }
    this.checkQuests();
    this.persist();
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private isBridgeClipperBlocked(col: number, row: number): boolean {
    if (this.ownedShips.has('clipper')) return false;
    // Revised Clipper Bridge Gate:
    // - Extending from or connecting to ANY existing bridge block is always allowed.
    // - Starting directly from the Main Island is always allowed.
    // - Starting a brand-new bridge directly off any outer island requires the Clipper.
    const bridgeSet = new Set(this.state.bridges);
    const dirs: ReadonlyArray<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let touchesRestrictedOuter = false;
    for (let i = 0; i < dirs.length; i++) {
      const nc = col + dirs[i][0];
      const nr = row + dirs[i][1];
      if (bridgeSet.has(cellKey(nc, nr))) {
        return false;
      }
      const isl = getIslandAtCell(nc, nr);
      if (isl) {
        if (isl.id === 'main') {
          return false;
        }
        touchesRestrictedOuter = true;
      }
    }
    return touchesRestrictedOuter;
  }

  private discoverOuterIsland(islId: IslandId): void {
    if (this.mode === 'creative') return;
    if (islId === 'main' || this.discovered.has(islId)) return;
    this.discovered.add(islId);
    const def = getIslandById(islId);
    this.credits += def.discoveryBonus;
    this.syncOuterIslands(false);
    this.chestManager.syncState(this.discovered, this.claimedChests);
    this.spawnConfettiBurst(def.centerX, GRID.tileTopY + 1.0, def.centerZ, 34, 2.2);
    this.audio.playDiscoveryFanfare();
    this.onToast?.({
      kind: 'discovered',
      islandName: def.name,
      bonus: def.discoveryBonus,
    });
    this.syncHarborTraffic();
    this.checkTownLevel();
    this.persist();
    this.emitHud();
  }

  private canPlaceBridgeAt(col: number, row: number): boolean {
    if (!isWaterCell(col, row)) return false;
    const isCreative = this.mode === 'creative';
    if (!isCreative && this.shipyard.isBlockedCell(col, row)) return false;
    const key = cellKey(col, row);
    if (this.state.bridges.includes(key)) return false;
    if (isCreative) return true;
    return isBridgeConnected(col, row, new Set(this.state.bridges), this.discovered);
  }

  private rebuildAllExpansions(): void {
    this.worldRevision++;
    while (this.expansionsRoot.children.length > 0) {
      this.expansionsRoot.remove(this.expansionsRoot.children[0]);
    }
    const expansions = this.state.expansions;
    if (!expansions) return;
    const isCreative = this.mode === 'creative';
    for (const [key, islId] of Object.entries(expansions)) {
      const [col, row] = parseCellKey(key);
      const isl = getIslandById(islId);
      const tile = this.expansionLib.buildTile(isl.theme, col, row, isCreative);
      this.expansionsRoot.add(tile);
    }
  }

  private resolveExpansionFootprint(
    centerCol: number,
    centerRow: number,
  ): {
    cells: Array<[number, number]>;
    islandId: IslandId | null;
    reason: string | null;
  } {
    const isCreative = this.mode === 'creative';
    const bridgeSet = new Set(this.state.bridges);
    const cells: Array<[number, number]> = [];
    const cellSet = new Set<string>();
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = centerCol + dc;
        const r = centerRow + dr;
        if (!isInArchipelagoBounds(c, r)) continue;
        if (isLandCell(c, r)) continue;
        if (!isCreative && this.shipyard.isBlockedCell(c, r)) continue;
        const k = cellKey(c, r);
        if (bridgeSet.has(k)) continue;
        cells.push([c, r]);
        cellSet.add(k);
      }
    }

    if (cells.length === 0) {
      return { cells, islandId: null, reason: 'No water tiles in 3×3' };
    }

    // Require orthogonal contact with an island (discovered only in Life Sim)
    const edgeCounts = new Map<IslandId, number>();
    const dirs: ReadonlyArray<readonly [number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [c, r] of cells) {
      for (const [dc, dr] of dirs) {
        const nc = c + dc;
        const nr = r + dr;
        if (cellSet.has(cellKey(nc, nr))) continue;
        const isl = getIslandAtCell(nc, nr);
        if (!isl) continue;
        if (!isCreative && !this.discovered.has(isl.id)) continue;
        edgeCounts.set(isl.id, (edgeCounts.get(isl.id) ?? 0) + 1);
      }
    }

    if (edgeCounts.size === 0) {
      return { cells, islandId: null, reason: 'Connect to an island' };
    }

    let bestId: IslandId | null = null;
    let bestScore = -1;
    let bestDist = Infinity;
    for (const [islId, count] of edgeCounts.entries()) {
      const isl = getIslandById(islId);
      const midCol = (isl.minCol + isl.maxCol) / 2;
      const midRow = (isl.minRow + isl.maxRow) / 2;
      const dist = Math.hypot(centerCol - midCol, centerRow - midRow);
      if (count > bestScore || (count === bestScore && dist < bestDist)) {
        bestScore = count;
        bestDist = dist;
        bestId = islId;
      }
    }

    return { cells, islandId: bestId, reason: null };
  }

  private tryPlaceExpansion(centerCol: number, centerRow: number): void {
    const isCreative = this.mode === 'creative';
    const resolved = this.resolveExpansionFootprint(centerCol, centerRow);
    if (!resolved.islandId || resolved.cells.length === 0) {
      this.audio.playSoftTick(false);
      return;
    }

    if (!isCreative) {
      const cost = EXPANSION_BLOCK_COST;
      const missing = this.getMissingResources(cost);
      if (missing.length > 0) {
        this.audio.playSoftTick(false);
        this.onToast?.({
          kind: 'insufficientResources',
          itemName: 'Expand 3×3',
          missing,
          cost,
        });
        return;
      }
      this.history.pushSnapshot(this.state);
      this.credits -= cost.credits;
    } else {
      this.history.pushSnapshot(this.state);
    }

    const nextExpansions: Record<string, IslandId> = {
      ...(this.state.expansions ?? {}),
    };
    for (const [c, r] of resolved.cells) {
      nextExpansions[cellKey(c, r)] = resolved.islandId;
    }
    this.state.expansions = nextExpansions;
    this.state.expansionPatches = (this.state.expansionPatches ?? 0) + 1;
    setExpandedCells(this.state.expansions);

    this.rebuildAllExpansions();
    this.rebuildAllBridges();

    // Refresh any roads touching the newly expanded tiles
    const dirs: ReadonlyArray<readonly [number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [c, r] of resolved.cells) {
      for (const [dc, dr] of dirs) {
        const s = getStack(this.state, c + dc, r + dr);
        if (s.length > 0 && s[0].kind === 'road') {
          this.rebuildColumn(c + dc, r + dr);
        }
      }
    }

    const isl = getIslandById(resolved.islandId);
    const floorHex = getIslandFloorHex(isl.theme, isCreative);
    this.spawnDustBurst(centerCol, centerRow, GRID.tileTopY + 0.08, floorHex, 14, true);
    this.audio.playBridgePlace();
    this.persist();
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private tryPlaceBridge(col: number, row: number): void {
    const isCreative = this.mode === 'creative';
    if (!isCreative && !this.unlockedItems.has('bridge')) return;
    if (!this.canPlaceBridgeAt(col, row)) return;
    if (!isCreative && this.isBridgeClipperBlocked(col, row)) {
      const now = performance.now();
      if (now - this.lastClipperToastAt > 1800) {
        this.lastClipperToastAt = now;
        this.audio.playSoftTick(false);
        this.onToast?.({ kind: 'clipperRequired' });
      }
      return;
    }
    const key = cellKey(col, row);

    if (!isCreative) {
      const cost = BRIDGE_TILE_COST;
      const missing = this.getMissingResources(cost);
      if (missing.length > 0) {
        this.audio.playSoftTick(false);
        this.onToast?.({
          kind: 'insufficientResources',
          itemName: 'Bridge',
          missing,
          cost,
        });
        return;
      }
      this.history.pushSnapshot(this.state);
      this.credits -= cost.credits;
      this.wood -= cost.wood;
      this.stone -= cost.stone;
    } else {
      this.history.pushSnapshot(this.state);
    }
    this.state.bridges.push(key);
    this.rebuildBridgeWithNeighbors(col, row, true);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const s = getStack(this.state, col + dc, row + dr);
      if (s.length > 0 && s[0].kind === 'road') this.rebuildColumn(col + dc, row + dr);
    }
    this.spawnDustBurst(col, row, BRIDGE_DECK_Y + 0.02, '#dfd0b8', 7);
    this.audio.playBridgePlace();
    if (!isCreative) {
      this.checkDiscoveries();
      this.checkQuests();
    }
    this.persist();
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private tryDeleteBridge(col: number, row: number): void {
    const key = cellKey(col, row);
    const idx = this.state.bridges.indexOf(key);
    if (idx === -1) return;

    this.history.pushSnapshot(this.state);
    const seg = this.bridgeGroups.get(key);
    if (seg) {
      this.bridgesRoot.remove(seg);
      this.bridgeGroups.delete(key);
      this.exitRoot.add(seg);
      this.exitAnims.push({
        obj: seg,
        age: 0,
        duration: 0.19,
        baseY: seg.position.y,
      });
    }

    this.state.bridges.splice(idx, 1);
    if (this.mode !== 'creative') {
      this.credits = Math.min(999999, this.credits + BRIDGE_TILE_COST.credits);
      this.wood = Math.min(9999, this.wood + BRIDGE_TILE_COST.wood);
      this.stone = Math.min(9999, this.stone + BRIDGE_TILE_COST.stone);
    }
    this.rebuildBridgeWithNeighbors(col, row, false);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const s = getStack(this.state, col + dc, row + dr);
      if (s.length > 0 && s[0].kind === 'road') this.rebuildColumn(col + dc, row + dr);
    }
    this.spawnDustBurst(col, row, BRIDGE_DECK_Y, '#c9b8a0', 6);
    this.audio.playRemove(0);
    this.persist();
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private tryPlaceAtPick(pick: PickAction): void {
    if (pick.kind !== 'place') return;
    const isCreative = this.mode === 'creative';
    if (!canPlaceAt(this.state, pick.col, pick.row, this.discovered)) return;
    if (!isCreative && this.shipyard.isBlockedCell(pick.col, pick.row)) return;
    if (!isCreative && this.chestManager.isUnclaimedChestAt(pick.col, pick.row)) return;
    if (!this.tool || this.tool === 'delete' || this.tool === 'bridge' || this.tool === 'expand') return;
    if (!isCreative && !isToolUnlocked(this.tool, this.unlockedItems)) return;

    const unlockId = isUnlockableTool(this.tool) ? this.tool : null;
    const useFreeCharge = Boolean(
      !isCreative &&
        unlockId &&
        grantsFreeCharge(unlockId) &&
        (this.freeCharges[unlockId] ?? 0) > 0,
    );
    const cost = isCreative
      ? { credits: 0, wood: 0, stone: 0 }
      : getToolPlacementCost(this.tool);
    const hasPaidCost =
      !isCreative && (cost.credits > 0 || cost.wood > 0 || cost.stone > 0);

    if (!isCreative && !useFreeCharge && hasPaidCost) {
      const missing = this.getMissingResources(cost);
      if (missing.length > 0) {
        const storeItem = unlockId ? getStoreItem(unlockId) : undefined;
        const label =
          storeItem?.name ??
          (this.tool === 'house'
            ? 'Basic House'
            : this.tool === 'tree'
              ? 'Tree / Park'
              : this.tool);
        this.audio.playSoftTick(false);
        this.onToast?.({
          kind: 'insufficientResources',
          itemName: label,
          missing,
          cost,
        });
        return;
      }
    }

    this.history.pushSnapshot(this.state);
    if (!isCreative && useFreeCharge && unlockId) {
      const remaining = (this.freeCharges[unlockId] ?? 1) - 1;
      if (remaining > 0) {
        this.freeCharges[unlockId] = remaining;
      } else {
        delete this.freeCharges[unlockId];
      }
    } else if (!isCreative && hasPaidCost) {
      this.credits -= cost.credits;
      this.wood -= cost.wood;
      this.stone -= cost.stone;
    }

    const stack = ensureStack(this.state, pick.col, pick.row);
    const level = stack.length;
    const isTree = this.tool === 'tree';
    const rotY = this.rotationQuarter * (Math.PI / 2);
    const billing = useFreeCharge
      ? { paidFree: true as const }
      : hasPaidCost
        ? { paidCost: { ...cost } }
        : {};

    let tintHex: string;
    if (this.tool === 'tree') {
      stack.push(
        rotY
          ? { kind: 'tree', rotationY: rotY, ...billing }
          : { kind: 'tree', ...billing },
      );
      tintHex = PALETTE.foliageLight;
    } else if (this.tool === 'road') {
      stack.push(
        rotY
          ? { kind: 'road', rotationY: rotY, ...billing }
          : { kind: 'road', ...billing },
      );
      tintHex = PALETTE.roadSurface;
    } else if (isBlockColorTool(this.tool)) {
      this.activeColor = this.tool;
      stack.push(
        rotY
          ? { kind: 'block', color: this.tool, rotationY: rotY }
          : { kind: 'block', color: this.tool },
      );
      tintHex = BLOCK_COLOR_HEX[this.tool];
    } else {
      // Building color is independent of any foundation block color underneath
      const resolvedColor: BlockColorId = this.activeColor;
      stack.push({
        kind: 'special',
        building: this.tool,
        color: resolvedColor,
        rotationY: rotY,
        ...billing,
      });
      tintHex = BLOCK_COLOR_HEX[resolvedColor];
    }

    const bottomY = getLevelBottomY(stack, level);
    this.rebuildColumnWithNeighbors(pick.col, pick.row, level);
    this.spawnDustBurst(pick.col, pick.row, bottomY, tintHex, 8);
    this.audio.playPlace(level, isTree);
    if (this.mode !== 'creative') {
      if (this.tool === 'crop') {
        const placedIsl = getIslandAtCell(pick.col, pick.row);
        if (placedIsl && placedIsl.id === FERTILE_ISLAND_ID) {
          this.onToast?.({ kind: 'fertileCropPlaced' });
        }
      }
      this.checkQuests();
      this.checkTownLevel();
    }
    this.persist();
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private tryDeleteAtPick(col: number, row: number): void {
    const stack = getStack(this.state, col, row);
    if (stack.length === 0) return;

    this.history.pushSnapshot(this.state);
    const removedLevel = stack.length - 1;
    const removedEntry = stack[removedLevel];
    const removedY = getLevelBottomY(stack, removedLevel);
    const tintHex =
      removedEntry.kind === 'tree'
        ? PALETTE.foliageLight
        : removedEntry.kind === 'road'
          ? PALETTE.roadSurface
          : removedEntry.kind === 'special'
            ? BLOCK_COLOR_HEX[
                removedEntry.color ?? DEFAULT_SPECIAL_COLORS[removedEntry.building]
              ]
            : BLOCK_COLOR_HEX[removedEntry.color];

    const colGroup = this.columnGroups.get(cellKey(col, row));
    const topObj = colGroup?.children[removedLevel];
    if (colGroup && topObj) {
      colGroup.remove(topObj);
      this.exitRoot.add(topObj);
      this.exitAnims.push({
        obj: topObj,
        age: 0,
        duration: 0.19,
        baseY: topObj.position.y,
      });
    }

    const next = [...stack];
    next.pop();
    setStackAt(this.state, col, row, next);

    if (this.mode !== 'creative') {
      if (
        removedEntry.kind === 'special' &&
        removedEntry.paidFree &&
        isUnlockableTool(removedEntry.building)
      ) {
        this.freeCharges[removedEntry.building] =
          (this.freeCharges[removedEntry.building] ?? 0) + 1;
      } else if (removedEntry.paidCost) {
        this.credits = Math.min(999999, this.credits + removedEntry.paidCost.credits);
        this.wood = Math.min(9999, this.wood + removedEntry.paidCost.wood);
        this.stone = Math.min(9999, this.stone + removedEntry.paidCost.stone);
      }
    }

    this.persist();
    this.rebuildColumnWithNeighbors(col, row);
    this.spawnDustBurst(col, row, removedY + 0.18, tintHex, 7);
    this.audio.playRemove(removedLevel);
    this.needsHoverRaycast = this.pointerInside;
    this.emitHud();
  }

  private getEffectiveDeleteMode(): boolean {
    return this.tool === 'delete' || this.shiftHeld;
  }

  private getPreviewHeight(nextLevel: number): number {
    if (!this.tool) return BUILDING.foundationHeight;
    if (this.tool === 'tree') return BUILDING.treeHeight * 0.72;
    if (this.tool === 'road') return BUILDING.roadHeight;
    if (isSpecialTool(this.tool)) return SPECIAL_HEIGHTS[this.tool];
    return nextLevel === 0 ? BUILDING.foundationHeight : BUILDING.wallHeight;
  }

  // ---- Raycasting (Chests, Bridges, Face-Aware Blocks & Ground Planes) ----

  private performHoverRaycast(): void {
    if (
      this.photoMode ||
      this.sailMode ||
      this.showcasePreset !== null ||
      !this.lastPointerEvent ||
      !this.pointerInside ||
      (this.isRightDown && this.rightMovedBeyondClick)
    ) {
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    _ndc.x = ((this.lastPointerEvent.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((this.lastPointerEvent.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);

    const deleteMode = this.getEffectiveDeleteMode();

    // 1. Delete mode: remove closest building OR bridge segment
    if (deleteMode) {
      const targets = [...this.proxyMeshes, ...this.bridgeProxies];
      const hits =
        targets.length > 0
          ? this.raycaster.intersectObjects(targets, false)
          : [];
      if (hits.length > 0) {
        const data = hits[0].object.userData as {
          col: number;
          row: number;
          isBridge?: boolean;
        };
        if (data.isBridge) {
          this.currentPick = {
            kind: 'deleteBridge',
            col: data.col,
            row: data.row,
            level: 0,
            bottomY: BRIDGE_DECK_Y - 0.16,
            height: 0.44,
          };
          this.applyHoverPreview();
          return;
        }
        const stack = getStack(this.state, data.col, data.row);
        if (stack.length > 0) {
          const topLevel = stack.length - 1;
          this.currentPick = {
            kind: 'delete',
            col: data.col,
            row: data.row,
            level: topLevel,
            bottomY: getLevelBottomY(stack, topLevel),
            height: getEntryHeight(stack[topLevel], topLevel),
          };
          this.applyHoverPreview();
          return;
        }
      }
      this.currentPick = null;
      this.applyHoverPreview();
      return;
    }

    // 2. Always let players click glowing treasure chests on discovered islands (campaign only)
    if (this.mode !== 'creative' && this.chestManager.proxyMeshes.length > 0) {
      const chestHits = this.raycaster.intersectObjects(
        this.chestManager.proxyMeshes,
        false,
      );
      if (chestHits.length > 0) {
        const data = chestHits[0].object.userData as {
          chestId: string;
          col: number;
          row: number;
        };
        this.currentPick = {
          kind: 'chest',
          chestId: data.chestId,
          col: data.col,
          row: data.row,
          level: 0,
          bottomY: GRID.tileTopY,
          height: 0.72,
        };
        this.applyHoverPreview();
        return;
      }
    }

    // 2b. Clickable Wood / Stone resource nodes on discovered islands (campaign only)
    if (this.mode !== 'creative' && this.resourceNodes.proxyMeshes.length > 0) {
      const nodeHits = this.raycaster.intersectObjects(
        this.resourceNodes.proxyMeshes,
        false,
      );
      if (nodeHits.length > 0) {
        const data = nodeHits[0].object.userData as {
          nodeId: string;
          col: number;
          row: number;
        };
        this.currentPick = {
          kind: 'resource',
          nodeId: data.nodeId,
          col: data.col,
          row: data.row,
          level: 0,
          bottomY: GRID.tileTopY,
          height: 0.56,
        };
        this.applyHoverPreview();
        return;
      }
    }

    // 2c. Abandoned Shipyard dock / crane / lighthouse click target (campaign only)
    if (this.mode !== 'creative' && this.tool !== 'bridge' && this.shipyard.hitProxies.length > 0) {
      const shipyardHits = this.raycaster.intersectObjects(
        this.shipyard.hitProxies,
        false,
      );
      if (shipyardHits.length > 0) {
        this.currentPick = {
          kind: 'shipyard',
          col: 0,
          row: 0,
          level: 0,
          bottomY: GRID.tileTopY,
          height: 1.0,
        };
        this.applyHoverPreview();
        return;
      }
    }

    // When no tool is selected (toggled off), allow interactive clicks above but skip build placement
    if (!this.tool) {
      this.currentPick = null;
      this.applyHoverPreview();
      return;
    }

    // 3a. 3x3 Island Expansion tool: snap anywhere onto the grid plane inside archipelago bounds
    if (this.tool === 'expand') {
      const hit = this.raycaster.ray.intersectPlane(_gridPlane, _hitPoint);
      if (hit) {
        const col = Math.floor((hit.x + GRID.halfSpan) / GRID.tileSize);
        const row = Math.floor((hit.z + GRID.halfSpan) / GRID.tileSize);
        if (isInArchipelagoBounds(col, row)) {
          this.currentPick = {
            kind: 'expand',
            col,
            row,
            level: 0,
            bottomY: GRID.tileTopY - 0.08,
            height: 0.22,
          };
          this.applyHoverPreview();
          return;
        }
      }
      this.currentPick = null;
      this.applyHoverPreview();
      return;
    }

    // 3b. Bridge tool: snap cleanly onto empty water tiles inside archipelago bounds
    if (this.tool === 'bridge') {
      const hit = this.raycaster.ray.intersectPlane(_waterPlane, _hitPoint);
      if (hit) {
        const col = Math.floor((hit.x + GRID.halfSpan) / GRID.tileSize);
        const row = Math.floor((hit.z + GRID.halfSpan) / GRID.tileSize);
        if (this.canPlaceBridgeAt(col, row)) {
          this.currentPick = {
            kind: 'bridge',
            col,
            row,
            level: 0,
            bottomY: BRIDGE_DECK_Y - 0.16,
            height: 0.36,
          };
          this.applyHoverPreview();
          return;
        }
      }
      this.currentPick = null;
      this.applyHoverPreview();
      return;
    }

    // 4. Standard block / tree / civic / wonder placement
    const blockHits =
      this.proxyMeshes.length > 0
        ? this.raycaster.intersectObjects(this.proxyMeshes, false)
        : [];

    if (blockHits.length > 0) {
      const hit = blockHits[0];
      const { col, row } = hit.object.userData as {
        col: number;
        row: number;
        level: number;
      };

      if (hit.face) {
        _normalMatrix.getNormalMatrix(hit.object.matrixWorld);
        _worldNormal.copy(hit.face.normal).applyMatrix3(_normalMatrix).normalize();

        let targetCol = col;
        let targetRow = row;
        if (_worldNormal.y > 0.6) {
          targetCol = col;
          targetRow = row;
        } else if (Math.abs(_worldNormal.x) > Math.abs(_worldNormal.z)) {
          targetCol = col + (_worldNormal.x > 0 ? 1 : -1);
        } else {
          targetRow = row + (_worldNormal.z > 0 ? 1 : -1);
        }

        if (
          canPlaceAt(this.state, targetCol, targetRow, this.discovered) &&
          (this.mode === 'creative' ||
            (!this.shipyard.isBlockedCell(targetCol, targetRow) &&
              !this.chestManager.isUnclaimedChestAt(targetCol, targetRow)))
        ) {
          const stack = getStack(this.state, targetCol, targetRow);
          const nextLevel = stack.length;
          this.currentPick = {
            kind: 'place',
            col: targetCol,
            row: targetRow,
            level: nextLevel,
            bottomY: getStackTopY(stack),
            height: this.getPreviewHeight(nextLevel),
          };
          this.applyHoverPreview();
          return;
        }
      }

      this.currentPick = null;
      this.applyHoverPreview();
      return;
    }

    const hit = this.raycaster.ray.intersectPlane(_gridPlane, _hitPoint);
    if (!hit) {
      this.currentPick = null;
      this.applyHoverPreview();
      return;
    }

    const col = Math.floor((hit.x + GRID.halfSpan) / GRID.tileSize);
    const row = Math.floor((hit.z + GRID.halfSpan) / GRID.tileSize);

    if (
      canPlaceAt(this.state, col, row, this.discovered) &&
      (this.mode === 'creative' ||
        (!this.shipyard.isBlockedCell(col, row) &&
          !this.chestManager.isUnclaimedChestAt(col, row)))
    ) {
      const stack = getStack(this.state, col, row);
      const nextLevel = stack.length;
      this.currentPick = {
        kind: 'place',
        col,
        row,
        level: nextLevel,
        bottomY: getStackTopY(stack),
        height: this.getPreviewHeight(nextLevel),
      };
    } else {
      this.currentPick = null;
    }
    this.applyHoverPreview();
  }

  private applyHoverPreview(): void {
    if (!this.currentPick) {
      this.blockedReason = null;
      this.hoverPreview.setTarget(null);
      if (!this.isRightDown || !this.rightMovedBeyondClick) {
        this.renderer.domElement.style.cursor = 'default';
      }
      return;
    }

    if (this.currentPick.kind === 'shipyard') {
      this.blockedReason = null;
      this.hoverPreview.setTarget(null);
      this.renderer.domElement.style.cursor = 'pointer';
      return;
    }

    const isDelete =
      this.currentPick.kind === 'delete' ||
      this.currentPick.kind === 'deleteBridge';

    let tintHex: string | undefined;
    let blockedReason: string | null = null;
    if (this.currentPick.kind === 'chest') {
      tintHex = '#ffd66b';
    } else if (this.currentPick.kind === 'resource') {
      tintHex = '#d6b47c';
    } else if (this.currentPick.kind === 'expand') {
      const resolved = this.resolveExpansionFootprint(
        this.currentPick.col,
        this.currentPick.row,
      );
      if (resolved.reason) {
        blockedReason = resolved.reason;
      } else if (
        this.mode !== 'creative' &&
        this.credits < EXPANSION_BLOCK_COST.credits
      ) {
        blockedReason = `Need ${EXPANSION_BLOCK_COST.credits} Cr`;
      }
      if (blockedReason) {
        tintHex = '#d96b59';
      } else if (resolved.islandId) {
        const isl = getIslandById(resolved.islandId);
        tintHex = getIslandFloorHex(isl.theme, this.mode === 'creative');
      }
    } else if (this.currentPick.kind === 'bridge') {
      if (
        this.mode !== 'creative' &&
        this.isBridgeClipperBlocked(this.currentPick.col, this.currentPick.row)
      ) {
        blockedReason = 'Need Expedition Clipper';
      } else if (this.mode !== 'creative') {
        const c = BRIDGE_TILE_COST;
        if (this.credits < c.credits) blockedReason = `Need ${c.credits} Cr`;
        else if (this.wood < c.wood) blockedReason = `Need ${c.wood} Wood`;
        else if (this.stone < c.stone) blockedReason = `Need ${c.stone} Stone`;
      }
      tintHex = blockedReason ? '#d96b59' : '#c99b6d';
    } else if (this.currentPick.kind === 'place') {
      if (this.tool === 'tree') {
        tintHex = PALETTE.foliageLight;
      } else if (this.tool === 'road') {
        tintHex = PALETTE.roadSurface;
      } else if (isBlockColorTool(this.tool)) {
        tintHex = BLOCK_COLOR_HEX[this.tool];
      } else if (isSpecialTool(this.tool)) {
        // Building color is independent of any foundation block color underneath
        tintHex = BLOCK_COLOR_HEX[this.activeColor];
      }

      if (!blockedReason && this.mode !== 'creative' && this.tool && this.tool !== 'delete') {
        const unlockId = isUnlockableTool(this.tool) ? this.tool : null;
        const hasFree = Boolean(
          unlockId &&
            grantsFreeCharge(unlockId) &&
            (this.freeCharges[unlockId] ?? 0) > 0,
        );
        if (!hasFree) {
          const cost = getToolPlacementCost(this.tool);
          if (this.credits < cost.credits) blockedReason = `Need ${cost.credits} Cr`;
          else if (this.wood < cost.wood) blockedReason = `Need ${cost.wood} Wood`;
          else if (this.stone < cost.stone) blockedReason = `Need ${cost.stone} Stone`;
        }
      }
    }

    this.blockedReason = blockedReason;
    if (blockedReason) {
      const world = cellToWorldXZ(this.currentPick.col, this.currentPick.row);
      this.blockedWorldPos.set(
        world.x,
        this.currentPick.bottomY + Math.max(0.65, this.currentPick.height + 0.35),
        world.z,
      );
    }

    const target: HoverTarget = {
      col: this.currentPick.col,
      row: this.currentPick.row,
      bottomY: this.currentPick.bottomY,
      height: this.currentPick.height,
      rotationY: this.rotationQuarter * (Math.PI / 2),
      mode: isDelete ? 'delete' : blockedReason ? 'blocked' : 'place',
      tintHex,
      footprintSize: this.currentPick.kind === 'expand' ? 3 : 1,
    };
    this.hoverPreview.setTarget(target);
    this.renderer.domElement.style.cursor = blockedReason ? 'not-allowed' : 'pointer';
  }

  // ---- Input Binding ----

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('contextmenu', this.onContextMenu);
    el.addEventListener('mousedown', this.onMouseDown);
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  private unbindEvents(): void {
    const el = this.renderer.domElement;
    el.removeEventListener('contextmenu', this.onContextMenu);
    el.removeEventListener('mousedown', this.onMouseDown);
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    el.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 1) {
      e.preventDefault();
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (e.button === 1) {
      e.preventDefault();
      this.isPanning = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.renderer.domElement.style.cursor = 'grabbing';
      this.hoverPreview.setTarget(null);
      return;
    }
    if (e.button === 2 || ((this.photoMode || this.orbitMode) && e.button === 0)) {
      this.isRightDown = true;
      this.rightMovedBeyondClick = false;
      this.rightDownX = e.clientX;
      this.rightDownY = e.clientY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.isPanning = this.mode !== 'creative' || (e.button === 2 && e.shiftKey);
      if (this.photoMode || this.orbitMode) {
        this.renderer.domElement.style.cursor = 'grabbing';
      }
    } else if (e.button === 0) {
      this.isLeftDown = true;
      this.leftDownX = e.clientX;
      this.leftDownY = e.clientY;
      this.lastPointerEvent = e;
      this.pointerInside = true;
    }
  };

  private panCameraByPixels(dx: number, dy: number): void {
    const height = Math.max(1, this.renderer.domElement.clientHeight || window.innerHeight);
    const worldPerPx = this.currentFrustum / height;
    const sinA = Math.sin(this.currentAzimuth);
    const cosA = Math.cos(this.currentAzimuth);
    const forwardScale = 1 / Math.max(0.28, Math.cos(this.currentPolar));
    const rightMove = -dx * worldPerPx;
    const forwardMove = dy * worldPerPx * forwardScale;
    this.panTargetX = THREE.MathUtils.clamp(
      this.panTargetX + cosA * rightMove - sinA * forwardMove,
      -48,
      48,
    );
    this.panTargetZ = THREE.MathUtils.clamp(
      this.panTargetZ - sinA * rightMove - cosA * forwardMove,
      -48,
      48,
    );
    if (this.focusedIsland !== null) {
      this.checkClearFocusedIsland();
    }
  }

  private checkClearFocusedIsland(): void {
    if (!this.focusedIsland) return;
    const cx =
      this.focusedIsland === 'main'
        ? _islandHomeTarget.x
        : getIslandById(this.focusedIsland).centerX;
    const cz =
      this.focusedIsland === 'main'
        ? _islandHomeTarget.z
        : getIslandById(this.focusedIsland).centerZ;
    if (Math.hypot(this.panTargetX - cx, this.panTargetZ - cz) > 2.2) {
      this.focusedIsland = null;
      this.emitHud();
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.isPanning && !this.isRightDown) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.panCameraByPixels(dx, dy);
      return;
    }

    if (this.isRightDown) {
      const totalDist = Math.hypot(
        e.clientX - this.rightDownX,
        e.clientY - this.rightDownY,
      );
      if (totalDist > 5) {
        this.rightMovedBeyondClick = true;
        this.renderer.domElement.style.cursor = 'grabbing';
        this.hoverPreview.setTarget(null);
      }
      if (this.rightMovedBeyondClick) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        if (this.isPanning || this.mode !== 'creative') {
          this.panCameraByPixels(dx, dy);
        } else {
          this.targetAzimuth -= dx * CAMERA_CONFIG.orbitDragSpeed;
          this.targetPolar = THREE.MathUtils.clamp(
            this.targetPolar - dy * CAMERA_CONFIG.orbitDragSpeed * 0.85,
            CAMERA_CONFIG.minPolar,
            CAMERA_CONFIG.maxPolar,
          );
        }
        return;
      }
    }

    if (this.photoMode || this.orbitMode) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;

    this.pointerInside = inside;
    if (inside) {
      this.lastPointerEvent = e;
      this.needsHoverRaycast = true;
    } else {
      this.currentPick = null;
      this.applyHoverPreview();
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button === 1 && this.isPanning && !this.isRightDown) {
      this.isPanning = false;
      this.renderer.domElement.style.cursor =
        this.photoMode || this.orbitMode ? 'grab' : 'default';
      this.needsHoverRaycast = !this.photoMode && !this.orbitMode && this.pointerInside;
      return;
    }
    if (
      (e.button === 2 || ((this.photoMode || this.orbitMode) && e.button === 0)) &&
      this.isRightDown
    ) {
      const wasClick = !this.rightMovedBeyondClick;
      this.isRightDown = false;
      this.rightMovedBeyondClick = false;
      this.isPanning = false;
      this.renderer.domElement.style.cursor =
        this.photoMode || this.orbitMode ? 'grab' : 'default';

      if (wasClick && !this.photoMode && !this.orbitMode) {
        this.lastPointerEvent = e;
        this.pointerInside = true;
        const prevShift = this.shiftHeld;
        this.shiftHeld = true;
        this.performHoverRaycast();
        this.shiftHeld = prevShift;
        if (this.currentPick?.kind === 'delete') {
          this.tryDeleteAtPick(this.currentPick.col, this.currentPick.row);
        } else if (this.currentPick?.kind === 'deleteBridge') {
          this.tryDeleteBridge(this.currentPick.col, this.currentPick.row);
        }
        this.needsHoverRaycast = true;
      } else {
        this.needsHoverRaycast = !this.photoMode && !this.orbitMode && this.pointerInside;
      }
    } else if (e.button === 0 && this.isLeftDown) {
      this.isLeftDown = false;
      if (this.photoMode || this.orbitMode) return;
      const moveDist = Math.hypot(
        e.clientX - this.leftDownX,
        e.clientY - this.leftDownY,
      );
      if (moveDist <= 10) {
        if (this.sailMode && this.activeShip) {
          const rect = this.renderer.domElement.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            this.raycaster.setFromCamera(_ndc, this.camera);
            const waterHit = this.raycaster.ray.intersectPlane(
              _sailWaterPlane,
              _hitPoint,
            );
            if (waterHit) {
              this.shipController.setTarget(waterHit.x, waterHit.z);
              this.audio.playSoftTick(true);
            }
          }
          return;
        }
        if (this.showcasePreset !== null) {
          return;
        }
        this.lastPointerEvent = e;
        this.pointerInside = true;
        this.performHoverRaycast();
        if (this.currentPick) {
          switch (this.currentPick.kind) {
            case 'delete':
              this.tryDeleteAtPick(this.currentPick.col, this.currentPick.row);
              break;
            case 'deleteBridge':
              this.tryDeleteBridge(this.currentPick.col, this.currentPick.row);
              break;
            case 'expand':
              this.tryPlaceExpansion(this.currentPick.col, this.currentPick.row);
              break;
            case 'bridge':
              this.tryPlaceBridge(this.currentPick.col, this.currentPick.row);
              break;
            case 'chest':
              if (this.currentPick.chestId) {
                this.tryClaimChest(this.currentPick.chestId);
              }
              break;
            case 'resource':
              if (this.currentPick.nodeId) {
                this.tryHarvestResourceNode(this.currentPick.nodeId);
              }
              break;
            case 'shipyard':
              this.onShipyardClick?.();
              break;
            case 'place':
              this.tryPlaceAtPick(this.currentPick);
              break;
          }
        }
      }
    }
  };

  private onPointerCancel = (): void => {
    this.isRightDown = false;
    this.rightMovedBeyondClick = false;
    this.isPanning = false;
    this.isLeftDown = false;
    this.renderer.domElement.style.cursor = 'default';
  };

  private onPointerLeave = (): void => {
    this.pointerInside = false;
    this.needsHoverRaycast = false;
    this.currentPick = null;
    this.hoverPreview.setTarget(null);
    if (!this.isRightDown) {
      this.renderer.domElement.style.cursor = 'default';
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const zoomFactor = Math.exp(e.deltaY * 0.0012);
    this.targetFrustum = THREE.MathUtils.clamp(
      this.targetFrustum * zoomFactor,
      CAMERA_CONFIG.minFrustum,
      CAMERA_CONFIG.maxFrustum,
    );
    this.needsHoverRaycast = this.pointerInside;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.inputPaused) {
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) {
        this.redo();
      } else {
        this.undo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
      e.preventDefault();
      this.redo();
      return;
    }

    if (e.key === 'Shift' && !this.shiftHeld) {
      this.shiftHeld = true;
      this.needsHoverRaycast = this.pointerInside;
    }

    if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey && !this.photoMode) {
      e.preventDefault();
      this.rotatePlacement();
      return;
    }

    if (
      (e.code === 'KeyH' || e.code === 'Home') &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      this.focusIsland('main');
      return;
    }

    if (
      e.code === 'KeyQ' ||
      e.code === 'KeyE' ||
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      this.heldKeys.add(e.code);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.key === 'Shift') {
      this.shiftHeld = false;
      this.needsHoverRaycast = this.pointerInside;
    }
    this.heldKeys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.heldKeys.clear();
    this.shiftHeld = false;
    this.isRightDown = false;
    this.rightMovedBeyondClick = false;
    this.isPanning = false;
    this.isLeftDown = false;
    this.renderer.domElement.style.cursor = 'default';
  };

  // ---- Resize, Camera & Animation Loop ----

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.aspect = width / height;
    this.appliedFrustum = -1;
    this.updateCameraProjection();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
  }

  private updateCameraProjection(): void {
    if (Math.abs(this.currentFrustum - this.appliedFrustum) < 0.0001) return;
    this.appliedFrustum = this.currentFrustum;
    const halfH = this.currentFrustum / 2;
    const halfW = halfH * this.aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  private updateCameraTransform(): void {
    const r = CAMERA_CONFIG.distance;
    const sinP = Math.sin(this.currentPolar);
    const x = _target.x + r * sinP * Math.sin(this.currentAzimuth);
    const y = _target.y + r * Math.cos(this.currentPolar);
    const z = _target.z + r * sinP * Math.cos(this.currentAzimuth);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(_target);
  }

  private updateAnimations(dt: number): void {
    // 1. Placement spring/bounce scale-in (easeOutBack)
    for (let i = this.popAnims.length - 1; i >= 0; i--) {
      const a = this.popAnims[i];
      a.age += dt;
      const t = Math.min(1, a.age / a.duration);
      const back = easeOutBack(t);
      const sy = Math.max(0.05, back);
      const sxz = Math.max(0.05, 0.28 + back * 0.72 + (1 - sy) * 0.14);
      a.obj.scale.set(sxz, sy, sxz);
      if (t >= 1) {
        a.obj.scale.set(1, 1, 1);
        this.popAnims.splice(i, 1);
      }
    }

    // 2. Deletion quick shrink/pop exit animation
    for (let i = this.exitAnims.length - 1; i >= 0; i--) {
      const e = this.exitAnims[i];
      e.age += dt;
      const t = Math.min(1, e.age / e.duration);
      const popScale =
        t < 0.25 ? 1 + (t / 0.25) * 0.12 : 1.12 * (1 - (t - 0.25) / 0.75);
      e.obj.scale.setScalar(Math.max(0.001, popScale));
      e.obj.position.y = e.baseY + Math.sin(t * Math.PI) * 0.18;
      if (t >= 1) {
        this.exitRoot.remove(e.obj);
        this.exitAnims.splice(i, 1);
      }
    }

    // 3. Gentle coastal breeze sway on placed trees
    for (let i = 0; i < this.swayTargets.length; i++) {
      const tree = this.swayTargets[i];
      const phase = tree.userData.swayPhase as number;
      const amp = tree.userData.swayAmp as number;
      tree.rotation.z = Math.sin(this.elapsedSeconds * 1.45 + phase) * amp;
      tree.rotation.x =
        Math.cos(this.elapsedSeconds * 1.08 + phase * 1.3) * (amp * 0.65);
    }

    // 3b. Gentle spinning windmill sails
    for (let i = 0; i < this.spinTargets.length; i++) {
      const spinner = this.spinTargets[i];
      const speed = spinner.userData.spinSpeed as number;
      spinner.rotation.z -= speed * dt;
    }

    // 4. Drifting tinted pastel dust puffs
    for (let i = 0; i < this.dustPool.length; i++) {
      const p = this.dustPool[i];
      if (!p.active) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt * (1 - t * 0.65);
      p.mesh.position.y += p.vy * dt * (1 - t * 0.72);
      p.mesh.position.z += p.vz * dt * (1 - t * 0.65);
      const sc = p.startScale * (1 - t * 0.85);
      p.mesh.scale.setScalar(Math.max(0.01, sc));
      p.mat.opacity = 0.82 * (1 - t);
    }

    // 5. Tumbling golden confetti bursts (treasure chests & island discovery)
    for (let i = 0; i < this.confettiPool.length; i++) {
      const c = this.confettiPool[i];
      if (!c.active) continue;
      c.age += dt;
      const t = c.age / c.life;
      if (t >= 1) {
        c.active = false;
        c.mesh.visible = false;
        continue;
      }
      c.vy -= 5.8 * dt; // soft gravity
      c.mesh.position.x += c.vx * dt * (1 - t * 0.45);
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt * (1 - t * 0.45);
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
      c.mesh.rotation.z += c.rz * dt;
      c.mat.opacity = Math.max(0, 1 - t * t);
    }

    // 6. Outer island mist reveal transitions, treasure chests, resource nodes, shipyard & ocean POIs
    for (const outer of this.outerIslands) {
      outer.update(this.elapsedSeconds, dt);
    }
    this.chestManager.update(this.elapsedSeconds, dt);
    this.resourceNodes.update(this.elapsedSeconds, dt);
    this.shipyard.update(this.elapsedSeconds, dt);
    this.oceanPois.update(this.elapsedSeconds, dt);

    // 6b. Player vessel steering (ONLY when explicitly in Sail Mode).
    // In Build Mode, the boat stays anchored stationary at the Shipyard dock with a gentle vertical bob.
    if (this.sailMode && this.activeShip) {
      let steerX = 0;
      let steerZ = 0;
      let fwd = 0;
      let right = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) fwd += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) fwd -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) right += 1;
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) right -= 1;
      if (fwd !== 0 || right !== 0) {
        const sinA = Math.sin(this.currentAzimuth);
        const cosA = Math.cos(this.currentAzimuth);
        // Forward is opposite camera offset (-sinA, -cosA); right is (cosA, -sinA)
        steerX = -sinA * fwd + cosA * right;
        steerZ = -cosA * fwd - sinA * right;
      }
      this.shipController.update(
        this.elapsedSeconds,
        dt,
        steerX,
        steerZ,
        this.sailArea === 'main',
        this.sailArea,
      );
    } else if (this.activeShip) {
      this.shipController.updateDockedBob(this.elapsedSeconds);
    }

    // 6c. Ocean fog dissolution, outer-island sailing discovery & salvage detection
    if (this.sailMode && this.activeShip) {
      const shipDef = getShipDef(this.activeShip);

      // Sailing close to any undiscovered outer island in Main Waters discovers it!
      if (this.sailArea === 'main') {
        for (const isl of OUTER_ISLANDS) {
          if (this.discovered.has(isl.id)) continue;
          const dx = Math.max(0, Math.abs(this.shipController.x - isl.centerX) - isl.halfWidth);
          const dz = Math.max(0, Math.abs(this.shipController.z - isl.centerZ) - isl.halfDepth);
          if (Math.hypot(dx, dz) <= 4.4) {
            this.discoverOuterIsland(isl.id);
          }
        }
      }

      const newlyRevealed = this.oceanPois.tryRevealAround(
        this.shipController.x,
        this.shipController.z,
        shipDef.revealRadius,
      );
      if (newlyRevealed.length > 0) {
        for (const p of newlyRevealed) {
          this.revealedPois.add(p.id);
          this.audio.playDiscoveryFanfare();
          this.onToast?.({ kind: 'poiRevealed', poiName: p.name });
        }
        this.persist();
        this.emitHud();
      }

      const near = this.oceanPois.getInteractableAt(
        this.shipController.x,
        this.shipController.z,
      );
      if (!near) {
        this.lastNotifiedPoiId = null;
      } else if (this.lastNotifiedPoiId !== near.def.id) {
        this.lastNotifiedPoiId = near.def.id;
        if (shipDef.tier < near.def.requiredTier && near.needsSalvage) {
          this.audio.playSoftTick(false);
          this.onSalvageEvent?.({
            poiId: near.def.id,
            name: near.def.name,
            description: near.def.description,
            credits: 0,
            wood: 0,
            stone: 0,
            blockedByTier: near.def.requiredTier === 3 ? 3 : 2,
          });
        } else {
          let earnedCredits = 0;
          let earnedWood = 0;
          let earnedStone = 0;
          let earnedBlueprint: BlueprintId | undefined;
          let blueprintNeedsClipper = false;
          let blueprintNeedsTier: 2 | 3 | undefined;

          if (near.needsSalvage) {
            this.salvagedPois.add(near.def.id);
            earnedCredits = near.def.credits;
            earnedWood = near.def.wood;
            earnedStone = near.def.stone;
            this.credits += earnedCredits;
            this.wood = Math.min(9999, this.wood + earnedWood);
            this.stone = Math.min(9999, this.stone + earnedStone);
          }

          if (near.needsBlueprint && near.def.blueprint) {
            const minBpTier = near.def.blueprintMinTier ?? 3;
            if (shipDef.tier >= minBpTier) {
              this.salvagedBlueprints.add(near.def.blueprint);
              earnedBlueprint = near.def.blueprint;
            } else {
              blueprintNeedsTier = minBpTier === 2 ? 2 : 3;
              if (minBpTier >= 3) blueprintNeedsClipper = true;
            }
          }

          if (earnedCredits > 0 || earnedBlueprint) {
            this.spawnConfettiBurst(near.def.x, 1.35, near.def.z, 34, 1.8);
            this.audio.playTreasureChime();
          }

          this.oceanPois.syncState(
            this.revealedPois,
            this.salvagedPois,
            this.salvagedBlueprints,
            false,
          );
          this.onSalvageEvent?.({
            poiId: near.def.id,
            name: near.def.name,
            description: near.def.description,
            credits: earnedCredits,
            wood: earnedWood,
            stone: earnedStone,
            blueprint: earnedBlueprint,
            blueprintNeedsClipper,
            blueprintNeedsTier,
          });
          this.persist();
          this.emitHud();
        }
      }

      if (this.sailMode) {
        this.nearestHudTimer += dt;
        if (this.nearestHudTimer >= 0.75) {
          this.nearestHudTimer = 0;
          this.emitHud();
        }
      }
    }

    // 7. Balanced continuous passive Wood, Stone, Food, Rent & Settler Ferry simulation (campaign only)
    if (!this.photoMode && this.mode !== 'creative') {
      const rates = computeResourceRates(this.state, this.discovered);
      const sim = computeTownSimulation(
        this.state,
        this.discovered,
        this.population,
        this.peakPopulation,
        this.food,
        this.shipyardStage,
      );
      const weatherCropBoost = this.weather.getMeta().cropMultiplier;
      const effectiveFoodRate =
        sim.netFoodPerMin + sim.foodPerMin * (weatherCropBoost - 1);
      this.woodTickTimer += (rates.woodPerMin / 60) * dt;
      this.stoneTickTimer += (rates.stonePerMin / 60) * dt;
      this.foodTickTimer += (effectiveFoodRate / 60) * dt;
      this.rentTickTimer += (sim.rentPerMin / 60) * dt;
      let earned = false;

      if (this.woodTickTimer >= 1) {
        const gainedWood = Math.floor(this.woodTickTimer);
        this.woodTickTimer -= gainedWood;
        if (this.wood < 9999) {
          this.wood = Math.min(9999, this.wood + gainedWood);
          earned = true;
        }
      }

      if (this.stoneTickTimer >= 1) {
        const gainedStone = Math.floor(this.stoneTickTimer);
        this.stoneTickTimer -= gainedStone;
        if (this.stone < 9999) {
          this.stone = Math.min(9999, this.stone + gainedStone);
          earned = true;
        }
      }

      if (Math.abs(this.foodTickTimer) >= 1) {
        const deltaFood = Math.trunc(this.foodTickTimer);
        this.foodTickTimer -= deltaFood;
        const nextFood = Math.max(0, Math.min(9999, this.food + deltaFood));
        if (nextFood !== this.food) {
          this.food = nextFood;
          earned = true;
        }
      }

      if (this.rentTickTimer >= 1) {
        const gainedRent = Math.floor(this.rentTickTimer);
        this.rentTickTimer -= gainedRent;
        if (gainedRent > 0 && this.credits < 999999) {
          this.credits = Math.min(999999, this.credits + gainedRent);
          earned = true;
        }
      }

      this.updateSettlerFerry(dt, sim);

      if (earned) {
        this.persist();
        this.emitHud();
      }
    }
  }

  private buildSettlerFerryMesh(): THREE.Group {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
      color: '#f2e8d8',
      roughness: 0.78,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#5fa89f',
      roughness: 0.74,
    });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: '#fff9ef',
      roughness: 0.82,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#d47f62',
      roughness: 0.8,
    });
    const lanternMat = new THREE.MeshBasicMaterial({ color: '#ffd87a' });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 1.32), hullMat);
    hull.position.y = 0.08;
    hull.castShadow = true;
    g.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 1.24), stripeMat);
    stripe.position.y = 0.16;
    g.add(stripe);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.68), cabinMat);
    cabin.position.set(0, 0.36, -0.05);
    cabin.castShadow = true;
    g.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.76), roofMat);
    roof.position.set(0, 0.56, -0.05);
    roof.castShadow = true;
    g.add(roof);

    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 4), hullMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1.12, 1, 0.55);
    bow.position.set(0, 0.08, 0.82);
    g.add(bow);

    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), lanternMat);
    lantern.position.set(0, 0.68, 0.22);
    g.add(lantern);

    return g;
  }

  private updateSettlerFerry(dt: number, sim: TownSimulationStats): void {
    const ferry = this.settlerFerryGroup;
    if (!ferry) return;
    const inMain = this.sailArea === 'main';

    if (!inMain) {
      ferry.visible = false;
      return;
    }

    if (this.settlerFerryPhase === 'idle') {
      if (!sim.canAttractSettler) {
        this.settlerTimer = Math.max(this.settlerTimer, 4);
        return;
      }
      this.settlerTimer -= dt;
      if (this.settlerTimer <= 0) {
        const pose = this.shipyard.getLaunchPose(_launchPos);
        const dirX = Math.sin(pose.yaw);
        const dirZ = Math.cos(pose.yaw);
        // Approach slightly offset from the moored player boat so they never overlap
        const sideX = dirZ * 2.2;
        const sideZ = -dirX * 2.2;
        this.settlerFerryDock.set(pose.x + sideX, 0.04, pose.z + sideZ);
        this.settlerFerryOrigin.set(
          this.settlerFerryDock.x + dirX * 16,
          0.04,
          this.settlerFerryDock.z + dirZ * 16,
        );
        const room = Math.max(1, sim.housingCap - this.population);
        this.settlerFerryBatch = Math.min(room, sim.happiness >= 75 ? 3 : sim.happiness >= 60 ? 2 : 1);
        this.settlerFerryT = 0;
        this.settlerFerryPhase = 'approaching';
        ferry.visible = true;
        ferry.position.copy(this.settlerFerryOrigin);
      }
      return;
    }

    ferry.visible = true;
    const bob = Math.sin(this.elapsedSeconds * 2.2) * 0.045;

    if (this.settlerFerryPhase === 'approaching') {
      this.settlerFerryT = Math.min(1, this.settlerFerryT + dt * 0.14);
      const ease = 1 - Math.pow(1 - this.settlerFerryT, 2);
      ferry.position.lerpVectors(this.settlerFerryOrigin, this.settlerFerryDock, ease);
      ferry.position.y = 0.04 + bob;
      ferry.lookAt(this.settlerFerryDock.x, ferry.position.y, this.settlerFerryDock.z);
      if (this.settlerFerryT >= 1) {
        this.settlerFerryPhase = 'docked';
        this.settlerFerryT = 0;
        // Drop off new settlers!
        const latestSim = computeTownSimulation(
          this.state,
          this.discovered,
          this.population,
          this.peakPopulation,
          this.food,
          this.shipyardStage,
        );
        const allowed = Math.min(
          this.settlerFerryBatch,
          Math.max(0, latestSim.housingCap - this.population),
        );
        if (allowed > 0) {
          this.population += allowed;
          this.peakPopulation = Math.max(this.peakPopulation, this.population);
          this.spawnConfettiBurst(
            this.settlerFerryDock.x,
            0.9,
            this.settlerFerryDock.z,
            14,
            0.8,
          );
          this.audio.playPlace(2, false);
          this.onToast?.({
            kind: 'settlerArrived',
            count: allowed,
            population: this.population,
          });
          this.persist();
          this.emitHud();
        }
      }
    } else if (this.settlerFerryPhase === 'docked') {
      this.settlerFerryT += dt;
      ferry.position.y = 0.04 + bob;
      if (this.settlerFerryT >= 2.4) {
        this.settlerFerryPhase = 'departing';
        this.settlerFerryT = 0;
      }
    } else if (this.settlerFerryPhase === 'departing') {
      this.settlerFerryT = Math.min(1, this.settlerFerryT + dt * 0.16);
      const ease = this.settlerFerryT * this.settlerFerryT;
      ferry.position.lerpVectors(this.settlerFerryDock, this.settlerFerryOrigin, ease);
      ferry.position.y = 0.04 + bob;
      ferry.lookAt(this.settlerFerryOrigin.x, ferry.position.y, this.settlerFerryOrigin.z);
      if (this.settlerFerryT >= 1) {
        this.settlerFerryPhase = 'idle';
        ferry.visible = false;
        const departSim = computeTownSimulation(
          this.state,
          this.discovered,
          this.population,
          this.peakPopulation,
          this.food,
          this.shipyardStage,
        );
        this.settlerTimer = departSim.sicknessActive ? 34 : 18;
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedSeconds += dt;

    let orbitDir = 0;
    if (this.heldKeys.has('KeyQ')) orbitDir -= 1;
    if (this.heldKeys.has('KeyE')) orbitDir += 1;
    if (orbitDir !== 0) {
      this.targetAzimuth += orbitDir * CAMERA_CONFIG.orbitKeySpeed * dt;
      this.needsHoverRaycast = this.pointerInside;
    }

    const prevAzimuth = this.currentAzimuth;
    const prevPolar = this.currentPolar;
    const prevFrustum = this.currentFrustum;
    const lambda = CAMERA_CONFIG.dampingLambda;

    this.currentAzimuth = THREE.MathUtils.damp(
      this.currentAzimuth,
      this.targetAzimuth,
      lambda,
      dt,
    );
    if (this.mode === 'creative') {
      this.currentPolar = THREE.MathUtils.damp(
        this.currentPolar,
        this.targetPolar,
        lambda,
        dt,
      );
    } else {
      // Keep Island Life Sim locked to the standard ISO tilt angle (Q/E still rotates around it)
      this.targetPolar = CAMERA_CONFIG.initialPolar;
      this.currentPolar = CAMERA_CONFIG.initialPolar;
    }
    this.currentFrustum = THREE.MathUtils.damp(
      this.currentFrustum,
      this.targetFrustum,
      lambda,
      dt,
    );

    // Smoothly track the sailing ship in Sail Mode, or pan/focus smoothly across islands otherwise
    if (this.sailMode && this.activeShip) {
      _desiredTarget.set(this.shipController.x, 0.4, this.shipController.z);
      this.panTargetX = this.shipController.x;
      this.panTargetZ = this.shipController.z;
    } else {
      let panFwd = 0;
      let panRight = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) panFwd += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) panFwd -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) panRight += 1;
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) panRight -= 1;
      if (panFwd !== 0 || panRight !== 0) {
        const len = Math.hypot(panFwd, panRight);
        const nf = panFwd / len;
        const nr = panRight / len;
        const sinA = Math.sin(this.currentAzimuth);
        const cosA = Math.cos(this.currentAzimuth);
        const panSpeed = Math.max(10, this.currentFrustum * 0.72) * dt;
        this.panTargetX = THREE.MathUtils.clamp(
          this.panTargetX + (-sinA * nf + cosA * nr) * panSpeed,
          -48,
          48,
        );
        this.panTargetZ = THREE.MathUtils.clamp(
          this.panTargetZ + (-cosA * nf - sinA * nr) * panSpeed,
          -48,
          48,
        );
        this.needsHoverRaycast = this.pointerInside;
        if (this.focusedIsland !== null) {
          this.checkClearFocusedIsland();
        }
      }
      _desiredTarget.set(this.panTargetX, _islandHomeTarget.y, this.panTargetZ);
    }
    const targetMoved = _target.distanceToSquared(_desiredTarget) > 0.0004;
    if (targetMoved) {
      const followAlpha = 1 - Math.exp(-(this.sailMode ? 4.5 : 7.5) * dt);
      _target.lerp(_desiredTarget, followAlpha);
    }

    const cameraMoved =
      targetMoved ||
      Math.abs(this.currentAzimuth - prevAzimuth) > 0.0001 ||
      Math.abs(this.currentPolar - prevPolar) > 0.0001 ||
      Math.abs(this.currentFrustum - prevFrustum) > 0.0001;

    this.updateCameraProjection();
    this.updateCameraTransform();

    if (this.needsHoverRaycast || (cameraMoved && this.pointerInside)) {
      this.needsHoverRaycast = false;
      this.performHoverRaycast();
    }

    // Dynamic Weather cycle, 3D rain streaks, water choppiness & soft thunder
    const weatherSnap = this.weather.update(dt, _target.x, _target.z);
    this.lastRainIntensity = weatherSnap.rainIntensity;
    this.water.setWeatherChopBoost(weatherSnap.waveBoost);
    this.audio.setWeatherIntensity(
      weatherSnap.rainIntensity,
      weatherSnap.windFactor,
    );

    // Smooth Day / Sunset / Night transitions across sky, sea, clouds, lanterns & windows
    this.atmosphere.update(
      dt,
      (vals) => {
        this.water.setColors(
          vals.waterShallow,
          vals.waterDeep,
          vals.waterHorizon,
          vals.waterFoam,
          vals.waterSunColor,
          vals.sunDir,
        );
        this.ambientLife.setStyle(
          vals.cloudColor,
          vals.cloudOpacity,
          vals.lanternGlow,
        );
        this.assets.setWindowGlow(vals.windowGlow);
        this.specialAssets.setNightGlow(vals.windowGlow, vals.lanternGlow);
        this.bridgeLib.setNightGlow(vals.lanternGlow);
        this.shipyard.setNightGlow(vals.lanternGlow);
        this.shipController.setNightGlow(vals.lanternGlow);
      },
      {
        cloudDarkness: weatherSnap.cloudDarkness,
        sunFactor: weatherSnap.sunFactor,
        fogNearScale: weatherSnap.fogNearScale,
        fogFarScale: weatherSnap.fogFarScale,
        lightningFlash: weatherSnap.lightningFlash,
      },
    );
    const liveTime = this.atmosphere.getTimeOfDay();
    if (liveTime !== this.lastEmittedTimeOfDay) {
      this.lastEmittedTimeOfDay = liveTime;
      this.emitHud();
    }

    this.ambientLife.update(this.elapsedSeconds, dt);
    this.townsfolk.update(dt, this.lastRainIntensity);
    this.updateAnimations(dt);
    this.water.update(this.elapsedSeconds, dt);
    this.hoverPreview.update(dt);

    // Imperatively position floating on-canvas blocked-placement reason tag
    if (this.blockedHintEl) {
      if (!this.blockedReason || !this.currentPick || this.photoMode || this.sailMode) {
        this.blockedHintEl.style.opacity = '0';
      } else {
        _shipyardProj.copy(this.blockedWorldPos).project(this.camera);
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        const sx = (_shipyardProj.x * 0.5 + 0.5) * w;
        const sy = (-_shipyardProj.y * 0.5 + 0.5) * h;
        const onScreen =
          _shipyardProj.z >= -1 &&
          _shipyardProj.z <= 1 &&
          sx >= 24 &&
          sx <= w - 24 &&
          sy >= 24 &&
          sy <= h - 24;
        if (onScreen) {
          this.blockedHintEl.textContent = this.blockedReason;
          this.blockedHintEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
          this.blockedHintEl.style.opacity = '1';
        } else {
          this.blockedHintEl.style.opacity = '0';
        }
      }
    }

    // Imperatively position the floating diegetic Shipyard badge (hidden in Creative Mode & until unlocked)
    if (this.shipyardBadgeEl) {
      if (
        this.mode === 'creative' ||
        this.photoMode ||
        this.sailMode ||
        !this.discovered.has('cliff')
      ) {
        this.shipyardBadgeEl.style.opacity = '0';
        this.shipyardBadgeEl.style.pointerEvents = 'none';
      } else {
        this.shipyard.getSignWorldPos(_shipyardProj);
        _shipyardProj.project(this.camera);
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        const sx = (_shipyardProj.x * 0.5 + 0.5) * w;
        const sy = (-_shipyardProj.y * 0.5 + 0.5) * h;
        const onScreen =
          _shipyardProj.z >= -1 &&
          _shipyardProj.z <= 1 &&
          sx >= 24 &&
          sx <= w - 24 &&
          sy >= 24 &&
          sy <= h - 24;
        if (onScreen) {
          this.shipyardBadgeEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
          this.shipyardBadgeEl.style.opacity = '1';
          this.shipyardBadgeEl.style.pointerEvents = 'auto';
        } else {
          this.shipyardBadgeEl.style.opacity = '0';
          this.shipyardBadgeEl.style.pointerEvents = 'none';
        }
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();

    this.audio.dispose();
    this.scene.remove(
      this.island.group,
      this.water.mesh,
      this.ambientLife.group,
      this.weather.rainLines,
      this.townsfolk.group,
      this.hoverPreview.group,
      this.expansionsRoot,
      this.buildingsRoot,
      this.bridgesRoot,
      this.showcaseRoot,
      this.chestManager.group,
      this.resourceNodes.group,
      this.shipyard.group,
      this.oceanPois.group,
      this.harborTraffic.group,
      this.harborTraffic.wakeGroup,
      this.shipController.group,
      this.shipController.wakeGroup,
      this.shipController.waypointMesh,
      this.exitRoot,
      this.proxiesRoot,
      this.bridgeProxiesRoot,
      this.dustGroup,
      this.confettiGroup,
    );
    if (this.settlerFerryGroup) {
      this.scene.remove(this.settlerFerryGroup);
      this.settlerFerryGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.material instanceof THREE.Material) obj.material.dispose();
        }
      });
      this.settlerFerryGroup = null;
    }

    for (const outer of this.outerIslands) {
      this.scene.remove(outer.group);
      outer.dispose();
    }

    this.proxyGeo.dispose();
    this.proxyMat.dispose();
    this.dustGeo.dispose();
    this.dustPool.forEach((p) => p.mat.dispose());
    this.confettiGeo.dispose();
    this.confettiPool.forEach((c) => c.mat.dispose());
    this.assets.dispose();
    this.specialAssets.dispose();
    this.bridgeLib.dispose();
    this.expansionLib.dispose();
    this.chestManager.dispose();
    this.resourceNodes.dispose();
    this.shipyard.dispose();
    this.oceanPois.dispose();
    this.harborTraffic.dispose();
    this.shipController.dispose();
    this.ambientLife.dispose();
    this.weather.dispose();
    this.townsfolk.dispose();
    this.hoverPreview.dispose();
    this.water.dispose();
    this.island.dispose();
    this.textures.dispose();
    this.atmosphere.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
