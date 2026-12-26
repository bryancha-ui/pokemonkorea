import * as THREE from 'three';
import { performanceProfile } from './PerformanceProfile';
import { rockMaterial } from './Stone';

/** A continuous eroded ridge inside the collision footprint: overlapping peaks,
 * folded into spurs and gullies, falling to the ground before the edge. */
export function makeMountainRange(width: number, depth: number, snow = false, seed = 0) {
  const group = new THREE.Group();
  let state = (seed + 83) | 0;
  const random = () => ((state = Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;

  const lattice = (x: number, z: number) => {
    let h = Math.imul(x + seed * 7 + 911, 73856093) ^ Math.imul(z + 577, 19349663);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(z);
    let u = x - i, v = z - j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (lattice(i, j) * (1 - u) + lattice(i + 1, j) * u) * (1 - v)
      + (lattice(i, j + 1) * (1 - u) + lattice(i + 1, j + 1) * u) * v;
  };
  /** Ridged noise: sharp crests, rounded gullies. */
  const ridged = (x: number, z: number) => {
    let sum = 0, amp = 0.55, f = 1;
    for (let o = 0; o < 4; o++) {
      const r = 1 - Math.abs(noise(x * f + o * 17, z * f - o * 11) * 2 - 1);
      sum += r * r * amp;
      amp *= 0.48; f *= 2.07;
    }
    return sum;
  };

  const horizontal = width >= depth;
  const length = Math.max(width, depth), breadth = Math.min(width, depth);
  const count = Math.max(1, Math.round(length / 4.3));
  const radius = Math.min(breadth * 0.48, 2.6);
  const peaks = Array.from({ length: count }, (_, i) => ({
    along: ((i + 0.5) / count - 0.5) * length + (random() - 0.5) * (length / count) * 0.5,
    across: (random() - 0.5) * breadth * 0.22,
    // Same height budget as the footprint always had, with a clear tallest summit
    height: Math.min(4.6, 1.15 + radius * 1.42) * (0.66 + 0.40 * random()),
    reach: (length / count) * (0.75 + random() * 0.4),
  }));

  const elevation = (x: number, z: number) => {
    const a = horizontal ? x : z, b = horizontal ? z : x;
    const wx = a + (noise(a * 0.9, b * 0.9) - 0.5) * 1.1, wz = b + (noise(a * 0.9 + 40, b * 0.9) - 0.5) * 1.1;
    let body = 0;
    for (const p of peaks) {
      const d = Math.hypot((wx - p.along) / p.reach, (wz - p.across) / (breadth * 0.5));
      const cone = Math.max(0, 1 - d);
      body = Math.max(body, p.height * (cone * 0.72 + cone * cone * 0.28));
    }
    const edge = Math.min(1, (width / 2 - Math.abs(x)) / Math.min(1.1, width * 0.2), (depth / 2 - Math.abs(z)) / Math.min(1.1, depth * 0.2));
    const fade = Math.max(0, edge) ** 0.8;
    const h = body * (0.62 + 0.62 * ridged(a * 0.55, b * 0.55)) + 0.16 * noise(a * 1.8, b * 1.8);
    return h * fade - 0.09 * (1 - fade);
  };

  const step = performanceProfile().constrained ? 0.55 : 0.32;
  const nx = Math.min(120, Math.max(8, Math.round(width / step)));
  const nz = Math.min(120, Math.max(8, Math.round(depth / step)));
  const geo = new THREE.PlaneGeometry(width, depth, nx, nz);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  let top = 0.1;
  for (let i = 0; i < pos.count; i++) {
    const y = elevation(pos.getX(i), pos.getZ(i));
    pos.setY(i, y);
    top = Math.max(top, y);
  }
  geo.computeVertexNormals();
  const normal = geo.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const stone = new THREE.Color(snow ? 0x7c8799 : 0x94877c);
  const warm = new THREE.Color(snow ? 0x69758b : 0xa58c72);
  const turf = new THREE.Color(snow ? 0xc6d8e8 : 0x6d9150);
  const cap = new THREE.Color(0xe6f1fa);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), up = normal.getY(i);
    const patch = noise(x * 1.3 + 9, z * 1.3);
    c.copy(stone).lerp(warm, patch);
    // Grass climbs the gentle lower slopes; snow holds only on the highest shoulders
    const green = THREE.MathUtils.smoothstep(up + (patch - 0.5) * 0.35, 0.62, 0.84) * (1 - THREE.MathUtils.smoothstep(y / top, 0.35, 0.7));
    c.lerp(turf, green);
    if (!snow && top > 2.6) c.lerp(cap, THREE.MathUtils.smoothstep(y / top + (patch - 0.5) * 0.18, 0.74, 0.86) * THREE.MathUtils.smoothstep(up, 0.35, 0.6));
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  group.add(new THREE.Mesh(geo, rockMaterial(snow ? 1 : 0)));
  group.name = 'granite-ridge';
  return group;
}
