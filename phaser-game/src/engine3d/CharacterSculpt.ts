import * as T from 'three';
import { Surf, type SurfKind } from './CharacterSurface';
import { performanceProfile } from './PerformanceProfile';
import type { FaceParts } from './FaceRig';
import { bakeJoint } from './ModelBatch';
import { toonMat } from './Props';

// ── Modelling tools for people ───────────────────────────────────────────────
// Tailored tubes for clothes and limbs, patches that lie on the curve of the face,
// and tapering locks for hair. Used by the protagonists and by every townsperson.

export type XYZ = [number, number, number];
export type Ring = [y: number, halfWidth: number, halfDepth: number, z?: number];

export function joint(parent: T.Group, x = 0, y = 0, z = 0) {
  const j = new T.Group();
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}
export function part(g: T.Group, geo: T.BufferGeometry, c: number, x: number, y: number, z: number) {
  const m = new T.Mesh(geo, toonMat(c));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
export function oval(g: T.Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) {
  const m = part(g, new T.SphereGeometry(0.5, 16, 12), c, x, y, z);
  m.scale.set(w, h, d);
  m.rotation.z = angle;
  return m;
}
export function line(g: T.Group, c: number, r: number, ...points: XYZ[]) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return part(g, new T.TubeGeometry(curve, points.length * 3, r, 6, false), c, 0, 0, 0);
}
export function tailor(g: T.Group, c: number, rings: Ring[], fold = 0, radialSegs?: number) {
  const pos: number[] = [],
    idx: number[] = [];
  const n = radialSegs ?? (fold ? 64 : 24);
  rings.forEach(([y, w, d, z = 0], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n,
        r = 1 + (fold * Math.cos(16 * a) * j) / rings.length;
      pos.push(w * Math.sin(a) * r, y, d * Math.cos(a) * r + z);
      const b = j * n + i,
        e = j * n + ((i + 1) % n);
      if (j) idx.push(b, e, b - n, b - n, e, e - n);
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return part(g, geo, c, 0, 0, 0);
}

/** Coat tails: cloth open at the front (+z), with a lining so both faces show. */
export function coatTails(g: T.Group, c: number, rings: Ring[], gap = 0.42) {
  const n = 40, pos: number[] = [], idx: number[] = [], row = n + 1;
  for (const inset of [1, 0.955]) rings.forEach(([y, w, d, z = 0], j) => {
    // The opening widens toward the hem
    const open = gap * (0.35 + 0.65 * (j / (rings.length - 1)));
    for (let i = 0; i <= n; i++) {
      const a = open + (i / n) * (Math.PI * 2 - open * 2), r = inset * (1 + 0.035 * Math.cos(a * 9) * (j / rings.length));
      pos.push(w * Math.sin(a) * r, y, d * Math.cos(a) * r + z);
    }
  });
  const back = rings.length * row;
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) {
    const b = j * row + i, e = b + 1;
    idx.push(b, e, b - row, b - row, e, e - row);
    idx.push(back + b, back + b - row, back + e, back + b - row, back + e - row, back + e);
  }
  for (let j = 1; j < rings.length; j++) for (const [i, flip] of [[0, false], [n, true]] as const) {
    const b = j * row + i, q = back + b;
    if (flip) idx.push(b, q, b - row, b - row, q, q - row); else idx.push(b, b - row, q, b - row, q - row, q);
  }
  const hem = (rings.length - 1) * row;
  for (let i = 0; i < n; i++) idx.push(hem + i, back + hem + i, hem + i + 1, hem + i + 1, back + hem + i, back + hem + i + 1);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return part(g, geo, c, 0, 0, 0);
}

export function sampleFaceRing(rings: Ring[], y: number): [number, number, number] {
  const first = rings[0];
  if (y >= first[0]) return [first[1], first[2], first[3] ?? 0];
  const last = rings[rings.length - 1];
  if (y <= last[0]) return [last[1], last[2], last[3] ?? 0];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i],
      b = rings[i + 1];
    if (y <= a[0] && y >= b[0]) {
      const t = (a[0] - y) / Math.max(1e-5, a[0] - b[0]);
      return [
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        (a[3] ?? 0) + ((b[3] ?? 0) - (a[3] ?? 0)) * t,
      ];
    }
  }
  return [last[1], last[2], last[3] ?? 0];
}

export function faceSurface(rings: Ring[], x: number, y: number, offset = 0): { p: XYZ; n: XYZ } {
  const [w, d, zc] = sampleFaceRing(rings, y);
  const ww = Math.max(w, 1e-4),
    dd = Math.max(d, 1e-4);
  const u = T.MathUtils.clamp(x / ww, -0.965, 0.965);
  const root = Math.sqrt(1 - u * u);
  const zSurf = zc + dd * root;

  const [wp, dp, zcp] = sampleFaceRing(rings, y + 0.004);
  const [wm, dm, zcm] = sampleFaceRing(rings, y - 0.004);
  const up = T.MathUtils.clamp(x / Math.max(wp, 1e-4), -0.965, 0.965);
  const um = T.MathUtils.clamp(x / Math.max(wm, 1e-4), -0.965, 0.965);
  const zp = zcp + dp * Math.sqrt(1 - up * up);
  const zm = zcm + dm * Math.sqrt(1 - um * um);
  const dzdy = (zp - zm) / 0.008;

  let nx = u / ww;
  let nz = root / dd;
  let ny = -dzdy * nz;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  return {
    p: [x + nx * offset, y + ny * offset, zSurf + nz * offset],
    n: [nx, ny, nz],
  };
}

export function facePatch(
  g: T.Group,
  rings: Ring[],
  c: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
  offset: number,
  tilt = 0,
  originY = 0,
  /** Fades to this colour at the rim, or from top to bottom. */
  to?: number,
  vertical = false,
) {
  const segs = 20;
  const radii = [0.35, 0.7, 1.0];
  const rx = w * 0.5,
    ry = h * 0.5;
  const cosT = Math.cos(tilt),
    sinT = Math.sin(tilt);
  const pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [];

  const from = new T.Color(c), end = new T.Color(to ?? c), mix = new T.Color(), tint: number[] = [];
  const pushVertex = (du: number, dv: number) => {
    const k = vertical ? 0.5 - dv * 0.5 : Math.hypot(du, dv);
    mix.copy(from).lerp(end, k * k * (3 - 2 * k));
    tint.push(mix.r, mix.g, mix.b);
    const dx = du * cosT - dv * sinT;
    const dy = du * sinT + dv * cosT;
    const { p, n } = faceSurface(rings, cx + dx, cy + dy, offset);
    pos.push(p[0], p[1] - originY, p[2]);
    nrm.push(n[0], n[1], n[2]);
  };

  pushVertex(0, 0);
  for (const r of radii) {
    for (let i = 0; i < segs; i++) {
      const a = (i * 2 * Math.PI) / segs;
      pushVertex(Math.cos(a) * rx * r, Math.sin(a) * ry * r);
    }
  }
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    idx.push(0, 1 + i, 1 + next);
  }
  for (let k = 0; k < radii.length - 1; k++) {
    const b0 = 1 + k * segs,
      b1 = 1 + (k + 1) * segs;
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      idx.push(b0 + i, b1 + i, b1 + next, b0 + i, b1 + next, b0 + next);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
  if (to !== undefined) geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  geo.setIndex(idx);
  return part(g, geo, c, 0, 0, 0);
}

export function faceLine(
  g: T.Group,
  rings: Ring[],
  c: number,
  r: number,
  offset: number,
  originY: number,
  ...pts: [number, number][]
) {
  const worldPts: XYZ[] = pts.map(([x, y]) => {
    const { p } = faceSurface(rings, x, y, offset);
    return [p[0], p[1] - originY, p[2]];
  });
  return line(g, c, r, ...worldPts);
}

/** Tapering, slightly flattened strand bundle along a path. */
export function lock(g: T.Group, c: number, w: number, ...points: XYZ[]) {
  return strand(g, c, w, points, 18, 12);
}

export function strand(g: T.Group, c: number, w: number, points: XYZ[], steps: number, sides: number) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const geo = new T.TubeGeometry(curve, steps, 1, sides, false),
    pos = geo.attributes.position,
    ring = sides + 1;
  for (let j = 0; j <= steps; j++) {
    const u = j / steps,
      v = curve.getPointAt(u),
      r = w * (0.84 + 0.27 * Math.sin(Math.PI * u)) * (1 - u ** 2.4);
    for (let i = j * ring; i < (j + 1) * ring; i++)
      pos.setXYZ(i, v.x + (pos.getX(i) - v.x) * r, v.y + (pos.getY(i) - v.y) * r, v.z + (pos.getZ(i) - v.z) * r * 0.68);
  }
  geo.computeVertexNormals();
  return part(g, geo, c, 0, 0, 0);
}

export interface HairCut {
  /** Skull ellipsoid the hair lies on. */
  center: XYZ;
  radii: XYZ;
  /** Height where the strands end, by direction. `front: null` leaves the forehead to a hat or custom fringe. */
  front: number | null;
  side: number;
  back: number;
  /** Strands per layer, and how far the crown stays bare (under a hat). */
  count: number;
  from?: number;
  /** Swirl around the crown, tip kick outwards, and raggedness of the ends. */
  sweep?: number;
  flare?: number;
  ragged?: number;
  /** Dyed strands. */
  streak?: number;
}

/** Dress a skull in overlapping locks that fall from the crown to the cut line. */
export function hairShell(g: T.Group, color: number, cut: HairCut): void {
  const low = performanceProfile().constrained;
  const [cx, cy, cz] = cut.center, [rx, ry, rz] = cut.radii;
  const n = low ? Math.ceil(cut.count * 0.6) : cut.count, layers = low ? 1 : 2;
  const base = new T.Color(color), dark = base.clone().multiplyScalar(0.8).getHex(), light = base.clone().lerp(new T.Color(0xffffff), 0.045).getHex();
  const theta0 = cut.from ?? 0.1;
  for (let layer = 0; layer < layers; layer++) {
    for (let i = 0; i < n; i++) {
      const wob = Math.sin(i * 12.9898 + layer * 78.233) * 43758.5453, rnd = wob - Math.floor(wob);
      const az = ((i + layer * 0.5) / n) * Math.PI * 2 - Math.PI, turn = Math.abs(az);
      const face = 1 - T.MathUtils.smoothstep(turn, 0.72, 1.02), nape = T.MathUtils.smoothstep(turn, 1.5, 2.1);
      if (cut.front === null && face > 0.5) continue;
      let end = T.MathUtils.lerp(cut.side, cut.back, nape);
      if (cut.front !== null) end = T.MathUtils.lerp(end, cut.front, face);
      end += (rnd - 0.5) * (cut.ragged ?? 0.02) + layer * 0.008;
      const puff = 1.01 + layer * 0.035 + rnd * 0.02;
      const stop = end > cy ? Math.acos(T.MathUtils.clamp((end - cy) / (ry * puff), -1, 1)) : Math.PI / 2;
      const pts: XYZ[] = [];
      for (let k = 0; k <= 4; k++) {
        const t = k / 4, th = theta0 + (Math.max(theta0 + 0.2, stop) - theta0) * t;
        const a = az + (cut.sweep ?? 0.18) * t * (az < 0 ? 1 : -1) * (face > 0.5 ? 1.6 : 0.5);
        const kick = 1 + (cut.flare ?? 0) * t * t;
        pts.push([cx + rx * puff * kick * Math.sin(th) * Math.sin(a), cy + ry * puff * Math.cos(th), cz + rz * puff * kick * Math.sin(th) * Math.cos(a)]);
      }
      if (end < cy) {
        const [lx, , lz] = pts[4], drop = cy - end, pull = 0.06 * drop / 0.1;
        pts.push([lx * (1 - pull * 0.4), cy - drop * 0.55, (lz - cz) * (1 - pull * 0.5) + cz]);
        pts.push([lx * (1 - pull + (cut.flare ?? 0)), end, (lz - cz) * (1 - pull + (cut.flare ?? 0)) + cz]);
      }
      const w = ((Math.PI * 2 * (rx + rz) * 0.5) / n) * (0.78 + rnd * 0.2) * (cut.from && cut.from > 0.8 ? 0.62 : 1);
      strand(g, rnd < 0.33 ? dark : rnd > 0.8 ? cut.streak ?? light : color, w, pts, low ? 7 : 10, low ? 5 : 7).userData.surf = Surf.hair;
    }
  }
}

/** Relaxed hand: palm, four curled fingers and a thumb. The wrist is at (0, y, 0). */
export function sculptHand(g: T.Group, skin: number, side: number, y: number, s = 1): void {
  const piece = (x: number, py: number, z: number, w: number, h: number, d: number, tilt = 0, curl = 0) => {
    const m = part(g, new T.SphereGeometry(0.5, 8, 6), skin, x * s, y + py * s, z * s);
    m.scale.set(w * s, h * s, d * s);
    m.rotation.set(curl, 0, tilt);
    m.userData.surf = Surf.skin satisfies SurfKind;
  };
  piece(0, -0.03, 0, 0.044, 0.07, 0.066);
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.0165, long = i === 1 || i === 2 ? 1 : 0.86;
    piece(-side * 0.002, -0.066 * (0.94 + long * 0.06), -z, 0.021, 0.04 * long, 0.0185, -side * 0.12);
    piece(-side * 0.0085, -0.09 * (0.88 + long * 0.12), -z, 0.0195, 0.034 * long, 0.017, -side * 0.55);
  }
  piece(-side * 0.012, -0.038, 0.034, 0.021, 0.046, 0.022, -side * 0.35, -0.5);
}

export const FACE_RINGS: Ring[] = [
  [0.13, 0.003, 0.003, 0],
  [0.088, 0.109, 0.104, 0],
  [0.042, 0.135, 0.127, 0.002],
  [0.012, 0.136, 0.122, 0],
  [-0.012, 0.134, 0.12, 0],
  [-0.046, 0.119, 0.118, 0.005],
  [-0.094, 0.085, 0.092, 0.012],
  [-0.123, 0.04, 0.058, 0.026],
  [-0.13, 0.001, 0.001, 0.054],
];
const EYE_Y = -0.012, BROW_Y = 0.044, MOUTH_Y = -0.073;

export interface FaceLook {
  skin: number;
  hair: number;
  iris: number;
  girl: boolean;
  eyesClosed?: boolean;
  beard?: 'goatee' | 'full' | 'mustache';
}

/** Skull, ears and features, centred on the middle of the face. Features are
 *  painted onto the curve of the skin with gradients rather than stuck on. */
export function sculptFace(head: T.Group, look: FaceLook): FaceParts {
  const { skin, girl } = look, rings = FACE_RINGS;
  const tone = (to: number, k: number) => new T.Color(skin).lerp(new T.Color(to), k).getHex();
  const flesh = tone(0xc4654f, 0.36), blush = tone(0xff6f66, girl ? 0.34 : 0.22), lipColor = tone(0x7e2a30, girl ? 0.7 : 0.62);
  const asSkin = (m: T.Mesh) => { m.userData.surf = Surf.skin; return m; };
  const asHair = (m: T.Mesh) => { m.userData.surf = Surf.hair; return m; };
  asSkin(tailor(head, skin, rings, 0, 48));

  const eyes = joint(head, 0, EYE_Y, 0), lids = joint(head, 0, EYE_Y, 0);
  lids.visible = false;
  const brows: FaceParts['brows'] = [];
  const irisTop = new T.Color(look.iris).multiplyScalar(0.34).getHex();
  const irisLow = new T.Color(look.iris).lerp(new T.Color(0xffc890), 0.34).multiplyScalar(1.25).getHex();
  for (const s of [-1, 1]) {
    // Ear: rim, bowl, lobe
    asSkin(oval(head, skin, s * 0.128, -0.03, -0.004, 0.036, 0.07, 0.05, -s * 0.14));
    asSkin(oval(head, flesh, s * 0.1385, -0.027, 0.006, 0.02, 0.042, 0.026, -s * 0.14));
    asSkin(oval(head, skin, s * 0.137, -0.036, 0.004, 0.02, 0.022, 0.02));

    const ex = s * 0.05, gaze = s * 0.0485;
    if (look.eyesClosed) {
      faceLine(eyes, rings, 0x211b24, 0.0036, 0.0028, EYE_Y, [s * 0.026, -0.008], [s * 0.048, -0.019], [s * 0.07, -0.011], [s * 0.078, -0.004]);
    } else {
      const patch = (c: number, x: number, y: number, w: number, h: number, off: number, to?: number) =>
        facePatch(eyes, rings, c, x, y, w, h, off, 0, EYE_Y, to, true);
      // Tall, round eyes: the iris tucks under the upper lid, so no white shows above it
      const h = girl ? 0.069 : 0.062, w = girl ? 0.057 : 0.053, cy = -0.0145, top = cy + h / 2;
      patch(0xcfc8d4, ex, cy, w, h, 0.0014, 0xffffff);
      patch(0x2a2028, gaze, cy + 0.0015, w * 0.8, h * 0.95, 0.0021);
      patch(irisTop, gaze, cy + 0.0005, w * 0.72, h * 0.87, 0.0026, irisLow);
      patch(0x1c151d, gaze, cy + 0.003, w * 0.27, h * 0.36, 0.0031);
      patch(irisLow, gaze, cy - h * 0.29, w * 0.42, h * 0.17, 0.0032, new T.Color(irisLow).lerp(new T.Color(0xffffff), 0.4).getHex());
      patch(0xffffff, gaze - w * 0.16, cy + h * 0.23, w * 0.27, h * 0.27, 0.0037);
      patch(0xffffff, gaze + w * 0.17, cy - h * 0.17, w * 0.12, h * 0.115, 0.0037);
      // Upper lashes follow the round of the eye, a little heavier at the outer corner
      const lash = (r: number, off: number, ...p: [number, number][]) => faceLine(eyes, rings, 0x2a2028, r, off, EYE_Y, ...p.map(([x, y]) => [ex + s * x, y] as [number, number]));
      lash(0.0029, 0.0032, [-w * 0.5, top - h * 0.36], [-w * 0.33, top - h * 0.1], [0, top + 0.0012], [w * 0.33, top - h * 0.09], [w * 0.5, top - h * 0.32]);
      lash(0.0023, 0.0034, [w * 0.08, top + 0.0018], [w * 0.36, top - h * 0.08], [w * (girl ? 0.6 : 0.52), top - h * (girl ? 0.24 : 0.3)]);
      if (girl) lash(0.0015, 0.0034, [w * 0.4, top - h * 0.12], [w * 0.52, top - h * 0.1], [w * 0.63, top - h * 0.04]);
      asSkin(faceLine(eyes, rings, tone(0xc4654f, 0.24), 0.0016, 0.0005, EYE_Y, [ex - s * w * 0.3, top + 0.0055], [ex, top + 0.0095], [ex + s * w * 0.36, top + 0.005]));
      asSkin(faceLine(eyes, rings, flesh, 0.0012, 0.0012, EYE_Y, [ex - s * w * 0.22, cy - h * 0.49], [ex + s * w * 0.06, cy - h * 0.52], [ex + s * w * 0.32, cy - h * 0.44]));
      // Closed: one relaxed downward curve with the lashes resting on the cheek
      const rest = (r: number, ...p: [number, number][]) => faceLine(lids, rings, 0x2a2028, r, 0.0028, EYE_Y, ...p.map(([x, y]) => [ex + s * x, y] as [number, number]));
      rest(0.0028, [-w * 0.46, -0.016], [-w * 0.2, -0.0245], [w * 0.12, -0.0255], [w * 0.4, -0.0185], [w * 0.52, -0.0135]);
      if (girl) rest(0.0016, [w * 0.34, -0.021], [w * 0.5, -0.0225], [w * 0.6, -0.0215]);
    }
    const brow = joint(head, 0, BROW_Y, 0);
    brows.push({ node: brow, side: s, pivotX: s * 0.054 });
    const thick = girl ? 0.0023 : 0.0034;
    const arch: [number, number][] = girl
      ? [[0.03, 0.0435], [0.046, 0.0485], [0.062, 0.0485], [0.078, 0.0425]]
      : [[0.027, 0.0405], [0.045, 0.0465], [0.062, 0.048], [0.081, 0.0415]];
    const at = (k: number): [number, number] => [s * arch[k][0], arch[k][1]];
    asHair(faceLine(brow, rings, look.hair, thick, 0.0024, BROW_Y, at(0), at(1), at(2)));
    asHair(faceLine(brow, rings, look.hair, thick * 0.65, 0.0022, BROW_Y, at(1), at(2), at(3)));
    asSkin(facePatch(head, rings, blush, s * 0.07, -0.05, girl ? 0.042 : 0.046, girl ? 0.022 : 0.026, 0.0008, -s * 0.1, 0, skin));
  }

  // Nose: a soft bridge, a small tip and the shadow beneath it
  if (!girl) asSkin(line(head, skin, 0.0042, [0, -0.018, 0.1175], [0, -0.034, 0.1235], [0, -0.044, 0.121]));
  asSkin(oval(head, skin, 0, -0.0415, girl ? 0.1205 : 0.1228, girl ? 0.0125 : 0.0155, girl ? 0.011 : 0.0135, 0.014));
  asSkin(facePatch(head, rings, flesh, 0, -0.0505, 0.02, 0.0095, 0.0012, 0, 0, skin));
  asSkin(facePatch(head, rings, tone(0xb8705c, 0.24), 0, -0.0865, 0.03, 0.01, 0.0008, 0, 0, skin));

  const lip = joint(head, 0, MOUTH_Y, 0);
  asSkin(oval(lip, lipColor, 0, 0, 0.1138, 0.03, 0.0056, 0.0052));
  const corners: FaceParts['corners'] = [-1, 1].map((side) => {
    const node = joint(head, side * 0.013, MOUTH_Y, 0);
    asSkin(oval(node, lipColor, side * 0.004, 0, 0.1127, 0.0125, 0.0054, 0.0052));
    return { node, side };
  });
  const cavity = joint(head, 0, MOUTH_Y, 0);
  asSkin(oval(cavity, 0x5a1f28, 0, -0.008, 0.1095, 0.03, 0.024, 0.009));
  asSkin(oval(cavity, 0xd9707a, 0, -0.0145, 0.1105, 0.018, 0.009, 0.007));

  if (look.beard) {
    const hairs = (x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number) =>
      asHair(strand(head, look.hair, w, [[x, y, z], [x + dx * 0.5, y + dy * 0.42, z + dz * 0.8], [x + dx, y + dy, z + dz]], 6, 6));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) hairs(s * (0.003 + i * 0.004), -0.059 - i * 0.001, 0.121, s * (0.022 + i * 0.006), -0.012 + i * 0.004, -0.007, 0.0062);
    if (look.beard === 'goatee') for (let i = -2; i <= 2; i++) hairs(i * 0.0085, -0.094, 0.1 - Math.abs(i) * 0.003, -i * 0.003, -0.05 + Math.abs(i) * 0.007, 0.002, 0.0085);
    if (look.beard === 'full') for (let i = -7; i <= 7; i++) {
      const a = i * 0.2, y = -0.088 + Math.abs(a) * 0.045;
      hairs(Math.sin(a) * 0.098, y, 0.012 + Math.cos(a) * 0.082, Math.sin(a) * -0.012, -0.066 + Math.abs(a) * 0.022, -0.004, 0.0165);
    }
  }
  bakeJoint(eyes, Surf.eye);
  bakeJoint(lids, Surf.eye);
  for (const node of [...brows.map((b) => b.node), lip, cavity, ...corners.map((c) => c.node)]) bakeJoint(node as T.Group);
  return { eyes, lids, brows, lip, corners, cavity, eyesClosed: look.eyesClosed };
}

/** Width and depth of a tailored body at height y. */
function girthAt(rings: Ring[], y: number): [number, number, number] {
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    if (y <= a[0] && y >= b[0]) {
      const t = (a[0] - y) / Math.max(1e-5, a[0] - b[0]);
      return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, (a[3] ?? 0) + ((b[3] ?? 0) - (a[3] ?? 0)) * t];
    }
  }
  const e = y > rings[0][0] ? rings[0] : rings[rings.length - 1];
  return [e[1], e[2], e[3] ?? 0];
}

/** Cloth laid on the front of a body: `rows` of [y, left x, right x], following every curve
 *  of what is underneath. `off` is how far it stands clear, its edges turned back in. */
export function drape(g: T.Group, body: Ring[], c: number, rows: [number, number, number][], off = 0.006) {
  const curve = rows.length > 2 ? 3 : 4, cols = 8, fine: [number, number, number][] = [];
  for (let i = 1; i < rows.length; i++) for (let k = i === 1 ? 0 : 1; k <= curve; k++) {
    const t = k / curve;
    fine.push([0, 1, 2].map((j) => rows[i - 1][j] + (rows[i][j] - rows[i - 1][j]) * t) as [number, number, number]);
  }
  const pos: number[] = [], idx: number[] = [], line = cols + 3;
  fine.forEach(([y, x0, x1], j) => {
    const [w, d, z0] = girthAt(body, y);
    for (let i = 0; i < line; i++) {
      const u = Math.min(1, Math.max(0, (i - 1) / cols)), hem = i === 0 || i === line - 1;
      const x = T.MathUtils.clamp(x0 + (x1 - x0) * u, -w * 0.985, w * 0.985);
      const edge = j === 0 || j === fine.length - 1 ? 0.35 : 1;
      pos.push(x, y, z0 + d * Math.sqrt(1 - (x / w) ** 2) + (hem ? -0.004 : off * edge));
      if (j && i) { const a = j * line + i; idx.push(a - line - 1, a - 1, a - line, a - line, a - 1, a); }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return part(g, geo, c, 0, 0, 0);
}

/** A belt, collar or hem that goes all the way round, `out` proud of the body. */
export function girdle(g: T.Group, body: Ring[], c: number, y: number, h: number, out = 0.008) {
  const at = (v: number, o: number): Ring => { const [w, d, z] = girthAt(body, v); return [v, w + o, d + o, z]; };
  return tailor(g, c, [at(y + h / 2, -0.004), at(y + h * 0.42, out * 0.8), at(y, out), at(y - h * 0.42, out * 0.8), at(y - h / 2, -0.004)], 0, 36);
}
