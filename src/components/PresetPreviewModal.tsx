import { RotateCcw, Sparkles, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { TimeOfDay } from '../scene/atmosphere';
import { BuildingAssetLibrary } from '../scene/buildingMeshes';
import { GRID } from '../scene/constants';
import { buildIsland } from '../scene/island';
import { createPresetState, PRESET_OPTIONS, type PresetId } from '../scene/presets';
import { SpecialBuildingLibrary } from '../scene/specialBuildings';
import { createProceduralTextures } from '../scene/textures';
import { cellToWorldXZ, getEntryHeight, parseCellKey } from '../scene/worldModel';

interface PresetPreviewModalProps {
  presetId: PresetId;
  timeOfDay: TimeOfDay;
  onSelectPreset: (preset: PresetId) => void;
  onClose: () => void;
}

const SKY_BG: Record<TimeOfDay, string> = {
  day: '#dceae8',
  sunset: '#f0d8c8',
  night: '#1d2536',
};

const LIGHTING: Record<
  TimeOfDay,
  {
    hemiSky: string;
    hemiGround: string;
    hemiInt: number;
    sunColor: string;
    sunInt: number;
    fillColor: string;
    fillInt: number;
  }
> = {
  day: {
    hemiSky: '#fff7ec',
    hemiGround: '#b7c7b2',
    hemiInt: 1.05,
    sunColor: '#fff1d9',
    sunInt: 1.45,
    fillColor: '#c3e2e4',
    fillInt: 0.45,
  },
  sunset: {
    hemiSky: '#ffe3c4',
    hemiGround: '#a89286',
    hemiInt: 0.9,
    sunColor: '#ffbe82',
    sunInt: 1.6,
    fillColor: '#d4b4d8',
    fillInt: 0.5,
  },
  night: {
    hemiSky: '#8fa6cc',
    hemiGround: '#323a4d',
    hemiInt: 0.72,
    sunColor: '#bdd2f2',
    sunInt: 0.95,
    fillColor: '#ffd48a',
    fillInt: 0.35,
  },
};

export function PresetPreviewModal({
  presetId,
  timeOfDay,
  onSelectPreset,
  onClose,
}: PresetPreviewModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const presetGroupRef = useRef<THREE.Group | null>(null);
  const assetsRef = useRef<BuildingAssetLibrary | null>(null);
  const specialAssetsRef = useRef<SpecialBuildingLibrary | null>(null);
  const resetCameraRef = useRef<(() => void) | null>(null);

  const isNight = timeOfDay === 'night';
  const activeOption =
    PRESET_OPTIONS.find((p) => p.id === presetId) ?? PRESET_OPTIONS[0];

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY_BG[timeOfDay]);

    const lights = LIGHTING[timeOfDay];
    const hemi = new THREE.HemisphereLight(
      lights.hemiSky,
      lights.hemiGround,
      lights.hemiInt,
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(lights.sunColor, lights.sunInt);
    sun.position.set(16, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 65;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(lights.fillColor, lights.fillInt);
    fill.position.set(-14, 10, -12);
    scene.add(fill);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAnisotropy);
    const island = buildIsland(textures);
    scene.add(island.group);

    const assets = new BuildingAssetLibrary(textures);
    const specialAssets = new SpecialBuildingLibrary(textures);
    assetsRef.current = assets;
    specialAssetsRef.current = specialAssets;

    const presetGroup = new THREE.Group();
    presetGroupRef.current = presetGroup;
    scene.add(presetGroup);

    const initialW = container.clientWidth || 680;
    const initialH = container.clientHeight || 420;
    renderer.setSize(initialW, initialH, false);

    const camera = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.5, 160);

    // Interactive camera state
    const DEFAULT_AZIMUTH = Math.PI * 0.25;
    const DEFAULT_POLAR = 0.92;
    const DEFAULT_FRUSTUM = 15.5;
    const DISTANCE = 36;

    let targetAzimuth = DEFAULT_AZIMUTH;
    let currentAzimuth = DEFAULT_AZIMUTH;
    let targetPolar = DEFAULT_POLAR;
    let currentPolar = DEFAULT_POLAR;
    let targetFrustum = DEFAULT_FRUSTUM;
    let currentFrustum = DEFAULT_FRUSTUM;
    let panTargetX = 0;
    let panTargetZ = 0;
    let panX = 0;
    let panZ = 0;

    const resetCamera = () => {
      targetAzimuth = DEFAULT_AZIMUTH;
      targetPolar = DEFAULT_POLAR;
      targetFrustum = DEFAULT_FRUSTUM;
      panTargetX = 0;
      panTargetZ = 0;
    };
    resetCameraRef.current = resetCamera;

    const updateFrustum = (w: number, h: number) => {
      const aspect = Math.max(0.5, w / Math.max(1, h));
      const halfH = currentFrustum * 0.5;
      camera.left = -halfH * aspect;
      camera.right = halfH * aspect;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();
    };

    const updateCamera = () => {
      const w = container.clientWidth || 680;
      const h = container.clientHeight || 420;
      updateFrustum(w, h);
      const sinP = Math.sin(currentPolar);
      camera.position.set(
        panX + DISTANCE * sinP * Math.sin(currentAzimuth),
        DISTANCE * Math.cos(currentPolar) + 1.0,
        panZ + DISTANCE * sinP * Math.cos(currentAzimuth),
      );
      camera.lookAt(panX, 0.9, panZ);
    };

    const heldKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' || e.code === 'Home') {
        e.preventDefault();
        resetCamera();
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
        heldKeys.add(e.code);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };
    const onBlur = () => heldKeys.clear();

    let isDragging = false;
    let dragMode: 'orbit' | 'pan' = 'orbit';
    let lastX = 0;
    let lastY = 0;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragMode = e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragMode === 'orbit') {
        targetAzimuth -= dx * 0.0085;
        targetPolar = THREE.MathUtils.clamp(targetPolar - dy * 0.006, 0.42, 1.32);
      } else {
        const w = container.clientHeight || 420;
        const worldPerPx = currentFrustum / Math.max(1, w);
        const fwdX = -Math.sin(currentAzimuth);
        const fwdZ = -Math.cos(currentAzimuth);
        const rightX = Math.cos(currentAzimuth);
        const rightZ = -Math.sin(currentAzimuth);
        panTargetX = THREE.MathUtils.clamp(
          panTargetX + (-dx * rightX + dy * fwdX) * worldPerPx,
          -9,
          9,
        );
        panTargetZ = THREE.MathUtils.clamp(
          panTargetZ + (-dx * rightZ + dy * fwdZ) * worldPerPx,
          -9,
          9,
        );
      }
    };

    const endDrag = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      canvas.style.cursor = 'grab';
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetFrustum = THREE.MathUtils.clamp(
        targetFrustum * (1 + Math.sign(e.deltaY) * 0.1),
        7,
        26,
      );
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 680;
      const h = container.clientHeight || 420;
      renderer.setSize(w, h, false);
      updateFrustum(w, h);
    });
    ro.observe(container);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);

    let rafId = 0;
    let lastMs = performance.now();
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastMs) / 1000, 0.001), 0.05);
      lastMs = now;

      let orbitDir = 0;
      if (heldKeys.has('KeyQ')) orbitDir -= 1;
      if (heldKeys.has('KeyE')) orbitDir += 1;
      if (orbitDir !== 0) {
        targetAzimuth += orbitDir * 1.45 * dt;
      }

      let moveFwd = 0;
      let moveRight = 0;
      if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp')) moveFwd += 1;
      if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown')) moveFwd -= 1;
      if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight')) moveRight += 1;
      if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft')) moveRight -= 1;

      if (moveFwd !== 0 || moveRight !== 0) {
        const len = Math.hypot(moveFwd, moveRight);
        const nf = moveFwd / len;
        const nr = moveRight / len;
        const panSpeed = currentFrustum * 0.65;
        const fwdX = -Math.sin(currentAzimuth);
        const fwdZ = -Math.cos(currentAzimuth);
        const rightX = Math.cos(currentAzimuth);
        const rightZ = -Math.sin(currentAzimuth);
        panTargetX = THREE.MathUtils.clamp(
          panTargetX + (fwdX * nf + rightX * nr) * panSpeed * dt,
          -9,
          9,
        );
        panTargetZ = THREE.MathUtils.clamp(
          panTargetZ + (fwdZ * nf + rightZ * nr) * panSpeed * dt,
          -9,
          9,
        );
      }

      const lambda = 9.0;
      currentAzimuth = THREE.MathUtils.damp(currentAzimuth, targetAzimuth, lambda, dt);
      currentPolar = THREE.MathUtils.damp(currentPolar, targetPolar, lambda, dt);
      currentFrustum = THREE.MathUtils.damp(currentFrustum, targetFrustum, lambda, dt);
      panX = THREE.MathUtils.damp(panX, panTargetX, lambda, dt);
      panZ = THREE.MathUtils.damp(panZ, panTargetZ, lambda, dt);

      updateCamera();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    updateCamera();
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endDrag);
      canvas.removeEventListener('pointercancel', endDrag);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      presetGroupRef.current = null;
      assetsRef.current = null;
      specialAssetsRef.current = null;
      resetCameraRef.current = null;
      assets.dispose();
      specialAssets.dispose();
      island.dispose();
      textures.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [timeOfDay]);

  // Rebuild ONLY the preset blocks when switching between preset tabs
  useEffect(() => {
    const group = presetGroupRef.current;
    const assets = assetsRef.current;
    const specialAssets = specialAssetsRef.current;
    if (!group || !assets || !specialAssets) return;

    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    const demoState = createPresetState(presetId);
    for (const [key, stack] of Object.entries(demoState.cells)) {
      const [col, row] = parseCellKey(key);
      const { x, z } = cellToWorldXZ(col, row);
      let yCursor = GRID.tileTopY;
      for (let level = 0; level < stack.length; level++) {
        const entry = stack[level];
        const isTop = level === stack.length - 1;
        let piece: THREE.Group;
        if (entry.kind === 'tree') {
          piece = assets.buildTreePark(col, row, level, entry.rotationY);
        } else if (entry.kind === 'road') {
          piece = assets.buildRoad(col, row, demoState, entry.rotationY);
        } else if (entry.kind === 'special') {
          piece = specialAssets.build(entry.building, entry.color);
          piece.rotation.y = entry.rotationY ?? 0;
        } else if (level === 0) {
          piece = assets.buildFoundation(
            entry.color,
            col,
            row,
            isTop,
            demoState,
            entry.rotationY ?? 0,
          );
        } else {
          piece = assets.buildWallStorey(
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
        group.add(piece);
        yCursor += getEntryHeight(entry, level);
      }
    }
  }, [presetId, timeOfDay]);

  const cardSurface = isNight
    ? 'border-[#5a6b8c]/55 bg-[#242e42]/96 text-[#ece7df] shadow-[0_24px_64px_-16px_rgba(6,10,18,0.8)]'
    : 'border-[#b6a492]/50 bg-[#fbf6ee]/97 text-[#453a30] shadow-[0_24px_60px_-16px_rgba(60,46,32,0.38)]';

  const iconBtnHover = isNight ? 'hover:bg-[#35425c]' : 'hover:bg-[#efe4cf]';
  const iconBtnText = isNight ? 'text-[#e5ded4]' : 'text-[#4c4036]';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#121722]/60 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Preset Preview: ${activeOption.name}`}
    >
      <div
        className={`flex w-full max-w-[720px] flex-col overflow-hidden rounded-3xl border ${cardSurface}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isNight ? 'bg-[#36445f] text-[#ffd27d]' : 'bg-[#f3e3c6] text-[#9b6028]'
              }`}
            >
              <Sparkles className="h-4 w-4" strokeWidth={2.1} />
            </span>
            <div>
              <h2 className="font-display text-[18px] leading-tight font-medium">
                {activeOption.name}
              </h2>
              <p
                className={`text-[11.5px] leading-snug ${
                  isNight ? 'text-[#b5bfd1]' : 'text-[#746454]'
                }`}
              >
                {activeOption.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => resetCameraRef.current?.()}
              title="Reset view (H)"
              aria-label="Reset preview camera"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
            >
              <RotateCcw className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close preset preview"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Interactive Preset Switcher + Isolated 3D Build Viewport */}
        <div className="px-4 pb-3">
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            {PRESET_OPTIONS.map((opt) => {
              const active = opt.id === presetId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectPreset(opt.id)}
                  className={`rounded-xl px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                    active
                      ? isNight
                        ? 'bg-[#3c4d6b] text-[#ffd27d]'
                        : 'bg-[#efe4cf] text-[#453a30]'
                      : isNight
                        ? 'text-[#aeb8ca] hover:bg-[#2f3b54]'
                        : 'text-[#7c6e5f] hover:bg-[#f2eadb]'
                  }`}
                >
                  {opt.name}
                </button>
              );
            })}
          </div>

          <div
            ref={mountRef}
            className={`relative h-[min(56vh,420px)] w-full overflow-hidden rounded-2xl border ${
              isNight ? 'border-[#5a6b8c]/35' : 'border-[#cbbba7]/50'
            }`}
          />
        </div>

        {/* Footer controls legend */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t px-5 py-2.5 text-[11px] ${
            isNight
              ? 'border-[#5a6b8c]/30 text-[#b5bfd1]'
              : 'border-[#cbbba7]/40 text-[#756555]'
          }`}
        >
          <span>Q / E orbit · WASD / Arrows pan · Drag rotate · Scroll zoom · H reset</span>
          <span className="font-medium opacity-80">Preview only — your island is untouched</span>
        </div>
      </div>
    </div>
  );
}
