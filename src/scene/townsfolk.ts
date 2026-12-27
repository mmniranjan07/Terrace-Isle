import * as THREE from 'three';
import { getIslandAtCell, type IslandId } from './archipelago';
import { BRIDGE_DECK_Y } from './bridges';
import { BUILDING, GRID } from './constants';
import { cellKey, cellToWorldXZ, parseCellKey, type IslandState } from './worldModel';

const COAT_PALETTE = [
  '#d97b66', // terracotta
  '#6a9fb5', // coastal blue
  '#7ba382', // sage
  '#d9b664', // sunlit ochre
  '#9e84b8', // dusty lavender
  '#e09f96', // coral blush
  '#5e828c', // slate teal
  '#b58f6e', // warm camel
];

const UMBRELLA_PALETTE = [
  '#e88b76',
  '#78b0c4',
  '#e8c468',
  '#9bc29d',
  '#c997a8',
  '#f0e2c8',
];

const MAX_TOWNSFOLK = 28;
// Capsule radius is 0.085; bridge handrails sit at ±0.44 from tile center.
const BRIDGE_LANE_CLAMP = 0.18;
const LAND_LANE_CLAMP = 0.28;
const CARDINAL_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

type WalkNodeKind = 'land' | 'road' | 'bridge';

interface WalkNode {
  key: string;
  kind: WalkNodeKind;
  x: number;
  y: number;
  z: number;
  col: number;
  row: number;
  neighbors: string[];
}

interface TownAgent {
  group: THREE.Group;
  umbrella: THREE.Group;
  x: number;
  y: number;
  z: number;
  currentKey: string;
  fromX: number;
  fromY: number;
  fromZ: number;
  targetKey: string;
  targetX: number;
  targetY: number;
  targetZ: number;
  path: string[];
  pathIndex: number;
  heading: number;
  speed: number;
  hopPhase: number;
  pauseTimer: number;
  umbrellaScale: number;
  baseScale: number;
  active: boolean;
}

export class TownsfolkSystem {
  public readonly group = new THREE.Group();
  private agents: TownAgent[] = [];
  private walkNodes: WalkNode[] = [];
  private nodeMap = new Map<string, WalkNode>();
  private disposables: Array<{ dispose: () => void }> = [];
  private targetCount = 0;

  // Shared geometries for lightweight rendering
  private bodyGeo: THREE.CapsuleGeometry;
  private headGeo: THREE.SphereGeometry;
  private hatGeo: THREE.CylinderGeometry;
  private poleGeo: THREE.CylinderGeometry;
  private canopyGeo: THREE.ConeGeometry;
  private headMat: THREE.MeshStandardMaterial;
  private poleMat: THREE.MeshStandardMaterial;

  constructor(isSoftwareGl: boolean) {
    this.group.name = 'townsfolk_layer';
    this.group.renderOrder = 0;

    this.bodyGeo = new THREE.CapsuleGeometry(0.085, 0.16, 4, 8);
    this.bodyGeo.translate(0, 0.165, 0);
    this.headGeo = new THREE.SphereGeometry(0.072, 10, 8);
    this.headGeo.translate(0, 0.365, 0);
    this.hatGeo = new THREE.CylinderGeometry(0.068, 0.088, 0.042, 8);
    this.hatGeo.translate(0, 0.42, 0);
    this.poleGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.28, 5);
    this.poleGeo.translate(0, 0.43, 0);
    this.canopyGeo = new THREE.ConeGeometry(0.18, 0.085, 8);
    this.canopyGeo.translate(0, 0.56, 0);

    this.headMat = new THREE.MeshStandardMaterial({
      color: '#f2d3bc',
      roughness: 0.78,
      metalness: 0.0,
      depthTest: true,
      depthWrite: true,
    });
    this.poleMat = new THREE.MeshStandardMaterial({
      color: '#5a493c',
      roughness: 0.8,
      metalness: 0.05,
      depthTest: true,
      depthWrite: true,
    });

    this.disposables.push(
      this.bodyGeo,
      this.headGeo,
      this.hatGeo,
      this.poleGeo,
      this.canopyGeo,
      this.headMat,
      this.poleMat,
    );

    for (let i = 0; i < MAX_TOWNSFOLK; i++) {
      const coatMat = new THREE.MeshStandardMaterial({
        color: COAT_PALETTE[i % COAT_PALETTE.length],
        roughness: 0.76,
        metalness: 0.0,
        depthTest: true,
        depthWrite: true,
      });
      const canopyMat = new THREE.MeshStandardMaterial({
        color: UMBRELLA_PALETTE[i % UMBRELLA_PALETTE.length],
        roughness: 0.65,
        metalness: 0.02,
        depthTest: true,
        depthWrite: true,
      });
      this.disposables.push(coatMat, canopyMat);

      const agentGroup = new THREE.Group();
      agentGroup.visible = false;
      agentGroup.renderOrder = 0;

      const body = new THREE.Mesh(this.bodyGeo, coatMat);
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = !isSoftwareGl;
      agentGroup.add(body);

      const head = new THREE.Mesh(this.headGeo, this.headMat);
      head.castShadow = !isSoftwareGl;
      agentGroup.add(head);

      // Give ~40% of islanders a cozy brimmed hat
      if (i % 5 === 0 || i % 5 === 2) {
        const hatMat = new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? '#e8cfa6' : '#5e4b40',
          roughness: 0.82,
          depthTest: true,
          depthWrite: true,
        });
        this.disposables.push(hatMat);
        const hat = new THREE.Mesh(this.hatGeo, hatMat);
        agentGroup.add(hat);
      }

      const umbrella = new THREE.Group();
      umbrella.scale.setScalar(0.001);
      umbrella.visible = false;
      const pole = new THREE.Mesh(this.poleGeo, this.poleMat);
      const canopy = new THREE.Mesh(this.canopyGeo, canopyMat);
      umbrella.add(pole, canopy);
      agentGroup.add(umbrella);

      this.group.add(agentGroup);

      this.agents.push({
        group: agentGroup,
        umbrella,
        x: 0,
        y: GRID.tileTopY,
        z: 0,
        currentKey: '',
        fromX: 0,
        fromY: GRID.tileTopY,
        fromZ: 0,
        targetKey: '',
        targetX: 0,
        targetY: GRID.tileTopY,
        targetZ: 0,
        path: [],
        pathIndex: 0,
        heading: 0,
        speed: 0.52 + (i % 4) * 0.09,
        hopPhase: (i * 1.37) % (Math.PI * 2),
        pauseTimer: (i * 0.43) % 2.4,
        umbrellaScale: 0,
        baseScale: 0.9 + (i % 3) * 0.06,
        active: false,
      });
    }
  }

  public syncWorld(
    state: IslandState,
    discovered: ReadonlySet<IslandId>,
    population: number,
    isCreative: boolean,
    isBlockedCell?: (col: number, row: number) => boolean,
  ): void {
    const nodeMap = new Map<string, WalkNode>();
    const blocked = (col: number, row: number): boolean =>
      Boolean(isBlockedCell && isBlockedCell(col, row));

    const addNode = (col: number, row: number, y: number, kind: WalkNodeKind) => {
      const k = cellKey(col, row);
      if (nodeMap.has(k)) return;
      const w = cellToWorldXZ(col, row);
      // Keep bridge pedestrians strictly centered inside handrails (±0.44),
      // and keep land/road pedestrians within a tight safe lane clear of walls.
      let ox = 0;
      let oz = 0;
      if (kind !== 'bridge') {
        const amp = kind === 'road' ? 0.055 : 0.07;
        ox = (((col * 17 + row * 31) % 5) - 2) * amp * 0.5;
        oz = (((col * 23 + row * 13) % 5) - 2) * amp * 0.5;
      }
      nodeMap.set(k, {
        key: k,
        kind,
        x: w.x + ox,
        y,
        z: w.z + oz,
        col,
        row,
        neighbors: [],
      });
    };

    const isWalkableLandCell = (col: number, row: number): boolean => {
      if (blocked(col, row)) return false;
      const isl = getIslandAtCell(col, row);
      if (!isl) return false;
      if (!isCreative && !discovered.has(isl.id)) return false;
      const stack = state.cells[cellKey(col, row)];
      return !stack || stack.length === 0;
    };

    // 1. Add all single-level roads and empty tiles adjacent to buildings on discovered/expanded islands
    const buildingKeys = Object.keys(state.cells);
    for (let i = 0; i < buildingKeys.length; i++) {
      const k = buildingKeys[i];
      const stack = state.cells[k];
      if (!stack || stack.length === 0) continue;
      const [col, row] = parseCellKey(k);
      if (stack.length === 1 && stack[0].kind === 'road') {
        if (blocked(col, row)) continue;
        const isl = getIslandAtCell(col, row);
        if (isl && (isCreative || discovered.has(isl.id))) {
          addNode(col, row, GRID.tileTopY + BUILDING.roadHeight, 'road');
        }
        continue;
      }
      for (const [dc, dr] of CARDINAL_DIRS) {
        const nc = col + dc;
        const nr = row + dr;
        if (isWalkableLandCell(nc, nr)) {
          addNode(nc, nr, GRID.tileTopY, 'land');
        }
      }
    }

    // 2. Add bridge deck tiles strictly along their center lane
    //    and ensure shoreline landing tiles are included so bridges hand off smoothly across islands.
    for (let i = 0; i < state.bridges.length; i++) {
      const [col, row] = parseCellKey(state.bridges[i]);
      if (blocked(col, row)) continue;
      // Never walk on a bridge tile if a land/expansion cell somehow occupies it
      if (getIslandAtCell(col, row)) continue;
      addNode(col, row, BRIDGE_DECK_Y, 'bridge');
      for (const [dc, dr] of CARDINAL_DIRS) {
        const nc = col + dc;
        const nr = row + dr;
        if (isWalkableLandCell(nc, nr)) {
          addNode(nc, nr, GRID.tileTopY, 'land');
        }
      }
    }

    // 3. Fallback: open courtyard around main island if very few walkable tiles exist
    if (nodeMap.size < 4 && buildingKeys.length > 0) {
      for (let c = 2; c <= 7; c++) {
        for (let r = 2; r <= 7; r++) {
          if (isWalkableLandCell(c, r)) {
            addNode(c, r, GRID.tileTopY, 'land');
          }
        }
      }
    }

    // 4. Build strict 4-neighbor orthogonal adjacency graph (no diagonal wall/water cutting)
    const nodes = Array.from(nodeMap.values());
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      for (const [dc, dr] of CARDINAL_DIRS) {
        const nk = cellKey(n.col + dc, n.row + dr);
        if (nodeMap.has(nk)) {
          n.neighbors.push(nk);
        }
      }
    }

    this.nodeMap = nodeMap;
    this.walkNodes = nodes;

    const actualPopulation = Math.max(0, Math.floor(population));
    if (nodes.length < 2) {
      this.targetCount = 0;
    } else if (isCreative) {
      this.targetCount = Math.min(12, Math.floor(buildingKeys.length / 3));
    } else if (actualPopulation <= 0) {
      this.targetCount = 0;
    } else {
      this.targetCount = Math.min(MAX_TOWNSFOLK, actualPopulation);
    }

    this.targetCount = Math.min(this.targetCount, Math.max(0, nodes.length));

    // 5. Re-validate all active agents immediately when obstacles/bridges/expansions change
    for (let i = 0; i < MAX_TOWNSFOLK; i++) {
      const agent = this.agents[i];
      const shouldBeActive = i < this.targetCount;
      if (!shouldBeActive) {
        if (agent.active) {
          agent.active = false;
          agent.path = [];
          agent.pathIndex = 0;
          agent.group.visible = false;
        }
        continue;
      }

      if (!agent.active) {
        const start = nodes[i % nodes.length];
        this.placeAgentAtNode(agent, start);
        agent.active = true;
        agent.group.visible = true;
        agent.group.scale.setScalar(agent.baseScale);
        continue;
      }

      // Active agent: validate current cell and every remaining waypoint
      const curValid = this.nodeMap.get(agent.currentKey);
      if (!curValid) {
        const nearest = this.findNearestWalkableNode(agent.x, agent.z);
        if (nearest) {
          this.placeAgentAtNode(agent, nearest);
        } else {
          agent.active = false;
          agent.group.visible = false;
        }
        continue;
      }

      // Clamp position inside current tile's safe corridor (in case node shifted/became bridge)
      this.clampAgentInsideCorridor(agent, curValid, this.nodeMap.get(agent.targetKey));

      // Validate target edge & remaining path
      const nextValid = agent.targetKey ? this.nodeMap.get(agent.targetKey) : undefined;
      const edgeValid = Boolean(
        nextValid &&
          (agent.targetKey === agent.currentKey ||
            curValid.neighbors.includes(agent.targetKey)),
      );
      let pathOk = edgeValid;
      if (pathOk && agent.path.length > 0) {
        for (let p = Math.max(0, agent.pathIndex); p < agent.path.length; p++) {
          const pk = agent.path[p];
          const pn = this.nodeMap.get(pk);
          if (!pn) {
            pathOk = false;
            break;
          }
          if (p > agent.pathIndex) {
            const prevNode = this.nodeMap.get(agent.path[p - 1]);
            if (!prevNode || !prevNode.neighbors.includes(pk)) {
              pathOk = false;
              break;
            }
          }
        }
      }

      if (!pathOk) {
        this.snapToNode(agent, curValid);
        this.assignNewRoute(agent, curValid);
      } else if (nextValid) {
        agent.targetX = nextValid.x;
        agent.targetY = nextValid.y;
        agent.targetZ = nextValid.z;
      }
    }
  }

  private placeAgentAtNode(agent: TownAgent, node: WalkNode): void {
    this.snapToNode(agent, node);
    this.assignNewRoute(agent, node);
  }

  private snapToNode(agent: TownAgent, node: WalkNode): void {
    agent.currentKey = node.key;
    agent.x = node.x;
    agent.y = node.y;
    agent.z = node.z;
    agent.fromX = node.x;
    agent.fromY = node.y;
    agent.fromZ = node.z;
    agent.targetKey = node.key;
    agent.targetX = node.x;
    agent.targetY = node.y;
    agent.targetZ = node.z;
    agent.path = [];
    agent.pathIndex = 0;
    agent.group.position.set(agent.x, agent.y, agent.z);
  }

  private findNearestWalkableNode(x: number, z: number): WalkNode | null {
    let best: WalkNode | null = null;
    let bestD2 = Infinity;
    for (let i = 0; i < this.walkNodes.length; i++) {
      const n = this.walkNodes[i];
      const dx = n.x - x;
      const dz = n.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    return best;
  }

  /**
   * Computes a strictly orthogonal BFS route inside the walkable tile graph
   * so pedestrians never cut corners through buildings, cliffs, water, or bridge rails.
   */
  private assignNewRoute(agent: TownAgent, start: WalkNode): void {
    agent.path = [];
    agent.pathIndex = 0;
    if (start.neighbors.length === 0) {
      agent.targetKey = start.key;
      agent.targetX = start.x;
      agent.targetY = start.y;
      agent.targetZ = start.z;
      agent.pauseTimer = 1.4 + Math.random() * 1.8;
      return;
    }

    // BFS up to depth 10 to find reachable tiles (preferring 2..10 steps away, including bridges)
    const visited = new Map<string, { parent: string | null; depth: number }>();
    visited.set(start.key, { parent: null, depth: 0 });
    const queue: string[] = [start.key];
    const candidates: Array<{ key: string; weight: number }> = [];
    let head = 0;

    while (head < queue.length && visited.size < 96) {
      const curKey = queue[head++];
      const curNode = this.nodeMap.get(curKey);
      const curMeta = visited.get(curKey);
      if (!curNode || !curMeta) continue;
      if (curMeta.depth >= 1) {
        let w = curMeta.depth >= 2 && curMeta.depth <= 8 ? 2 : 1;
        if (curNode.kind === 'bridge' || curNode.kind === 'road') w += 2;
        candidates.push({ key: curKey, weight: w });
      }
      if (curMeta.depth >= 10) continue;

      for (let i = 0; i < curNode.neighbors.length; i++) {
        const nk = curNode.neighbors[i];
        if (!visited.has(nk)) {
          visited.set(nk, { parent: curKey, depth: curMeta.depth + 1 });
          queue.push(nk);
        }
      }
    }

    if (candidates.length === 0) {
      agent.targetKey = start.key;
      agent.pauseTimer = 1.0;
      return;
    }

    // Weighted random selection
    let totalWeight = 0;
    for (let i = 0; i < candidates.length; i++) totalWeight += candidates[i].weight;
    let roll = Math.random() * totalWeight;
    let goalKey = candidates[0].key;
    for (let i = 0; i < candidates.length; i++) {
      roll -= candidates[i].weight;
      if (roll <= 0) {
        goalKey = candidates[i].key;
        break;
      }
    }

    // Reconstruct shortest orthogonal path (excluding start itself)
    const path: string[] = [];
    let stepKey: string | null = goalKey;
    while (stepKey && stepKey !== start.key) {
      path.push(stepKey);
      stepKey = visited.get(stepKey)?.parent ?? null;
    }
    path.reverse();

    if (path.length === 0) {
      agent.targetKey = start.key;
      return;
    }

    agent.path = path;
    agent.pathIndex = 0;
    this.beginSegmentTo(agent, start, path[0]);
  }

  private beginSegmentTo(agent: TownAgent, fromNode: WalkNode, nextKey: string): void {
    const nextNode = this.nodeMap.get(nextKey);
    if (!nextNode) {
      this.snapToNode(agent, fromNode);
      return;
    }
    agent.currentKey = fromNode.key;
    agent.fromX = agent.x;
    agent.fromY = agent.y;
    agent.fromZ = agent.z;
    agent.targetKey = nextNode.key;
    agent.targetX = nextNode.x;
    agent.targetY = nextNode.y;
    agent.targetZ = nextNode.z;
  }

  private clampAgentInsideCorridor(
    agent: TownAgent,
    curNode: WalkNode,
    nextNode?: WalkNode,
  ): void {
    const onBridge = curNode.kind === 'bridge' || nextNode?.kind === 'bridge';
    const laneHalf = onBridge ? BRIDGE_LANE_CLAMP : LAND_LANE_CLAMP;
    if (nextNode && nextNode.key !== curNode.key) {
      const sameCol = curNode.col === nextNode.col;
      if (sameCol) {
        const cx = cellToWorldXZ(curNode.col, curNode.row).x;
        agent.x = THREE.MathUtils.clamp(agent.x, cx - laneHalf, cx + laneHalf);
        const minZ = Math.min(curNode.z, nextNode.z) - 0.05;
        const maxZ = Math.max(curNode.z, nextNode.z) + 0.05;
        agent.z = THREE.MathUtils.clamp(agent.z, minZ, maxZ);
      } else {
        const cz = cellToWorldXZ(curNode.col, curNode.row).z;
        agent.z = THREE.MathUtils.clamp(agent.z, cz - laneHalf, cz + laneHalf);
        const minX = Math.min(curNode.x, nextNode.x) - 0.05;
        const maxX = Math.max(curNode.x, nextNode.x) + 0.05;
        agent.x = THREE.MathUtils.clamp(agent.x, minX, maxX);
      }
    } else {
      const wc = cellToWorldXZ(curNode.col, curNode.row);
      agent.x = THREE.MathUtils.clamp(agent.x, wc.x - laneHalf, wc.x + laneHalf);
      agent.z = THREE.MathUtils.clamp(agent.z, wc.z - laneHalf, wc.z + laneHalf);
    }
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).castShadow = enabled;
      }
    });
  }

  public update(dt: number, rainIntensity: number): void {
    if (!this.group.visible || this.targetCount <= 0 || this.walkNodes.length === 0) return;

    const showUmbrellas = rainIntensity > 0.32;
    const rainSpeedBoost = showUmbrellas ? 1.25 : 1.0;

    for (let i = 0; i < this.targetCount; i++) {
      const agent = this.agents[i];
      if (!agent.active) continue;

      // Smoothly open/close pastel umbrellas in the rain
      const targetUmb = showUmbrellas ? 1 : 0;
      agent.umbrellaScale = THREE.MathUtils.lerp(
        agent.umbrellaScale,
        targetUmb,
        1 - Math.exp(-8 * dt),
      );
      if (agent.umbrellaScale > 0.02) {
        agent.umbrella.visible = true;
        agent.umbrella.scale.setScalar(agent.umbrellaScale);
      } else {
        agent.umbrella.visible = false;
      }

      // Runtime safety fallback: verify current tile is still walkable
      const curNode = this.nodeMap.get(agent.currentKey);
      if (!curNode) {
        const nearest = this.findNearestWalkableNode(agent.x, agent.z);
        if (nearest) {
          this.placeAgentAtNode(agent, nearest);
        } else {
          agent.active = false;
          agent.group.visible = false;
        }
        continue;
      }

      if (agent.pauseTimer > 0) {
        agent.pauseTimer -= dt;
        agent.group.position.set(agent.x, agent.y, agent.z);
        agent.group.rotation.z = 0;
        continue;
      }

      const nextNode = this.nodeMap.get(agent.targetKey);
      if (
        !nextNode ||
        (agent.targetKey !== agent.currentKey && !curNode.neighbors.includes(agent.targetKey))
      ) {
        this.snapToNode(agent, curNode);
        this.assignNewRoute(agent, curNode);
        continue;
      }

      const dx = agent.targetX - agent.x;
      const dz = agent.targetZ - agent.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.04) {
        // Reached next tile node cleanly
        agent.x = nextNode.x;
        agent.y = nextNode.y;
        agent.z = nextNode.z;
        agent.currentKey = nextNode.key;
        agent.pathIndex++;

        if (agent.pathIndex < agent.path.length) {
          const followingKey = agent.path[agent.pathIndex];
          if (nextNode.neighbors.includes(followingKey)) {
            this.beginSegmentTo(agent, nextNode, followingKey);
            continue;
          }
        }

        // Arrived at goal or path invalidated -> pause briefly & route onward
        this.assignNewRoute(agent, nextNode);
        agent.pauseTimer = showUmbrellas
          ? 0.2 + Math.random() * 0.55
          : 0.7 + Math.random() * 2.1;
        agent.group.position.set(agent.x, agent.y, agent.z);
        agent.group.rotation.z = 0;
        continue;
      }

      const step = Math.min(dist, agent.speed * rainSpeedBoost * dt);
      agent.x += (dx / dist) * step;
      agent.z += (dz / dist) * step;
      this.clampAgentInsideCorridor(agent, curNode, nextNode);

      // Smoothly interpolate vertical elevation along bridge ramps and road curbs
      const segLen = Math.hypot(agent.targetX - agent.fromX, agent.targetZ - agent.fromZ);
      const t =
        segLen > 0.001
          ? THREE.MathUtils.clamp(
              1 - Math.hypot(agent.targetX - agent.x, agent.targetZ - agent.z) / segLen,
              0,
              1,
            )
          : 1;
      agent.y = THREE.MathUtils.lerp(agent.fromY, agent.targetY, t);

      const targetHeading = Math.atan2(dx, dz);
      let hDiff = ((targetHeading - agent.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (hDiff < -Math.PI) hDiff += Math.PI * 2;
      agent.heading += hDiff * (1 - Math.exp(-10 * dt));

      agent.hopPhase += dt * (8.5 + (showUmbrellas ? 2.2 : 0));
      const hop = Math.abs(Math.sin(agent.hopPhase)) * 0.048;
      const wobble = Math.sin(agent.hopPhase) * 0.06;

      agent.group.position.set(agent.x, agent.y + hop, agent.z);
      agent.group.rotation.y = agent.heading;
      agent.group.rotation.z = wobble;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables.length = 0;
  }
}
