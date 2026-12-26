import * as THREE from 'three';

export type TimePreset = 'morning' | 'day' | 'sunset' | 'night';
export type TimeMode = 'real' | 'cycle' | 'fixed';

export interface TimeKeyframe {
  hour: number;
  skyTop: number;
  skyBottom: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunElevation: number; // radians
  lampGlow: number;     // 0 (off) .. 1 (full glow)
  starOpacity: number;  // 0 .. 1
  cloudOpacity: number;
  bloomBoost: number;
  exposure: number;
}

export const PRESET_HOURS: Record<TimePreset, number> = {
  morning: 7.5,
  day: 13.0,
  sunset: 18.2,
  night: 22.5,
};

// Pokémon Legends: Arceus (히스이 수묵·수채화 & 우키요에 황혼) 시간대별 조명 키프레임
export const KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0.0,
    skyTop: 0x0b132b, skyBottom: 0x1d2d52, fog: 0x192544,
    hemiSky: 0x526ba6, hemiGround: 0x1d2333, hemiIntensity: 0.56,
    sunColor: 0x9ab5f0, sunIntensity: 0.44, sunElevation: 0.65,
    lampGlow: 1.0, starOpacity: 1.0, cloudOpacity: 0.20, bloomBoost: 0.11, exposure: 0.88,
  },
  {
    hour: 5.5,
    skyTop: 0x1f305e, skyBottom: 0x766180, fog: 0x4b4a6e,
    hemiSky: 0x939fd1, hemiGround: 0x36323e, hemiIntensity: 0.56,
    sunColor: 0xffb588, sunIntensity: 1.15, sunElevation: 0.24,
    lampGlow: 0.72, starOpacity: 0.50, cloudOpacity: 0.48, bloomBoost: 0.07, exposure: 0.90,
  },
  {
    hour: 7.5,
    skyTop: 0x2b7bd6, skyBottom: 0xd9e2e2, fog: 0xc9d9e0,
    hemiSky: 0xe9eefc, hemiGround: 0x8f9a7d, hemiIntensity: 0.7,
    sunColor: 0xffe6bd, sunIntensity: 2.15, sunElevation: 0.52,
    lampGlow: 0.06, starOpacity: 0.0, cloudOpacity: 0.9, bloomBoost: 0.015, exposure: 0.93,
  },
  {
    hour: 13.0,
    skyTop: 0x1160cf, skyBottom: 0xa9d2ee, fog: 0xacd0e6,
    hemiSky: 0xe2edff, hemiGround: 0x929a7c, hemiIntensity: 0.72,
    sunColor: 0xffefcf, sunIntensity: 2.55, sunElevation: 1.02,
    lampGlow: 0.0, starOpacity: 0.0, cloudOpacity: 0.92, bloomBoost: 0.01, exposure: 0.94,
  },
  {
    hour: 17.8,
    skyTop: 0x484d8c, skyBottom: 0xf59d63, fog: 0xe0a582,
    hemiSky: 0xe0b9b4, hemiGround: 0x6b4f4a, hemiIntensity: 0.62,
    sunColor: 0xff8f50, sunIntensity: 2.2, sunElevation: 0.26,
    lampGlow: 0.58, starOpacity: 0.14, cloudOpacity: 0.76, bloomBoost: 0.055, exposure: 0.93,
  },
  {
    hour: 19.6,
    skyTop: 0x232c5c, skyBottom: 0x9c6482, fog: 0x433d63,
    hemiSky: 0x7c82b5, hemiGround: 0x2b283b, hemiIntensity: 0.54,
    sunColor: 0xffa080, sunIntensity: 0.85, sunElevation: 0.18,
    lampGlow: 0.92, starOpacity: 0.62, cloudOpacity: 0.36, bloomBoost: 0.09, exposure: 0.89,
  },
  {
    hour: 21.0,
    skyTop: 0x0f1938, skyBottom: 0x23345e, fog: 0x1e2c4d,
    hemiSky: 0x5c73ad, hemiGround: 0x202536, hemiIntensity: 0.58,
    sunColor: 0x96b0ed, sunIntensity: 0.46, sunElevation: 0.58,
    lampGlow: 1.0, starOpacity: 0.95, cloudOpacity: 0.22, bloomBoost: 0.11, exposure: 0.88,
  },
  {
    hour: 24.0,
    skyTop: 0x0b132b, skyBottom: 0x1d2d52, fog: 0x192544,
    hemiSky: 0x526ba6, hemiGround: 0x1d2333, hemiIntensity: 0.56,
    sunColor: 0x9ab5f0, sunIntensity: 0.44, sunElevation: 0.65,
    lampGlow: 1.0, starOpacity: 1.0, cloudOpacity: 0.20, bloomBoost: 0.11, exposure: 0.88,
  },
];

export interface SampledTimeLighting {
  hour: number;
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  fog: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunOffset: THREE.Vector3;
  lampGlow: number;
  starOpacity: number;
  cloudOpacity: number;
  bloomBoost: number;
  exposure: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (t: number) => t * t * (3 - 2 * t);

const scratchColorB = new THREE.Color();
const cachedSample: SampledTimeLighting = {
  hour: 13,
  skyTop: new THREE.Color(),
  skyBottom: new THREE.Color(),
  fog: new THREE.Color(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  hemiIntensity: 1,
  sunColor: new THREE.Color(),
  sunIntensity: 1,
  sunOffset: new THREE.Vector3(),
  lampGlow: 0,
  starOpacity: 0,
  cloudOpacity: 0.84,
  bloomBoost: 0,
  exposure: 0.94,
};

export function sampleTimeOfDay(hourInput: number): SampledTimeLighting {
  const hour = ((hourInput % 24) + 24) % 24;
  let a = KEYFRAMES[0];
  let b = KEYFRAMES[KEYFRAMES.length - 1];

  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (hour >= KEYFRAMES[i].hour && hour <= KEYFRAMES[i + 1].hour) {
      a = KEYFRAMES[i];
      b = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, b.hour - a.hour);
  const t = smoothstep(THREE.MathUtils.clamp((hour - a.hour) / span, 0, 1));
  const elev = lerp(a.sunElevation, b.sunElevation, t);
  const azimuth = ((hour - 6) / 12) * Math.PI;
  const dist = 22.5;

  cachedSample.hour = hour;
  cachedSample.skyTop.set(a.skyTop).lerp(scratchColorB.set(b.skyTop), t);
  cachedSample.skyBottom.set(a.skyBottom).lerp(scratchColorB.set(b.skyBottom), t);
  cachedSample.fog.set(a.fog).lerp(scratchColorB.set(b.fog), t);
  cachedSample.hemiSky.set(a.hemiSky).lerp(scratchColorB.set(b.hemiSky), t);
  cachedSample.hemiGround.set(a.hemiGround).lerp(scratchColorB.set(b.hemiGround), t);
  cachedSample.hemiIntensity = lerp(a.hemiIntensity, b.hemiIntensity, t);
  cachedSample.sunColor.set(a.sunColor).lerp(scratchColorB.set(b.sunColor), t);
  cachedSample.sunIntensity = lerp(a.sunIntensity, b.sunIntensity, t);
  cachedSample.sunOffset.set(
    // Keep the midday sun off the camera axis: raking light is what gives walls,
    // paving and people a lit side, a shaded side and a visible shadow.
    -Math.cos(azimuth) * Math.cos(elev) * dist + 10 * Math.max(0, Math.sin(azimuth)),
    Math.max(7.5, Math.sin(elev) * dist),
    (Math.sin(azimuth) * 0.35 + 0.55) * 16,
  );
  cachedSample.lampGlow = lerp(a.lampGlow, b.lampGlow, t);
  cachedSample.starOpacity = lerp(a.starOpacity, b.starOpacity, t);
  cachedSample.cloudOpacity = lerp(a.cloudOpacity, b.cloudOpacity, t);
  cachedSample.bloomBoost = lerp(a.bloomBoost, b.bloomBoost, t);
  cachedSample.exposure = lerp(a.exposure, b.exposure, t);
  return cachedSample;
}

export function createStarfield(count = 420, radius = 98): THREE.Points {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.14 + Math.random() * 0.86);
    const r = radius + Math.random() * 14;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: 0xfff6dc,
    size: 0.72,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });

  const stars = new THREE.Points(geometry, material);
  stars.name = 'diorama-starfield';
  stars.frustumCulled = false;
  stars.visible = false;
  return stars;
}
