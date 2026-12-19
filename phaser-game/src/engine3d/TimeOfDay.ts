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

export const KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0.0,
    skyTop: 0x0b1228, skyBottom: 0x1d2b52, fog: 0x1a2545,
    hemiSky: 0x5269a6, hemiGround: 0x1e2233, hemiIntensity: 0.56,
    sunColor: 0x99b3f0, sunIntensity: 0.44, sunElevation: 0.65,
    lampGlow: 1.0, starOpacity: 1.0, cloudOpacity: 0.16, bloomBoost: 0.11, exposure: 0.88,
  },
  {
    hour: 5.5,
    skyTop: 0x1e2d5c, skyBottom: 0x6b5c82, fog: 0x45466d,
    hemiSky: 0x8d9bd1, hemiGround: 0x35303d, hemiIntensity: 0.72,
    sunColor: 0xffb38a, sunIntensity: 0.78, sunElevation: 0.24,
    lampGlow: 0.72, starOpacity: 0.52, cloudOpacity: 0.42, bloomBoost: 0.07, exposure: 0.90,
  },
  {
    hour: 7.5,
    skyTop: 0x4998eb, skyBottom: 0xf7e6d6, fog: 0xe8e8f2,
    hemiSky: 0xfff3e8, hemiGround: 0x9ea288, hemiIntensity: 1.04,
    sunColor: 0xffe8c2, sunIntensity: 1.42, sunElevation: 0.52,
    lampGlow: 0.06, starOpacity: 0.0, cloudOpacity: 0.76, bloomBoost: 0.01, exposure: 0.93,
  },
  {
    hour: 13.0,
    skyTop: 0x2c86ec, skyBottom: 0xe7f6ff, fog: 0xddf0fc,
    hemiSky: 0xecf7ff, hemiGround: 0xb9aa96, hemiIntensity: 1.06,
    sunColor: 0xfff0d4, sunIntensity: 1.62, sunElevation: 1.02,
    lampGlow: 0.0, starOpacity: 0.0, cloudOpacity: 0.80, bloomBoost: 0.0, exposure: 0.94,
  },
  {
    hour: 17.8,
    skyTop: 0x5c5b9e, skyBottom: 0xffa773, fog: 0xf0b58d,
    hemiSky: 0xffd0a6, hemiGround: 0x73524d, hemiIntensity: 0.94,
    sunColor: 0xff9254, sunIntensity: 1.32, sunElevation: 0.26,
    lampGlow: 0.58, starOpacity: 0.14, cloudOpacity: 0.68, bloomBoost: 0.05, exposure: 0.93,
  },
  {
    hour: 19.6,
    skyTop: 0x242c5c, skyBottom: 0x9a6486, fog: 0x423c63,
    hemiSky: 0x7b80b5, hemiGround: 0x2c283b, hemiIntensity: 0.68,
    sunColor: 0xffa080, sunIntensity: 0.64, sunElevation: 0.18,
    lampGlow: 0.92, starOpacity: 0.62, cloudOpacity: 0.32, bloomBoost: 0.09, exposure: 0.89,
  },
  {
    hour: 21.0,
    skyTop: 0x0f1836, skyBottom: 0x23335e, fog: 0x1e2b4d,
    hemiSky: 0x5c72ad, hemiGround: 0x202436, hemiIntensity: 0.58,
    sunColor: 0x96b0ed, sunIntensity: 0.46, sunElevation: 0.58,
    lampGlow: 1.0, starOpacity: 0.95, cloudOpacity: 0.18, bloomBoost: 0.11, exposure: 0.88,
  },
  {
    hour: 24.0,
    skyTop: 0x0b1228, skyBottom: 0x1d2b52, fog: 0x1a2545,
    hemiSky: 0x5269a6, hemiGround: 0x1e2233, hemiIntensity: 0.56,
    sunColor: 0x99b3f0, sunIntensity: 0.44, sunElevation: 0.65,
    lampGlow: 1.0, starOpacity: 1.0, cloudOpacity: 0.16, bloomBoost: 0.11, exposure: 0.88,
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
  cloudOpacity: 0.8,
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
    -Math.cos(azimuth) * Math.cos(elev) * dist,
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
