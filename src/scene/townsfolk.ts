import * as THREE from 'three';
import { getIslandAtCell, type IslandId } from './archipelago';
import { BRIDGE_DECK_Y } from './bridges';
import { GRID } from './constants';
import { cellToWorldXZ, parseCellKey, type IslandState } from './worldModel';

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

interface WalkNode {
  x: number;
  y: number;
  z: number;
  col: number;
  row: number;
}

interface TownAgent {
  group: THREE.Group;
  umbrella: THREE.Group;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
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
    });
    this.poleMat = new THREE.MeshStandardMaterial({
      color: '#5a493c',
      roughness: 0.8,
      metalness: 0.05,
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
      });
      const canopyMat = new THREE.MeshStandardMaterial({
        color: UMBRELLA_PALETTE[i % UMBRELLA_PALETTE.length],
        roughness: 0.65,
        metalness: 0.02,
      });
      this.disposables.push(coatMat, canopyMat);

      const agentGroup = new THREE.Group();
      agentGroup.visible = false;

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
        targetX: 0,
        targetY: GRID.tileTopY,
        targetZ: 0,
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
  ): void {
    const nodes: WalkNode[] = [];
    const seen = new Set<string>();

    const addNode = (col: number, row: number, y: number) => {
      const k = `${col},${row}`;
      if (seen.has(k)) return;
      seen.add(k);
      const w = cellToWorldXZ(col, row);
      // Slight random-looking deterministic offset within tile edge so townsfolk walk alongside buildings
      const ox = (((col * 17 + row * 31) % 7) - 3) * 0.095;
      const oz = (((col * 23 + row * 13) % 7) - 3) * 0.095;
      nodes.push({ x: w.x + ox, y, z: w.z + oz, col, row });
    };

    // Walk along placed roads and open tiles adjacent to placed buildings on discovered islands
    const buildingKeys = Object.keys(state.cells);
    for (let i = 0; i < buildingKeys.length; i++) {
      const [col, row] = parseCellKey(buildingKeys[i]);
      const stack = state.cells[buildingKeys[i]];
      if (stack && stack.length > 0 && stack[0].kind === 'road') {
        const isl = getIslandAtCell(col, row);
        if (isl && (isCreative || discovered.has(isl.id))) {
          addNode(col, row, GRID.tileTopY + 0.08);
        }
        continue;
      }
      const dirs: ReadonlyArray<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dc, dr] of dirs) {
        const nc = col + dc;
        const nr = row + dr;
        const nk = `${nc},${nr}`;
        if (state.cells[nk] && state.cells[nk].length > 0) continue;
        const isl = getIslandAtCell(nc, nr);
        if (isl && (isCreative || discovered.has(isl.id))) {
          addNode(nc, nr, GRID.tileTopY);
        }
      }
    }

    // Walk across placed bridges
    for (let i = 0; i < state.bridges.length; i++) {
      const [col, row] = parseCellKey(state.bridges[i]);
      addNode(col, row, BRIDGE_DECK_Y);
    }

    // Fallback: stroll around main island courtyard if few buildings exist
    if (nodes.length < 4 && buildingKeys.length > 0) {
      for (let c = 2; c <= 7; c++) {
        for (let r = 2; r <= 7; r++) {
          const nk = `${c},${r}`;
          if (!state.cells[nk] || state.cells[nk].length === 0) {
            addNode(c, r, GRID.tileTopY);
          }
        }
      }
    }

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

    // Cap to node pool so agents aren't piled on 1 tile
    this.targetCount = Math.min(this.targetCount, Math.max(0, nodes.length));

    for (let i = 0; i < MAX_TOWNSFOLK; i++) {
      const agent = this.agents[i];
      const shouldBeActive = i < this.targetCount;
      if (shouldBeActive && !agent.active) {
        const start = nodes[i % nodes.length];
        const next = this.pickNextNode(start);
        agent.x = start.x;
        agent.y = start.y;
        agent.z = start.z;
        agent.targetX = next.x;
        agent.targetY = next.y;
        agent.targetZ = next.z;
        agent.active = true;
        agent.group.visible = true;
        agent.group.position.set(agent.x, agent.y, agent.z);
        agent.group.scale.setScalar(agent.baseScale);
      } else if (!shouldBeActive && agent.active) {
        agent.active = false;
        agent.group.visible = false;
      }
    }
  }

  private pickNextNode(from?: { x: number; z: number }): WalkNode {
    const nodes = this.walkNodes;
    if (nodes.length === 0) {
      return { x: 0, y: GRID.tileTopY, z: 0, col: 4, row: 4 };
    }
    if (!from || nodes.length === 1) {
      return nodes[Math.floor(Math.random() * nodes.length)];
    }
    // Prefer nearby walkable tiles (within 4.5 units) for natural strolling
    const nearby: WalkNode[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const dx = nodes[i].x - from.x;
      const dz = nodes[i].z - from.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.35 && d2 <= 22) {
        nearby.push(nodes[i]);
      }
    }
    if (nearby.length > 0) {
      return nearby[Math.floor(Math.random() * nearby.length)];
    }
    return nodes[Math.floor(Math.random() * nodes.length)];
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

      if (agent.pauseTimer > 0) {
        agent.pauseTimer -= dt;
        // Subtle idle breath/bob
        agent.group.position.set(agent.x, agent.y, agent.z);
        agent.group.rotation.z = 0;
        continue;
      }

      const dx = agent.targetX - agent.x;
      const dz = agent.targetZ - agent.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.08) {
        const next = this.pickNextNode({ x: agent.x, z: agent.z });
        agent.targetX = next.x;
        agent.targetY = next.y;
        agent.targetZ = next.z;
        agent.pauseTimer = showUmbrellas
          ? 0.25 + Math.random() * 0.7
          : 0.9 + Math.random() * 2.6;
        continue;
      }

      const step = Math.min(dist, agent.speed * rainSpeedBoost * dt);
      agent.x += (dx / dist) * step;
      agent.z += (dz / dist) * step;
      agent.y = THREE.MathUtils.lerp(agent.y, agent.targetY, 1 - Math.exp(-7 * dt));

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
