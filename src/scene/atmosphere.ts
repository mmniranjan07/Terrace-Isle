import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type TimeOfDay = 'day' | 'sunset' | 'night';

interface AtmospherePreset {
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  sunGlow: string;
  fog: string;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  envIntensity: number;
  exposure: number;
  cloudColor: string;
  cloudOpacity: number;
  waterShallow: string;
  waterDeep: string;
  waterHorizon: string;
  waterFoam: string;
  waterSunColor: string;
  windowGlow: number;
  lanternGlow: number;
}

export const TIME_PRESETS: Record<TimeOfDay, AtmospherePreset> = {
  day: {
    skyZenith: '#d6e5e8',
    skyMid: '#efe8dd',
    skyHorizon: '#f6e3cc',
    sunGlow: '#fff5e2',
    fog: '#f0e2cf',
    sunColor: '#fff0d8',
    sunIntensity: 1.85,
    sunPos: [16, 22, 12],
    hemiSky: '#dfeef2',
    hemiGround: '#d8be9e',
    hemiIntensity: 1.15,
    rimColor: '#d4e4e8',
    rimIntensity: 0.48,
    envIntensity: 0.35,
    exposure: 1.04,
    cloudColor: '#fbf6ee',
    cloudOpacity: 0.9,
    waterShallow: '#79bdb9',
    waterDeep: '#4e939a',
    waterHorizon: '#8fc0bd',
    waterFoam: '#faf6ee',
    waterSunColor: '#fff5e2',
    windowGlow: 0.0,
    lanternGlow: 0.15,
  },
  sunset: {
    skyZenith: '#7d8fa8',
    skyMid: '#d9a48c',
    skyHorizon: '#f2b889',
    sunGlow: '#ffd49e',
    fog: '#e4b393',
    sunColor: '#ffb87d',
    sunIntensity: 1.9,
    sunPos: [22, 8.5, 10],
    hemiSky: '#c4b8cc',
    hemiGround: '#b8866c',
    hemiIntensity: 0.95,
    rimColor: '#8ba1bd',
    rimIntensity: 0.55,
    envIntensity: 0.28,
    exposure: 1.0,
    cloudColor: '#fae0c8',
    cloudOpacity: 0.9,
    waterShallow: '#6c9aa1',
    waterDeep: '#416c7a',
    waterHorizon: '#bd9a94',
    waterFoam: '#f8e6d4',
    waterSunColor: '#ffc990',
    windowGlow: 0.55,
    lanternGlow: 0.9,
  },
  night: {
    skyZenith: '#1e283c',
    skyMid: '#2d3a54',
    skyHorizon: '#484d6b',
    sunGlow: '#c7d6f0',
    fog: '#353e59',
    sunColor: '#b9cae8',
    sunIntensity: 0.92,
    sunPos: [-12, 18, -14],
    hemiSky: '#586c91',
    hemiGround: '#3d3c4e',
    hemiIntensity: 0.72,
    rimColor: '#697ca3',
    rimIntensity: 0.38,
    envIntensity: 0.16,
    exposure: 0.96,
    cloudColor: '#5c6984',
    cloudOpacity: 0.78,
    waterShallow: '#396275',
    waterDeep: '#223d4f',
    waterHorizon: '#3c4b68',
    waterFoam: '#a9bccd',
    waterSunColor: '#cbd8f0',
    windowGlow: 1.55,
    lanternGlow: 1.85,
  },
};

export interface AtmosphereRig {
  sunDirection: THREE.Vector3;
  setTimeOfDay: (mode: TimeOfDay) => void;
  setAutoCycle: (enabled: boolean) => void;
  getTimeOfDay: () => TimeOfDay;
  setFogExpanded: (expanded: boolean) => void;
  setShadowsEnabled: (enabled: boolean) => void;
  update: (
    dt: number,
    onValues?: (vals: {
      windowGlow: number;
      lanternGlow: number;
      cloudColor: THREE.Color;
      cloudOpacity: number;
      waterShallow: THREE.Color;
      waterDeep: THREE.Color;
      waterHorizon: THREE.Color;
      waterFoam: THREE.Color;
      waterSunColor: THREE.Color;
      sunDir: THREE.Vector3;
    }) => void,
    weatherMod?: {
      cloudDarkness: number;
      sunFactor: number;
      fogNearScale: number;
      fogFarScale: number;
      lightningFlash: number;
    },
  ) => void;
  dispose: () => void;
}

const _tmpColor = new THREE.Color();
const _tmpVec = new THREE.Vector3();

/**
 * Sets up the sunlit Townscaper / Monument Valley atmosphere with smooth
 * real-time transitions between Day, Sunset, and Cozy Night.
 */
export function buildAtmosphere(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): AtmosphereRig {
  const disposables: Array<{ dispose: () => void }> = [];

  const initial = TIME_PRESETS.day;
  const fogColor = new THREE.Color(initial.fog);
  scene.background = fogColor;
  const fog = new THREE.Fog(initial.fog, 62, 168);
  scene.fog = fog;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = initial.envIntensity;
  roomEnv.dispose();
  pmremGenerator.dispose();
  disposables.push(envRT);

  const sunPosition = new THREE.Vector3(...initial.sunPos);
  const sunDirection = sunPosition.clone().normalize();

  const skyGeo = new THREE.SphereGeometry(210, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(initial.skyZenith) },
      uMid: { value: new THREE.Color(initial.skyMid) },
      uHorizon: { value: new THREE.Color(initial.skyHorizon) },
      uSunGlow: { value: new THREE.Color(initial.sunGlow) },
      uSunDir: { value: sunDirection.clone() },
      uNightStars: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunGlow;
      uniform vec3 uSunDir;
      uniform float uNightStars;
      varying vec3 vWorldDir;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.2, 1.0);
        float t1 = smoothstep(-0.08, 0.24, h);
        float t2 = smoothstep(0.18, 0.85, h);
        vec3 col = mix(uHorizon, uMid, t1);
        col = mix(col, uZenith, t2);

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunGlow * pow(sunAmt, 14.0) * 0.24;
        col += uSunGlow * pow(sunAmt, 3.0) * 0.08;

        // Delicate cozy stars appearing softly in the night sky
        if (uNightStars > 0.01 && dir.y > 0.05) {
          vec3 grid = floor(dir * 95.0);
          float star = hash3(grid);
          if (star > 0.992) {
            float fade = smoothstep(0.05, 0.45, dir.y);
            col += vec3(0.95, 0.92, 0.85) * fade * uNightStars * 0.65;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
  scene.add(skyDome);
  disposables.push(skyGeo, skyMat);

  const sunLight = new THREE.DirectionalLight(
    initial.sunColor,
    initial.sunIntensity,
  );
  sunLight.position.copy(sunPosition);
  sunLight.castShadow = !isSoftwareGl;
  if (sunLight.castShadow) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 98;
    const d = 28.0;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.radius = 4.5;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }
  sunLight.target.position.set(0, 0.4, 0);
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(
    initial.hemiSky,
    initial.hemiGround,
    initial.hemiIntensity,
  );
  hemiLight.position.set(0, 28, 0);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(
    initial.rimColor,
    initial.rimIntensity,
  );
  rimLight.position.set(-14, 9, -15);
  rimLight.castShadow = false;
  scene.add(rimLight);

  // Smoothly interpolated live color / scalar state
  let targetMode: TimeOfDay = 'day';
  let autoCycle = false;
  let cyclePhase = 0.08; // starts in crisp morning daylight
  const CYCLE_DURATION_SECONDS = 120; // 2 relaxing minutes per full day-night cycle
  let fogExpanded = false;
  let curWindowGlow = initial.windowGlow;
  let curLanternGlow = initial.lanternGlow;
  let curNightStars = 0.0;
  let curCloudOpacity = initial.cloudOpacity;
  const curCloudColor = new THREE.Color(initial.cloudColor);
  const curWaterShallow = new THREE.Color(initial.waterShallow);
  const curWaterDeep = new THREE.Color(initial.waterDeep);
  const curWaterHorizon = new THREE.Color(initial.waterHorizon);
  const curWaterFoam = new THREE.Color(initial.waterFoam);
  const curWaterSun = new THREE.Color(initial.waterSunColor);

  const _colorA = new THREE.Color();
  const _colorB = new THREE.Color();
  const _vecA = new THREE.Vector3();
  const _vecB = new THREE.Vector3();

  const smoothstep01 = (t: number) => {
    const c = THREE.MathUtils.clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  };

  const getCycleSegment = (phase: number): { a: AtmospherePreset; b: AtmospherePreset; t: number; label: TimeOfDay; stars: number } => {
    // 0.00–0.42: Day | 0.42–0.50: Day→Sunset | 0.50–0.58: Sunset→Night
    // 0.58–0.84: Night | 0.84–0.92: Night→Dawn | 0.92–1.00: Dawn→Day
    const dayP = TIME_PRESETS.day;
    const sunP = TIME_PRESETS.sunset;
    const nightP = TIME_PRESETS.night;
    if (phase < 0.42) {
      return { a: dayP, b: dayP, t: 0, label: 'day', stars: 0 };
    }
    if (phase < 0.5) {
      const t = smoothstep01((phase - 0.42) / 0.08);
      return { a: dayP, b: sunP, t, label: t > 0.35 ? 'sunset' : 'day', stars: 0 };
    }
    if (phase < 0.58) {
      const t = smoothstep01((phase - 0.5) / 0.08);
      return { a: sunP, b: nightP, t, label: t > 0.55 ? 'night' : 'sunset', stars: t };
    }
    if (phase < 0.84) {
      return { a: nightP, b: nightP, t: 0, label: 'night', stars: 1 };
    }
    if (phase < 0.92) {
      const t = smoothstep01((phase - 0.84) / 0.08);
      return { a: nightP, b: sunP, t, label: t > 0.45 ? 'sunset' : 'night', stars: 1 - t };
    }
    const t = smoothstep01((phase - 0.92) / 0.08);
    return { a: sunP, b: dayP, t, label: t > 0.65 ? 'day' : 'sunset', stars: 0 };
  };

  const lerpBlendedColor = (
    target: THREE.Color,
    hexA: string,
    hexB: string,
    blend: number,
    alpha: number,
  ) => {
    _colorA.set(hexA);
    _colorB.set(hexB);
    _tmpColor.copy(_colorA).lerp(_colorB, blend);
    target.lerp(_tmpColor, alpha);
  };

  return {
    sunDirection,
    setTimeOfDay: (mode: TimeOfDay) => {
      targetMode = mode;
    },
    setAutoCycle: (enabled: boolean) => {
      autoCycle = enabled;
    },
    getTimeOfDay: () => {
      if (autoCycle) {
        return getCycleSegment(cyclePhase).label;
      }
      return targetMode;
    },
    setFogExpanded: (expanded: boolean) => {
      fogExpanded = expanded;
    },
    update: (dt, onValues, weatherMod) => {
      if (autoCycle) {
        cyclePhase = (cyclePhase + dt / CYCLE_DURATION_SECONDS) % 1;
      }
      const wDark = weatherMod?.cloudDarkness ?? 0;
      const wSun = weatherMod?.sunFactor ?? 1;
      const wFogNear = weatherMod?.fogNearScale ?? 1;
      const wFogFar = weatherMod?.fogFarScale ?? 1;
      const wFlash = weatherMod?.lightningFlash ?? 0;

      const seg = autoCycle
        ? getCycleSegment(cyclePhase)
        : {
            a: TIME_PRESETS[targetMode],
            b: TIME_PRESETS[targetMode],
            t: 0,
            label: targetMode,
            stars: targetMode === 'night' ? 1 : 0,
          };
      const alpha = 1 - Math.exp(-3.6 * dt);

      lerpBlendedColor(skyMat.uniforms.uZenith.value, seg.a.skyZenith, seg.b.skyZenith, seg.t, alpha);
      lerpBlendedColor(skyMat.uniforms.uMid.value, seg.a.skyMid, seg.b.skyMid, seg.t, alpha);
      lerpBlendedColor(skyMat.uniforms.uHorizon.value, seg.a.skyHorizon, seg.b.skyHorizon, seg.t, alpha);
      lerpBlendedColor(skyMat.uniforms.uSunGlow.value, seg.a.sunGlow, seg.b.sunGlow, seg.t, alpha);

      if (wDark > 0.01) {
        _colorA.set('#7a8899');
        skyMat.uniforms.uZenith.value.lerp(_colorA, wDark * 0.14);
        skyMat.uniforms.uMid.value.lerp(_colorA, wDark * 0.12);
        skyMat.uniforms.uHorizon.value.lerp(_colorA, wDark * 0.1);
      }
      if (wFlash > 0.01) {
        _colorA.set('#e8f2ff');
        skyMat.uniforms.uZenith.value.lerp(_colorA, wFlash * 0.28);
      }

      lerpBlendedColor(fog.color, seg.a.fog, seg.b.fog, seg.t, alpha);
      if (wDark > 0.01) {
        _colorA.set('#8f9da9');
        fog.color.lerp(_colorA, wDark * 0.18);
      }
      fogColor.copy(fog.color);
      fog.near = THREE.MathUtils.lerp(fog.near, (fogExpanded ? 102 : 62) * wFogNear, alpha);
      fog.far = THREE.MathUtils.lerp(fog.far, (fogExpanded ? 265 : 168) * wFogFar, alpha);

      lerpBlendedColor(sunLight.color, seg.a.sunColor, seg.b.sunColor, seg.t, alpha);
      const targetSunInt =
        THREE.MathUtils.lerp(seg.a.sunIntensity, seg.b.sunIntensity, seg.t) * wSun +
        wFlash * 1.15;
      sunLight.intensity = THREE.MathUtils.lerp(
        sunLight.intensity,
        targetSunInt,
        alpha,
      );
      _vecA.set(seg.a.sunPos[0], seg.a.sunPos[1], seg.a.sunPos[2]);
      _vecB.set(seg.b.sunPos[0], seg.b.sunPos[1], seg.b.sunPos[2]);
      _tmpVec.copy(_vecA).lerp(_vecB, seg.t);
      sunLight.position.lerp(_tmpVec, alpha);
      sunDirection.copy(sunLight.position).normalize();
      skyMat.uniforms.uSunDir.value.copy(sunDirection);

      lerpBlendedColor(hemiLight.color, seg.a.hemiSky, seg.b.hemiSky, seg.t, alpha);
      lerpBlendedColor(hemiLight.groundColor, seg.a.hemiGround, seg.b.hemiGround, seg.t, alpha);
      hemiLight.intensity = THREE.MathUtils.lerp(
        hemiLight.intensity,
        THREE.MathUtils.lerp(seg.a.hemiIntensity, seg.b.hemiIntensity, seg.t) *
          (0.84 + 0.16 * wSun) +
          wFlash * 0.45,
        alpha,
      );

      lerpBlendedColor(rimLight.color, seg.a.rimColor, seg.b.rimColor, seg.t, alpha);
      rimLight.intensity = THREE.MathUtils.lerp(
        rimLight.intensity,
        THREE.MathUtils.lerp(seg.a.rimIntensity, seg.b.rimIntensity, seg.t),
        alpha,
      );

      scene.environmentIntensity = THREE.MathUtils.lerp(
        scene.environmentIntensity,
        THREE.MathUtils.lerp(seg.a.envIntensity, seg.b.envIntensity, seg.t) *
          (0.75 + 0.25 * wSun),
        alpha,
      );
      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        renderer.toneMappingExposure,
        THREE.MathUtils.lerp(seg.a.exposure, seg.b.exposure, seg.t) *
          (0.92 + 0.08 * wSun),
        alpha,
      );

      curNightStars = THREE.MathUtils.lerp(
        curNightStars,
        seg.stars * (1 - Math.min(1, wDark * 1.4)),
        alpha,
      );
      skyMat.uniforms.uNightStars.value = curNightStars;

      const weatherGlowBoost = wDark * 0.45;
      curWindowGlow = THREE.MathUtils.lerp(
        curWindowGlow,
        THREE.MathUtils.lerp(seg.a.windowGlow, seg.b.windowGlow, seg.t) + weatherGlowBoost,
        alpha,
      );
      curLanternGlow = THREE.MathUtils.lerp(
        curLanternGlow,
        THREE.MathUtils.lerp(seg.a.lanternGlow, seg.b.lanternGlow, seg.t) + weatherGlowBoost * 0.9,
        alpha,
      );
      curCloudOpacity = THREE.MathUtils.lerp(
        curCloudOpacity,
        Math.min(0.98, THREE.MathUtils.lerp(seg.a.cloudOpacity, seg.b.cloudOpacity, seg.t) + wDark * 0.14),
        alpha,
      );
      lerpBlendedColor(curCloudColor, seg.a.cloudColor, seg.b.cloudColor, seg.t, alpha);
      if (wDark > 0.01) {
        _colorA.set('#7a8796');
        curCloudColor.lerp(_colorA, wDark * 0.18);
      }
      lerpBlendedColor(curWaterShallow, seg.a.waterShallow, seg.b.waterShallow, seg.t, alpha);
      lerpBlendedColor(curWaterDeep, seg.a.waterDeep, seg.b.waterDeep, seg.t, alpha);
      lerpBlendedColor(curWaterHorizon, seg.a.waterHorizon, seg.b.waterHorizon, seg.t, alpha);
      lerpBlendedColor(curWaterFoam, seg.a.waterFoam, seg.b.waterFoam, seg.t, alpha);
      lerpBlendedColor(curWaterSun, seg.a.waterSunColor, seg.b.waterSunColor, seg.t, alpha);

      if (onValues) {
        onValues({
          windowGlow: curWindowGlow,
          lanternGlow: curLanternGlow,
          cloudColor: curCloudColor,
          cloudOpacity: curCloudOpacity,
          waterShallow: curWaterShallow,
          waterDeep: curWaterDeep,
          waterHorizon: curWaterHorizon,
          waterFoam: curWaterFoam,
          waterSunColor: curWaterSun,
          sunDir: sunDirection,
        });
      }
    },
    dispose: () => {
      scene.remove(skyDome, sunLight, sunLight.target, hemiLight, rimLight);
      scene.environment = null;
      disposables.forEach((d) => d.dispose());
    },
    setShadowsEnabled: (enabled: boolean) => {
      const active = enabled && !isSoftwareGl;
      sunLight.castShadow = active;
      renderer.shadowMap.autoUpdate = active;
      if (!active) {
        renderer.shadowMap.needsUpdate = true;
      }
    },
  };
}
