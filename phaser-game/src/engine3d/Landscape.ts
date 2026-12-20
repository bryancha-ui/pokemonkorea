import * as THREE from 'three';
import type { BuildingPlot, PropPlot } from './TerrainBuilder';
import type { CityTileSpec } from './CityDetail3D';
import { InteriorKit } from './InteriorKit';

export const waterTiles = new Set([
  'WATER',
  'SEA',
  'POND',
  'LAKE',
  'STREAM',
  'RIVER',
  'TARN',
  'SHALLOW',
  'FOAM',
  'DEEP',
]);
const lawns = new Set(['GRASS', 'PARK', 'MEADOW', 'MOSS', 'ROOT', 'FLOWERS', 'FLOWER', 'GARDEN', 'CANOLA', 'GLOW']);
const timber = new Set(['PIER', 'DOCK', 'DECK', 'BOARDWALK', 'GANGWAY']);
const sand = new Set(['SAND', 'DUNE', 'WET_SAND']);
export const groundTiles = new Set([
  ...lawns,
  ...sand,
  ...timber,
  'PAVE',
  'PATH',
  'PLAZA',
  'SNOW',
  'TALLGRASS',
  'TALL_GRASS',
  'SNOWGRASS',
  'CAVE_PATH',
  'LAVA',
  'ASH',
  'ICE',
  'ROAD',
  'BRIDGE',
]);
interface Site {
  ground: HTMLCanvasElement;
  cols: number;
  rows: number;
  cells: string[];
  kinds: string[];
  snowy: boolean;
  sceneKey: string;
  propPlots: PropPlot[];
  knownPlots: BuildingPlot[];
  cityTiles3D: CityTileSpec | null;
}

function hash(x: number, z: number) {
  let a = Math.imul(x + 167, 73856093) ^ Math.imul(z + 313, 19349663);
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}

const rose = 0xff8184,
  butter = 0xffcc43,
  cream = 0xffffdf;
export function wildflower(k: InteriorKit, x: number, z: number, s: number, color: number) {
  k.part('sprig', x, z, s * 0.5, 0.026, 0.026, s, 0x408147);
  for (const side of [-1, 1])
    k.part('stone', x + side * s * 0.14, z, s * 0.38, s * 0.53, s * 0.23, s * 0.17, 0x76b446, 0, side * 0.57);
  for (let j = 0; j < 5; j++) {
    const a = j * Math.PI * 0.4;
    k.part('stone', x + Math.sin(a) * s * 0.22, z + Math.cos(a) * s * 0.22, s, s * 0.32, s * 0.32, s * 0.17, color);
  }
  k.part('stone', x, z, s * 1.07, s * 0.27, s * 0.27, s * 0.19, 0xffad32);
}

function crystal(k: InteriorKit, x: number, z: number, s: number, ice: boolean) {
  k.shadow(x, z, s, s);
  for (const dx of [-1, 1, 0]) {
    const h = s * (dx === 0 ? 0.83 : dx < 0 ? 0.56 : 0.42);
    const c = ice ? [0x559ace, 0x8debf7, 0x5ed3ea] : [0x8453b3, 0x4fa7bc, 0x6dded5];
    const lean = dx * -0.34;
    k.part('gem', x + dx * 0.19 * s, z, h * 0.45, s * 0.25, s * 0.26, h, c[dx + 1], 0, lean);
    k.part(
      'tip',
      x + dx * (0.19 * s + 0.18 * h),
      z,
      h * 0.98,
      s * 0.25,
      s * 0.26,
      h * 0.22,
      ice ? 0xd3ffff : 0xb5f4ff,
      0,
      lean,
    );
    k.part('light', x + dx * 0.19 * s - 0.036, z + s * 0.116, h * 0.53, 0.019, 0.014, h * 0.38, 0xc2ffff, 0, lean);
  }
}

function stone(k: InteriorKit, x: number, z: number, s: number, base: number, y = 0) {
  k.part('stone', x, z, y + s * 0.21, s, s * 0.81, s * 0.63, base, hash(Math.floor(x), Math.floor(z)) * 3);
}

/** Decorate from the collision map, in map coordinates. Short detail remains
 * below ankle level wherever the player can walk. Ground marks are baked once. */
export function landscape(site: Site) {
  const { cols, rows, ground, cells, kinds, sceneKey, propPlots, knownPlots, cityTiles3D } = site;
  const snowy = site.snowy;
  const at = (x: number, z: number) => (x >= 0 && z >= 0 && x < cols && z < rows ? kinds[z * cols + x] : '');
  const cave = /MineScene|CavernScene|RangrimAltar|IceCaveScene/.test(sceneKey);
  const ice = sceneKey === 'SinuijuIceCaveScene';
  const forest = /ForestCity|Route5/.test(sceneKey);
  const city = /City|Town|Plaza|WorldMap/.test(sceneKey);
  const volcanic = /JejuPort|JejuVent/.test(sceneKey);
  const ocean = /OceanScene|FerryScene/.test(sceneKey);
  const northern = /^(Nampo|Wonsan|Sinuiju|Chongjin|Hamhung|Samjiyon)City/.test(sceneKey);
  const cliff = sceneKey.startsWith('SunriseCliff');
  const summit = sceneKey === 'SacredPeakScene';
  const k = new InteriorKit(0x47a287);
  const g = ground.getContext('2d')!;
  const sx = ground.width / cols,
    sy = ground.height / rows;
  const pinned = new Set(propPlots.map((p) => Math.floor(p.y) * cols + Math.floor(p.x)));
  const built = new Set<number>();
  for (const p of knownPlots)
    for (let i = p.x; i < p.x + p.w; i++)
      for (let j = p.y; j < p.y + p.h; j++) built.add(Math.floor(j) * cols + Math.floor(i));
  g.save();
  g.scale(sx, sy);
  const fleck = (x: number, z: number, w: number, d: number, color: string, rot = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, z, w, d, rot, 0, Math.PI * 2);
    g.fill();
  };
  const shade = (x: number, z: number, r: number, color = '#31274c72') => {
    const a = g.createRadialGradient(x, z, 0, x, z, r);
    a.addColorStop(0, color);
    a.addColorStop(1, 'rgba(26,35,47,0)');
    g.fillStyle = a;
    g.fillRect(x - r, z - r, 2 * r, 2 * r);
  };
  const lawnColor = forest ? '#56935c' : sceneKey === 'WorldMapScene' ? '#88c556' : '#7bbb58';
  const isTrail = (t: string) => t === 'PATH' || t === 'MOUNTAIN_PATH' || t === 'CAVE_PATH';
  for (let i = 0; i < kinds.length; i++) {
    const x = i % cols,
      z = Math.floor(i / cols),
      tile = kinds[i];
    if (!tile || built.has(i) || cells[i] === 'water') continue;
    const trail = isTrail(tile),
      grass = cells[i] === 'grass';
    const rockWall = tile === 'CAVE_WALL' || (cave && tile === 'WALL');
    let fill = '';
    if (tile === 'BENCH') fill = sceneKey === 'BeachPavilionScene' ? '#ebce98' : lawnColor;
    else if (cliff && tile === 'ROCK') fill = '#947661';
    else if (northern && (tile === 'FLOWER' || tile === 'TREE')) fill = '#b1a790';
    else if (timber.has(tile)) fill = '#895636';
    else if (sceneKey === 'FerryScene' && ['CABIN', 'CARGO', 'RAIL'].includes(tile)) fill = '#a77551';
    else if (summit && tile === 'SKY') fill = '#8bb6d3';
    else if (tile === 'CAVE' || tile === 'BOULDER') fill = cave ? '#554959' : '#807466';
    else if (tile === 'ROCK' && /Rangrim|JejuVent/.test(sceneKey)) fill = volcanic ? '#483747' : '#615662';
    else if (grass) fill = snowy ? '#a2bdab' : '#589346';
    else if (lawns.has(tile) || ((tile === 'TREE' || tile === 'TANGERINE') && !snowy && !/Eosa|Kaesong/.test(sceneKey)))
      fill = lawnColor;
    else if (tile === 'PALM') fill = volcanic ? '#554e5b' : '#ebce98';
    else if (trail && !summit)
      fill =
        tile === 'CAVE_PATH'
          ? '#6a5951'
          : snowy
            ? '#b5c9d2'
            : volcanic
              ? '#9e8270'
              : forest
                ? '#beaa75'
                : city
                  ? '#d5b98c'
                  : '#d7b476';
    else if (tile === 'SNOW') fill = '#d4e6f3';
    else if (sand.has(tile)) fill = volcanic ? '#554e5b' : tile === 'WET_SAND' ? '#ceb683' : '#ebce98';
    else if (rockWall || (cave && ['ORE', 'FLOOR', 'RUBBLE'].includes(tile)))
      fill = ice ? '#708db1' : rockWall ? '#493943' : '#68534c';
    else if (tile === 'ASH') fill = '#685866';
    else if (tile === 'LAVA') fill = '#e55320';
    else if (tile === 'ROAD' && !cityTiles3D) fill = '#8b8682';
    else if (tile === 'PAVE' || (tile === 'PLAZA' && !cityTiles3D)) fill = '#b8b2aa';
    if (fill) {
      g.fillStyle = fill;
      g.fillRect(x, z, 1.002, 1.002);
    }
    if (timber.has(tile)) {
      const horizontal = at(x - 1, z) !== tile || at(x + 1, z) !== tile;
      for (let j = 0; j < 3; j++) {
        const w = hash(x * 4 + j, z);
        k.box(
          x + 0.5,
          z + (j + 0.5) / 3,
          0.016,
          0.991,
          0.318,
          0.056,
          w < 0.35 ? 0xb7734a : w < 0.68 ? 0xc98855 : 0xd59766,
        );
        if (horizontal && j === 1)
          for (const s of [-1, 1]) k.disc(x + 0.5 + s * 0.41, z + 0.5, 0.048, 0.039, 0.039, 0.011, 0x60545a);
      }
      if (z % 2 === 0 && (at(x - 1, z) === 'SEA' || at(x + 1, z) === 'SEA')) {
        const dx = x + (at(x - 1, z) === 'SEA' ? 0.03 : 0.97);
        k.disc(dx, z + 0.5, 0.23, 0.22, 0.22, 0.46, 0x765041);
        k.disc(dx, z + 0.5, 0.38, 0.239, 0.239, 0.06, 0xf3d69c);
        k.disc(dx, z + 0.5, 0.47, 0.2, 0.2, 0.02, 0xc09168);
      }
    }
    if (tile === 'BENCH' && !pinned.has(i)) {
      shade(x + 0.5, z + 0.5, 0.64);
      for (const side of [-1, 1]) {
        k.box(x + 0.5 + side * 0.34, z + 0.5, 0.173, 0.073, 0.46, 0.346, 0x365768);
        k.box(x + 0.5 + side * 0.34, z + 0.688, 0.425, 0.062, 0.071, 0.516, 0x365768);
      }
      for (let j = 0; j < 3; j++)
        k.soft(x + 0.5, z + 0.347 + j * 0.15, 0.355, 0.966, 0.137, 0.066, j === 1 ? 0xd9955c : 0xb97541);
      k.soft(x + 0.5, z + 0.69, 0.576, 0.968, 0.084, 0.193, 0xd58a51);
      if (sceneKey === 'BeachPavilionScene' && at(x - 1, z) !== 'BENCH' && at(x, z - 1) !== 'BENCH') {
        k.disc(x + 0.22, z + 0.5, 0.833, 0.068, 0.068, 1.67, 0xf8e8c6);
        k.part('tip', x + 0.22, z + 0.5, 1.827, 1.39, 1.39, 0.419, z === 6 ? 0x3eb7b7 : 0xf66950);
        k.part('tip', x + 0.22, z + 0.5, 1.95, 0.78, 0.78, 0.245, cream);
        k.disc(x + 0.22, z + 0.5, 2.068, 0.105, 0.105, 0.082, 0xf4bd55);
      }
    }
    if ((tile === 'PAVE' || tile === 'PLAZA' || (trail && (city || snowy))) && fill) {
      for (let j = 0; j < 2; j++) {
        g.fillStyle = hash(i, j) > 0.5 ? '#fff3d447' : '#fffaff2b';
        g.beginPath();
        g.roundRect(x + 0.018, z + j * 0.5 + 0.018, 0.963, 0.462, 0.06);
        g.fill();
        g.fillStyle = '#352d4719';
        g.fillRect(x + 0.05, z + j * 0.5 + 0.474, 0.89, 0.028);
      }
    }
    if (northern && tile === 'GROUND') {
      g.strokeStyle = '#22283821';
      g.lineWidth = 0.016;
      g.strokeRect(x + 0.025, z + 0.025, 0.95, 0.95);
      if (hash(x, z) > 0.82) fleck(x + 0.47, z + 0.63, 0.23, 0.081, '#ffe3b51f', hash(z, x));
    }
    if (tile === 'ROAD' && !cityTiles3D) {
      g.fillStyle = '#ffedcf1f';
      g.fillRect(x + 0.017, z + 0.013, 0.966, 0.47);
      g.fillRect(x + 0.017, z + 0.516, 0.966, 0.47);
      g.fillStyle = '#fff1cb95';
      if (at(x - 1, z) === 'ROAD' && at(x + 1, z) === 'ROAD' && at(x, z - 1) !== 'ROAD')
        g.fillRect(x + 0.13, z + 0.15, 0.74, 0.045);
    }
    if (tile === 'RAIL' && sceneKey === 'FerryScene') {
      const side = at(x + 1, z) === 'SEA' || at(x - 1, z) === 'SEA';
      const yaw = side ? Math.PI * 0.5 : 0;
      k.box(x + 0.5, z + 0.5, 0.135, 1.01, 0.73, 0.27, 0x255782, yaw);
      k.box(x + 0.5, z + 0.5, 0.294, 1.01, 0.74, 0.053, 0xf3e4ca, yaw);
      k.disc(x + 0.5, z + 0.5, 0.536, 0.089, 0.089, 0.52, 0xf3f6ef);
      k.box(x + 0.5, z + 0.5, 0.81, 1.02, 0.109, 0.091, 0xd0965e, yaw);
      if (side && z % 5 === 0)
        k.part('hoop', x + (x < cols / 2 ? 0.6 : 0.4), z + 0.5, 0.596, 0.48, 0.48, 0.48, 0xef543a, Math.PI / 2);
    }
    if (tile === 'CARGO') {
      k.soft(x + 0.5, z + 0.5, 0.42, 0.91, 0.86, 0.84, 0xa76236);
      for (const dx of [-0.31, 0.31]) k.box(x + 0.5 + dx, z + 0.5, 0.426, 0.087, 0.89, 0.86, 0x63524a);
      k.box(x + 0.5, z + 0.5, 0.86, 0.34, 0.21, 0.012, 0xf0c890);
    }
    if (tile === 'CABIN' && sceneKey === 'FerryScene') {
      k.box(x + 0.5, z + 0.5, 0.647, 1, 1, 1.294, 0xf6eadd);
      k.box(x + 0.5, z + 0.5, 0.284, 1.02, 1.02, 0.127, 0x2993ad);
      k.box(x + 0.5, z + 0.5, 1.34, 1.022, 1.024, 0.149, 0x305675);
      if (at(x, z + 1) !== 'CABIN') {
        k.part('hoop', x + 0.5, z + 1.01, 0.79, 0.55, 0.55, 0.55, 0xcc944f);
        k.part('bead', x + 0.5, z + 1, 0.79, 0.482, 0.062, 0.482, 0x3386ab);
      }
      if (at(x, z - 1) !== 'CABIN') k.soft(x + 0.5, z + 0.42, 1.54, 0.73, 0.64, 0.259, 0xe2dace);
    }
    if (tile === 'LAVA') {
      for (let j = 0; j < 5; j++)
        k.part(
          'light',
          x + hash(i, j),
          z + hash(j, i),
          0.029,
          0.23 + hash(j, i) * 0.21,
          0.16,
          0.047,
          j % 2 ? 0xff9c32 : 0xffdb57,
          hash(j, i) * 3,
        );
    }
    if (!fill || timber.has(tile)) continue;
    for (let j = 0; j < 10; j++) {
      const r = hash(i, j + 19);
      fleck(
        x + hash(i, j),
        z + hash(j, i),
        0.025 + r * 0.064,
        0.009 + r * 0.024,
        r < 0.55 ? '#36263713' : '#ffffdd15',
        hash(j + 42, i) * 1.3 - 0.65,
      );
    }
  }
  for (let i = 0; i < kinds.length; i++) {
    if (built.has(i)) continue;
    const c = i % cols,
      r = Math.floor(i / cols),
      x = c + 0.5,
      z = r + 0.5,
      t = kinds[i];
    const a = hash(c, r),
      b = hash(c + 78, r - 38);
    const meadow = lawns.has(t) && cells[i] !== 'grass';
    const trail = isTrail(t);
    const tree = cells[i] === 'tree' || cells[i] === 'pine';
    const bank = waterTiles.has(t);
    // Soft overlapping patches break up wide stretches of single-colour turf.
    // Bake these into the terrain texture so they stay fixed as the camera pans.
    if ((meadow || (!city && trail) || t === 'SNOW') && a < 0.26) {
      shade(x, z, 1.15 + b * 1.9, snowy ? '#6489b22c' : trail ? '#994e2b24' : '#225f5034');
      shade(x + 0.67, z - 0.44, 0.51 + a * 2, snowy ? '#ffffff42' : '#fff49b30');
    }
    if (tree || pinned.has(i)) shade(x, z, tree ? 1.31 : 0.83);
    if (meadow || cells[i] === 'grass' || t === 'SNOW' || sand.has(t)) {
      // Low-frequency dapple and a scattering of broad, two-tone blades.
      if (a > 0.76) fleck(x + b - 0.5, z + 0.19, 0.11 + b * 0.18, 0.065 + a * 0.064, '#fff7ad0c', a * 3);
      if (meadow && a < 0.75) {
        for (let j = 0; j < 3; j++)
          k.part(
            'sprig',
            x + b * 0.72 - 0.36 + j * 0.039,
            z + a * 0.7 - 0.24,
            0.047,
            0.052,
            0.047,
            0.1 + hash(j, i) * 0.07,
            j === 1 ? 0xb4d863 : 0x539746,
            a * 2,
            (1 - j) * 0.7,
          );
      }
      if (!pinned.has(i) && (t === 'FLOWER' || t === 'FLOWERS' || t === 'CANOLA' || (meadow && a > 0.915))) {
        const color = t === 'CANOLA' ? butter : b > 0.66 ? rose : b > 0.36 ? cream : butter;
        const count = a > 0.915 ? 2 : 4;
        for (let j = 0; j < count; j++) {
          const u = x + hash(i, j) * 0.62 - 0.31,
            v = z + hash(j, i) * 0.62 - 0.31;
          shade(u, v, 0.19);
          wildflower(k, u, v, 0.16 + 0.12 * hash(i, j + 29), color);
        }
      }
      if (t === 'SNOW' && a > 0.7) {
        k.part('stone', x, z, 0.005, 0.66, 0.5, 0.108, 0xe7f4ff, b);
        k.part('stone', x + 0.23, z + 0.12, 0.01, 0.39, 0.31, 0.1, 0xf2fbff, a);
      }
    }
    if (northern && t === 'FLOWER') {
      k.soft(x, z, 0.066, 0.904, 0.79, 0.13, 0xae7c57);
      k.box(x, z, 0.136, 0.845, 0.73, 0.016, 0x536842);
      for (const dx of [-0.296, 0.296]) wildflower(k, x + dx, z, 0.331, dx < 0 ? rose : cream);
    }
    if (t === 'ACCENT' && northern) {
      k.soft(x, z, 0.012, 0.966, 0.966, 0.034, 0x998572);
      k.soft(x, z, 0.031, 0.831, 0.831, 0.026, 0xc9ad7c);
      k.part('hoop', x, z, 0.048, 0.592, 0.05, 0.592, 0x465d66, 0, 0, -Math.PI / 2);
      k.blossom(x, z, 0.052, 0.374, cream);
    }
    if (northern && t === 'ROAD' && (at(c - 1, r) === 'GROUND' || at(c + 1, r) === 'GROUND') && r % 5 === 1) {
      const dx = at(c - 1, r) === 'GROUND' ? -0.59 : 0.59;
      k.soft(x + dx, z, 0.078, 0.326, 0.85, 0.17, 0xb69a81);
      for (let j = -1; j <= 1; j++)
        k.part('stone', x + dx, z + j * 0.252, 0.181, 0.403, 0.403, 0.352, snowy ? 0xe4faff : 0x679159, b);
    }
    if (cliff && t === 'ROCK') {
      if (a < 0.49) {
        k.part('stone', x, z, 0.008, 0.71, 0.574, 0.135, 0xae8e75, b * 3);
        k.part('stone', x + 0.237, z + 0.174, 0.016, 0.26, 0.22, 0.12, 0xc4ac84, a * 2);
      }
      if (b > 0.8)
        for (let j = 0; j < 3; j++)
          k.part('sprig', x + 0.05 * j, z, 0.09, 0.095, 0.098, 0.23, j === 1 ? 0xd6be66 : 0x899749, 0, (j - 1) * 0.56);
      if (at(c + 1, r) === 'SEA') stone(k, x + 0.4, z, 0.68, 0x846f63);
    }
    if (cliff && t === 'CLIFF') {
      const h = 0.95 + a * 0.85;
      k.part('crag', x, z, h * 0.41, 1.25, 1.22, h, 0x784b37, b * 0.217);
      k.part('stone', x, z, h * 0.89, 1.37, 1.27, h * 0.43, 0xb58861, a * 2);
    }
    if (t === 'GLOW' && !pinned.has(i)) {
      shade(x, z, 0.43, '#89ffcecc');
      for (let j = -1; j <= 1; j++) {
        const h = j === 0 ? 0.38 : 0.25;
        k.disc(x + j * 0.16, z, h * 0.5, 0.055, 0.055, h, 0xb6d8d0);
        k.part('light', x + j * 0.16, z, h, 0.24, 0.24, 0.14, 0x81ffd3);
      }
    }
    if (
      sceneKey === 'WorldMapScene' &&
      meadow &&
      t === 'GRASS' &&
      (at(c, r - 1).startsWith('ROAD') || at(c, r + 1).startsWith('ROAD')) &&
      c % 3 !== 0
    ) {
      const side = at(c, r - 1).startsWith('ROAD') ? 1 : -1;
      const v = z + 0.35 * side;
      shade(x, v, 0.61);
      for (let j = -1; j <= 1; j++) {
        k.part('stone', x + 0.286 * j, v, 0.16, 0.521, 0.488, 0.439, j === 0 ? 0x6da641 : 0x4c9054, b);
        k.blossom(x + 0.286 * j, v + 0.052, 0.36, 0.171, j === 0 ? butter : b < 0.55 ? rose : cream);
      }
    }
    if (trail && !summit) {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const beside = at(c + dx, r + dz);
        if (!beside || isTrail(beside) || waterTiles.has(beside) || beside === 'BUILDING' || beside === 'BRIDGE')
          continue;
        const u = x + dx * 0.48,
          v = z + dz * 0.48;
        for (let j = 0; j < 5; j++) {
          const q = (j - 2) * 0.2,
            h = hash(i, j);
          const px = u + dz * q,
            pz = v + dx * q;
          fleck(px, pz, 0.14, 0.1, '#60392233', h);
          if (h < 0.68)
            k.part(
              'stone',
              px,
              pz,
              0.019,
              0.15 + 0.13 * h,
              0.15 + 0.1 * h,
              0.07 + h * 0.04,
              snowy ? 0xe0f5ff : forest ? 0x928964 : 0xc89867,
              h * 4,
            );
        }
        if (!snowy && !cave && !volcanic && !city && !pinned.has(i)) {
          // Blades and clusters of low wildflowers follow the path itself.
          shade(u, v, 0.73, '#70462545');
          for (let j = 0; j < 6; j++) {
            const offset = hash(i, j) - 0.5;
            const x1 = u + dz * offset,
              z1 = v + dx * offset;
            const angle = hash(j, i) * 6.28;
            k.part('bead', x1, z1, 0.066, 0.066, 0.085, 0.226, j % 2 ? 0x88b24f : 0xb5c85b, angle, 0.85);
            fleck(x1 - dx * 0.18, z1 - dz * 0.18, 0.072, 0.033, '#935c323b', angle);
          }
          if (a < 0.42) {
            for (let j = -1; j <= 1; j++) {
              wildflower(
                k,
                u + dx * 0.091 + dz * j * 0.21,
                v + dz * 0.091 + dx * j * 0.21,
                j === 0 ? 0.37 : 0.24,
                j !== 0 ? cream : b < 0.5 ? rose : butter,
              );
            }
          }
        } else if (a < 0.24 && !snowy && !cave && !volcanic)
          wildflower(k, u + dx * 0.13, v + dz * 0.13, 0.24, b > 0.4 ? cream : butter);
      }
      if (!city && a > 0.6)
        for (let j = 0; j < 3; j++) {
          k.part(
            'stone',
            x + hash(j, i) * 0.7 - 0.35,
            z + hash(i, j) * 0.66 - 0.33,
            0.005,
            0.12 + j * 0.048,
            0.09 + j * 0.028,
            0.037,
            snowy ? 0xe5eff5 : 0xe6c48f,
            b,
          );
        }
    }
    if (t === 'TANGERINE')
      for (let j = 0; j < 5; j++) {
        const a = j * 1.257;
        k.ball(
          x + 0.48 * Math.sin(a),
          z + 0.48 * Math.cos(a),
          1.21 + 0.13 * Math.cos(3 * a),
          0.143,
          0.143,
          0.143,
          0xff962e,
        );
      }
    if (summit && t === 'SKY') {
      k.ball(x, z, -0.014, 1.9, 1.95, 0.21 + a * 0.55, a > 0.54 ? 0xbed9ed : 0xe0eef8);
    }
    if (summit && t === 'ROCK' && (at(c - 1, r) === 'SKY' || at(c + 1, r) === 'SKY')) {
      const dx = at(c - 1, r) === 'SKY' ? -0.43 : 0.43;
      k.soft(x + dx, z, 0.11, 0.27, 0.991, 0.21, 0x7b6e79);
      if (r % 3 === 0) {
        k.disc(x + dx, z, 0.37, 0.258, 0.258, 0.65, 0x716479);
        k.lantern(x + dx, z, 0.92, 0.81, 0xffc955);
      }
    }
    if (summit && t === 'DAIS') {
      k.soft(x, z, 0.021, 0.982, 0.98, 0.049, 0x958caa);
      if (r % 2 === 0) k.part('hoop', x, z, 0.05, 0.61, 0.03, 0.61, 0xf6d992, 0, 0, -Math.PI / 2);
    }
    if (bank && sceneKey !== 'FerryScene') {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const land = at(c + dx, r + dz);
        if (
          !land ||
          waterTiles.has(land) ||
          timber.has(land) ||
          land === 'BRIDGE' ||
          land === 'ROAD' ||
          land === 'PATH' ||
          land === 'ROCK'
        )
          continue;
        for (let j = -1; j <= 1; j++) {
          const u = x + dx * 0.53 + dz * j * 0.31,
            v = z + dz * 0.53 + dx * j * 0.31;
          const scale = 0.24 + hash(i, j) * 0.23;
          stone(k, u, v, scale, snowy ? 0xa4b9c9 : sand.has(land) ? 0xceac80 : 0x82937d, -0.06);
        }
      }
      if ((t === 'POND' || t === 'RIVER') && a < 0.25) {
        k.disc(x, z, 0.077, 0.39, 0.35, 0.024, 0x51a168);
        k.blossom(x, z, 0.106, 0.21, 0xffb6cf);
      }
    }
    if (
      t === 'CAVE_WALL' ||
      (cave && t === 'WALL') ||
      (ice && t === 'ROCK') ||
      (t === 'ROCK' && /Rangrim|JejuVent/.test(sceneKey))
    ) {
      const high = c === 0 || c === cols - 1 || r === 0;
      const h = high ? 1.15 + a * 0.48 : volcanic || sceneKey.startsWith('Rangrim') ? 0.52 + a * 0.63 : 0.55 + a * 0.3;
      k.part('crag', x, z, h * 0.39, 1.23, 1.22, h, ice ? 0x658bbd : volcanic ? 0x49384a : 0x544151, a * 0.21);
      k.part('stone', x, z, h * 0.856, 1.35, 1.32, h * 0.47, ice ? 0xb6e2f2 : volcanic ? 0x66485b : 0x7c6469, b * 3);
      if (a > 0.68 && high) crystal(k, x, z + 0.17, 1.3, ice);
      shade(x, z, 0.88);
    } else if (t === 'BOULDER') {
      stone(k, x, z, 1.04, 0x847276);
      stone(k, x - 0.11, z - 0.04, 0.64, 0xb29986, 0.28);
      if (cave) crystal(k, x, z, 0.79, false);
      shade(x, z, 0.87);
    } else if (t === 'ORE' || t === 'RUBBLE') {
      shade(x, z, 0.72);
      stone(k, x, z, 0.96, 0x665466);
      if (t === 'ORE') crystal(k, x, z, 1.16, false);
    } else if ((t === 'RAIL' || t === 'TRACK') && cave && !pinned.has(i)) {
      for (const s of [-1, 1]) {
        k.box(x, z + s * 0.25, 0.027, 0.89, 0.135, 0.05, 0x5e4134);
        k.box(x + s * 0.258, z, 0.071, 0.062, 1, 0.066, 0x908993);
      }
    }
    if (cave && (t === 'FLOOR' || t === 'CAVE') && a < 0.19) {
      k.part('stone', x, z, 0.019, 0.24, 0.17, 0.12, 0x93776c, b);
      k.part('stone', x + 0.18, z + 0.1, 0.014, 0.12, 0.09, 0.07, 0xa68170, a);
    }
  }
  for (const p of knownPlots) {
    // Cozy Pokémon-town flowerboxes + miniature white picket edging on the building's front apron.
    if (
      !p.model ||
      p.w < 3 ||
      p.h < 3 ||
      /mountain|statue|obelisk|ferry|village|shrine|jongmyo/.test(p.model) ||
      p.doorCol === undefined
    )
      continue;
    const z = p.y + p.h - 0.14;
    for (const x of [p.x + 0.48, p.x + p.w - 0.48]) {
      if (Math.abs(x - p.doorCol - 0.5) < 1.15) continue;
      shade(x, z, 0.66);
      k.soft(x, z, 0.14, 0.8, 0.42, 0.28, 0xc2774e);
      k.soft(x, z, 0.25, 0.86, 0.46, 0.1, 0xedb47e);
      k.box(x, z, 0.305, 0.76, 0.36, 0.026, 0x573a32);
      // Miniature white picket trim along the front of the planter
      for (let pf = -2; pf <= 2; pf++) {
        k.soft(x + pf * 0.16, z + 0.22, 0.19, 0.055, 0.03, 0.32, 0xfff8ec);
      }
      k.box(x, z + 0.21, 0.24, 0.76, 0.025, 0.035, 0xfff8ec);
      for (let j = -1; j <= 1; j++) {
        k.part('stone', x + j * 0.22, z, 0.36, 0.35, 0.34, 0.26, 0x549c52);
        const petalTone = j === 0 ? butter : j < 0 ? (snowy ? 0x8fd8ff : rose) : cream;
        k.blossom(x + j * 0.22, z + 0.048, 0.48, 0.2, petalTone);
      }
    }
  }
  g.restore();
  const root = k.finish('landscape');
  if (!summit) makeSurround(root, site, ice, cave, ocean);
  return root;
}

// Continue each exit into a shallow ring of terrain. The unplayable surround
// has no colliders and slopes down toward the camera at the southern edge.
function makeSurround(root: THREE.Group, site: Site, ice: boolean, cave: boolean, ocean: boolean) {
  const { cols, rows, kinds, snowy, sceneKey } = site;
  const k = new InteriorKit(0x386946);
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const coast = /Beach|Port|Coast|Haean|JejuCity|Pavilion/.test(sceneKey);
  const land = ice ? 0x769bb9 : cave ? 0x443641 : snowy ? 0xc5d9ec : coast ? 0xdfc89e : 0x76a858;
  const distant = new THREE.Color(ice ? 0x6891ce : cave ? 0x2b2037 : snowy ? 0x86a7ca : 0x699488);
  function ground(x: number, z: number) {
    const i = THREE.MathUtils.clamp(Math.floor(x), 0, cols - 1);
    const j = THREE.MathUtils.clamp(Math.floor(z), 0, rows - 1);
    const tile = kinds[j * cols + i];
    const water = ocean || waterTiles.has(tile);
    const path = /^PATH|^ROAD|^DOCK|BRIDGE|GANGWAY|EXIT|GATE|CAVE/.test(tile);
    return { water, path };
  }
  const skirt = 10;
  for (let z = -skirt; z < rows + skirt; z++)
    for (let x = -skirt; x < cols + skirt; x++) {
      if (x >= 0 && z >= 0 && x < cols && z < rows) continue;
      const { water, path } = ground(x, z);
      const s = hash(x, z),
        n = vertices.length / 3;
      for (const [u, v] of [
        [x, z],
        [x + 1, z],
        [x + 1, z + 1],
        [x, z + 1],
      ]) {
        const d = Math.max(0, -u, -v, u - cols, v - rows);
        const edge = ground(u, v);
        const h = edge.water || edge.path || v >= rows ? 0 : Math.max(0, d - 1) * (0.1 + hash(u, v) * 0.24);
        vertices.push(u, h - 0.018, v);
        const color = new THREE.Color(water ? 0x45aec3 : path ? (snowy ? 0xa9c2cb : cave ? 0x76605f : 0xcfae83) : land);
        color
          .lerp(water ? new THREE.Color(0x2273a2) : distant, Math.min(d / 8, 1))
          .multiplyScalar(0.97 + 0.06 * hash(u, v));
        colors.push(color.r, color.g, color.b);
      }
      indices.push(n, n + 2, n + 1, n, n + 3, n + 2);
      const dist = Math.max(-x, -z, x - cols + 1, z - rows + 1);
      if (dist > 7 || water || path || s < 0.47) continue;
      const u = x + 0.5,
        v = z + 0.5;
      const h = z >= rows ? 0.19 : dist < 2 ? 0.44 : 1.04 + (dist - 1) * 0.29;
      if (cave || coast || snowy) {
        k.part(
          'stone',
          u,
          v,
          h * 0.32,
          1.55,
          1.52,
          h * (0.9 + s),
          ice ? 0x90cbe5 : cave ? 0x504056 : snowy ? 0xc5dcf0 : 0xa0917a,
          s,
        );
        if (snowy) k.part('stone', u, v, h * 0.76, 1.37, 1.33, h * 0.8, 0xeef7ff, s);
      } else {
        k.part('stone', u, v, h * 0.44, 1.62, 1.57, h * 1.29, s > 0.7 ? 0x4b8e59 : 0x5c9b56, s);
        k.part('stone', u - 0.29, v, h * 0.92, 1.26, 1.23, h * 0.73, s > 0.7 ? 0x7cb759 : 0x86bc57, s);
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const rim = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  rim.userData.noShadow = true;
  root.add(rim, k.finish('distant-hills'));
}
