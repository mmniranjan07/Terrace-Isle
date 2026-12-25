import * as THREE from 'three';
import { createSeededRandom } from './constants';

export interface ProceduralTextureSet {
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeat = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates subtle matte plaster, grass grain, stratified rock bump,
 * and soft radial contact shadow textures entirely procedurally.
 */
export function createProceduralTextures(
  maxAnisotropy: number,
): ProceduralTextureSet {
  const rand = createSeededRandom(4217);

  // 1. Grass albedo grain + gentle chalky bevel edge (kept neutral near white so instanceColor tints cleanly)
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 256;
  grassCanvas.height = 256;
  const gCtx = grassCanvas.getContext('2d')!;
  gCtx.fillStyle = '#f6f6f2';
  gCtx.fillRect(0, 0, 256, 256);

  // Subtle pastel border highlight mimicking hand-painted clay edges
  const borderGrad = gCtx.createLinearGradient(0, 0, 256, 256);
  borderGrad.addColorStop(0, 'rgba(255,255,250,0.22)');
  borderGrad.addColorStop(1, 'rgba(218,216,204,0.16)');
  gCtx.fillStyle = borderGrad;
  gCtx.fillRect(0, 0, 256, 256);

  // Soft speckles for tactile matte clay/felt grass feel
  for (let i = 0; i < 4800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.6 + rand() * 1.9;
    const light = rand() > 0.45;
    gCtx.fillStyle = light
      ? `rgba(255,255,248,${0.03 + rand() * 0.055})`
      : `rgba(110,125,95,${0.025 + rand() * 0.055})`;
    gCtx.fillRect(x, y, r, r);
  }

  // Delicate inner frame edge to separate 10x10 grid cells crisply
  gCtx.strokeStyle = 'rgba(130,145,115,0.24)';
  gCtx.lineWidth = 4;
  gCtx.strokeRect(4, 4, 248, 248);

  // 2. Grass bump map
  const grassBumpCanvas = document.createElement('canvas');
  grassBumpCanvas.width = 256;
  grassBumpCanvas.height = 256;
  const gbCtx = grassBumpCanvas.getContext('2d')!;
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = Math.floor(110 + rand() * 38);
    gbCtx.fillStyle = `rgb(${v},${v},${v})`;
    gbCtx.fillRect(x, y, 2, 2);
  }

  // 3. Limestone / plaster subtle grain albedo (neutral base so material color controls hue)
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 256;
  stoneCanvas.height = 256;
  const sCtx = stoneCanvas.getContext('2d')!;
  sCtx.fillStyle = '#f8f6f2';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 1 + rand() * 3.5;
    const h = 1 + rand() * 1.5;
    sCtx.fillStyle =
      rand() > 0.5
        ? `rgba(255,252,246,${0.04 + rand() * 0.06})`
        : `rgba(170,155,135,${0.03 + rand() * 0.06})`;
    sCtx.fillRect(x, y, w, h);
  }

  // 4. Limestone bump map
  const stoneBumpCanvas = document.createElement('canvas');
  stoneBumpCanvas.width = 256;
  stoneBumpCanvas.height = 256;
  const sbCtx = stoneBumpCanvas.getContext('2d')!;
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = Math.floor(108 + rand() * 44);
    sbCtx.fillStyle = `rgb(${v},${v},${v})`;
    sbCtx.fillRect(x, y, 1 + rand() * 2.5, 1 + rand() * 1.5);
  }

  // 5. Layered coastal rock strata bump map
  const rockBumpCanvas = document.createElement('canvas');
  rockBumpCanvas.width = 256;
  rockBumpCanvas.height = 256;
  const rbCtx = rockBumpCanvas.getContext('2d')!;
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const band = Math.floor(105 + Math.sin(y * 0.14) * 18 + (rand() - 0.5) * 28);
    rbCtx.fillStyle = `rgb(${band},${band},${band})`;
    rbCtx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = Math.floor(90 + rand() * 75);
    rbCtx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    rbCtx.fillRect(x, y, 2 + rand() * 5, 1 + rand() * 2);
  }

  // 6. Soft radial contact shadow disc for grounding rock outcrops & ledges
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(72, 62, 52, 0.34)');
  shGrad.addColorStop(0.55, 'rgba(72, 62, 52, 0.12)');
  shGrad.addColorStop(1, 'rgba(72, 62, 52, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);

  const grassMap = finalizeTexture(grassCanvas, true, maxAnisotropy, 1);
  const grassBump = finalizeTexture(grassBumpCanvas, false, maxAnisotropy, 1);
  const stoneMap = finalizeTexture(stoneCanvas, true, maxAnisotropy, 2);
  const stoneBump = finalizeTexture(stoneBumpCanvas, false, maxAnisotropy, 2);
  const rockBump = finalizeTexture(rockBumpCanvas, false, maxAnisotropy, 2);
  const shadowDisc = finalizeTexture(shadowCanvas, true, maxAnisotropy, 1);
  shadowDisc.wrapS = THREE.ClampToEdgeWrapping;
  shadowDisc.wrapT = THREE.ClampToEdgeWrapping;

  return {
    grassMap,
    grassBump,
    stoneMap,
    stoneBump,
    rockBump,
    shadowDisc,
    dispose: () => {
      grassMap.dispose();
      grassBump.dispose();
      stoneMap.dispose();
      stoneBump.dispose();
      rockBump.dispose();
      shadowDisc.dispose();
    },
  };
}
