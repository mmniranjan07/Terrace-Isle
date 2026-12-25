import * as THREE from 'three';
import { ARCHIPELAGO_ISLANDS } from './archipelago';
import { getShipDef, type ShipId } from './progression';

interface WakeDrop {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  startScale: number;
  active: boolean;
}

/**
 * Manages the player's active sailing vessel (Skiff / Sloop / Clipper),
 * smooth click-to-sail & WASD steering, gentle bobbing & banking roll,
 * trailing white wake foam ribbon, waypoint ring, and soft shoreline avoidance.
 */
export class ShipController {
  public readonly group = new THREE.Group();
  public readonly wakeGroup = new THREE.Group();
  public readonly waypointMesh: THREE.Mesh;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly vesselGroups: Record<ShipId, THREE.Group>;
  private readonly skiffOars: THREE.Object3D[] = [];
  private readonly flags: THREE.Object3D[] = [];
  private readonly lanternGlowMat: THREE.MeshStandardMaterial;
  private readonly waypointMat: THREE.MeshBasicMaterial;
  private readonly wakePool: WakeDrop[] = [];

  private activeId: ShipId | null = null;
  private posX = 0;
  private posZ = 0;
  private yaw = 0;
  private speed = 0;
  private target: { x: number; z: number } | null = null;
  private wakeSpawnTimer = 0;
  private bankAngle = 0;

  public get x(): number {
    return this.posX;
  }
  public get z(): number {
    return this.posZ;
  }
  public get heading(): number {
    return this.yaw;
  }
  public get shipId(): ShipId | null {
    return this.activeId;
  }
  public get isMoving(): boolean {
    return this.speed > 0.25;
  }

  constructor() {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const box = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const cyl = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));
    const cone = trackGeo(new THREE.ConeGeometry(0.5, 1, 6));

    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#a96e4c',
        roughness: 0.85,
        flatShading: true,
      }),
    );
    const woodDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6e4933',
        roughness: 0.9,
        flatShading: true,
      }),
    );
    const creamMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f5ecda',
        roughness: 0.8,
        flatShading: true,
      }),
    );
    const sailMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fcf6e8',
        roughness: 0.72,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
    );
    const blueHullMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5f8fa3',
        roughness: 0.74,
        flatShading: true,
      }),
    );
    const terracottaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cf6f52',
        roughness: 0.75,
        flatShading: true,
      }),
    );
    const slateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4f606d',
        roughness: 0.72,
        flatShading: true,
      }),
    );
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d2ae6b',
        roughness: 0.35,
        metalness: 0.6,
      }),
    );
    this.lanternGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe9aa',
        emissive: new THREE.Color('#ffbe47'),
        emissiveIntensity: 0.45,
        roughness: 0.2,
      }),
    );

    // ---------------------------------------------------------
    // 1. ROWBOAT / SKIFF
    // ---------------------------------------------------------
    const skiff = new THREE.Group();
    const sHull = new THREE.Mesh(box, woodMat);
    sHull.scale.set(0.76, 0.24, 1.38);
    sHull.position.y = 0.08;
    sHull.castShadow = true;
    skiff.add(sHull);

    const sBow = new THREE.Mesh(cone, woodMat);
    sBow.scale.set(0.55, 0.56, 0.28);
    sBow.rotation.x = Math.PI / 2;
    sBow.rotation.z = Math.PI / 4;
    sBow.position.set(0, 0.1, 0.88);
    sBow.castShadow = true;
    skiff.add(sBow);

    for (const sz of [-0.32, 0.15]) {
      const seat = new THREE.Mesh(box, creamMat);
      seat.scale.set(0.68, 0.06, 0.18);
      seat.position.set(0, 0.2, sz);
      skiff.add(seat);
    }

    for (const side of [-1, 1]) {
      const oarPivot = new THREE.Group();
      oarPivot.position.set(side * 0.4, 0.22, -0.05);
      const oar = new THREE.Mesh(box, woodDarkMat);
      oar.scale.set(0.68, 0.04, 0.06);
      oar.position.set(side * 0.32, -0.04, 0);
      oar.rotation.z = side * -0.18;
      oarPivot.add(oar);
      oarPivot.userData.side = side;
      oarPivot.userData.shipRole = 'oar';
      this.skiffOars.push(oarPivot);
      skiff.add(oarPivot);
    }

    const skiffLantern = new THREE.Mesh(box, this.lanternGlowMat);
    skiffLantern.scale.set(0.14, 0.16, 0.14);
    skiffLantern.position.set(0, 0.3, 0.58);
    skiff.add(skiffLantern);

    // ---------------------------------------------------------
    // 2. SLOOP / SAILBOAT
    // ---------------------------------------------------------
    const sloop = new THREE.Group();
    const slHull = new THREE.Mesh(box, blueHullMat);
    slHull.scale.set(0.96, 0.34, 1.88);
    slHull.position.y = 0.1;
    slHull.castShadow = true;
    sloop.add(slHull);

    const slBow = new THREE.Mesh(cone, blueHullMat);
    slBow.scale.set(0.68, 0.72, 0.36);
    slBow.rotation.x = Math.PI / 2;
    slBow.rotation.z = Math.PI / 4;
    slBow.position.set(0, 0.12, 1.18);
    slBow.castShadow = true;
    sloop.add(slBow);

    const slDeck = new THREE.Mesh(box, creamMat);
    slDeck.scale.set(0.84, 0.08, 1.62);
    slDeck.position.set(0, 0.28, -0.04);
    sloop.add(slDeck);

    const slCabin = new THREE.Mesh(box, creamMat);
    slCabin.scale.set(0.56, 0.3, 0.62);
    slCabin.position.set(0, 0.44, -0.42);
    slCabin.castShadow = true;
    sloop.add(slCabin);

    const slRoof = new THREE.Mesh(box, terracottaMat);
    slRoof.scale.set(0.62, 0.07, 0.68);
    slRoof.position.set(0, 0.61, -0.42);
    sloop.add(slRoof);

    const slMast = new THREE.Mesh(cyl, woodDarkMat);
    slMast.scale.set(0.09, 2.05, 0.09);
    slMast.position.set(0, 1.24, 0.18);
    slMast.castShadow = true;
    sloop.add(slMast);

    const slMainSail = new THREE.Mesh(cone, sailMat);
    slMainSail.scale.set(0.88, 1.56, 0.16);
    slMainSail.position.set(0, 1.32, 0.48);
    slMainSail.rotation.y = Math.PI / 2;
    slMainSail.castShadow = true;
    sloop.add(slMainSail);

    const slFlag = new THREE.Mesh(box, terracottaMat);
    slFlag.scale.set(0.05, 0.14, 0.4);
    slFlag.position.set(0, 2.24, 0.0);
    slFlag.userData.shipRole = 'flag';
    this.flags.push(slFlag);
    sloop.add(slFlag);

    const slLantern = new THREE.Mesh(box, this.lanternGlowMat);
    slLantern.scale.set(0.16, 0.18, 0.16);
    slLantern.position.set(0, 0.42, -0.94);
    sloop.add(slLantern);

    // ---------------------------------------------------------
    // 3. EXPEDITION CLIPPER (Two tall masts, square sails, brass trim)
    // ---------------------------------------------------------
    const clipper = new THREE.Group();
    const clHull = new THREE.Mesh(box, slateMat);
    clHull.scale.set(1.26, 0.46, 2.86);
    clHull.position.y = 0.14;
    clHull.castShadow = true;
    clipper.add(clHull);

    const clStripe = new THREE.Mesh(box, creamMat);
    clStripe.scale.set(1.3, 0.12, 2.72);
    clStripe.position.y = 0.28;
    clipper.add(clStripe);

    const clBow = new THREE.Mesh(cone, slateMat);
    clBow.scale.set(0.88, 1.05, 0.48);
    clBow.rotation.x = Math.PI / 2;
    clBow.rotation.z = Math.PI / 4;
    clBow.position.set(0, 0.18, 1.78);
    clBow.castShadow = true;
    clipper.add(clBow);

    const bowsprit = new THREE.Mesh(cyl, woodDarkMat);
    bowsprit.scale.set(0.09, 1.1, 0.09);
    bowsprit.position.set(0, 0.48, 2.02);
    bowsprit.rotation.x = Math.PI * 0.36;
    clipper.add(bowsprit);

    const clDeck = new THREE.Mesh(box, woodMat);
    clDeck.scale.set(1.12, 0.08, 2.6);
    clDeck.position.set(0, 0.39, 0);
    clipper.add(clDeck);

    // Raised aft quarterdeck + glowing windows
    const clQuarter = new THREE.Mesh(box, creamMat);
    clQuarter.scale.set(1.12, 0.38, 0.92);
    clQuarter.position.set(0, 0.56, -0.84);
    clQuarter.castShadow = true;
    clipper.add(clQuarter);

    const clQuarterRoof = new THREE.Mesh(box, terracottaMat);
    clQuarterRoof.scale.set(1.18, 0.08, 0.98);
    clQuarterRoof.position.set(0, 0.77, -0.84);
    clipper.add(clQuarterRoof);

    const clRail = new THREE.Mesh(box, brassMat);
    clRail.scale.set(1.06, 0.08, 0.06);
    clRail.position.set(0, 0.85, -0.38);
    clipper.add(clRail);

    for (const sx of [-0.28, 0.28]) {
      const win = new THREE.Mesh(box, this.lanternGlowMat);
      win.scale.set(0.22, 0.16, 0.06);
      win.position.set(sx, 0.58, -1.32);
      clipper.add(win);
    }

    // Dual expedition masts with billowing square sails
    const mastDefs: ReadonlyArray<{ z: number; h: number; sw: number; sh: number }> = [
      { z: 0.72, h: 2.55, sw: 1.48, sh: 0.92 },
      { z: -0.18, h: 3.1, sw: 1.72, sh: 1.1 },
    ];
    for (const m of mastDefs) {
      const mast = new THREE.Mesh(cyl, woodDarkMat);
      mast.scale.set(0.11, m.h, 0.11);
      mast.position.set(0, 0.4 + m.h / 2, m.z);
      mast.castShadow = true;
      clipper.add(mast);

      const sailLow = new THREE.Mesh(box, sailMat);
      sailLow.scale.set(m.sw, m.sh, 0.12);
      sailLow.position.set(0, 1.38, m.z + 0.12);
      sailLow.rotation.x = 0.08;
      sailLow.castShadow = true;
      clipper.add(sailLow);

      const sailTop = new THREE.Mesh(box, sailMat);
      sailTop.scale.set(m.sw * 0.76, m.sh * 0.66, 0.1);
      sailTop.position.set(0, 1.38 + m.sh * 0.92, m.z + 0.1);
      sailTop.rotation.x = 0.06;
      sailTop.castShadow = true;
      clipper.add(sailTop);

      const flag = new THREE.Mesh(box, terracottaMat);
      flag.scale.set(0.05, 0.18, 0.54);
      flag.position.set(0, 0.4 + m.h, m.z - 0.24);
      flag.userData.shipRole = 'flag';
      this.flags.push(flag);
      clipper.add(flag);
    }

    this.vesselGroups = { skiff, sloop, clipper };
    this.group.add(skiff, sloop, clipper);
    skiff.visible = false;
    sloop.visible = false;
    clipper.visible = false;
    this.group.visible = false;

    // ---------------------------------------------------------
    // Trailing white foam wake ribbon pool
    // ---------------------------------------------------------
    const wakeGeo = trackGeo(new THREE.RingGeometry(0.12, 0.34, 12));
    wakeGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 42; i++) {
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          color: '#faf6ee',
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      const mesh = new THREE.Mesh(wakeGeo, mat);
      mesh.visible = false;
      this.wakeGroup.add(mesh);
      this.wakePool.push({
        mesh,
        mat,
        age: 0,
        life: 1.45,
        startScale: 1,
        active: false,
      });
    }

    // ---------------------------------------------------------
    // Click-to-sail waypoint ripple marker
    // ---------------------------------------------------------
    const wpGeo = trackGeo(new THREE.RingGeometry(0.45, 0.62, 24));
    wpGeo.rotateX(-Math.PI / 2);
    this.waypointMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#fff4d6',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.waypointMesh = new THREE.Mesh(wpGeo, this.waypointMat);
    this.waypointMesh.position.y = 0.09;
    this.waypointMesh.visible = false;
  }

  public setShip(id: ShipId | null): void {
    this.activeId = id;
    this.group.visible = id !== null;
    this.vesselGroups.skiff.visible = id === 'skiff';
    this.vesselGroups.sloop.visible = id === 'sloop';
    this.vesselGroups.clipper.visible = id === 'clipper';
    if (!id) {
      this.target = null;
      this.waypointMesh.visible = false;
    }
  }

  public cloneVesselTemplate(id: ShipId): THREE.Group {
    const clone = this.vesselGroups[id].clone(true);
    clone.visible = true;
    return clone;
  }

  public dockAt(x: number, z: number, yaw: number): void {
    this.posX = x;
    this.posZ = z;
    this.yaw = yaw;
    this.speed = 0;
    this.target = null;
    this.waypointMesh.visible = false;
    this.group.position.set(x, 0.02, z);
    this.group.rotation.set(0, yaw, 0);
  }

  public setTarget(x: number, z: number): void {
    if (!this.activeId) return;
    // Clamp gently inside playable sea radius
    const maxR = 44;
    const dist = Math.hypot(x, z);
    const tx = dist > maxR ? (x / dist) * maxR : x;
    const tz = dist > maxR ? (z / dist) * maxR : z;
    this.target = { x: tx, z: tz };
    this.waypointMesh.position.set(tx, 0.1, tz);
    this.waypointMesh.visible = true;
  }

  public clearTarget(): void {
    this.target = null;
    this.waypointMesh.visible = false;
  }

  public setNightGlow(lanternGlow: number): void {
    this.lanternGlowMat.emissiveIntensity = 0.45 + lanternGlow * 1.35;
  }

  private spawnWake(scaleBase: number): void {
    const sternDist =
      this.activeId === 'clipper' ? 1.4 : this.activeId === 'sloop' ? 0.95 : 0.68;
    const sx = this.posX - Math.sin(this.yaw) * sternDist;
    const sz = this.posZ - Math.cos(this.yaw) * sternDist;

    for (let i = 0; i < this.wakePool.length; i++) {
      const w = this.wakePool[i];
      if (w.active) continue;
      w.active = true;
      w.age = 0;
      w.life = 1.45;
      w.startScale = scaleBase;
      w.mesh.position.set(sx, 0.06, sz);
      w.mesh.scale.setScalar(scaleBase);
      w.mat.opacity = 0.52;
      w.mesh.visible = true;
      break;
    }
  }

  public clearWake(): void {
    for (let i = 0; i < this.wakePool.length; i++) {
      const w = this.wakePool[i];
      w.active = false;
      w.mesh.visible = false;
      w.mat.opacity = 0;
    }
    this.wakeSpawnTimer = 0;
  }

  /**
   * Stationary gentle water bob while anchored at the Shipyard dock in Build Mode.
   * X/Z coordinates and yaw heading stay strictly locked; zero wake trails emitted.
   */
  public updateDockedBob(elapsed: number): void {
    if (!this.activeId) return;
    const bobY = 0.02 + Math.sin(elapsed * 2.1) * 0.042;
    this.group.position.set(this.posX, bobY, this.posZ);
    this.group.rotation.set(
      Math.cos(elapsed * 1.55) * 0.02,
      this.yaw,
      Math.sin(elapsed * 1.7) * 0.024,
    );
    for (let i = 0; i < this.skiffOars.length; i++) {
      this.skiffOars[i].rotation.y = 0;
    }
    for (let i = 0; i < this.flags.length; i++) {
      this.flags[i].rotation.y = Math.sin(elapsed * 4.2 + i) * 0.16;
    }
  }

  private resolveIslandCollisions(collideWithIslands: boolean): void {
    if (collideWithIslands) {
      const hullPad =
        this.activeId === 'clipper' ? 1.95 : this.activeId === 'sloop' ? 1.5 : 1.2;

      for (let i = 0; i < ARCHIPELAGO_ISLANDS.length; i++) {
        const isl = ARCHIPELAGO_ISLANDS[i];
        const hw = isl.halfWidth + hullPad;
        const hd = isl.halfDepth + hullPad;
        const dx = this.posX - isl.centerX;
        const dz = this.posZ - isl.centerZ;
        if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
          const pushX = hw - Math.abs(dx);
          const pushZ = hd - Math.abs(dz);
          if (pushX < pushZ) {
            this.posX += dx >= 0 ? pushX : -pushX;
          } else {
            this.posZ += dz >= 0 ? pushZ : -pushZ;
          }
        }
      }
    }

    // Clamp cleanly inside vast ocean exploration ring
    const maxR = 45;
    const d = Math.hypot(this.posX, this.posZ);
    if (d > maxR) {
      this.posX = (this.posX / d) * maxR;
      this.posZ = (this.posZ / d) * maxR;
    }
  }

  public update(
    elapsed: number,
    dt: number,
    manualDirX: number,
    manualDirZ: number,
    collideWithIslands = true,
    seaMode: 'main' | 'outer' = 'main',
  ): void {
    // Always fade existing wake puffs even if idle
    for (let i = 0; i < this.wakePool.length; i++) {
      const w = this.wakePool[i];
      if (!w.active) continue;
      w.age += dt;
      const t = w.age / w.life;
      if (t >= 1) {
        w.active = false;
        w.mesh.visible = false;
        continue;
      }
      w.mesh.scale.setScalar(w.startScale * (1 + t * 2.25));
      w.mat.opacity = 0.5 * (1 - t);
    }

    if (!this.activeId) return;

    const def = getShipDef(this.activeId);
    const hasManual = Math.hypot(manualDirX, manualDirZ) > 0.05;
    let desiredVx = 0;
    let desiredVz = 0;
    let targetYaw = this.yaw;
    let turning = 0;

    if (hasManual) {
      this.target = null;
      this.waypointMesh.visible = false;
      const len = Math.hypot(manualDirX, manualDirZ);
      const nx = manualDirX / len;
      const nz = manualDirZ / len;
      desiredVx = nx * def.speed;
      desiredVz = nz * def.speed;
      targetYaw = Math.atan2(nx, nz);
    } else if (this.target) {
      const dx = this.target.x - this.posX;
      const dz = this.target.z - this.posZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.65) {
        this.target = null;
        this.waypointMesh.visible = false;
      } else {
        const approachFactor = Math.min(1, dist / 2.2);
        const spd = def.speed * Math.max(0.35, approachFactor);
        desiredVx = (dx / dist) * spd;
        desiredVz = (dz / dist) * spd;
        targetYaw = Math.atan2(dx, dz);
      }
    }

    // Sea choppiness & wave current resistance scaled by sea area and ship tier.
    // Outer Sea is very rough for small boats (Skiff) and much steadier for big ships (Clipper);
    // Main Waters uses the same mechanic at much milder intensity.
    const isOuter = seaMode === 'outer';
    const driftStrength =
      this.activeId === 'skiff'
        ? isOuter
          ? 4.05
          : 0.62
        : this.activeId === 'sloop'
          ? isOuter
            ? 1.75
            : 0.28
          : isOuter
            ? 0.48
            : 0.1;
    const yawWobbleAmp =
      this.activeId === 'skiff'
        ? isOuter
          ? 1.18
          : 0.16
        : this.activeId === 'sloop'
          ? isOuter
            ? 0.4
            : 0.06
          : isOuter
            ? 0.11
            : 0.02;
    const rockAmp =
      this.activeId === 'skiff'
        ? isOuter
          ? 3.1
          : 1.18
        : this.activeId === 'sloop'
          ? isOuter
            ? 1.85
            : 0.95
          : isOuter
            ? 1.05
            : 0.78;
    const waveSpeedPenalty =
      this.activeId === 'skiff'
        ? isOuter
          ? 0.68
          : 0.94
        : this.activeId === 'sloop'
          ? isOuter
            ? 0.88
            : 0.98
          : 1.0;

    // Shifting cross-sea swell currents + gusting surges
    const freq = isOuter ? 1.05 : 0.58;
    const gust = 0.65 + 0.55 * Math.sin(elapsed * 0.72 + this.posX * 0.09);
    const waveDriftX =
      (Math.sin(elapsed * freq * 0.88 + this.posZ * 0.16) * 0.68 +
        Math.cos(elapsed * freq * 1.62 - this.posX * 0.12) * 0.36) *
      driftStrength *
      gust;
    const waveDriftZ =
      (Math.cos(elapsed * freq * 0.76 + this.posX * 0.15) * 0.68 +
        Math.sin(elapsed * freq * 1.48 + this.posZ * 0.14) * 0.36) *
      driftStrength *
      gust;

    const desiredSpeed = Math.hypot(desiredVx, desiredVz) * waveSpeedPenalty;
    this.speed = THREE.MathUtils.lerp(
      this.speed,
      desiredSpeed,
      1 - Math.exp(-5.0 * dt),
    );

    if (desiredSpeed > 0.05) {
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate =
        this.activeId === 'clipper' ? 3.8 : isOuter && this.activeId === 'skiff' ? 4.4 : 5.6;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), turnRate * dt);
      this.yaw += step;
      turning = THREE.MathUtils.clamp(diff, -1, 1);
    }

    // Choppy yaw sway pushes the bow slightly off course on wave crests
    const yawSway =
      Math.sin(elapsed * (isOuter ? 2.15 : 1.15) + this.posX * 0.2) *
      yawWobbleAmp;
    this.yaw += yawSway * dt;

    // Apply both steering velocity AND physical sea drift
    const moveVx = Math.sin(this.yaw) * this.speed + waveDriftX;
    const moveVz = Math.cos(this.yaw) * this.speed + waveDriftZ;
    this.posX += moveVx * dt;
    this.posZ += moveVz * dt;
    this.resolveIslandCollisions(collideWithIslands);

    if (this.speed > 0.05 || Math.hypot(waveDriftX, waveDriftZ) > 0.7) {
      this.wakeSpawnTimer += dt;
      const interval = this.activeId === 'clipper' ? 0.11 : 0.16;
      if (this.wakeSpawnTimer >= interval) {
        this.wakeSpawnTimer = 0;
        this.spawnWake(
          this.activeId === 'clipper' ? 1.55 : this.activeId === 'sloop' ? 1.1 : 0.78,
        );
      }
    }

    // Wave heave bobbing, pitch & banking roll scaled by choppiness & ship tier
    const waveFreq = isOuter ? 3.15 : 2.1;
    const bobY =
      0.02 +
      Math.sin(elapsed * waveFreq + this.posX * 0.25) * 0.05 * rockAmp +
      (isOuter ? Math.cos(elapsed * 4.2 + this.posZ * 0.2) * 0.03 * rockAmp : 0);
    const rollTarget = turning * -0.11 * Math.min(1, this.speed / 4);
    this.bankAngle = THREE.MathUtils.lerp(
      this.bankAngle,
      rollTarget,
      1 - Math.exp(-6 * dt),
    );
    this.group.position.set(this.posX, bobY, this.posZ);
    this.group.rotation.set(
      Math.cos(elapsed * (isOuter ? 2.6 : 1.6)) * 0.036 * rockAmp -
        (this.speed / def.speed) * 0.04,
      this.yaw,
      this.bankAngle + Math.sin(elapsed * (isOuter ? 2.9 : 1.7)) * 0.044 * rockAmp,
    );

    // Animate rowboat oars while moving
    if (this.activeId === 'skiff') {
      const stroke = this.speed > 0.2 ? Math.sin(elapsed * 6.5) * 0.42 : 0;
      for (const oar of this.skiffOars) {
        const side = oar.userData.side as number;
        oar.rotation.y = side * stroke;
      }
    }

    // Softly flutter expedition pennant flags
    for (let i = 0; i < this.flags.length; i++) {
      this.flags[i].rotation.y = Math.sin(elapsed * 5.2 + i) * 0.22;
    }

    // Waypoint gentle ripple pulse
    if (this.waypointMesh.visible) {
      const pulse = 0.85 + 0.25 * Math.sin(elapsed * 4.2);
      this.waypointMesh.scale.setScalar(pulse);
      this.waypointMat.opacity = 0.48 + 0.28 * Math.sin(elapsed * 4.2);
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}

interface PatrolBoat {
  id: ShipId;
  group: THREE.Group;
  oars: THREE.Object3D[];
  flags: THREE.Object3D[];
  x: number;
  z: number;
  yaw: number;
  speed: number;
  waypointIndex: number;
  wakeTimer: number;
  phase: number;
  route: Array<{ x: number; z: number }>;
}

/**
 * Ambient autonomous harbor traffic: once ships are built, idle owned vessels
 * gently patrol looping sea lanes between Main Isle and connected outer islands
 * leaving soft white foam wake rings.
 */
export class HarborTrafficManager {
  public readonly group = new THREE.Group();
  public readonly wakeGroup = new THREE.Group();

  private readonly boats = new Map<ShipId, PatrolBoat>();
  private readonly wakePool: WakeDrop[] = [];
  private readonly wakeGeo: THREE.BufferGeometry;
  private readonly wakeMats: THREE.MeshBasicMaterial[] = [];
  private readonly sourceController: ShipController;

  constructor(sourceController: ShipController) {
    this.sourceController = sourceController;
    this.wakeGeo = new THREE.RingGeometry(0.1, 0.28, 10);
    this.wakeGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#faf6ee',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.wakeMats.push(mat);
      const mesh = new THREE.Mesh(this.wakeGeo, mat);
      mesh.visible = false;
      this.wakeGroup.add(mesh);
      this.wakePool.push({
        mesh,
        mat,
        age: 0,
        life: 1.35,
        startScale: 1,
        active: false,
      });
    }
  }

  private buildRouteForShip(
    shipId: ShipId,
    discoveredIds: ReadonlySet<string>,
  ): Array<{ x: number; z: number }> {
    const main = ARCHIPELAGO_ISLANDS[0];
    const outerList = ARCHIPELAGO_ISLANDS.slice(1).filter((isl) =>
      discoveredIds.has(isl.id),
    );
    const orbitBias =
      shipId === 'clipper' ? 0.5 : shipId === 'sloop' ? 0.0 : -0.5;

    const points: Array<{ x: number; z: number }> = [];
    if (outerList.length === 0) {
      // Cozy harbor loop right around Main Isle
      const r = shipId === 'clipper' ? 11.2 : shipId === 'sloop' ? 9.8 : 8.6;
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2 + orbitBias;
        points.push({
          x: main.centerX + Math.cos(ang) * r,
          z: main.centerZ + Math.sin(ang) * r,
        });
      }
      return points;
    }

    // Shuttle between Main Isle harbor edge and each connected outer island
    const boatOffset =
      shipId === 'clipper' ? 1.8 : shipId === 'sloop' ? 0.4 : -1.1;
    const targetOrder =
      shipId === 'sloop'
        ? [...outerList].reverse()
        : outerList;

    for (let i = 0; i < targetOrder.length; i++) {
      const isl = targetOrder[i];
      const dx = isl.centerX - main.centerX;
      const dz = isl.centerZ - main.centerZ;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const ux = dx / len;
      const uz = dz / len;
      // Perpendicular offset so outbound & return lanes gently curve past each other
      const px = -uz;
      const pz = ux;

      const mainPad = Math.max(main.halfWidth, main.halfDepth) + 3.0;
      const islPad = Math.max(isl.halfWidth, isl.halfDepth) + 2.8;

      points.push({
        x: main.centerX + ux * mainPad + px * (2.1 + boatOffset),
        z: main.centerZ + uz * mainPad + pz * (2.1 + boatOffset),
      });
      points.push({
        x:
          (main.centerX + isl.centerX) * 0.5 +
          px * (4.2 + boatOffset * 1.1),
        z:
          (main.centerZ + isl.centerZ) * 0.5 +
          pz * (4.2 + boatOffset * 1.1),
      });
      points.push({
        x: isl.centerX - ux * islPad + px * (2.4 + boatOffset),
        z: isl.centerZ - uz * islPad + pz * (2.4 + boatOffset),
      });
      points.push({
        x: isl.centerX + px * (islPad + 1.1),
        z: isl.centerZ + pz * (islPad + 1.1),
      });
      points.push({
        x:
          (main.centerX + isl.centerX) * 0.5 -
          px * (3.6 - boatOffset * 0.8),
        z:
          (main.centerZ + isl.centerZ) * 0.5 -
          pz * (3.6 - boatOffset * 0.8),
      });
    }

    return points;
  }

  public sync(
    ownedShips: ReadonlySet<ShipId>,
    hiddenShipId: ShipId | null,
    discoveredIds: ReadonlySet<string>,
  ): void {
    // Remove boats no longer owned
    for (const [id, boat] of this.boats) {
      if (!ownedShips.has(id)) {
        this.group.remove(boat.group);
        this.boats.delete(id);
      }
    }

    const ids: ShipId[] = ['skiff', 'sloop', 'clipper'];
    ids.forEach((id, idx) => {
      if (!ownedShips.has(id)) return;
      let boat = this.boats.get(id);
      const route = this.buildRouteForShip(id, discoveredIds);

      if (!boat) {
        const meshGroup = this.sourceController.cloneVesselTemplate(id);
        const oars: THREE.Object3D[] = [];
        const flags: THREE.Object3D[] = [];
        meshGroup.traverse((obj) => {
          if (obj.userData?.shipRole === 'oar') oars.push(obj);
          if (obj.userData?.shipRole === 'flag') flags.push(obj);
        });
        const startIdx = Math.min(idx * 2, Math.max(0, route.length - 1));
        const startPt = route[startIdx] ?? { x: 8, z: 8 };
        boat = {
          id,
          group: meshGroup,
          oars,
          flags,
          x: startPt.x,
          z: startPt.z,
          yaw: idx * 2.1,
          speed: id === 'clipper' ? 3.8 : id === 'sloop' ? 3.2 : 2.3,
          waypointIndex: (startIdx + 1) % Math.max(1, route.length),
          wakeTimer: idx * 0.08,
          phase: idx * 2.3,
          route,
        };
        meshGroup.position.set(boat.x, 0.02, boat.z);
        this.group.add(meshGroup);
        this.boats.set(id, boat);
      } else {
        boat.route = route;
        boat.waypointIndex = boat.waypointIndex % Math.max(1, route.length);
      }

      boat.group.visible = id !== hiddenShipId;
    });
  }

  public repositionShip(id: ShipId, x: number, z: number, yaw: number): void {
    const boat = this.boats.get(id);
    if (!boat) return;
    boat.x = x;
    boat.z = z;
    boat.yaw = yaw;
    boat.group.position.set(x, 0.02, z);
    boat.group.rotation.set(0, yaw, 0);
  }

  private spawnWake(boat: PatrolBoat): void {
    const sternDist =
      boat.id === 'clipper' ? 1.35 : boat.id === 'sloop' ? 0.92 : 0.64;
    const scaleBase =
      boat.id === 'clipper' ? 1.25 : boat.id === 'sloop' ? 0.92 : 0.68;
    const sx = boat.x - Math.sin(boat.yaw) * sternDist;
    const sz = boat.z - Math.cos(boat.yaw) * sternDist;

    for (let i = 0; i < this.wakePool.length; i++) {
      const w = this.wakePool[i];
      if (w.active) continue;
      w.active = true;
      w.age = 0;
      w.life = 1.3;
      w.startScale = scaleBase;
      w.mesh.position.set(sx, 0.055, sz);
      w.mesh.scale.setScalar(scaleBase);
      w.mat.opacity = 0.42;
      w.mesh.visible = true;
      break;
    }
  }

  public update(elapsed: number, dt: number): void {
    for (let i = 0; i < this.wakePool.length; i++) {
      const w = this.wakePool[i];
      if (!w.active) continue;
      w.age += dt;
      const t = w.age / w.life;
      if (t >= 1) {
        w.active = false;
        w.mesh.visible = false;
        continue;
      }
      w.mesh.scale.setScalar(w.startScale * (1 + t * 2.0));
      w.mat.opacity = 0.4 * (1 - t);
    }

    for (const boat of this.boats.values()) {
      if (!boat.group.visible || boat.route.length === 0) continue;

      const wp = boat.route[boat.waypointIndex];
      const dx = wp.x - boat.x;
      const dz = wp.z - boat.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.65) {
        boat.waypointIndex = (boat.waypointIndex + 1) % boat.route.length;
      }

      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - boat.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = boat.id === 'clipper' ? 1.85 : 2.5;
      boat.yaw += Math.sign(diff) * Math.min(Math.abs(diff), turnRate * dt);

      boat.x += Math.sin(boat.yaw) * boat.speed * dt;
      boat.z += Math.cos(boat.yaw) * boat.speed * dt;

      // Soft shoreline push-back so patrol boats stay clear of docks & cliffs
      const hullPad =
        boat.id === 'clipper' ? 2.2 : boat.id === 'sloop' ? 1.75 : 1.45;
      for (let i = 0; i < ARCHIPELAGO_ISLANDS.length; i++) {
        const isl = ARCHIPELAGO_ISLANDS[i];
        const hw = isl.halfWidth + hullPad;
        const hd = isl.halfDepth + hullPad;
        const ix = boat.x - isl.centerX;
        const iz = boat.z - isl.centerZ;
        if (Math.abs(ix) < hw && Math.abs(iz) < hd) {
          const px = hw - Math.abs(ix);
          const pz = hd - Math.abs(iz);
          if (px < pz) boat.x += ix >= 0 ? px : -px;
          else boat.z += iz >= 0 ? pz : -pz;
        }
      }

      boat.group.position.set(
        boat.x,
        0.02 + Math.sin(elapsed * 2.0 + boat.phase) * 0.04,
        boat.z,
      );
      boat.group.rotation.set(
        Math.cos(elapsed * 1.5 + boat.phase) * 0.028 - 0.02,
        boat.yaw,
        Math.sin(elapsed * 1.7 + boat.phase) * 0.036 -
          THREE.MathUtils.clamp(diff, -1, 1) * 0.07,
      );

      if (boat.id === 'skiff') {
        const stroke = Math.sin(elapsed * 5.8 + boat.phase) * 0.38;
        for (const oar of boat.oars) {
          oar.rotation.y = ((oar.userData.side as number) ?? 1) * stroke;
        }
      }
      for (let f = 0; f < boat.flags.length; f++) {
        boat.flags[f].rotation.y =
          Math.sin(elapsed * 4.8 + boat.phase + f) * 0.22;
      }

      boat.wakeTimer += dt;
      const interval = boat.id === 'clipper' ? 0.24 : 0.32;
      if (boat.wakeTimer >= interval) {
        boat.wakeTimer = 0;
        this.spawnWake(boat);
      }
    }
  }

  public dispose(): void {
    this.wakeGeo.dispose();
    this.wakeMats.forEach((m) => m.dispose());
  }
}
