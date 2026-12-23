import * as T from 'three';
import { bakeJoint } from './ModelBatch';
import { toonMat } from './Props';
import type { ChoreoPose, PlayerModel } from './CharacterModel';

type XYZ = [number, number, number];
type Ring = [number, number, number, number?];
type Cycle = () => { bike: T.Group; wheels: T.Group[]; crank: T.Vector3 };
const ink = 0x231f2b,
  hair = 0x353638,
  white = 0xfffaf4,
  rose = 0xe89ab0,
  wine = 0x8b2635;
const EYE_Y = -0.012;

function joint(parent: T.Group, x = 0, y = 0, z = 0) {
  const j = new T.Group();
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}
function part(g: T.Group, geo: T.BufferGeometry, c: number, x: number, y: number, z: number) {
  const m = new T.Mesh(geo, toonMat(c));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function oval(g: T.Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) {
  const m = part(g, new T.SphereGeometry(0.5, 16, 12), c, x, y, z);
  m.scale.set(w, h, d);
  m.rotation.z = angle;
  return m;
}
function line(g: T.Group, c: number, r: number, ...points: XYZ[]) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return part(g, new T.TubeGeometry(curve, points.length * 3, r, 6, false), c, 0, 0, 0);
}
function tailor(g: T.Group, c: number, rings: Ring[], fold = 0, radialSegs?: number) {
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

function sampleFaceRing(rings: Ring[], y: number): [number, number, number] {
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

function faceSurface(rings: Ring[], x: number, y: number, offset = 0): { p: XYZ; n: XYZ } {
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

function facePatch(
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

  const pushVertex = (du: number, dv: number) => {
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
  geo.setIndex(idx);
  return part(g, geo, c, 0, 0, 0);
}

function faceLine(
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

function lock(g: T.Group, c: number, w: number, ...points: XYZ[]) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const geo = new T.TubeGeometry(curve, 14, 1, 10, false),
    pos = geo.attributes.position;
  for (let j = 0; j <= 14; j++) {
    const u = j / 14,
      v = curve.getPointAt(u),
      r = w * (0.84 + 0.27 * Math.sin(Math.PI * u)) * (1 - u ** 2);
    for (let i = j * 11; i < j * 11 + 11; i++)
      pos.setXYZ(i, v.x + (pos.getX(i) - v.x) * r, v.y + (pos.getY(i) - v.y) * r, v.z + (pos.getZ(i) - v.z) * r * 0.68);
  }
  geo.computeVertexNormals();
  part(g, geo, c, 0, 0, 0);
}

/**
 * Sculpted head & uncovered charcoal hair matched directly to official 2D
 * Korean school trainer art (`trainer_boy.png` & `trainer_girl.png`):
 *   • Boy: parted natural dark-charcoal hair with layered brow fringe & ahoge
 *   • Girl: uncovered dark-charcoal bangs, soft cheek-framing locks, and round
 *     low-mid back hair bun!
 */
function portrait(head: T.Group, girl: boolean, skin: number) {
  const eyes = joint(head, 0, EYE_Y, 0);
  const shade = girl ? hair : 0x313235;
  const faceRings: Ring[] = [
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
  tailor(head, skin, faceRings, 0, 48);

  const irisColor = girl ? 0x725049 : 0x504641;
  for (const s of [-1, 1]) {
    oval(head, skin, s * 0.122, -0.035, 0, 0.042, 0.066, 0.046);
    oval(head, 0xe79e82, s * 0.136, -0.032, 0.016, 0.019, 0.039, 0.016);

    const ex = s * 0.05;
    const gazeX = s * 0.0485;
    facePatch(eyes, faceRings, white, ex, -0.014, 0.053, 0.064, 0.0014, 0, EYE_Y);
    facePatch(eyes, faceRings, ink, gazeX, -0.014, 0.038, 0.057, 0.0021, 0, EYE_Y);
    facePatch(eyes, faceRings, irisColor, gazeX, -0.022, 0.031, 0.037, 0.0026, 0, EYE_Y);
    facePatch(eyes, faceRings, 0x211b24, gazeX, -0.009, 0.022, 0.039, 0.0031, 0, EYE_Y);
    facePatch(eyes, faceRings, 0xfff7eb, gazeX - 0.0085, 0.001, 0.0115, 0.015, 0.0036, 0, EYE_Y);
    facePatch(eyes, faceRings, 0xffde9c, gazeX + 0.0075, -0.03, 0.006, 0.007, 0.0036, 0, EYE_Y);

    faceLine(
      eyes,
      faceRings,
      ink,
      0.0036,
      0.0032,
      EYE_Y,
      [s * 0.025, -0.005],
      [s * 0.049, 0.018],
      [s * 0.072, 0.009],
      [s * 0.079, girl ? 0.016 : 0.003],
    );
    faceLine(
      eyes,
      faceRings,
      0xd99b88,
      0.0015,
      0.0015,
      EYE_Y,
      [s * 0.036, -0.045],
      [s * 0.054, -0.047],
      [s * 0.069, -0.042],
    );
    faceLine(
      head,
      faceRings,
      shade,
      0.0034,
      0.0026,
      0,
      [s * 0.024, 0.035],
      [s * 0.055, girl ? 0.046 : 0.051],
      [s * 0.082, 0.042],
    );
    facePatch(head, faceRings, 0xf49e91, s * 0.068, -0.046, 0.028, 0.01, 0.001, -s * 0.12, 0);
  }
  bakeJoint(eyes);

  line(head, skin, 0.0052, [0, -0.016, 0.12], [0, -0.04, 0.129], [0, -0.048, 0.123]);
  oval(head, skin, 0, -0.041, 0.127, 0.015, 0.014, 0.013);
  faceLine(head, faceRings, 0x8b4947, 0.0024, 0.0018, 0, [-0.021, -0.071], [0, -0.075], [0.021, -0.069]);

  // Full uncovered charcoal hair volume + subtle specular sheen band
  oval(head, shade, 0, 0.058, -0.048, 0.322, 0.288, 0.256);
  oval(head, shade, 0, 0.108, 0.004, 0.32, 0.214, 0.302);
  for (const s of [-1, 1]) {
    lock(
      head,
      shade,
      0.038,
      [s * 0.107, 0.107, 0.053],
      [s * 0.133, 0.054, 0.036],
      [s * 0.127, -0.004, 0.04],
      [s * 0.114, girl ? -0.138 : -0.064, girl ? 0.098 : 0.053],
    );
    for (let i = 0; i < 4; i++) {
      const x = (0.024 + i * 0.032) * s;
      lock(
        head,
        i % 2 ? shade : 0x2d2e32,
        0.036,
        [x * 0.69, 0.125, -0.088],
        [x, 0.059, -0.137 + i * 0.008],
        [x, -0.014, -0.109 + i * 0.008],
        [x * 0.74, -0.106 + i * 0.012, -0.06],
      );
    }
  }
  lock(
    head,
    shade,
    0.052,
    [-0.068, 0.146, 0.054],
    [-0.061, 0.111, 0.108],
    [-0.009, 0.074, 0.149],
    [girl ? -0.024 : 0.023, girl ? 0.044 : 0.003, 0.148],
  );
  lock(head, shade, 0.054, [-0.039, 0.16, 0.073], [0.027, 0.118, 0.135], [0.083, 0.074, 0.123], [0.119, 0.025, 0.094]);
  lock(
    head,
    shade,
    0.038,
    [-0.062, 0.134, 0.08],
    [-0.108, 0.082, 0.08],
    [-0.126, 0.043, 0.065],
    [-0.138, -0.004, 0.044],
  );
  lock(head, shade, 0.022, [-0.016, 0.178, 0], [girl ? -0.055 : 0.05, 0.198, 0], [girl ? -0.058 : 0.032, 0.236, 0.01]);
  for (let i = 0; i < 3; i++)
    oval(
      head,
      0x585a62,
      0.063 + i * 0.015,
      0.143 - i * 0.005,
      0.111 - i * 0.008,
      0.008,
      0.027 - i * 0.004,
      0.013,
      0.55,
    );

  if (girl) {
    // Girl's round low-mid back hair bun & subtle burgundy hair tie (`trainer_girl.png`)
    oval(head, wine, 0, -0.024, -0.152, 0.108, 0.108, 0.095);
    oval(head, shade, 0, -0.028, -0.205, 0.184, 0.176, 0.168);
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.36;
      line(
        head,
        0x484950,
        0.0028,
        [Math.sin(a) * 0.082, -0.068, -0.258 + 0.018 * Math.abs(i)],
        [Math.sin(a) * 0.086, -0.012, -0.28 + 0.009 * i * i],
        [Math.sin(a) * 0.078, 0.02, -0.265 + 0.01 * i * i],
      );
    }
  }
  return eyes;
}

/**
 * 2D-faithful Korean student backpacks:
 *   • Girl (`trainer_girl.png`): pastel-pink & charcoal-black arched daypack
 *   • Boy (`trainer_boy.png`): white & sky-blue curved athletic sling pack
 */
function schoolBag(g: T.Group, girl: boolean) {
  const bag = joint(g, 0, 0.188, -0.132);
  if (girl) {
    oval(bag, 0x26272c, 0, 0.004, 0, 0.258, 0.308, 0.156);
    oval(bag, rose, 0, -0.015, -0.036, 0.228, 0.256, 0.118);
    oval(bag, 0x232429, 0, -0.072, -0.072, 0.194, 0.132, 0.068);
    line(bag, 0xf7bfd0, 0.0055, [-0.082, -0.024, -0.104], [0, 0.016, -0.108], [0.082, -0.024, -0.104]);
    for (const s of [-1, 1]) {
      line(
        g,
        0x26272c,
        0.014,
        [s * 0.098, 0.244, -0.125],
        [s * 0.112, 0.338, -0.025],
        [s * 0.116, 0.272, 0.075],
        [s * 0.102, 0.118, 0.085],
        [s * 0.124, 0.082, -0.055],
      );
    }
  } else {
    // Boy's sleek white & sky-blue curved diagonal sling pack (`trainer_boy.png`)
    oval(bag, 0xf4f7fb, 0.012, 0.006, 0, 0.246, 0.304, 0.152, -0.12);
    oval(bag, 0x62a8dc, 0.016, -0.012, -0.042, 0.208, 0.248, 0.104, -0.12);
    oval(bag, 0x2b3340, 0.014, 0.055, -0.075, 0.156, 0.042, 0.058, -0.12);
    // Diagonal padded white/charcoal sling strap across chest from left shoulder to right hip
    line(
      g,
      0x2c3038,
      0.0155,
      [-0.106, 0.265, -0.118],
      [-0.114, 0.342, -0.018],
      [-0.082, 0.268, 0.088],
      [0.012, 0.175, 0.098],
      [0.104, 0.085, 0.076],
      [0.122, 0.075, -0.068],
    );
    oval(g, 0xf2f5fa, -0.052, 0.236, 0.096, 0.042, 0.092, 0.022, 0.62);
  }
  bakeJoint(bag);
  return bag;
}

const MODEL_SCALE = 0.84;

export function schoolTrainer(design: 'girl' | 'boy', createBike: Cycle): PlayerModel {
  const girl = design === 'girl',
    skin = girl ? 0xffdbc5 : 0xf5cea6,
    blazer = 0x6f7278,
    blazerDark = 0x565960,
    knitVest = 0x2d2f34,
    boyTrousers = 0x3d3230,
    girlSkirt = 0x4b3b42;

  const group = new T.Group(),
    rig = joint(group),
    torso = joint(rig, 0, 0.606, 0),
    head = joint(torso, 0, 0.531, 0.006);
  rig.scale.setScalar(MODEL_SCALE);
  const eyes = portrait(head, girl, skin);

  // Tailored Korean slate-grey school blazer (`#6f7278`) over crisp white dress shirt
  tailor(torso, blazer, [
    [0.349, 0.056, 0.046],
    [0.324, 0.138, 0.079],
    [0.294, 0.158, 0.089],
    [0.196, 0.136, 0.091],
    [0.082, 0.126, 0.086],
    [-0.018, 0.142, 0.098],
    [-0.042, 0.14, 0.1],
    [-0.044, 0.001, 0.001],
  ]);
  oval(torso, skin, 0, 0.374, 0, 0.102, 0.128, 0.095);

  // White dress shirt V-front & boy's charcoal V-neck knit vest
  oval(torso, white, 0, 0.278, 0.052, 0.116, 0.154, 0.084);
  if (!girl) {
    oval(torso, knitVest, 0, 0.184, 0.056, 0.128, 0.21, 0.086);
    oval(torso, white, 0, 0.285, 0.062, 0.096, 0.112, 0.072);
  }

  // Crisp white shirt collar points + tailored slate blazer lapels
  for (const side of [-1, 1]) {
    line(
      torso,
      white,
      0.012,
      [side * 0.054, 0.344, 0.048],
      [side * 0.036, 0.304, 0.086],
      [side * 0.014, 0.292, 0.09],
    );
    line(
      torso,
      blazerDark,
      0.0115,
      [side * 0.076, 0.326, 0.066],
      [side * 0.062, 0.218, 0.091],
      [side * 0.044, 0.088, 0.092],
    );
  }

  // Burgundy-wine school tie (boy) or bow ribbon (girl) (`#8b2635`)
  oval(torso, wine, 0, 0.296, 0.094, 0.034, 0.03, 0.022);
  if (girl) {
    for (const s of [-1, 1]) {
      oval(torso, wine, s * 0.032, 0.296, 0.093, 0.046, 0.028, 0.018, -s * 0.28);
      lock(
        torso,
        wine,
        0.016,
        [s * 0.012, 0.288, 0.094],
        [s * 0.026, 0.238, 0.097],
        [s * 0.034, 0.194, 0.095],
      );
    }
  } else {
    lock(
      torso,
      wine,
      0.021,
      [0, 0.288, 0.095],
      [0, 0.222, 0.098],
      [0, 0.156, 0.095],
    );
  }

  // Front blazer buttons + iconic left-chest Poké Ball school crest!
  for (const by of [0.118, 0.056]) {
    oval(torso, 0x26282e, 0, by, 0.097, 0.018, 0.018, 0.01);
  }
  oval(torso, 0xc8342e, 0.076, 0.226, 0.089, 0.034, 0.034, 0.012);
  oval(torso, white, 0.076, 0.219, 0.09, 0.032, 0.017, 0.012);
  oval(torso, 0x22242a, 0.076, 0.226, 0.092, 0.035, 0.006, 0.012);
  oval(torso, white, 0.076, 0.226, 0.094, 0.011, 0.011, 0.012);

  const bag = schoolBag(torso, girl);
  const hem = joint(rig, 0, 0.661, 0);

  if (girl) {
    // Girl's dark plum-brown pleated school skirt (`#4b3b42`)
    tailor(
      hem,
      girlSkirt,
      [
        [0.012, 0.118, 0.092],
        [-0.045, 0.148, 0.115],
        [-0.145, 0.184, 0.146],
        [-0.195, 0.194, 0.154],
        [-0.198, 0.001, 0.001],
      ],
      0.048,
    );
  } else {
    // Boy's clean tailored blazer lower skirt/hip overlap
    tailor(
      hem,
      blazer,
      [
        [0.01, 0.122, 0.094],
        [-0.042, 0.134, 0.104],
        [-0.092, 0.138, 0.108],
        [-0.095, 0.001, 0.001],
      ],
      0.008,
    );
  }

  let rightForeRef: T.Group | null = null;
  const limbs = [-1, 1].map((side) => {
    const arm = joint(torso, side * 0.156, 0.296),
      fore = joint(arm, 0, -0.174),
      leg = joint(rig, side * 0.072, 0.604),
      calf = joint(leg, 0, -0.279),
      shoe = joint(calf, 0, -0.265);
    if (side > 0) rightForeRef = fore;

    // Tailored slate-grey blazer sleeves + white shirt cuff edge + dark cuff buttons
    tailor(arm, blazer, [
      [0.044, 0.001, 0.001],
      [0.038, 0.032, 0.032],
      [0.015, 0.049, 0.049],
      [-0.055, 0.051, 0.053],
      [-0.168, 0.047, 0.049],
      [-0.202, 0.025, 0.025],
    ]);
    tailor(fore, blazer, [
      [0.04, 0.02, 0.02],
      [0.015, 0.044, 0.045],
      [-0.136, 0.039, 0.041],
      [-0.148, 0.001, 0.001],
    ]);
    oval(fore, white, 0, -0.146, 0, 0.079, 0.024, 0.082);
    oval(fore, 0x24262c, side * 0.038, -0.118, -0.012, 0.012, 0.012, 0.012);
    oval(fore, 0x24262c, side * 0.038, -0.132, -0.012, 0.012, 0.012, 0.012);
    // Clean natural hands
    oval(fore, skin, 0, -0.188, 0.003, 0.058, 0.078, 0.07);
    oval(fore, skin, -side * 0.024, -0.182, 0.031, 0.024, 0.048, 0.032);

    if (girl) {
      // Bare legs + crisp white crew socks (`trainer_girl.png`)
      tailor(leg, skin, [
        [0.033, 0.026, 0.03],
        [0.003, 0.056, 0.062],
        [-0.135, 0.053, 0.058],
        [-0.245, 0.046, 0.05],
        [-0.298, 0.038, 0.04],
      ]);
      tailor(calf, skin, [
        [0.039, 0.024, 0.03],
        [0.003, 0.046, 0.05],
        [-0.115, 0.043, 0.047],
        [-0.142, 0.038, 0.042],
        [-0.145, 0.001, 0.001],
      ]);
      tailor(calf, white, [
        [-0.125, 0.044, 0.048],
        [-0.195, 0.039, 0.043],
        [-0.232, 0.038, 0.042],
        [-0.236, 0.001, 0.001],
      ]);
    } else {
      // Boy's tailored espresso-brown school trousers (`#3d3230`, `trainer_boy.png`)
      tailor(leg, boyTrousers, [
        [0.033, 0.028, 0.033],
        [0.003, 0.062, 0.07],
        [-0.125, 0.061, 0.068],
        [-0.235, 0.055, 0.06],
        [-0.298, 0.045, 0.048],
      ]);
      tailor(calf, boyTrousers, [
        [0.039, 0.026, 0.034],
        [0.003, 0.053, 0.058],
        [-0.105, 0.05, 0.054],
        [-0.212, 0.047, 0.051],
        [-0.235, 0.046, 0.05],
        [-0.238, 0.001, 0.001],
      ]);
    }

    // Crisp white Korean athletic sneakers + rubber outsole + twin black side stripes
    oval(shoe, 0x2c2e34, 0, -0.041, 0.028, 0.106, 0.026, 0.192);
    oval(shoe, white, 0, -0.014, 0.026, 0.101, 0.062, 0.182);
    oval(shoe, 0xe6e8ee, 0, -0.02, 0.088, 0.088, 0.038, 0.064);
    for (const sz of [0.008, 0.038]) {
      line(
        shoe,
        0x22242a,
        0.0055,
        [side * 0.048, -0.002, sz - 0.016],
        [side * 0.049, -0.028, sz + 0.018],
      );
    }

    for (const j of [arm, fore, leg, calf, shoe]) bakeJoint(j);
    const pedal = joint(rig);
    const board = part(pedal, new T.BoxGeometry(0.128, 0.023, 0.073), 0x5c3a21, 0, 0, 0);
    board.position.y = -0.061;
    part(pedal, new T.BoxGeometry(0.105, 0.015, 0.02), 0xe6b84c, 0, -0.06, -0.036);
    bakeJoint(pedal);
    return { side, arm, fore, leg, calf, shoe, pedal };
  });

  for (const j of [head, torso, hem]) bakeJoint(j);
  group.traverse((m) => {
    if (!(m instanceof T.Mesh) || !m.material.vertexColors) return;
    m.material.onBeforeCompile = (shader: T.WebGLProgramParametersWithUniforms) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    float edge=abs(dot(normalize(vViewPosition),normal));
    outgoingLight=mix(outgoingLight,diffuseColor.rgb,.28);
    outgoingLight*=mix(.35,1.,smoothstep(.015,.28,edge));
    #include <opaque_fragment>`,
      );
    };
  });

  let vehicle: ReturnType<Cycle> | undefined,
    riding = false,
    surfing = false;
  let yaw = 0,
    turnBank = 0,
    amount = 0,
    run = 0,
    crouchEase = 0,
    crouchTarget = 0,
    dodgeRollAmt = 0,
    throwAgeSec = -1,
    clock = girl ? 0 : 1.54,
    angle = 0.32,
    cycle = 0;

  return {
    group,
    setHisuiAction(crouch, dodgeRoll, throwAge) {
      crouchTarget = crouch ? 1 : 0;
      dodgeRollAmt = dodgeRoll;
      throwAgeSec = throwAge;
    },
    setRiding(on) {
      riding = on;
      if (on && !vehicle) {
        vehicle = createBike();
        rig.add(vehicle.bike);
      }
      if (vehicle) vehicle.bike.visible = on;
    },
    setSurfing(on) {
      surfing = on;
      if (vehicle) vehicle.bike.visible = riding && !on;
    },
    face(dx, dz, dt) {
      if (Math.abs(dx) + Math.abs(dz) < 0.0001) {
        turnBank = T.MathUtils.damp(turnBank, 0, 10, dt);
        group.rotation.z = turnBank;
        return;
      }
      const diff = Math.atan2(dx, dz) - yaw;
      const wrapped = Math.atan2(Math.sin(diff), Math.cos(diff));
      const step = wrapped * (1 - Math.exp(-dt * 16));
      yaw += step;
      // Subtle athletic corner-banking lean into turns when running/cycling!
      const targetBank = T.MathUtils.clamp(-wrapped * 0.16 * (0.35 + run * 0.85), -0.14, 0.14);
      turnBank = T.MathUtils.damp(turnBank, targetBank, 11, dt);
      group.rotation.y = yaw;
      group.rotation.z = turnBank;
    },
    setChoreo(pose: ChoreoPose) {
      const lArm = limbs[0], rArm = limbs[1];
      lArm.arm.rotation.set(pose.armLX ?? 0, pose.armLY ?? 0, pose.armLZ ?? 0);
      lArm.fore.rotation.set(pose.elbowL ?? 0, 0, 0);
      rArm.arm.rotation.set(pose.armRX ?? 0, pose.armRY ?? 0, pose.armRZ ?? 0);
      rArm.fore.rotation.set(pose.elbowR ?? 0, 0, 0);
      lArm.leg.rotation.set(pose.legLX ?? 0, 0, 0);
      rArm.leg.rotation.set(pose.legRX ?? 0, 0, 0);
      lArm.calf.rotation.set(0, 0, 0);
      rArm.calf.rotation.set(0, 0, 0);
      lArm.shoe.rotation.set(0, 0, 0);
      rArm.shoe.rotation.set(0, 0, 0);
      torso.rotation.set(0, pose.torsoTwist ?? 0, pose.torsoTilt ?? 0);
      head.rotation.set(0, pose.headTurn ?? 0, pose.headTilt ?? 0);
      rig.position.set(0, pose.hop ?? 0, 0);
      group.rotation.y = yaw + (pose.spin ?? 0);
    },
    rightHandWorld(out: T.Vector3) {
      if (!rightForeRef) return out.set(0, 1.0, 0);
      rightForeRef.updateWorldMatrix(true, false);
      return out.set(0, -0.188, 0).applyMatrix4(rightForeRef.matrixWorld);
    },
    rightHandAttach() {
      return rightForeRef ?? torso;
    },
    setWalk(phase, moving, dt, speed = 0) {
      clock += dt;
      const mounted = riding || surfing;
      crouchEase = T.MathUtils.damp(crouchEase, mounted ? 0 : crouchTarget, 12, dt);
      const sneak = mounted ? 0 : crouchEase;
      amount = T.MathUtils.damp(amount, moving ? 1 : 0, 12, dt);
      const targetRun = moving && !mounted && sneak < 0.25 ? T.MathUtils.smoothstep(speed, 4.15, 5.45) : 0;
      run = T.MathUtils.damp(run, targetRun, 9.5, dt);

      if (moving) {
        angle += dt * (7.5 + speed * 0.45);
        cycle = phase;
      } else {
        // Settle stride phase smoothly toward neutral stance so legs never freeze mid-split
        const nearestPi = Math.round(cycle / Math.PI) * Math.PI;
        cycle = T.MathUtils.damp(cycle, nearestPi, 9, dt);
      }

      const sinC = Math.sin(cycle);
      const cosC = Math.cos(cycle);
      const wave = sinC * amount;

      // Natural human gait vertical trajectory:
      //   • Walk: inverted-pendulum rise over mid-stance (cos(2*cycle) < 0 → highest at single-leg pass, lowest at double support)
      //   • Run: elastic aerial rebound peaking during flight phase after push-off!
      const walkVertical = 0.011 * (-Math.cos(2 * cycle));
      const runVertical = 0.025 * Math.sin(2 * cycle - 0.42);
      const gaitBob = T.MathUtils.lerp(walkVertical, runVertical, run) * amount;
      // Subtle lateral hip weight shift over stance foot (`side > 0` right stance when sinC < 0)
      const lateralHipSway = -sinC * T.MathUtils.lerp(0.011, 0.006, run) * amount * (1 - sneak * 0.5);

      const basePelvisY = T.MathUtils.lerp(0.592, 0.568, run * amount) - sneak * 0.142;
      const y = surfing ? 0.88 / MODEL_SCALE : riding ? 0.606 : basePelvisY + gaitBob;
      const z = riding ? -0.064 : 0.018 * run * amount + sneak * 0.032;

      // Relaxed upright posture when walking (0.024 rad ≈ 1.4°), athletic forward drive when sprinting (0.175 rad ≈ 10°)
      const tilt = riding
        ? 0.305
        : surfing
          ? 0.12
          : sneak * 0.34 + (T.MathUtils.lerp(0.024, 0.175, run) + 0.014 * run * Math.sin(2 * cycle - 0.25)) * amount;
      const idleBreath = (1 - amount * 0.75) * Math.sin(clock * 2.15);
      const idleWeightShift = (1 - amount) * Math.sin(clock * 0.95) * 0.006;

      torso.position.set(lateralHipSway + idleWeightShift, y + 0.004 * idleBreath, z);
      const torsoTwist = T.MathUtils.lerp(0.088, 0.175, run);
      const torsoRoll = T.MathUtils.lerp(0.026, 0.048, run);
      torso.rotation.set(
        tilt,
        -torsoTwist * wave + (throwAgeSec >= 0 ? (0.35 - throwAgeSec / 0.38) * 0.55 : 0),
        -torsoRoll * wave + idleWeightShift * 1.4,
      );

      // Head horizon stabilization: counter-rotates torso pitch/twist/roll so gaze stays level & natural
      head.rotation.set(
        -tilt * 0.86 + 0.014 * Math.sin(clock * 2.0) - 0.018 * run * amount * Math.cos(2 * cycle - 0.3),
        torsoTwist * 0.76 * wave + 0.032 * (1 - amount * 0.7) * Math.sin(clock * 1.08),
        torsoRoll * 0.78 * wave - turnBank * 0.35,
      );

      // Secondary lag on backpack
      const bagBounce = Math.sin(2 * cycle - 0.72) * amount;
      bag.position.set(0, 0.188 + (0.0035 + 0.011 * run) * bagBounce, -0.132 - 0.005 * run * Math.max(0, -bagBounce));
      bag.rotation.set(
        (0.022 + 0.055 * run) * bagBounce - 0.04 * run * amount,
        0.032 * run * wave,
        -0.028 * run * wave,
      );

      // Pleated skirt / blazer hem follow-through
      hem.position.set(lateralHipSway + idleWeightShift, y + 0.055, z);
      hem.rotation.set(
        mounted ? -0.82 : -T.MathUtils.lerp(0.028, 0.115, run) * amount - sneak * 0.2,
        T.MathUtils.lerp(0.068, 0.13, run) * wave,
        T.MathUtils.lerp(0.022, 0.042, run) * wave,
      );
      hem.scale.set(mounted ? 1.14 : 1, 1, mounted ? 1.29 : 1 + amount * T.MathUtils.lerp(0.055, 0.135, run));

      eyes.scale.y = Math.max(0.05, Math.min(1, Math.abs((clock % 4.1) - 0.14) * 14));
      if (vehicle && riding) for (const wheel of vehicle.wheels) wheel.rotation.x = angle * 2.3;

      if (!mounted && dodgeRollAmt > 0) {
        const arc = Math.sin(dodgeRollAmt * Math.PI);
        rig.position.set(0, 0.34 * arc, 0);
        rig.rotation.x = dodgeRollAmt * Math.PI * 2;
      } else {
        rig.position.set(0, 0, 0);
        rig.rotation.x = 0;
      }

      for (const { side, arm, fore, leg, calf, shoe, pedal } of limbs) {
        pedal.visible = riding;
        const legPhase = cycle + (side > 0 ? 0 : Math.PI);
        const s = Math.sin(legPhase);
        const c = Math.cos(legPhase);
        const armSwing = s * amount;

        if (mounted) {
          arm.rotation.set(-0.78, 0, side * 0.095);
          fore.rotation.set(-0.99, 0, 0);
        } else if (dodgeRollAmt > 0) {
          arm.rotation.set(-1.15, 0, side * 0.16);
          fore.rotation.set(-1.35, 0, 0);
        } else if (side > 0 && throwAgeSec >= 0 && throwAgeSec < 0.38) {
          const tp = T.MathUtils.clamp(throwAgeSec / 0.38, 0, 1);
          arm.rotation.set(-2.25 + tp * 2.95, -0.18 + tp * 0.25, 0.22);
          fore.rotation.set(-0.95 + tp * 0.78, 0, 0);
        } else {
          // Relaxed natural arm pendulum while walking; compact 95° bent-elbow pump while sprinting!
          const armAmp = T.MathUtils.lerp(0.38, 0.86, run) * (1 - sneak * 0.35);
          const armBias = T.MathUtils.lerp(0.03, 0.14, run) * amount - sneak * 0.25;
          // Note: arm swings forward when `armSwing < 0` (`arm.rotation.x < 0`? Wait: `-armSwing * armAmp` -> forward when `armSwing > 0`!)
          // Bend elbow naturally MORE on forward swing (`armSwing > 0`) and extend smoothly on backswing (`armSwing < 0`)!
          const forwardArm = Math.max(0, armSwing);
          const backArm = Math.max(0, -armSwing);
          const walkElbow = -0.16 - 0.18 * forwardArm + 0.08 * backArm;
          const runElbow = -1.04 - 0.28 * forwardArm + 0.18 * backArm;
          const targetElbow = T.MathUtils.lerp(walkElbow, runElbow, run) - sneak * 0.35;

          const crossYaw = -side * T.MathUtils.lerp(0.04, 0.24, run) * forwardArm - side * 0.05 * run * amount;
          const shoulderOut = side * (0.072 + 0.042 * run * amount + 0.02 * run * Math.abs(armSwing) + sneak * 0.05);
          arm.rotation.set(-armSwing * armAmp + armBias, crossYaw, shoulderOut);
          fore.rotation.set(T.MathUtils.lerp(-0.11 - sneak * 0.38, targetElbow, amount), 0, -side * 0.04 * run * amount);
        }

        leg.position.set(
          lateralHipSway + idleWeightShift + side * (mounted ? 0.095 : 0.069 + sneak * 0.014),
          y,
          z,
        );
        let dy: number;
        let dz: number;
        let anklePitch = 0;

        if (mounted) {
          dy = (riding ? 0.295 + 0.066 * side * Math.sin(angle) : 0.54) + 0.069 - y;
          dz = (riding ? 0.012 + 0.066 * side * Math.cos(angle) : 0.174) - z;
          if (riding) pedal.position.set(leg.position.x, y + dy, z + dz);
        } else if (dodgeRollAmt > 0) {
          dy = -0.24;
          dz = 0.12;
        } else {
          // 2-bone IK foot target with authentic heel-recovery curl in sprint & crisp heel-to-toe roll in walk
          const swingGate = Math.max(0, -c);
          const runSwingGate = T.MathUtils.clamp((-c + 0.14) / 1.14, 0, 1);
          const activeSwing = T.MathUtils.lerp(swingGate, runSwingGate, run);
          const earlySwing = Math.max(0, s) * activeSwing;   // toe-off → mid-swing heel fold
          const lateSwing = Math.max(0, -s) * swingGate;     // mid-swing → heel strike extension

          const stride = T.MathUtils.lerp(0.188, 0.278, run) * (1 - sneak * 0.22);
          const heelLag = T.MathUtils.lerp(0.025, 0.105, run) * earlySwing;
          const kneeDriveZ = 0.042 * run * lateSwing;
          dz = (-stride * s - heelLag + kneeDriveZ) * amount - side * sneak * 0.032;

          const walkLift = 0.078 * swingGate + 0.028 * earlySwing;
          const runLift = 0.135 * runSwingGate + 0.165 * earlySwing; // high athletic heel tuck on sprint recovery
          const footLift = T.MathUtils.lerp(walkLift, runLift, run) * amount;
          dy = 0.055 + footLift - y;

          // Dorsiflexion (+ toes up) before heel strike; plantarflexion (- toes point) on push-off!
          const pushOffToe = Math.max(0, s) * (1 - 0.3 * swingGate) * T.MathUtils.lerp(0.28, 0.52, run);
          const heelStrikeDorsi = -lateSwing * T.MathUtils.lerp(0.26, 0.18, run) - Math.max(0, -s) * Math.max(0, c) * 0.11;
          anklePitch = (pushOffToe + heelStrikeDorsi) * amount;
        }

        let r = Math.hypot(dy, dz);
        const maxReach = mounted ? 0.54 : 0.536;
        if (r > maxReach) {
          const scale = maxReach / r;
          dy *= scale;
          dz *= scale;
          r = maxReach;
        }
        r = Math.max(0.16, r);
        const bend = Math.acos(T.MathUtils.clamp((r * r + 0.279 ** 2 - 0.265 ** 2) / (2 * r * 0.279), -1, 1));
        leg.rotation.x = Math.atan2(-dz, -dy) - bend;
        leg.rotation.z = -lateralHipSway * 0.45;
        calf.rotation.x =
          Math.PI - Math.acos(T.MathUtils.clamp((0.279 ** 2 + 0.265 ** 2 - r * r) / (2 * 0.279 * 0.265), -1, 1));
        shoe.rotation.x = -(leg.rotation.x + calf.rotation.x) + anklePitch;
      }
    },
  };
}
