import * as THREE from 'three';
import type { IslandDef } from './archipelago';
import { GRID, PALETTE } from './constants';
import type { ShipyardStage } from './progression';

/**
 * Multi-stage Abandoned Shipyard landmark mounted along the seaward edge of
 * the `'cliff'` outer island (facing toward the main island at world origin).
 *
 * Stage 0: Broken weathered planks, tilted rusty crane, scattered debris crates.
 * Stage 1: Debris cleared, fresh timber dock pier on sturdy pilings, straight crane.
 * Stage 2: Repainted coastal crane, glowing harbour lanterns, moored bobbing sailboat.
 * Stage 3: Striped coastal lighthouse with slowly rotating warm ocean light beam.
 */
export class ShipyardAssembly {
  public readonly group = new THREE.Group();
  public readonly hitProxies: THREE.Mesh[] = [];

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly stage0Group = new THREE.Group();
  private readonly stage1DockGroup = new THREE.Group();
  private readonly stage2Group = new THREE.Group();
  private readonly stage3LighthouseGroup = new THREE.Group();
  private readonly cranePivot = new THREE.Group();
  private readonly boatGroup = new THREE.Group();
  private readonly beaconBeamPivot = new THREE.Group();
  private readonly cranePaintMeshes: THREE.Mesh[] = [];
  private readonly signAnchor = new THREE.Object3D();
  private readonly islandCenterAnchor = new THREE.Object3D();
  private readonly centerAnchor = new THREE.Object3D();

  private readonly craneRustMat: THREE.MeshStandardMaterial;
  private readonly craneBlueMat: THREE.MeshStandardMaterial;
  private readonly craneCreamMat: THREE.MeshStandardMaterial;
  private readonly craneAccentMat: THREE.MeshStandardMaterial;
  private readonly lanternGlowMat: THREE.MeshStandardMaterial;
  private readonly lighthouseBulbMat: THREE.MeshStandardMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly fogableMats: Array<{
    mat: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
  }> = [];

  private stage: ShipyardStage = 0;
  private discovered = false;
  private dimFactor = 0.35; // 1 = full color, <1 = faded/overgrown
  private currentLanternGlow = 0.15;
  private craneTiltTarget = -0.22;
  private craneTilt = -0.22;
  private craneYaw = 0;
  private beaconRot = 0;
  private dockPopAge = 1;
  private boatPopAge = 1;
  private lighthousePopAge = 1;
  private hideMooredBoat = false;

  constructor(def: IslandDef) {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };
    const stdMat = (
      hex: string,
      roughness = 0.88,
      metalness = 0.0,
      fogable = true,
    ): THREE.MeshStandardMaterial => {
      const mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness,
          metalness,
          flatShading: true,
        }),
      );
      if (fogable) {
        this.fogableMats.push({ mat, baseColor: new THREE.Color(hex) });
      }
      return mat;
    };

    const box = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const cyl = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));
    const cone = trackGeo(new THREE.ConeGeometry(0.5, 1, 8));

    // Materials
    const weatheredWoodMat = stdMat('#786c61', 0.96);
    const weatheredDarkMat = stdMat('#5b524a', 0.96);
    const freshWoodMat = stdMat('#b98b5f', 0.84);
    const freshPlankAltMat = stdMat('#c89c6f', 0.82);
    const pilingMat = stdMat('#6e533e', 0.92);
    const crateMat = stdMat('#9d7c58', 0.88);
    const mossMat = stdMat('#6d8562', 0.96);
    const stoneMat = stdMat('#cbc2b5', 0.9);
    const stoneDarkMat = stdMat('#9d9489', 0.92);
    const sailMat = stdMat('#fbf3e4', 0.78);
    const hullMat = stdMat('#a9694c', 0.82);
    const hullTrimMat = stdMat('#efe3d0', 0.82);
    const lighthouseCreamMat = stdMat('#f2e8d6', 0.82);
    const lighthouseRedMat = stdMat('#cf6f52', 0.78);
    const slateMat = stdMat('#566875', 0.65, 0.12);

    this.craneRustMat = stdMat('#8d5841', 0.86, 0.18);
    this.craneBlueMat = stdMat('#6692a6', 0.68, 0.15);
    this.craneCreamMat = stdMat('#f0e5d0', 0.72, 0.05);
    this.craneAccentMat = stdMat('#cf7458', 0.72, 0.08);

    this.lanternGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe8a8',
        emissive: new THREE.Color('#ffbd4a'),
        emissiveIntensity: 0.2,
        roughness: 0.25,
        metalness: 0.05,
      }),
    );
    this.lighthouseBulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff4cf',
        emissive: new THREE.Color('#ffd373'),
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.05,
      }),
    );

    // Pick seaward edge facing closest to the main island (world origin 0, 0)
    const dirX = -def.centerX;
    const dirZ = -def.centerZ;
    let edgeX = def.centerX;
    let edgeZ = def.centerZ;
    let rotY = 0; // Local +Z points out over the water
    if (Math.abs(dirX) >= Math.abs(dirZ)) {
      const sign = dirX >= 0 ? 1 : -1;
      edgeX = def.centerX + sign * (def.halfWidth + 0.05);
      edgeZ = def.centerZ;
      rotY = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      const sign = dirZ >= 0 ? 1 : -1;
      edgeX = def.centerX;
      edgeZ = def.centerZ + sign * (def.halfDepth + 0.05);
      rotY = sign > 0 ? 0 : Math.PI;
    }

    this.group.position.set(edgeX, 0, edgeZ);
    this.group.rotation.y = rotY;

    const deckY = GRID.tileTopY - 0.14;
    const waterY = -0.05;

    // ---------------------------------------------------------
    // STAGE 0 — Broken weathered pier, fallen crates & moss
    // ---------------------------------------------------------
    const oldPilingPositions: ReadonlyArray<[number, number, number]> = [
      [-0.78, 0.55, 0.08],
      [0.78, 0.55, -0.05],
      [-0.78, 1.55, 0.14],
      [0.78, 1.55, -0.1],
      [-0.78, 2.5, 0.2],
      [0.78, 2.5, -0.22],
    ];
    for (const [px, pz, tilt] of oldPilingPositions) {
      const post = new THREE.Mesh(cyl, weatheredDarkMat);
      post.scale.set(0.18, 0.95, 0.18);
      post.position.set(px, waterY + 0.28, pz);
      post.rotation.z = tilt;
      post.castShadow = true;
      this.stage0Group.add(post);
    }

    // Broken sagging wooden planks
    const plankData: ReadonlyArray<[number, number, number, number, number]> = [
      [-0.08, 0.3, 0.04, 0.02, 0.06],
      [0.05, 0.65, -0.02, -0.05, -0.04],
      [-0.18, 1.0, 0.08, 0.12, 0.1],
      [0.14, 1.48, -0.11, -0.08, -0.14],
      [-0.05, 2.02, -0.07, 0.14, 0.12],
      [0.24, 2.42, -0.16, -0.24, -0.2],
    ];
    for (const [ox, pz, oy, rz, ry] of plankData) {
      const plank = new THREE.Mesh(box, weatheredWoodMat);
      plank.scale.set(1.58, 0.11, 0.26);
      plank.position.set(ox, deckY + oy, pz);
      plank.rotation.set(0.03, ry, rz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.stage0Group.add(plank);
    }

    // Scattered crates & overgrown moss tufts along the broken quay
    const crateSpots: ReadonlyArray<[number, number, number, number]> = [
      [-1.18, deckY + 0.22, 0.15, 0.35],
      [-1.12, deckY + 0.5, -0.05, -0.45],
      [1.15, deckY + 0.2, 0.25, 0.22],
      [0.52, deckY + 0.19, 1.12, 0.62],
    ];
    for (const [cx, cy, cz, cry] of crateSpots) {
      const crate = new THREE.Mesh(box, weatheredWoodMat);
      crate.scale.set(0.36, 0.34, 0.36);
      crate.position.set(cx, cy, cz);
      crate.rotation.set(0.05, cry, 0.08);
      crate.castShadow = true;
      this.stage0Group.add(crate);
    }

    const mossSpots: ReadonlyArray<[number, number, number]> = [
      [-1.2, 0.45, 0.32],
      [1.22, 0.1, 0.28],
      [-0.75, 1.1, 0.24],
      [0.75, 1.9, 0.22],
    ];
    for (const [mx, mz, mr] of mossSpots) {
      const moss = new THREE.Mesh(box, mossMat);
      moss.scale.set(mr, 0.14, mr * 0.9);
      moss.position.set(mx, deckY + 0.08, mz);
      moss.rotation.y = mx * 1.4;
      this.stage0Group.add(moss);
    }

    this.group.add(this.stage0Group);

    // ---------------------------------------------------------
    // STAGE 1 — Clean restored timber pier on sturdy pilings
    // ---------------------------------------------------------
    // Sturdy stone quay apron anchoring pier to island wall
    const quayStone = new THREE.Mesh(box, stoneMat);
    quayStone.scale.set(3.2, 0.56, 0.72);
    quayStone.position.set(0, deckY - 0.18, -0.2);
    quayStone.castShadow = true;
    quayStone.receiveShadow = true;
    this.group.add(quayStone);

    // Side stringer beams
    for (const sx of [-0.82, 0.82]) {
      const beam = new THREE.Mesh(box, pilingMat);
      beam.scale.set(0.16, 0.18, 3.05);
      beam.position.set(sx, deckY - 0.09, 1.42);
      beam.castShadow = true;
      this.stage1DockGroup.add(beam);

      for (const pz of [0.35, 1.35, 2.35, 2.86]) {
        const post = new THREE.Mesh(cyl, pilingMat);
        post.scale.set(0.19, 1.15, 0.19);
        post.position.set(sx, deckY - 0.28, pz);
        post.castShadow = true;
        this.stage1DockGroup.add(post);

        // Rope bollards at end of pier
        if (pz > 2.6) {
          const cap = new THREE.Mesh(cyl, freshWoodMat);
          cap.scale.set(0.24, 0.14, 0.24);
          cap.position.set(sx, deckY + 0.34, pz);
          this.stage1DockGroup.add(cap);
        }
      }
    }

    // Neat fresh deck planks
    for (let i = 0; i < 10; i++) {
      const plank = new THREE.Mesh(
        box,
        i % 2 === 0 ? freshWoodMat : freshPlankAltMat,
      );
      plank.scale.set(1.88, 0.11, 0.26);
      plank.position.set(0, deckY + 0.05, 0.15 + i * 0.29);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.stage1DockGroup.add(plank);
    }

    // Tidy cargo crates on rebuilt pier
    const cargo1 = new THREE.Mesh(box, crateMat);
    cargo1.scale.set(0.38, 0.34, 0.38);
    cargo1.position.set(0.55, deckY + 0.27, 0.65);
    cargo1.castShadow = true;
    this.stage1DockGroup.add(cargo1);

    const cargo2 = new THREE.Mesh(box, crateMat);
    cargo2.scale.set(0.28, 0.26, 0.28);
    cargo2.position.set(0.55, deckY + 0.56, 0.62);
    cargo2.rotation.y = 0.25;
    cargo2.castShadow = true;
    this.stage1DockGroup.add(cargo2);

    this.group.add(this.stage1DockGroup);

    // ---------------------------------------------------------
    // CRANE (always present; tilted & rusty at Stage 0, straight at 1, repainted at 2+)
    // ---------------------------------------------------------
    const craneBase = new THREE.Mesh(box, stoneDarkMat);
    craneBase.scale.set(0.86, 0.3, 0.86);
    craneBase.position.set(-1.12, deckY + 0.15, 0.02);
    craneBase.castShadow = true;
    craneBase.receiveShadow = true;
    this.group.add(craneBase);

    this.cranePivot.position.set(-1.12, deckY + 0.28, 0.02);

    const addCranePart = (mesh: THREE.Mesh, role: 'primary' | 'cream' | 'accent') => {
      mesh.castShadow = true;
      mesh.userData.craneRole = role;
      this.cranePaintMeshes.push(mesh);
      this.cranePivot.add(mesh);
    };

    const mast = new THREE.Mesh(box, this.craneRustMat);
    mast.scale.set(0.24, 1.9, 0.24);
    mast.position.y = 0.95;
    addCranePart(mast, 'primary');

    const cab = new THREE.Mesh(box, this.craneRustMat);
    cab.scale.set(0.56, 0.48, 0.62);
    cab.position.set(0, 1.72, -0.05);
    addCranePart(cab, 'cream');

    const boom = new THREE.Mesh(box, this.craneRustMat);
    boom.scale.set(0.16, 0.18, 2.2);
    boom.position.set(0, 2.02, 0.9);
    boom.rotation.x = -0.34;
    addCranePart(boom, 'primary');

    const counterweight = new THREE.Mesh(box, this.craneRustMat);
    counterweight.scale.set(0.46, 0.3, 0.36);
    counterweight.position.set(0, 1.66, -0.5);
    addCranePart(counterweight, 'accent');

    const hookLine = new THREE.Mesh(box, stoneDarkMat);
    hookLine.scale.set(0.04, 0.92, 0.04);
    hookLine.position.set(0, 1.92, 1.82);
    this.cranePivot.add(hookLine);

    const hook = new THREE.Mesh(box, this.craneRustMat);
    hook.scale.set(0.16, 0.16, 0.16);
    hook.position.set(0, 1.44, 1.82);
    addCranePart(hook, 'accent');

    this.group.add(this.cranePivot);

    // ---------------------------------------------------------
    // STAGE 2 — Harbour Lantern Posts + Moored Bobbing Sailboat
    // ---------------------------------------------------------
    for (const sx of [-0.82, 0.82]) {
      const lampPost = new THREE.Mesh(cyl, slateMat);
      lampPost.scale.set(0.09, 0.98, 0.09);
      lampPost.position.set(sx, deckY + 0.56, 2.86);
      lampPost.castShadow = true;
      this.stage2Group.add(lampPost);

      const lanternGlass = new THREE.Mesh(box, this.lanternGlowMat);
      lanternGlass.scale.set(0.22, 0.24, 0.22);
      lanternGlass.position.set(sx, deckY + 1.12, 2.86);
      this.stage2Group.add(lanternGlass);

      const lanternCap = new THREE.Mesh(cone, slateMat);
      lanternCap.scale.set(0.32, 0.16, 0.32);
      lanternCap.position.set(sx, deckY + 1.32, 2.86);
      this.stage2Group.add(lanternCap);
    }

    // Small moored wooden skiff / sailboat beside the pier
    this.boatGroup.position.set(1.92, waterY + 0.12, 1.95);
    this.boatGroup.rotation.y = 0.22;

    const hull = new THREE.Mesh(box, hullMat);
    hull.scale.set(0.76, 0.26, 1.42);
    hull.castShadow = true;
    this.boatGroup.add(hull);

    const bow = new THREE.Mesh(cone, hullMat);
    bow.scale.set(0.54, 0.56, 0.54);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.position.set(0, 0.0, 0.92);
    bow.scale.set(0.54, 0.56, 0.34);
    bow.castShadow = true;
    this.boatGroup.add(bow);

    const deckTrim = new THREE.Mesh(box, hullTrimMat);
    deckTrim.scale.set(0.62, 0.08, 1.18);
    deckTrim.position.y = 0.16;
    this.boatGroup.add(deckTrim);

    const mastPost = new THREE.Mesh(cyl, pilingMat);
    mastPost.scale.set(0.07, 1.45, 0.07);
    mastPost.position.set(0, 0.85, 0.05);
    mastPost.castShadow = true;
    this.boatGroup.add(mastPost);

    const mainSail = new THREE.Mesh(cone, sailMat);
    mainSail.scale.set(0.58, 1.12, 0.14);
    mainSail.position.set(0, 0.94, 0.3);
    mainSail.rotation.y = Math.PI / 2;
    mainSail.castShadow = true;
    this.boatGroup.add(mainSail);

    this.stage2Group.add(this.boatGroup);
    this.group.add(this.stage2Group);

    // ---------------------------------------------------------
    // STAGE 3 — Lighthouse Beacon Tower + Rotating Ocean Beam
    // ---------------------------------------------------------
    const basePlinth = new THREE.Mesh(cyl, stoneDarkMat);
    basePlinth.scale.set(1.06, 0.36, 1.06);
    basePlinth.position.set(1.22, deckY + 0.18, -0.02);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    this.group.add(basePlinth);

    const lhGroup = this.stage3LighthouseGroup;
    lhGroup.position.set(1.22, deckY + 0.36, -0.02);

    const tier1 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.42, 0.49, 0.82, 10)),
      lighthouseCreamMat,
    );
    tier1.position.y = 0.41;
    tier1.castShadow = true;
    lhGroup.add(tier1);

    const tier2 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.36, 0.42, 0.72, 10)),
      lighthouseRedMat,
    );
    tier2.position.y = 1.18;
    tier2.castShadow = true;
    lhGroup.add(tier2);

    const tier3 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.31, 0.36, 0.62, 10)),
      lighthouseCreamMat,
    );
    tier3.position.y = 1.85;
    tier3.castShadow = true;
    lhGroup.add(tier3);

    const gallery = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.44, 0.4, 0.14, 10)),
      slateMat,
    );
    gallery.position.y = 2.22;
    gallery.castShadow = true;
    lhGroup.add(gallery);

    const lanternRoom = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.44, 10)),
      this.lighthouseBulbMat,
    );
    lanternRoom.position.y = 2.51;
    lhGroup.add(lanternRoom);

    const roofCap = new THREE.Mesh(cone, lighthouseRedMat);
    roofCap.scale.set(0.72, 0.46, 0.72);
    roofCap.position.y = 2.94;
    roofCap.castShadow = true;
    lhGroup.add(roofCap);

    // Slowly rotating warm translucent light beam sweeping over the sea
    this.beaconBeamPivot.position.y = 2.52;
    const beamGeo = trackGeo(new THREE.ConeGeometry(2.35, 13.5, 18, 1, true));
    beamGeo.translate(0, -6.75, 0);
    beamGeo.rotateX(-Math.PI / 2);

    this.beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffe59c',
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    const beamFront = new THREE.Mesh(beamGeo, this.beamMat);
    beamFront.rotation.x = 0.08;
    const beamBack = new THREE.Mesh(beamGeo, this.beamMat);
    beamBack.rotation.y = Math.PI;
    beamBack.rotation.x = 0.08;
    this.beaconBeamPivot.add(beamFront, beamBack);
    lhGroup.add(this.beaconBeamPivot);

    this.group.add(lhGroup);

    // Anchors for diegetic floating badge (centered above the island) & confetti bursts
    this.signAnchor.position.set(0, deckY + 3.25, 0.75);
    this.group.add(this.signAnchor);
    this.group.updateMatrixWorld(true);
    const islandCenterLocal = this.group.worldToLocal(
      new THREE.Vector3(def.centerX, deckY + 2.65, def.centerZ),
    );
    this.islandCenterAnchor.position.copy(islandCenterLocal);
    this.group.add(this.islandCenterAnchor);
    this.centerAnchor.position.set(0, deckY + 1.2, 1.1);
    this.group.add(this.centerAnchor);

    // Invisible click hit proxies covering pier, crane, and lighthouse
    const proxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
    const dockProxyGeo = trackGeo(new THREE.BoxGeometry(3.2, 2.2, 3.6));
    dockProxyGeo.translate(0, deckY + 0.9, 1.2);
    const dockProxy = new THREE.Mesh(dockProxyGeo, proxyMat);
    dockProxy.userData = { isShipyard: true };
    this.group.add(dockProxy);
    this.hitProxies.push(dockProxy);

    const craneProxyGeo = trackGeo(new THREE.BoxGeometry(1.4, 3.0, 1.6));
    craneProxyGeo.translate(-1.12, deckY + 1.4, 0.35);
    const craneProxy = new THREE.Mesh(craneProxyGeo, proxyMat);
    craneProxy.userData = { isShipyard: true };
    this.group.add(craneProxy);
    this.hitProxies.push(craneProxy);

    this.setStage(0, true);
    this.setDiscovered(false, true);
  }

  public setStage(stage: ShipyardStage, instant = false): void {
    const prev = this.stage;
    this.stage = stage;

    this.stage0Group.visible = stage === 0;
    this.stage1DockGroup.visible = stage >= 1;
    this.stage2Group.visible = stage >= 2;
    this.stage3LighthouseGroup.visible = stage >= 3;

    // Crane tilt & paint color progression
    this.craneTiltTarget = stage === 0 ? -0.22 : 0;
    if (instant) {
      this.craneTilt = this.craneTiltTarget;
      this.cranePivot.rotation.z = this.craneTilt;
    }

    const repainted = stage >= 2;
    for (const mesh of this.cranePaintMeshes) {
      const role = mesh.userData.craneRole as 'primary' | 'cream' | 'accent';
      if (!repainted) {
        mesh.material = this.craneRustMat;
      } else if (role === 'cream') {
        mesh.material = this.craneCreamMat;
      } else if (role === 'accent') {
        mesh.material = this.craneAccentMat;
      } else {
        mesh.material = this.craneBlueMat;
      }
    }

    if (!instant && stage > prev) {
      if (stage >= 1 && prev < 1) this.dockPopAge = 0;
      if (stage >= 2 && prev < 2) this.boatPopAge = 0;
      if (stage >= 3 && prev < 3) this.lighthousePopAge = 0;
    } else if (instant) {
      this.dockPopAge = 1;
      this.boatPopAge = 1;
      this.lighthousePopAge = 1;
      this.stage1DockGroup.scale.setScalar(1);
      this.stage2Group.scale.setScalar(1);
      this.stage3LighthouseGroup.scale.setScalar(1);
    }
  }

  public setDiscovered(discovered: boolean, instant = false): void {
    this.discovered = discovered;
    if (instant) {
      this.dimFactor = discovered ? 1 : 0.42;
      this.applyDim();
    }
  }

  public setNightGlow(lanternGlow: number): void {
    this.currentLanternGlow = lanternGlow;
    const lanternOn = this.stage >= 2;
    this.lanternGlowMat.emissiveIntensity = lanternOn
      ? 0.65 + lanternGlow * 1.15
      : 0.05;
    this.lighthouseBulbMat.emissiveIntensity =
      this.stage >= 3 ? 0.9 + lanternGlow * 1.35 : 0.05;
    this.beamMat.opacity =
      this.stage >= 3 ? 0.1 + lanternGlow * 0.18 : 0.0;
  }

  public setHideMooredBoat(hidden: boolean): void {
    this.hideMooredBoat = hidden;
    this.boatGroup.visible = !hidden && this.stage >= 2;
  }

  public getLaunchPose(outPos: THREE.Vector3): { x: number; z: number; yaw: number } {
    outPos.set(1.95, 0.04, 3.65);
    this.group.localToWorld(outPos);
    return { x: outPos.x, z: outPos.z, yaw: this.group.rotation.y };
  }

  public getSignWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.islandCenterAnchor.getWorldPosition(out);
    return out;
  }

  public getCenterWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.centerAnchor.getWorldPosition(out);
    return out;
  }

  /**
   * Returns true if grid cell (col, row) overlaps the pre-existing shipyard
   * quay, crane, lighthouse plinth, or the broken/restored jutting-out pier.
   */
  public isBlockedCell(col: number, row: number): boolean {
    const worldX = -GRID.halfSpan + (col + 0.5) * GRID.tileSize;
    const worldZ = -GRID.halfSpan + (row + 0.5) * GRID.tileSize;
    const local = this.group.worldToLocal(new THREE.Vector3(worldX, 0, worldZ));
    const half = GRID.tileSize * 0.5;
    const cMinX = local.x - half;
    const cMaxX = local.x + half;
    const cMinZ = local.z - half;
    const cMaxZ = local.z + half;

    // 1. Coastal land strip holding the quay stone apron, crane, crates & lighthouse base
    const hitsQuayMachines =
      cMaxX > -1.65 && cMinX < 1.65 && cMaxZ > -0.56 && cMinZ < 0.45;
    if (hitsQuayMachines) return true;

    // 2. Broken / restored pier jutting out over the water
    const hitsPier =
      cMaxX > -0.92 && cMinX < 0.92 && cMaxZ > 0.02 && cMinZ < 2.95;
    return hitsPier;
  }

  private applyDim(): void {
    const dimTint = new THREE.Color('#788994');
    const stageFade = this.stage === 0 ? 0.78 : 1.0;
    const factor = THREE.MathUtils.clamp(this.dimFactor * stageFade, 0.3, 1.0);
    for (const item of this.fogableMats) {
      item.mat.color.copy(item.baseColor).lerp(dimTint, (1 - factor) * 0.7);
    }
  }

  public update(elapsed: number, dt: number): void {
    const targetDim = this.discovered ? 1.0 : 0.42;
    if (Math.abs(this.dimFactor - targetDim) > 0.002) {
      this.dimFactor = THREE.MathUtils.lerp(
        this.dimFactor,
        targetDim,
        1 - Math.exp(-3.4 * dt),
      );
      this.applyDim();
    } else if (this.stage === 0) {
      this.applyDim();
    }

    // Smooth crane straightening
    this.craneTilt = THREE.MathUtils.lerp(
      this.craneTilt,
      this.craneTiltTarget,
      1 - Math.exp(-5 * dt),
    );
    this.cranePivot.rotation.z = this.craneTilt;
    if (this.stage >= 2) {
      this.craneYaw = Math.sin(elapsed * 0.42) * 0.18;
      this.cranePivot.rotation.y = this.craneYaw;
    } else {
      this.cranePivot.rotation.y = 0;
    }

    // Stage pop-in bounces
    if (this.dockPopAge < 1) {
      this.dockPopAge = Math.min(1, this.dockPopAge + dt / 0.42);
      const s = 0.2 + 0.8 * Math.sin(this.dockPopAge * Math.PI * 0.5);
      this.stage1DockGroup.scale.set(1, s, s);
    } else {
      this.stage1DockGroup.scale.setScalar(1);
    }

    if (this.boatPopAge < 1) {
      this.boatPopAge = Math.min(1, this.boatPopAge + dt / 0.45);
      const s = 0.2 + 0.8 * Math.sin(this.boatPopAge * Math.PI * 0.5);
      this.stage2Group.scale.setScalar(s);
    } else {
      this.stage2Group.scale.setScalar(1);
    }

    if (this.lighthousePopAge < 1) {
      this.lighthousePopAge = Math.min(1, this.lighthousePopAge + dt / 0.48);
      const s = 0.2 + 0.8 * Math.sin(this.lighthousePopAge * Math.PI * 0.5);
      this.stage3LighthouseGroup.scale.set(s, s, s);
    } else {
      this.stage3LighthouseGroup.scale.setScalar(1);
    }

    // Gentle boat bobbing
    this.boatGroup.visible = !this.hideMooredBoat && this.stage >= 2;
    if (this.boatGroup.visible) {
      this.boatGroup.position.y = 0.08 + Math.sin(elapsed * 1.9) * 0.045;
      this.boatGroup.rotation.z = Math.sin(elapsed * 1.45) * 0.045;
      this.boatGroup.rotation.x = Math.cos(elapsed * 1.15) * 0.03;
    }

    // Rotating lighthouse beacon beam
    if (this.stage >= 3) {
      this.beaconRot = (this.beaconRot + dt * 0.62) % (Math.PI * 2);
      this.beaconBeamPivot.rotation.y = this.beaconRot;
      const pulse = 0.92 + 0.08 * Math.sin(elapsed * 2.1);
      this.beamMat.opacity = (0.1 + this.currentLanternGlow * 0.2) * pulse;
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}

export function getShipyardIslandAccent(): string {
  return PALETTE.terracotta;
}
