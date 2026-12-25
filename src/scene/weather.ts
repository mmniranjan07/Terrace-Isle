import * as THREE from 'three';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'fog' | 'storm';

export interface WeatherMeta {
  label: string;
  shortNote: string;
  cropMultiplier: number;
  waveBoost: number;
  fogNearScale: number;
  fogFarScale: number;
  rainIntensity: number;
  cloudDarkness: number;
  sunFactor: number;
  windFactor: number;
}

export const WEATHER_META: Record<WeatherKind, WeatherMeta> = {
  clear: {
    label: 'Sunny',
    shortNote: 'Calm seas',
    cropMultiplier: 1.0,
    waveBoost: 1.0,
    fogNearScale: 1.0,
    fogFarScale: 1.0,
    rainIntensity: 0,
    cloudDarkness: 0,
    sunFactor: 1.0,
    windFactor: 0.2,
  },
  cloudy: {
    label: 'Overcast',
    shortNote: 'Gentle breeze',
    cropMultiplier: 1.05,
    waveBoost: 1.08,
    fogNearScale: 0.9,
    fogFarScale: 0.88,
    rainIntensity: 0,
    cloudDarkness: 0.26,
    sunFactor: 0.78,
    windFactor: 0.45,
  },
  fog: {
    label: 'Misty',
    shortNote: 'Coastal fog',
    cropMultiplier: 1.1,
    waveBoost: 0.95,
    fogNearScale: 0.45,
    fogFarScale: 0.56,
    rainIntensity: 0.04,
    cloudDarkness: 0.22,
    sunFactor: 0.68,
    windFactor: 0.3,
  },
  rain: {
    label: 'Rainy',
    shortNote: '+35% Crop yield',
    cropMultiplier: 1.35,
    waveBoost: 1.2,
    fogNearScale: 0.72,
    fogFarScale: 0.72,
    rainIntensity: 0.68,
    cloudDarkness: 0.46,
    sunFactor: 0.58,
    windFactor: 0.68,
  },
  storm: {
    label: 'Squall',
    shortNote: '+50% Crop yield · Choppy',
    cropMultiplier: 1.5,
    waveBoost: 1.62,
    fogNearScale: 0.56,
    fogFarScale: 0.62,
    rainIntensity: 1.0,
    cloudDarkness: 0.7,
    sunFactor: 0.42,
    windFactor: 1.0,
  },
};

const WEATHER_ORDER: ReadonlyArray<{ kind: WeatherKind; weight: number; minSec: number; maxSec: number }> = [
  { kind: 'clear', weight: 34, minSec: 46, maxSec: 68 },
  { kind: 'cloudy', weight: 20, minSec: 32, maxSec: 46 },
  { kind: 'rain', weight: 22, minSec: 34, maxSec: 50 },
  { kind: 'fog', weight: 14, minSec: 28, maxSec: 42 },
  { kind: 'storm', weight: 10, minSec: 26, maxSec: 38 },
];

export interface WeatherStateSnapshot {
  kind: WeatherKind;
  rainIntensity: number;
  cloudDarkness: number;
  sunFactor: number;
  fogNearScale: number;
  fogFarScale: number;
  windFactor: number;
  waveBoost: number;
  lightningFlash: number;
  cropMultiplier: number;
}

const RAIN_COUNT = 420;
const RAIN_SPAN_XZ = 36;
const RAIN_HEIGHT = 20;

export class WeatherController {
  private current: WeatherKind = 'clear';
  private autoCycle = false;
  private timer = 48;

  private curRain = 0;
  private curCloudDark = 0;
  private curSunFactor = 1;
  private curFogNear = 1;
  private curFogFar = 1;
  private curWind = 0.2;
  private curWaveBoost = 1;

  private thunderCooldown = 11;
  private flashValue = 0;
  private onThunder?: () => void;
  private onWeatherChange?: (kind: WeatherKind) => void;

  public readonly rainLines: THREE.LineSegments;
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainPositions: Float32Array;
  private readonly dropBaseX: Float32Array;
  private readonly dropY: Float32Array;
  private readonly dropBaseZ: Float32Array;
  private readonly dropSpeed: Float32Array;

  constructor(options?: {
    onThunder?: () => void;
    onWeatherChange?: (kind: WeatherKind) => void;
  }) {
    this.onThunder = options?.onThunder;
    this.onWeatherChange = options?.onWeatherChange;

    this.rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);
    this.dropBaseX = new Float32Array(RAIN_COUNT);
    this.dropY = new Float32Array(RAIN_COUNT);
    this.dropBaseZ = new Float32Array(RAIN_COUNT);
    this.dropSpeed = new Float32Array(RAIN_COUNT);

    for (let i = 0; i < RAIN_COUNT; i++) {
      this.dropBaseX[i] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
      this.dropY[i] = Math.random() * RAIN_HEIGHT;
      this.dropBaseZ[i] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
      this.dropSpeed[i] = 14 + Math.random() * 8;
    }

    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.rainPositions, 3),
    );
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#dce8f5',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.rainLines.renderOrder = 14;
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
    if (!enabled) {
      this.setWeather('clear');
    }
  }

  public getWeather(): WeatherKind {
    return this.current;
  }

  public getMeta(): WeatherMeta {
    return WEATHER_META[this.current];
  }

  public setWeather(kind: WeatherKind): void {
    if (this.current === kind) return;
    this.current = kind;
    if (kind === 'storm') {
      this.thunderCooldown = 4.5 + Math.random() * 5;
    }
    this.onWeatherChange?.(kind);
  }

  public cycleNext(): void {
    const order: WeatherKind[] = ['clear', 'cloudy', 'fog', 'rain', 'storm'];
    const idx = order.indexOf(this.current);
    const next = order[(idx + 1) % order.length];
    this.setWeather(next);
    this.timer = 45;
  }

  private pickNextWeather(): WeatherKind {
    // Avoid repeating the same weather back-to-back too often
    const pool = WEATHER_ORDER.filter((w) => w.kind !== this.current);
    const total = pool.reduce((sum, w) => sum + w.weight, 0);
    let r = Math.random() * total;
    for (const item of pool) {
      r -= item.weight;
      if (r <= 0) {
        this.timer = item.minSec + Math.random() * (item.maxSec - item.minSec);
        return item.kind;
      }
    }
    this.timer = 48;
    return 'clear';
  }

  public update(dt: number, focusX: number, focusZ: number): WeatherStateSnapshot {
    if (this.autoCycle) {
      this.timer -= dt;
      if (this.timer <= 0) {
        const next = this.pickNextWeather();
        this.setWeather(next);
      }
    }

    const meta = WEATHER_META[this.current];
    const alpha = 1 - Math.exp(-0.55 * dt);
    this.curRain = THREE.MathUtils.lerp(this.curRain, meta.rainIntensity, alpha);
    this.curCloudDark = THREE.MathUtils.lerp(this.curCloudDark, meta.cloudDarkness, alpha);
    this.curSunFactor = THREE.MathUtils.lerp(this.curSunFactor, meta.sunFactor, alpha);
    this.curFogNear = THREE.MathUtils.lerp(this.curFogNear, meta.fogNearScale, alpha);
    this.curFogFar = THREE.MathUtils.lerp(this.curFogFar, meta.fogFarScale, alpha);
    this.curWind = THREE.MathUtils.lerp(this.curWind, meta.windFactor, alpha);
    this.curWaveBoost = THREE.MathUtils.lerp(this.curWaveBoost, meta.waveBoost, alpha);

    // Gentle storm lightning pulse + thunder callback
    if (this.curRain > 0.8 && this.current === 'storm') {
      this.thunderCooldown -= dt;
      if (this.thunderCooldown <= 0) {
        this.flashValue = 0.85;
        this.thunderCooldown = 11 + Math.random() * 10;
        this.onThunder?.();
      }
    }
    if (this.flashValue > 0.001) {
      this.flashValue = Math.max(0, this.flashValue - dt * 2.4);
    }

    // Update 3D rain streaks
    if (this.curRain > 0.05) {
      this.rainLines.visible = true;
      this.rainMat.opacity = THREE.MathUtils.clamp(this.curRain * 0.48, 0, 0.5);
      const streakLen = 0.62 + this.curRain * 0.48;
      const slantX = -0.18 - this.curWind * 0.34;
      const slantZ = 0.08 + this.curWind * 0.14;
      const pos = this.rainPositions;
      const speedScale = 0.85 + this.curRain * 0.45;
      for (let i = 0; i < RAIN_COUNT; i++) {
        let y = this.dropY[i] - this.dropSpeed[i] * speedScale * dt;
        if (y < 0) y += RAIN_HEIGHT;
        this.dropY[i] = y;

        const base = i * 6;
        const x = focusX + this.dropBaseX[i];
        const z = focusZ + this.dropBaseZ[i];
        pos[base] = x;
        pos[base + 1] = y + streakLen;
        pos[base + 2] = z;
        pos[base + 3] = x + slantX;
        pos[base + 4] = y;
        pos[base + 5] = z + slantZ;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    return {
      kind: this.current,
      rainIntensity: this.curRain,
      cloudDarkness: this.curCloudDark,
      sunFactor: this.curSunFactor,
      fogNearScale: this.curFogNear,
      fogFarScale: this.curFogFar,
      windFactor: this.curWind,
      waveBoost: this.curWaveBoost,
      lightningFlash: this.flashValue,
      cropMultiplier: meta.cropMultiplier,
    };
  }

  public dispose(): void {
    this.rainGeo.dispose();
    this.rainMat.dispose();
  }
}
