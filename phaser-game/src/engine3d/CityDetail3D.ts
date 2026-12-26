import { lanternGlass } from './LocalLight';
import { bakeJoint, batchStreetProps } from './ModelBatch';
import * as THREE from 'three';
import { weatherGround } from './Daylight';
import { toonMat, toonRamp } from './Props';

// ── City street detail ───────────────────────────────────────────────────────
// Turns a painted city into a believable street scene, using only the scene's
// own tile grid (gameplay, collision and events are never touched):
//
//   • Roads become a real asphalt surface with a dashed centre line, painted
//     lane edges and zebra crossings at every intersection approach.
//   • Sidewalks are raised slabs with a curb face and a paving pattern, so
//     streets read with genuine height instead of flat colour.
//   • Street furniture (lamps, traffic signals, benches, planters, signs,
//     hydrants, manhole covers) is placed along kerbs with sensible spacing.
//
// Everything is merged/instanced: the whole overhaul is a handful of draw calls.

export interface CityTileSpec {
  /** tile ids that are drivable road */
  road: number[];
  /** tile ids that are walkable pavement (sidewalk, plaza) — raised slabs */
  sidewalk: number[];
  /** optional: bridge tiles treated as road */
  bridge?: number[];
  /** Tiles the scene explicitly paints as intersections. Towns whose streets
   *  are a single tile wide can't be analysed by run length, so an authored
   *  list gives exact crossings. */
  junction?: number[];
  /** Soft ground beside a road (grass verge, sand) — no paving slab is built,
   *  but lamps, benches and signs may stand here. Lets villages without a
   *  pavement tile still get proper street dressing. */
  verge?: number[];
  /** Water tiles — their banks get reeds, boulders and lily pads in scenic style. */
  water?: number[];
  /**
   * 'urban'  — asphalt, lane markings, crossings, steel lamps, traffic signals.
   * 'scenic' — a resort town: cobbled stone lanes with no traffic paint, wooden
   *            lanterns, flower beds and planted riverbanks.
   */
  style?: 'urban' | 'scenic';
}

export interface CityDetailResult {
  group: THREE.Group;
  update(t: number): void;
  /** Walkable top surface height (in terrain-local units) at tile coordinates (x, z). */
  surfaceY(x: number, z: number): number;
}

export const ROAD_Y = 0.012;          // just above the painted ground decal
export const WALK_TOP = 0.14;         // sidewalk slab height
const LANE = 0.9;

function isIn(list: number[] | undefined, v: number): boolean {
  return !!list && list.indexOf(v) !== -1;
}

/** Deterministic PRNG so a city looks identical on every load. */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Painted textures ─────────────────────────────────────────────────────────

function asphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a4a50';
  ctx.fillRect(0, 0, 128, 128);
  // aggregate speckle
  for (let i = 0; i < 2600; i++) {
    const g = 40 + Math.random() * 60;
    ctx.fillStyle = `rgba(${g},${g},${g + 4},${0.05 + Math.random() * 0.12})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 1.4, 1.4);
  }
  // faint tyre polish bands
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.fillRect(0, 26, 128, 12);
  ctx.fillRect(0, 90, 128, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

interface StoneSurface { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }

/** Paint colour and height together, wrapping every stone across the tile seam. */
function stoneSurface(
  size: number,
  joint: string,
  paint: (stone: (x: number, y: number, w: number, h: number, r: number, tone: string, lift: number) => void, rnd: () => number) => void,
): StoneSurface {
  const [color, height] = [0, 1].map(() => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c.getContext('2d')!;
  });
  const rnd = mulberry(4417);
  color.fillStyle = joint; color.fillRect(0, 0, size, size);
  height.fillStyle = '#303030'; height.fillRect(0, 0, size, size);
  const wrapped = (x: number, y: number, w: number, h: number, draw: (x: number, y: number) => void) => {
    for (const dx of [0, -size]) for (const dy of [0, -size]) {
      if (x + dx < size && x + dx + w > 0 && y + dy < size && y + dy + h > 0) draw(x + dx, y + dy);
    }
  };
  paint((x, y, w, h, r, tone, lift) => wrapped(x, y, w, h, (px, py) => {
    const face = color.createLinearGradient(px, py, px + w * 0.4, py + h);
    face.addColorStop(0, 'rgba(255,250,236,0.20)');
    face.addColorStop(0.45, 'rgba(255,250,236,0)');
    face.addColorStop(1, 'rgba(44,38,46,0.16)');
    color.fillStyle = tone;
    color.beginPath(); color.roundRect(px, py, w, h, r); color.fill();
    color.fillStyle = face; color.fill();
    // Worn edge in the height map: a soft shoulder, then the level top
    for (const [inset, v] of [[0, 0.52], [1.5, 0.8], [3.5, 1]] as const) {
      const g = Math.round(255 * lift * v);
      height.fillStyle = `rgb(${g},${g},${g})`;
      height.beginPath(); height.roundRect(px + inset, py + inset, w - inset * 2, h - inset * 2, Math.max(1, r - inset)); height.fill();
    }
  }), rnd);
  for (let i = 0; i < size * 14; i++) {
    const x = rnd() * size, y = rnd() * size, s = 0.8 + rnd() * 1.8, dark = rnd() > 0.45;
    color.fillStyle = dark ? 'rgba(62,54,56,0.10)' : 'rgba(255,248,230,0.12)';
    color.fillRect(x, y, s, s);
    height.fillStyle = dark ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
    height.fillRect(x, y, s, s);
  }
  const [map, bump] = [color, height].map((ctx) => {
    const t = new THREE.CanvasTexture(ctx.canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Dressed granite in a running bond of mixed lengths: 4 × 4 map tiles per repeat. */
function pavingTexture(): StoneSurface {
  const tones = ['#bdb5a8', '#b2aba1', '#c8c0b1', '#aaa49d', '#c1b4a2', '#b7b2ab'];
  return stoneSurface(1024, '#756d66', (stone, rnd) => {
    const course = 1024 / 8;
    for (let row = 0; row < 8; row++) {
      let x = rnd() * 120;
      const end = x + 1024;
      while (x < end - 1) {
        let w = [128, 176, 224][Math.floor(rnd() * 3)];
        if (end - x - w < 110) w = end - x;
        stone(x % 1024 + 2, row * course + 2, w - 4, course - 4, 5, tones[Math.floor(rnd() * tones.length)], 0.84 + rnd() * 0.16);
        x += w;
      }
    }
  });
}

/** Hand-laid river setts, each a little different in size, tone and height. */
function cobbleTexture(): StoneSurface {
  const tones = ['#b0a28a', '#a3967f', '#bfb199', '#978b79', '#ab9a86', '#9d9a91', '#b8a68a'];
  return stoneSurface(1024, '#6d6152', (stone, rnd) => {
    const course = 1024 / 16;
    for (let row = 0; row < 16; row++) {
      const n = 13 + (row * 5) % 3;
      const cuts = Array.from({ length: n }, (_, k) => (k + (rnd() - 0.5) * 0.34) * (1024 / n));
      const shift = rnd() * 60;
      for (let k = 0; k < n; k++) {
        const w = (k + 1 < n ? cuts[k + 1] : cuts[0] + 1024) - cuts[k];
        const drop = rnd() * 5;
        stone((cuts[k] + shift + 1024) % 1024 + 2, row * course + 2 + drop * 0.4, w - 5, course - 5 - drop, 16 + rnd() * 8,
          tones[Math.floor(rnd() * tones.length)], 0.72 + rnd() * 0.28);
      }
    }
  });
}

function stoneMaterial(surface: StoneSurface, repeatX: number, repeatY: number, tint = 0xffffff): THREE.MeshStandardMaterial {
  surface.map.repeat.set(repeatX, repeatY);
  surface.bump.repeat.set(repeatX, repeatY);
  const mat = new THREE.MeshStandardMaterial({
    map: surface.map, bumpMap: surface.bump, bumpScale: 2.2, color: tint, roughness: 0.84, metalness: 0, envMapIntensity: 0.5,
  });
  weatherGround(mat);
  return mat;
}

/** Soft darkening where a building meets the pavement. */
function makeBaseShade(): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.shadowColor = 'rgba(28,26,42,0.95)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetX = 256;               // only the blur lands on the canvas
  ctx.fillStyle = '#000';
  for (let i = 0; i < 2; i++) ctx.fillRect(20 - 256, 20, 88, 88);
  return new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.5, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
}

// ── Road markings (drawn once onto a big overlay canvas) ─────────────────────

/**
 * Paint lane markings for the whole city into one transparent canvas laid over
 * the road surface.
 *
 * Roads here are multi-tile corridors, so markings are derived from CORRIDOR
 * geometry rather than per tile: each tile knows how far the road runs through
 * it horizontally and vertically, which identifies real junctions (long runs on
 * both axes) and gives each corridor a true centre line and kerb edge lines.
 */
function markingsTexture(
  cols: number, rows: number,
  isRoad: (x: number, y: number) => boolean,
  isNamedJunction: ((x: number, y: number) => boolean) | null = null,
): THREE.CanvasTexture {
  const PXT = 16;                              // canvas px per tile
  const c = document.createElement('canvas');
  c.width = Math.min(4096, cols * PXT);
  c.height = Math.min(4096, rows * PXT);
  const sx = c.width / cols, sy = c.height / rows;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.lineCap = 'butt';

  // ── run lengths through every road tile ──
  const hRun = new Int16Array(cols * rows);
  const vRun = new Int16Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    let x = 0;
    while (x < cols) {
      if (!isRoad(x, y)) { x++; continue; }
      let e = x; while (e < cols && isRoad(e, y)) e++;
      for (let i = x; i < e; i++) hRun[y * cols + i] = e - x;
      x = e;
    }
  }
  for (let x = 0; x < cols; x++) {
    let y = 0;
    while (y < rows) {
      if (!isRoad(x, y)) { y++; continue; }
      let e = y; while (e < rows && isRoad(x, e)) e++;
      for (let i = y; i < e; i++) vRun[i * cols + x] = e - y;
      y = e;
    }
  }
  const CORRIDOR = 7;                          // a real street runs at least this far
  // Prefer the scene's own intersection tiles when it paints them: a one-tile
  // village street has no run-length signature to infer a junction from.
  const isJunction = (x: number, y: number) =>
    isNamedJunction
      ? isNamedJunction(x, y)
      : isRoad(x, y) && hRun[y * cols + x] >= CORRIDOR && vRun[y * cols + x] >= CORRIDOR;

  // ── centre + edge lines along each corridor ──
  const dash = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = 'rgba(238,206,90,0.92)';
    ctx.lineWidth = Math.max(1.6, sx * 0.06);
    ctx.setLineDash([sx * 0.5, sx * 0.42]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
  };
  const solid = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = 'rgba(240,240,235,0.5)';
    ctx.lineWidth = Math.max(1.2, sx * 0.04);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };

  // N-S corridors: for every row, mark the cross-section of each vertical street.
  for (let y = 0; y < rows; y++) {
    let x = 0;
    while (x < cols) {
      if (!isRoad(x, y)) { x++; continue; }
      let e = x; while (e < cols && isRoad(e, y)) e++;
      const width = e - x;
      const vertical = vRun[y * cols + x] >= CORRIDOR && width <= 10;
      if (vertical && !isJunction(x, y)) {
        const mid = (x + e) / 2;
        dash(mid * sx, y * sy, mid * sx, (y + 1) * sy);
        if (width >= 3) {                       // lane edges only on real avenues
          solid((x + 0.28) * sx, y * sy, (x + 0.28) * sx, (y + 1) * sy);
          solid((e - 0.28) * sx, y * sy, (e - 0.28) * sx, (y + 1) * sy);
        }
      }
      x = e;
    }
  }
  // E-W corridors: same, per column.
  for (let x = 0; x < cols; x++) {
    let y = 0;
    while (y < rows) {
      if (!isRoad(x, y)) { y++; continue; }
      let e = y; while (e < rows && isRoad(x, e)) e++;
      const height = e - y;
      const horizontal = hRun[y * cols + x] >= CORRIDOR && height <= 10;
      if (horizontal && !isJunction(x, y)) {
        const mid = (y + e) / 2;
        dash(x * sx, mid * sy, (x + 1) * sx, mid * sy);
        if (height >= 3) {
          solid(x * sx, (y + 0.28) * sy, (x + 1) * sx, (y + 0.28) * sy);
          solid(x * sx, (e - 0.28) * sy, (x + 1) * sx, (e - 0.28) * sy);
        }
      }
      y = e;
    }
  }

  // ── zebra crossings on every junction approach ──
  // Stripes run along the traffic direction and repeat across the road, phased
  // on a global grid so they line up continuously across the whole corridor.
  ctx.fillStyle = 'rgba(242,242,238,0.9)';
  const BAR = 0.3, STEP = 0.55;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isRoad(x, y) || isJunction(x, y)) continue;
      const nextToJunction =
        isJunction(x + 1, y) || isJunction(x - 1, y) ||
        isJunction(x, y + 1) || isJunction(x, y - 1);
      if (!nextToJunction) continue;
      const verticalRoad = vRun[y * cols + x] >= hRun[y * cols + x];
      if (verticalRoad) {
        for (let g = Math.floor(x / STEP) * STEP; g < x + 1; g += STEP) {
          const bx = Math.max(g, x), bw = Math.min(g + BAR, x + 1) - bx;
          if (bw > 0.02) ctx.fillRect(bx * sx, (y + 0.16) * sy, bw * sx, 0.68 * sy);
        }
      } else {
        for (let g = Math.floor(y / STEP) * STEP; g < y + 1; g += STEP) {
          const by = Math.max(g, y), bh = Math.min(g + BAR, y + 1) - by;
          if (bh > 0.02) ctx.fillRect((x + 0.16) * sx, by * sy, 0.68 * sx, bh * sy);
        }
      }
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── Street furniture builders ────────────────────────────────────────────────

function makeLampPost(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.5, 6), toonMat(0x3c4048));
  pole.position.y = 1.25;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 5), toonMat(0x3c4048));
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.22, 2.45, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.18), toonMat(0x2a2e34));
  head.position.set(0.44, 2.4, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.05, 0.13),
    lanternGlass(0xfff2c4),
  );
  bulb.position.set(0.44, 2.34, 0);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.16, 6), toonMat(0x2f333a));
  base.position.y = 0.08;
  g.add(pole, arm, head, bulb, base);
  const banner=new THREE.Mesh(new THREE.BoxGeometry(.36,.67,.032),toonMat(0x247a82));
  banner.position.set(-.246,1.74,0);
  g.add(banner);
  for(const y of [1.41,2.09]){
    const bar=new THREE.Mesh(new THREE.BoxGeometry(.55,.04,.05),toonMat(0xf2bf69));
    bar.position.set(-.21,y,0);
    g.add(bar);
  }
  const seal=new THREE.Mesh(new THREE.TorusGeometry(.101,.017,5,16),toonMat(0xfed16d));
  seal.position.set(-.25,1.76,.017);
  g.add(seal);
  return g;
}

function makeTrafficSignal(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), toonMat(0x4a4f57));
  pole.position.y = 1.1;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), toonMat(0x22262c));
  box.position.y = 2.3;
  g.add(pole, box);
  const colors = [0xff4436, 0xffc23c, 0x44dd66];
  for (let i = 0; i < 3; i++) {
    const lamp = new THREE.Mesh(
      new THREE.CircleGeometry(0.05, 10),
      new THREE.MeshBasicMaterial({ color: colors[i] }),
    );
    lamp.position.set(0, 2.44 - i * 0.14, 0.085);
    g.add(lamp);
  }
  return g;
}

function makeBench(): THREE.Group {
  const g = new THREE.Group();
  const timber=[0xb76d3e,0xd99255,0xbc7344];
  for(let j=0;j<3;j++) {
    const slat=new THREE.Mesh(new THREE.BoxGeometry(1.21,.061,.121),toonMat(timber[j]));
    slat.position.set(0,.367,.145-j*.132);
    g.add(slat);
    if(j===2)continue;
    const back=new THREE.Mesh(new THREE.BoxGeometry(1.21,.112,.058),toonMat(timber[j]));
    back.position.set(0,.516+j*.14,-.182-j*.027);
    back.rotation.x=-.18;
    g.add(back);
  }
  for(const x of [-.48,.48]){
    const frame=new THREE.Mesh(new THREE.BoxGeometry(.074,.69,.08),toonMat(0x32575b));
    frame.position.set(x,.346,-.135);frame.rotation.x=-.15;
    const leg=new THREE.Mesh(new THREE.BoxGeometry(.08,.34,.08),toonMat(0x32575b));
    leg.position.set(x,.172,.147);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(.081,.065,.408),toonMat(0x32575b));
    arm.position.set(x,.438,.014);
    g.add(frame,leg,arm);
  }
  return g;
}

function makePlanter(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.36, 8), toonMat(0xa8a096));
  box.position.y = 0.18;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 8), toonMat(0x4a3a2a));
  soil.position.y = 0.37;
  const bush = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), toonMat(0x3f8f3a));
  bush.scale.y = 0.8;
  bush.position.y = 0.56;
  g.add(box, soil, bush);
  return g;
}

function makeHydrant(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.42, 8), toonMat(0xcc3b32));
  body.position.y = 0.21;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), toonMat(0xcc3b32));
  cap.position.y = 0.44;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), toonMat(0xb0322a));
  arm.rotation.z = Math.PI / 2;
  arm.position.y = 0.3;
  g.add(body, cap, arm);
  return g;
}

/** A hanging shop sign on a short bracket, coloured per building. */
function makeShopSign(color: number): THREE.Group {
  const g = new THREE.Group();
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05), toonMat(0x3a3e45));
  bracket.position.set(0.16, 0, 0);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.72), toonMat(color));
  board.position.set(0.34, -0.16, 0);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.74), toonMat(0xf2ede2));
  trim.position.set(0.34, -0.34, 0);
  g.add(bracket, board, trim);
  return g;
}

/** A wooden lantern post — the scenic-town counterpart to a steel lamp. */
function makeLanternPost(): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.0, 6), toonMat(0x6b4a2e));
  post.position.y = 1.0;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 6), toonMat(0x4a3524));
  cap.position.y = 2.22;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.28, 0.24),
    lanternGlass(0xffe6a8),
  );
  box.position.y = 2.0;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.05, 0.27), toonMat(0x4a3524));
  frame.position.y = 1.85;
  g.add(post, cap, box, frame);
  for (const [y,radius,height,color] of [[.14,.147,.28,0x514653],[.282,.134,.045,0xe5a444],[1.73,.105,.084,0xc53c31],[2.306,.061,.104,0xefb553]]) {
    const band=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius*1.1,height,8),toonMat(color));
    band.position.y=y;
    g.add(band);
  }
  for (const x of [-.118,.118]) for(const z of [-.118,.118]) {
    const rib=new THREE.Mesh(new THREE.BoxGeometry(.023,.293,.023),toonMat(0x5d3830));
    rib.position.set(x,2,z);
    g.add(rib);
  }
  const eave=new THREE.Mesh(new THREE.CylinderGeometry(.143,.32,.164,4),toonMat(0x346962));
  eave.rotation.y=Math.PI/4;
  eave.position.y=2.205;
  g.add(eave);
  return g;
}

/** A low flower bed for verges and plaza corners. */
function makeFlowerBed(): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.6), toonMat(0x8f8577));
  rim.position.y = 0.08;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.48), toonMat(0x4a3a2a));
  soil.position.y = 0.17;
  g.add(rim, soil);
  const edging=new THREE.Mesh(new THREE.BoxGeometry(.943,.07,.64),toonMat(0xd8ae80));
  edging.position.y=.14;g.add(edging);
  const petals = [0xff7fae, 0xffd75e, 0xf2f2f2, 0xb07ae8];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), toonMat(petals[i % petals.length]));
    b.position.set(-0.3 + (i % 4) * 0.2, 0.24, -0.12 + Math.floor(i / 4) * 0.22);
    const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(.135),toonMat(0x589447));
    leaf.position.copy(b.position);
    b.position.y=.346+(i%3)*.026;
    g.add(leaf,b);
  }
  return g;
}

/** Reeds for a riverbank. */
function makeReeds(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const h = 0.5 + Math.random() * 0.45;
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, h, 4), toonMat(0x4f8f46));
    blade.position.set((Math.random() - 0.5) * 0.45, h / 2, (Math.random() - 0.5) * 0.45);
    blade.rotation.z = (Math.random() - 0.5) * 0.32;
    g.add(blade);
  }
  return g;
}

/** A mossy boulder for river edges. */
function makeRiverRock(): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(0.3, 0);
  geo.scale(1.3, 0.8, 1.1);
  return new THREE.Mesh(geo, toonMat(0x8b8377));
}

// ── Main builder ─────────────────────────────────────────────────────────────

export function buildCityDetail(
  tileMap: number[][],
  spec: CityTileSpec,
  opts: { seed?: number; buildingPlots?: { x: number; y: number; w: number; h: number; doorCol?: number; doorRow?: number }[] } = {},
): CityDetailResult {
  const group = new THREE.Group();
  const rows = tileMap.length;
  const cols = tileMap[0]?.length ?? 0;
  const rnd = mulberry(opts.seed ?? 90210);

  // Legends: Arceus Hisui / Jubilife Village aesthetic: every settlement uses
  // hand-laid river cobbles, wooden Survey lantern posts, timber benches & flower beds
  // rather than modern tyre-polished black asphalt, yellow traffic lanes or traffic lights.
  const scenic = true;
  const at = (x: number, y: number): number =>
    (x < 0 || y < 0 || x >= cols || y >= rows) ? -1 : tileMap[y][x];
  const isRoad = (x: number, y: number) =>
    isIn(spec.road, at(x, y)) || isIn(spec.bridge, at(x, y));
  const isWalk = (x: number, y: number) => isIn(spec.sidewalk, at(x, y));
  const isVerge = (x: number, y: number) => isIn(spec.verge, at(x, y));
  const isFootable = (x: number, y: number) => isWalk(x, y) || isVerge(x, y);
  const namedJunction = spec.junction?.length
    ? (x: number, y: number) => isIn(spec.junction, at(x, y))
    : null;

  // ── 1. Road surface (one merged plane grid) ──
  // Scenic towns are paved in cobbled stone; cities in asphalt.
  let roadMat: THREE.Material;
  if (scenic) roadMat = stoneMaterial(cobbleTexture(), cols * 0.21, rows * 0.21);
  else {
    const asphalt = asphaltTexture();
    asphalt.repeat.set(cols * 0.55, rows * 0.55);
    roadMat = new THREE.MeshLambertMaterial({ map: asphalt });
  }
  const roadPos: number[] = [], roadUv: number[] = [], roadIdx: number[] = [];
  let rq = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isRoad(x, y)) continue;
      const b = rq * 4;
      roadPos.push(x, ROAD_Y, y, x + 1, ROAD_Y, y, x + 1, ROAD_Y, y + 1, x, ROAD_Y, y + 1);
      roadUv.push(x / cols, 1 - y / rows, (x + 1) / cols, 1 - y / rows,
                  (x + 1) / cols, 1 - (y + 1) / rows, x / cols, 1 - (y + 1) / rows);
      roadIdx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      rq++;
    }
  }
  if (rq) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
    geo.setIndex(roadIdx);
    geo.computeVertexNormals();
    // Asphalt uses the global UV so the texture tiles continuously; markings
    // reuse the same geometry with a city-sized overlay texture.
    const road = new THREE.Mesh(geo, roadMat);
    road.userData.noShadow = true;
    group.add(road);

    // Traffic paint belongs to a metropolis — a resort town's stone lanes are
    // left clean, which is what makes them read as scenery instead of highway.
    const marks = scenic ? null : markingsTexture(cols, rows, isRoad, namedJunction);
    if (marks) {
      const markMat = new THREE.MeshBasicMaterial({
        map: marks, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const markGeo = geo.clone();
      markGeo.translate(0, 0.004, 0);
      const markMesh = new THREE.Mesh(markGeo, markMat);
      markMesh.userData.noShadow = true;
      markMesh.renderOrder = 2;
      group.add(markMesh);
    }
  }

  // ── 2. Sidewalks: raised slab + curb faces ──
  const paving = pavingTexture();
  const walkTopMat = stoneMaterial(paving, cols * 0.25, rows * 0.25);
  const curbMat = new THREE.MeshLambertMaterial({ color: 0xd6d0c4 });

  const topPos: number[] = [], topUv: number[] = [], topIdx: number[] = [];
  const curbPos: number[] = [], curbIdx: number[] = [];
  let tq = 0, cq = 0;
  const pushCurb = (
    ax: number, az: number, bx: number, bz: number,
  ) => {
    const b = cq * 4;
    curbPos.push(ax, 0, az, bx, 0, bz, bx, WALK_TOP, bz, ax, WALK_TOP, az);
    curbIdx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    cq++;
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isWalk(x, y)) continue;
      const b = tq * 4;
      topPos.push(x, WALK_TOP, y, x + 1, WALK_TOP, y, x + 1, WALK_TOP, y + 1, x, WALK_TOP, y + 1);
      topUv.push(x / cols, 1 - y / rows, (x + 1) / cols, 1 - y / rows,
                 (x + 1) / cols, 1 - (y + 1) / rows, x / cols, 1 - (y + 1) / rows);
      topIdx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      tq++;
      // curb faces only where the pavement meets something lower (road/water)
      if (!isWalk(x, y - 1)) pushCurb(x + 1, y, x, y);
      if (!isWalk(x, y + 1)) pushCurb(x, y + 1, x + 1, y + 1);
      if (!isWalk(x - 1, y)) pushCurb(x, y, x, y + 1);
      if (!isWalk(x + 1, y)) pushCurb(x + 1, y + 1, x + 1, y);
    }
  }
  if (tq) {
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    g2.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
    g2.setIndex(topIdx);
    g2.computeVertexNormals();
    const walkMesh = new THREE.Mesh(g2, walkTopMat);
    walkMesh.userData.noShadow = true;
    group.add(walkMesh);
  }
  if (cq) {
    const g3 = new THREE.BufferGeometry();
    g3.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    g3.setIndex(curbIdx);
    g3.computeVertexNormals();
    const curbMesh = new THREE.Mesh(g3, curbMat);
    curbMesh.userData.noShadow = true;
    group.add(curbMesh);
  }

  // ── 2b. Building plots: stone right up to the walls plus a contact shade, in
  // place of the bare painted rectangle the 2D map leaves under each house ──
  const plots = opts.buildingPlots ?? [];
  if (plots.length) {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const shadePos: number[] = [], shadeUv: number[] = [];
    plots.forEach((p, i) => {
      const [x0, z0, x1, z1] = [p.x, p.y, p.x + p.w, p.y + p.h];
      pos.push(x0, 0.03, z0, x1, 0.03, z0, x1, 0.03, z1, x0, 0.03, z1);
      uv.push(x0 / cols, 1 - z0 / rows, x1 / cols, 1 - z0 / rows, x1 / cols, 1 - z1 / rows, x0 / cols, 1 - z1 / rows);
      const m = 0.75, y = WALK_TOP + 0.012;
      shadePos.push(x0 - m, y, z0 - m, x1 + m, y, z0 - m, x1 + m, y, z1 + m, x0 - m, y, z1 + m);
      shadeUv.push(0, 1, 1, 1, 1, 0, 0, 0);
      const b = i * 4;
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    });
    const flat = (p: number[], t: number[], mat: THREE.Material) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.noShadow = true;
      group.add(mesh);
      return mesh;
    };
    flat(pos, uv, walkTopMat);
    flat(shadePos, shadeUv, makeBaseShade()).renderOrder = 1;
  }

  const firstProp=group.children.length;
  // ── 3. Street furniture along kerb lines ──
  type Slot = { x: number; z: number; yaw: number; junction: boolean };
  const slots: Slot[] = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (!isFootable(x, y)) continue;
      // face the adjacent road
      let yaw = 0, road = false;
      if (isRoad(x, y + 1)) { yaw = 0; road = true; }
      else if (isRoad(x, y - 1)) { yaw = Math.PI; road = true; }
      else if (isRoad(x + 1, y)) { yaw = -Math.PI / 2; road = true; }
      else if (isRoad(x - 1, y)) { yaw = Math.PI / 2; road = true; }
      if (!road) continue;
      const junction =
        (isRoad(x + 1, y) || isRoad(x - 1, y)) && (isRoad(x, y + 1) || isRoad(x, y - 1));
      slots.push({ x: x + 0.5, z: y + 0.5, yaw, junction });
    }
  }

  const place = (node: THREE.Object3D, s: Slot, inset: number) => {
    installed.push(s);
    const o = node.clone(true);
    const groundY = isWalk(Math.floor(s.x), Math.floor(s.z)) ? WALK_TOP : 0.02;
    o.position.set(s.x - Math.sin(s.yaw) * inset, groundY, s.z - Math.cos(s.yaw) * inset);
    o.rotation.y = s.yaw;
    o.traverse(n => { n.userData.sharedGeo = true; n.userData.sharedMat = true; });
    group.add(o);
  };

  const lamp = scenic ? makeLanternPost() : makeLampPost();
  const signal = scenic ? makeLanternPost() : makeTrafficSignal();
  const bench = makeBench();
  const planter = scenic ? makeFlowerBed() : makePlanter();
  const hydrant = scenic ? makeFlowerBed() : makeHydrant();

  const doorClearZones = (opts.buildingPlots ?? [])
    .filter(p => p.doorCol !== undefined && p.doorRow !== undefined)
    .map(p => ({ x: p.doorCol! + 0.5, z: p.doorRow! + 0.5 }));
  const nearBuildingDoor = (sx: number, sz: number) =>
    doorClearZones.some(d => Math.hypot(d.x - sx, d.z - sz) < 1.55);

  for(const template of [lamp,signal,bench,planter,hydrant]) bakeJoint(template);
  const installed: Slot[] = [];
  let sinceLamp = 99, sinceProp = 3;
  for (const s of slots) {
    sinceLamp++; sinceProp++;
    if (nearBuildingDoor(s.x, s.z)) continue;
    if (installed.some(p => (s.x-p.x)**2 + (s.z-p.z)**2 < (scenic?7:4))) continue;
    if (s.junction) {
      if (rnd() > (scenic?.65:.35)) { place(signal, s, 0.18); sinceLamp = 0; }
      continue;
    }
    if (sinceLamp >= 7 && rnd() > 0.25) { place(lamp, s, 0.2); sinceLamp = 0; continue; }
    if (sinceProp >= 5) {
      const r = rnd();
      if (r > 0.72) { place(bench, s, 0.3); sinceProp = 0; }
      else if (r > 0.52) { place(planter, s, 0.28); sinceProp = 0; }
      else if (r > 0.44) { place(hydrant, s, 0.22); sinceProp = 0; }
    }
  }

  // ── 4. Shop signs on building frontages that face a street ──
  const signColors = [0xd8503f, 0x3f79d8, 0x2fa36a, 0xe0a13a, 0x8a4fd0, 0xd84f8f];
  for (const [i, p] of (opts.buildingPlots ?? []).entries()) {
    // find a frontage tile: an edge of the plot adjacent to a sidewalk
    const cand: { x: number; z: number; yaw: number }[] = [];
    for (let x = p.x; x < p.x + p.w; x++) {
      if (isFootable(x, p.y + p.h)) cand.push({ x: x + 0.5, z: p.y + p.h, yaw: 0 });
      if (isFootable(x, p.y - 1)) cand.push({ x: x + 0.5, z: p.y, yaw: Math.PI });
    }
    for (let y = p.y; y < p.y + p.h; y++) {
      if (isFootable(p.x + p.w, y)) cand.push({ x: p.x + p.w, z: y + 0.5, yaw: -Math.PI / 2 });
      if (isFootable(p.x - 1, y)) cand.push({ x: p.x, z: y + 0.5, yaw: Math.PI / 2 });
    }
    if (!cand.length) continue;
    const pick = cand[Math.floor(rnd() * cand.length)];
    const sign = makeShopSign(signColors[i % signColors.length]);
    sign.position.set(pick.x, 2.15, pick.z);
    sign.rotation.y = pick.yaw;
    sign.traverse(n => { n.userData.sharedGeo = true; n.userData.sharedMat = true; });
    group.add(sign);
  }

  // ── 5. Riverbanks (scenic style) ──
  // Every ground tile that touches water gets planted: reeds at the waterline,
  // mossy boulders on the shoulder and the odd blossom clump. This is what
  // turns a painted blue strip into a river running through a resort town.
  if (scenic && spec.water?.length) {
    const isWater = (x: number, y: number) => isIn(spec.water, at(x, y));
    const reeds = makeReeds();
    const rock = makeRiverRock();
    const bed = makeFlowerBed();
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (isWater(x, y) || isRoad(x, y)) continue;
        // which side is the water on?
        let wx = 0, wz = 0;
        if (isWater(x + 1, y)) wx = 1; else if (isWater(x - 1, y)) wx = -1;
        if (isWater(x, y + 1)) wz = 1; else if (isWater(x, y - 1)) wz = -1;
        if (!wx && !wz) continue;
        const cx = x + 0.5 + wx * 0.32, cz = y + 0.5 + wz * 0.32;
        const r = rnd();
        if (r > 0.55) {
          const o = reeds.clone(true);
          o.position.set(cx, 0.02, cz);
          o.rotation.y = rnd() * Math.PI;
          o.traverse(n => { n.userData.sharedGeo = true; n.userData.sharedMat = true; });
          group.add(o);
        } else if (r > 0.3) {
          const o = rock.clone();
          o.position.set(cx, 0.1, cz);
          o.rotation.y = rnd() * Math.PI;
          o.scale.setScalar(0.7 + rnd() * 0.7);
          o.userData.sharedGeo = true; o.userData.sharedMat = true;
          group.add(o);
        } else if (r > 0.22) {
          const o = bed.clone(true);
          o.position.set(x + 0.5, 0.02, y + 0.5);
          o.rotation.y = rnd() * Math.PI;
          o.traverse(n => { n.userData.sharedGeo = true; n.userData.sharedMat = true; });
          group.add(o);
        }
      }
    }
  }

  batchStreetProps(group,firstProp);
  return {
    group,
    update() { /* static geometry; lamps could pulse at night later */ },
    surfaceY(x: number, z: number): number {
      const tx = Math.floor(x), tz = Math.floor(z);
      if (isWalk(tx, tz)) return WALK_TOP;
      if (isRoad(tx, tz)) return ROAD_Y;
      return 0;
    },
  };
}
