import * as THREE from 'three';
import { OUTER_ISLANDS } from './archipelago';
import { GRID, PALETTE } from './constants';

export interface AnimatedWater {
  mesh: THREE.Mesh;
  setColors: (
    shallow: THREE.Color,
    deep: THREE.Color,
    horizon: THREE.Color,
    foam: THREE.Color,
    sunColor: THREE.Color,
    sunDir: THREE.Vector3,
  ) => void;
  setSeaMode: (mode: 'main' | 'outer') => void;
  setWeatherChopBoost: (boost: number) => void;
  update: (elapsed: number, dt?: number) => void;
  dispose: () => void;
}

/**
 * Calm pastel sea-glass water plane with:
 * - Subtle low-frequency vertex waves
 * - Combined SDF shallow turquoise aprons & animated shoreline foam rings
 *   around the main 10x10 island AND all 3 outer archipelago islands
 * - Soft warm sunlight shimmer & seamless horizon fog fade
 */
export function buildWater(sunDirection: THREE.Vector3): AnimatedWater {
  const size = 280;
  const segments = 112;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const islandHalfFootprint = GRID.halfSpan + 0.92;
  const islandCornerRadius = 1.65;

  // Pack the 3 outer islands' centerXZ + halfExtents (+ skirt margin)
  const outerCenters = OUTER_ISLANDS.map(
    (isl) => new THREE.Vector2(isl.centerX, isl.centerZ),
  );
  const outerHalves = OUTER_ISLANDS.map(
    (isl) => new THREE.Vector2(isl.halfWidth + 0.72, isl.halfDepth + 0.72),
  );

  const mat = new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uShallowColor: { value: new THREE.Color(PALETTE.waterShallow) },
        uDeepColor: { value: new THREE.Color(PALETTE.waterDeep) },
        uHorizonColor: { value: new THREE.Color(PALETTE.waterHorizon) },
        uFoamColor: { value: new THREE.Color(PALETTE.foam) },
        uSunColor: { value: new THREE.Color(PALETTE.sunGlow) },
        uSunDir: { value: sunDirection.clone().normalize() },
        uIslandHalf: { value: islandHalfFootprint },
        uCornerRadius: { value: islandCornerRadius },
        uOuterCenters: { value: outerCenters },
        uOuterHalves: { value: outerHalves },
        uChop: { value: 1.0 },
        uShowIslands: { value: 1.0 },
      },
    ]),
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>

      uniform float uTime;
      uniform float uChop;
      varying vec3 vWorldPos;
      varying float vWaveHeight;

      float waveFn(vec2 p, float t, float chop) {
        float tScaled = t * mix(1.0, 1.55, clamp((chop - 1.0) / 2.2, 0.0, 1.0));
        float w1 = sin(p.x * 0.42 + tScaled * 0.85) * cos(p.y * 0.36 + tScaled * 0.68) * (0.048 * chop);
        float w2 = sin((p.x * 0.78 - p.y * 0.62) + tScaled * 1.18) * (0.025 * chop);
        float w3 = cos((p.x * 0.25 + p.y * 0.91) - tScaled * 0.84) * (0.022 * chop);
        float crossChop = sin((p.x * 1.05 + p.y * 0.92) + tScaled * 1.75) * (0.018 * max(0.0, chop - 1.0));
        return w1 + w2 + w3 + crossChop;
      }

      void main() {
        vec3 pos = position;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        float distFade = 1.0 - smoothstep(28.0, 96.0, length(worldPos.xz));
        float h = waveFn(worldPos.xz, uTime, uChop) * mix(0.4, 1.0, distFade);
        worldPos.y += h;
        vWaveHeight = h;
        vWorldPos = worldPos.xyz;

        vec4 mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>

      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uIslandHalf;
      uniform float uCornerRadius;
      uniform vec2 uOuterCenters[3];
      uniform vec2 uOuterHalves[3];
      uniform float uChop;
      uniform float uShowIslands;

      varying vec3 vWorldPos;
      varying float vWaveHeight;

      float sdRoundedBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + vec2(r);
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float distFromCenter = length(p);

        float edgeWobble =
          (noise(p * 0.65 + vec2(uTime * 0.14, -uTime * 0.09)) - 0.5) * 0.40 +
          (noise(p * 1.45 - vec2(uTime * 0.18, uTime * 0.11)) - 0.5) * 0.16;

        // Union SDF of main island + all 3 outer archipelago islands (hidden in Outer Sea)
        float sdf = sdRoundedBox(p, vec2(uIslandHalf), uCornerRadius);
        for (int i = 0; i < 3; i++) {
          float od = sdRoundedBox(p - uOuterCenters[i], uOuterHalves[i], 1.15);
          sdf = min(sdf, od);
        }
        sdf += edgeWobble;
        float islandSdf = mix(99.0, sdf, uShowIslands);

        float shallowMask = (1.0 - smoothstep(0.0, 4.1, islandSdf)) * uShowIslands;
        float horizonBlend = smoothstep(36.0, 108.0, distFromCenter);
        vec3 baseWater = mix(uDeepColor, uShallowColor, shallowMask);
        baseWater = mix(baseWater, uHorizonColor, horizonBlend * 0.55);

        float roughT = clamp((uChop - 1.0) / 2.2, 0.0, 1.0);
        float softPatch = noise(p * mix(0.35, 0.52, roughT) + vec2(uTime * mix(0.08, 0.24, roughT), uTime * mix(0.05, 0.19, roughT)));
        baseWater += (softPatch - 0.5) * mix(0.045, 0.09, roughT);
        baseWater += vWaveHeight * mix(0.48, 0.68, roughT);
        // Darker deep-sea tint in Outer Sea to reinforce the open-ocean mood
        baseWater *= mix(1.0, 0.88, roughT);

        float nAmp = mix(0.05, 0.15, roughT);
        float nx = cos(p.x * 0.42 + uTime * mix(0.72, 1.35, roughT)) * nAmp + cos(p.x * 1.15 - uTime * mix(0.6, 1.45, roughT)) * (nAmp * 0.5);
        float nz = sin(p.y * 0.36 + uTime * mix(0.54, 1.25, roughT)) * nAmp + sin(p.y * 1.08 + uTime * mix(0.5, 1.35, roughT)) * (nAmp * 0.5);
        vec3 normal = normalize(vec3(nx, 1.0, nz));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(uSunDir + viewDir);
        float softSpec = pow(max(dot(normal, halfVec), 0.0), mix(34.0, 22.0, roughT)) * mix(0.14, 0.20, roughT);
        float broadGlow = pow(max(dot(normal, halfVec), 0.0), 6.0) * 0.06;
        vec3 color = baseWater + uSunColor * (softSpec + broadGlow);

        float innerFoam = (1.0 - smoothstep(-0.08, 0.56, islandSdf)) * uShowIslands;
        float ripplePhase = sin(islandSdf * 5.2 - uTime * 1.35 + edgeWobble * 2.5);
        float rippleBand = smoothstep(0.68, 0.94, ripplePhase) * (1.0 - smoothstep(0.25, 2.55, islandSdf)) * smoothstep(-0.15, 0.25, islandSdf) * uShowIslands;
        float distantFoam = smoothstep(mix(0.84, 0.72, roughT), 0.98, noise(p * mix(0.85, 0.65, roughT) + vec2(uTime * mix(0.12, 0.32, roughT), uTime * mix(0.07, 0.24, roughT)))) * (1.0 - horizonBlend) * mix(0.15, 0.42, roughT);
        float crestFoam = smoothstep(0.10, 0.28, vWaveHeight) * roughT * 0.45;

        float totalFoam = clamp(innerFoam * 0.84 + rippleBand * 0.44 + distantFoam + crestFoam, 0.0, 1.0);
        color = mix(color, uFoamColor, totalFoam);

        float contactAO = 1.0 - (1.0 - smoothstep(-0.3, 0.85, islandSdf)) * 0.14 * uShowIslands;
        color *= contactAO;

        gl_FragColor = vec4(color, 1.0);
        #include <fog_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = GRID.waterY;
  mesh.receiveShadow = false;
  mesh.renderOrder = 0;

  let targetChop = 1.15;
  let targetShowIslands = 1.0;

  return {
    mesh,
    setColors: (shallow, deep, horizon, foam, sunColor, sunDir) => {
      mat.uniforms.uShallowColor.value.copy(shallow);
      mat.uniforms.uDeepColor.value.copy(deep);
      mat.uniforms.uHorizonColor.value.copy(horizon);
      mat.uniforms.uFoamColor.value.copy(foam);
      mat.uniforms.uSunColor.value.copy(sunColor);
      mat.uniforms.uSunDir.value.copy(sunDir);
    },
    setSeaMode: (mode: 'main' | 'outer') => {
      targetChop = mode === 'outer' ? 3.4 : 1.15;
      targetShowIslands = mode === 'outer' ? 0.0 : 1.0;
      mat.uniforms.uShowIslands.value = targetShowIslands;
    },
    setWeatherChopBoost: (boost: number) => {
      mat.userData.weatherChop = boost;
    },
    update: (elapsed: number, dt = 0.016) => {
      mat.uniforms.uTime.value = elapsed;
      const alpha = 1 - Math.exp(-3.5 * dt);
      const wBoost = (mat.userData.weatherChop as number | undefined) ?? 1.0;
      mat.uniforms.uChop.value = THREE.MathUtils.lerp(
        mat.uniforms.uChop.value,
        targetChop * wBoost,
        alpha,
      );
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
