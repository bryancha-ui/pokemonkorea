import { REGION_NODES, nodeForScene } from './RegionMap';

// World coordinates in metres. The crossings have fixed banks and level
// decks. Roads, contact heights, the map and land collision use one survey.
export const WIDTH = 212,
  LENGTH = 338;
const places: Record<string, [number, number]> = {
  waterfall: [70, 212],
  route1: [70, 186],
  capitol: [70, 167],
  scholars: [70, 150],
  league: [70, 133],
  route2: [93, 166],
  pineneedle: [115, 160],
  baekdupass: [132, 147],
  baekducity: [151, 133],
  route3: [148, 174],
  geumgang: [160, 208],
  route4: [165, 236],
  haean: [165, 264],
  sunrise: [184, 229],
  route5: [130, 268],
  forest: [81, 257],
  route6: [97, 231],
  dolmoe: [112, 208],
  dolmoemine: [121, 193],
  seoraepass: [129, 181],
  seorae: [132, 166],
  ferry: [110, 293],
  jeju: [69, 313],
  kaesong: [66, 113],
  nampo: [39, 96],
  pyeongyang: [75, 81],
  northleague: [80, 52],
  sinuiju: [31, 56],
  wonsan: [111, 95],
  hamhung: [135, 72],
  chongjin: [160, 33],
  samjiyon: [128, 41],
  summit: [109, 19],
};
export const stops = REGION_NODES.map((n) => ({ ...n, x: places[n.id][0], z: places[n.id][1] }));
export type Stop = (typeof stops)[number];
export function stopFor(scene: string) {
  const id = nodeForScene(scene)?.id;
  return stops.find((n) => n.id === id) ?? stops.find((n) => n.id === 'waterfall')!;
}
export const paths = [
  'waterfall route1 capitol scholars league kaesong nampo sinuiju northleague summit samjiyon chongjin hamhung wonsan kaesong',
  'nampo pyeongyang northleague',
  'pyeongyang wonsan',
  'northleague samjiyon hamhung',
  'capitol route2 pineneedle baekdupass baekducity route3 geumgang route4 haean route5 forest route6 dolmoe dolmoemine seoraepass seorae pineneedle',
  'route4 sunrise geumgang',
  'forest waterfall dolmoe geumgang',
  'haean ferry jeju',
  'forest jeju',
  'seorae route3',
].map((p) => p.split(' ').map((id) => stops.find((n) => n.id === id)!));
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export function smooth(x: number) {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
}
export function shore(z: number) {
  return 171 + 1.6 * Math.cos(z * 0.18) + 24 * Math.exp(-(((z - 227) / 7) ** 2));
}
export function sand(x: number, z: number) {
  return Math.min(shore(z) - x, 282 + Math.cos(x * 0.08) * 6 - z, x - 15 - 7 * Math.sin(z * 0.09), z - 5);
}
export function island(x: number, z: number) {
  return 1 - Math.hypot((x - 69) / 25, (z - 313) / 14);
}
export function sea(x: number, z: number) {
  return Math.max(island(x, z) * 14, sand(x, z));
}
export function estuary(x: number, z: number) {
  return Math.abs(z - 197) - 9.5 + Math.max(0, x - 84) * 0.56;
}
export function crossing(x: number, z: number) {
  return x > 66.65 && x < 73.35 && z >= 185 && z <= 209;
}
export function snowAt(x: number, z: number) {
  return Math.max(smooth((80 - z) / 34), smooth((34 - Math.hypot(x - 145, z - 146)) / 18));
}
export function height(x: number, z: number) {
  const hills = Math.sin(x * 0.087) * Math.cos(z * 0.081) * 1.35 + 0.42 * Math.sin(z * 0.24 + x * 0.083);
  const high = snowAt(x, z);
  const inland = smooth((sea(x, z) - 2) / 14);
  const field = 1.05 + inland * (1.9 + hills + high * (5.3 + 2.3 * Math.cos(0.14 * x + 0.093 * z)));
  const capital = smooth((39 - Math.hypot((x - 70) * 1.35, z - 187)) / 15);
  return 1.05 + (field - 1.05) * (1 - capital);
}
export const roadMap = new Float32Array((WIDTH + 1) * (LENGTH + 1)).fill(40);
for (const route of paths)
  for (let j = 1; j < route.length; j++) {
    const a = route[j - 1],
      b = route[j],
      dx = b.x - a.x,
      dz = b.z - a.z;
    for (let z = Math.max(0, Math.min(a.z, b.z) - 9); z <= Math.min(LENGTH, Math.max(a.z, b.z) + 9); z++)
      for (let x = Math.max(0, Math.min(a.x, b.x) - 9); x <= Math.min(WIDTH, Math.max(a.x, b.x) + 9); x++) {
        const f = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
        const i = z * (WIDTH + 1) + x;
        roadMap[i] = Math.min(roadMap[i], Math.hypot(x - a.x - dx * f, z - a.z - dz * f));
      }
  }
export function road(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    a = x - i,
    b = z - j,
    p = i + (WIDTH + 1) * j;
  return (
    (1 - b) * ((1 - a) * roadMap[p] + a * roadMap[p + 1]) +
    b * ((1 - a) * roadMap[p + WIDTH + 1] + a * roadMap[p + WIDTH + 2])
  );
}
export function coastBridge(x: number, z: number) {
  return z > 271 && road(x, z) < 2.12;
}
export function waterDistance(x: number, z: number) {
  return Math.min(sea(x, z), estuary(x, z));
}
export function level(x: number, z: number) {
  const u = waterDistance(x, z);
  if (crossing(x, z) || coastBridge(x, z)) return height(x, z);
  return height(x, z) - 1.65 * (1 - smooth((u + 1.8) / 3.5));
}
export function ground(x: number, z: number) {
  // Same triangle diagonal as THREE.PlaneGeometry.
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j;
  const b = level(i + 1, j),
    c = level(i, j + 1);
  return u + v <= 1
    ? level(i, j) * (1 - u - v) + b * u + c * v
    : level(i + 1, j + 1) * (u + v - 1) + b * (1 - v) + c * (1 - u);
}
export function nearest(x: number, z: number) {
  let best = stops[0],
    dist = Infinity;
  for (const n of stops) {
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < dist) {
      dist = d;
      best = n;
    }
  }
  return { best, dist };
}
export function randomStream(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export type Obstacle = { x: number; z: number; w: number; d: number; h: number };
export type Plot = Obstacle & { model: string; yaw: number; street?: boolean };
export const homes: Plot[] = [];
const regional: Record<string, string[]> = {
  waterfall: ['home', 'rival'],
  capitol: ['grand-palace', 'arceus_galaxy_hall'],
  league: ['league', 'contesthall'],
  northleague: ['onnuri-league', 'arceus_galaxy_hall'],
  summit: ['shrine'],
  sinuiju: ['frostgym', 'gen_snowhouse'],
  chongjin: ['gen_snowhouse', 'arceus_medical_lodge'],
  samjiyon: ['frostbell', 'gen_snowhouse'],
  hamhung: ['arceus_galaxy_hall', 'arceus_jubilife_house'],
  wonsan: ['arceus_jubilife_house', 'arceus_jubilife_shop'],
  nampo: ['arceus_jubilife_shop', 'arceus_jubilife_house'],
  kaesong: ['gen_hanok', 'pinehouse'],
  pyeongyang: ['tower', 'arceus_galaxy_hall'],
  dolmoe: ['dolmoe-pokemon-gym', 'arceus_jubilife_shop'],
  seorae: ['alpinelodge', 'gen_hanok'],
  baekducity: ['snowmeltbaths', 'gen_snowhouse'],
  forest: ['templegym', 'pinehouse'],
  pineneedle: ['pinehouse', 'arceus_jubilife_house'],
  geumgang: ['lanterngym', 'arceus_jubilife_shop'],
  haean: ['tidalgym', 'gen_jejuhouse'],
  sunrise: ['sunrisegym', 'gen_jejuhouse'],
  jeju: ['jejumarket', 'gen_jejuhouse'],
};
for (const side of [-1, 1])
  for (const dx of [6.6, 12.5, 18.4]) {
    homes.push({
      x: 70 + side * dx,
      z: 182,
      w: 2.75,
      d: 2.1,
      h: 3.8,
      model: dx === 6.6 ? 'arceus_jubilife_house' : dx === 12.5 ? 'gen_hanok' : 'arceus_jubilife_shop',
      yaw: 0,
    });
  }
// Keep each facade facing the approach and reserve the same land for its
// foundation, camera clearance and collision before any GLB finishes loading.
for (const n of stops) {
  const district = regional[n.id];
  if (!district) continue;
  for (const [i, model] of district.entries()) {
    const side = i === 0 ? -1 : 1;
    for (const [dx, dz] of [
      [6, -4],
      [7, 4],
      [8, 0],
      [5, -9],
      [6, 9],
      [10, -6],
      [-8, -6],
      [-8, 6],
    ]) {
      const x = n.x + dx * side,
        z = n.z + dz;
      const landmark = i === 0 && !model.startsWith('gen_') && model !== 'home';
      const w = landmark ? 3.55 : 2.65,
        d = landmark ? 2.95 : 2.21;
      if (road(x, z) < w + 2.21 || waterDistance(x, z) < Math.max(w, d) + 0.65) continue;
      if (homes.some((p) => Math.abs(p.x - x) < p.w + w + 0.6 && Math.abs(p.z - z) < p.d + d + 0.6)) continue;
      homes.push({ x, z, w, d, h: landmark ? 5.7 : 3.82, model, yaw: dz <= 0 ? 0 : Math.PI });
      break;
    }
  }
}
export const fixtures: Plot[] = [];
for (const [x, z, model, yaw] of [
  [66.23, 179.2, 'poke_flower_cart', 0.56],
  [73.77, 179.7, 'poke_mailbox', -0.35],
  [73.67, 174.2, 'poke_flower_cart', -0.65],
  [66.36, 173.6, 'royal_incense_ding', 0],
  [66.38, 210.8, 'poke_mailbox', 0],
  [73.68, 211, 'poke_flower_cart', -0.34],
  [158.26, 252, 'poke_flower_cart', 1.54],
  [159.27, 262, 'poke_mailbox', 0.63],
  [78, 252, 'poke_mailbox', 0.4],
] as const) {
  const r = model === 'poke_mailbox' ? 0.34 : 0.83;
  if (road(x, z) > 1.9) fixtures.push({ x, z, w: r, d: r, h: 1.44, model, yaw, street: true });
}
const skyline = randomStream(82);
export const towers: Plot[] = [];
export const signs = stops.map((n) => {
  const angle =
    Array.from({ length: 16 }, (_, i) => (Math.PI * i) / 8).find((a) => {
      const x = n.x - 2.75 * Math.cos(a),
        z = n.z + 2.75 * Math.sin(a);
      return road(x, z) > 1.76 && waterDistance(x, z) > 1.6;
    }) ?? 0;
  return { x: n.x - 2.75 * Math.cos(angle), z: n.z + 2.75 * Math.sin(angle), w: 0.12, d: 0.12, h: 1.85 };
});
const posts: Obstacle[] = [...signs];
for (const side of [-1, 1]) {
  posts.push({ x: 70 + side * 2.78, z: 178, w: 0.28, d: 0.28, h: 4 });
  for (let j = 0; j < 19; j++) {
    const x = 70 + side * (6.6 + skyline() * 21),
      z = 144 + skyline() * 13;
    if (
      road(x, z) < 4 ||
      [...towers, ...homes].some((p) => Math.abs(x - p.x) < p.w + 1.65 && Math.abs(z - p.z) < p.d + 1.65)
    )
      continue;
    towers.push({
      x,
      z,
      w: 1.51,
      d: 1.51,
      h: 4.4 + skyline() * 3.8,
      model: ['arceus_galaxy_hall', 'arceus_jubilife_house', 'gen_hanok', 'arceus_medical_lodge'][j % 4],
      yaw: 0,
    });
  }
}
const rnd = randomStream(286);
export const trees: Obstacle[] = [];
for (const [x, z] of [
  [65, 176],
  [75, 176],
  [76, 171],
  [60, 185],
  [80, 185],
  [66, 214],
  [77, 213],
  [65, 222],
  [75, 222],
  [57, 216],
  [159, 244],
  [159, 250],
  [160, 256],
  [160, 260],
  [83, 216],
]) {
  trees.push({ x, z, w: 0.29, d: 0.29, h: 4.7 + rnd() * 1.24 });
}
const lots = [...homes, ...fixtures, ...towers];
for (let i = 0; i < 2100; i++) {
  const x = 10 + rnd() * 187,
    z = 10 + rnd() * 317;
  if (
    road(x, z) < 4.5 ||
    waterDistance(x, z) < 2 ||
    lots.some((p) => Math.abs(x - p.x) < p.w + 0.5 && Math.abs(z - p.z) < p.d + 0.5)
  )
    continue;
  if (x > 48 && x < 92 && z > 150 && z < 218) continue;
  trees.push({ x, z, w: 0.31, d: 0.31, h: 2.4 + rnd() * 2.6 });
}
const bins = new Map<number, Obstacle[]>();
for (const obj of [...lots, ...trees, ...posts]) {
  const key = Math.floor(obj.x / 8) + Math.floor(obj.z / 8) * 64;
  if (!bins.has(key)) bins.set(key, []);
  bins.get(key)!.push(obj);
}
export function obstruction(x: number, z: number, pad: number): Obstacle | undefined {
  const k = Math.floor(x / 8) + Math.floor(z / 8) * 64;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const set = bins.get(k + dx + dz * 64);
      if (set) for (const p of set) if (Math.abs(p.x - x) < p.w + pad && Math.abs(p.z - z) < p.d + pad) return p;
    }
  return undefined;
}

export function walkable(x: number, z: number) {
  if (x < 2 || z < 3 || x > WIDTH - 2 || z > LENGTH - 2) return false;
  if (crossing(x, z)) return Math.abs(x - 70) < 2.76;
  if (!coastBridge(x, z) && waterDistance(x, z) < 1.58) return false;
  return !obstruction(x, z, 0.25);
}
