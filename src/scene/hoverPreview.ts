import * as THREE from 'three';
import { GRID, PALETTE } from './constants';
import { cellToWorldXZ } from './worldModel';

export interface HoverTarget {
  col: number;
  row: number;
  bottomY: number;
  height: number;
  rotationY?: number;
  mode: 'place' | 'delete' | 'blocked';
  tintHex?: string;
  footprintSize?: number;
}

export interface HoverPreview {
  group: THREE.Group;
  setTarget: (target: HoverTarget | null) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Translucent crisp highlight box with a forward-facing chevron indicator (+Z)
 * that smoothly rotates with R to preview placement orientation before clicking.
 */
export function buildHoverPreview(): HoverPreview {
  const group = new THREE.Group();
  group.renderOrder = 8;
  group.visible = false;

  const boxWidth = GRID.tileSize - 0.04;

  // Unit-height box pivoted cleanly at y = 0 so scale.y sets exact preview height
  const fillGeo = new THREE.BoxGeometry(boxWidth, 1, boxWidth);
  fillGeo.translate(0, 0.5, 0);
  const fillMat = new THREE.MeshBasicMaterial({
    color: PALETTE.hoverFill,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const fillMesh = new THREE.Mesh(fillGeo, fillMat);
  fillMesh.renderOrder = 8;
  group.add(fillMesh);

  // Crisp wireframe outline
  const edgeGeo = new THREE.EdgesGeometry(fillGeo);
  const edgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.hoverEdge,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
  edgeLines.renderOrder = 9;
  group.add(edgeLines);

  // Subtle front-facing chevron tab at bottom edge (+Z) showing placement orientation
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.18, 0);
  arrowShape.lineTo(0.18, 0);
  arrowShape.lineTo(0, 0.22);
  arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  // Rotate so triangle lies flat on XZ plane pointing toward +Z
  arrowGeo.rotateX(Math.PI / 2);
  arrowGeo.translate(0, 0.025, boxWidth / 2 + 0.04);
  const arrowMat = new THREE.MeshBasicMaterial({
    color: PALETTE.hoverEdge,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
  arrowMesh.renderOrder = 10;
  group.add(arrowMesh);

  let activeTarget: HoverTarget | null = null;
  let hasSnappedOnce = false;
  let targetX = 0;
  let targetY: number = GRID.tileTopY;
  let targetZ = 0;
  let targetH = 0.12;
  let targetRotY = 0;
  let currentX = 0;
  let currentY: number = GRID.tileTopY;
  let currentZ = 0;
  let currentH = 0.12;
  let currentRotY = 0;
  let currentOpacity = 0;
  let currentScaleXZ = 0.94;
  let targetFootprint = 1;
  let isDeleteMode = false;
  let isBlockedMode = false;
  let pulseTime = 0;

  return {
    group,
    setTarget: (target: HoverTarget | null) => {
      activeTarget = target;
      if (target) {
        const world = cellToWorldXZ(target.col, target.row);
        targetX = world.x;
        targetZ = world.z;
        targetY = target.bottomY + (target.mode === 'delete' ? -0.01 : 0.012);
        targetH = Math.max(
          0.12,
          target.height + (target.mode === 'delete' ? 0.04 : 0),
        );
        isDeleteMode = target.mode === 'delete';
        isBlockedMode = target.mode === 'blocked';
        targetFootprint = target.footprintSize ?? 1;

        // Keep arrow unscaled in Y by attaching rotation to outer group
        if (target.rotationY !== undefined) {
          targetRotY = target.rotationY;
        }

        if (isDeleteMode || isBlockedMode) {
          fillMat.color.set(isBlockedMode ? '#d96b59' : PALETTE.hoverDeleteFill);
          edgeMat.color.set(isBlockedMode ? '#c84b38' : PALETTE.hoverDeleteEdge);
          arrowMat.color.set(isBlockedMode ? '#c84b38' : PALETTE.hoverEdge);
        } else {
          fillMat.color.set(target.tintHex ?? PALETTE.hoverFill);
          edgeMat.color.set(PALETTE.hoverEdge);
          arrowMat.color.set(PALETTE.hoverEdge);
        }

        if (!hasSnappedOnce || currentOpacity < 0.02) {
          currentX = targetX;
          currentY = targetY;
          currentZ = targetZ;
          currentH = targetH;
          currentRotY = targetRotY;
          hasSnappedOnce = true;
        }
      }
    },
    update: (dt: number) => {
      const targetOpacity = activeTarget ? 1 : 0;
      const targetScaleXZ = activeTarget
        ? (isDeleteMode ? 1.03 : 0.98) * targetFootprint
        : 0.92 * targetFootprint;

      currentOpacity = THREE.MathUtils.damp(currentOpacity, targetOpacity, 20, dt);
      currentScaleXZ = THREE.MathUtils.damp(currentScaleXZ, targetScaleXZ, 18, dt);
      currentX = THREE.MathUtils.damp(currentX, targetX, 26, dt);
      currentY = THREE.MathUtils.damp(currentY, targetY, 26, dt);
      currentZ = THREE.MathUtils.damp(currentZ, targetZ, 26, dt);
      currentH = THREE.MathUtils.damp(currentH, targetH, 24, dt);

      // Shortest-angle smooth damping for 90° preview ghost rotation
      let diff = ((targetRotY - currentRotY + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      currentRotY += diff * (1 - Math.exp(-20 * dt));

      if (currentOpacity < 0.008 && !activeTarget) {
        group.visible = false;
        hasSnappedOnce = false;
        return;
      }

      pulseTime += dt;
      const blockedPulse = isBlockedMode ? 0.72 + Math.sin(pulseTime * 9) * 0.28 : 1;

      group.visible = true;
      group.position.set(currentX, currentY, currentZ);
      group.rotation.y = currentRotY;
      fillMesh.scale.set(currentScaleXZ, currentH, currentScaleXZ);
      edgeLines.scale.set(currentScaleXZ, currentH, currentScaleXZ);
      arrowMesh.visible = !isDeleteMode && !isBlockedMode && targetFootprint <= 1;

      fillMat.opacity = currentOpacity * (isDeleteMode ? 0.28 : isBlockedMode ? 0.34 * blockedPulse : 0.26);
      edgeMat.opacity = currentOpacity * (isBlockedMode ? 0.98 * blockedPulse : 0.92);
      arrowMat.opacity = currentOpacity * 0.92;
    },
    dispose: () => {
      fillGeo.dispose();
      fillMat.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      arrowGeo.dispose();
      arrowMat.dispose();
    },
  };
}
